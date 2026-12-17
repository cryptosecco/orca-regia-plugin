// La macchina a tre stati della revisione delle conversazioni: working (in corso, compresi i
// coordinatori che aspettano ancora worker o sub-agenti vivi) -> review (待我审查: resta finché non
// rispondi o confermi a mano) -> done (已完成). Pura: niente Node, niente Orca, niente I/O.
//
// Adattata (MIT) da rengaryang/orca-review-board v0.2.6, src/state.ts. I testi visibili sono in inglese,
// come quelli di Regia.

export type RawAgentState = 'working' | 'blocked' | 'waiting' | 'done'
export type ReviewBucket = 'review' | 'working' | 'done'

/** Host key di questo computer; ogni altra chiave è il nome di un server abbinato (`--environment`). */
export const LOCAL_HOST = 'local'
const SCOPE_SEPARATOR = '::'

/**
 * Chiave unica di una sessione: `<host>::<sessionId>`. Gli id sono unici solo dentro un'Orca, quindi
 * una chat locale e una su un server abbinato con lo stesso id non condividono mai il record.
 */
export function scopeSessionId(host: string, sessionId: string): string {
  return `${host || LOCAL_HOST}${SCOPE_SEPARATOR}${String(sessionId).replace(/^(?:chat:|orca_session_id:)/i, '').trim().toLowerCase()}`
}

export function hostLabel(host: string | undefined): string {
  const key = host || LOCAL_HOST
  return key === LOCAL_HOST ? 'This computer' : key
}

export function isRemoteHost(host: string | undefined): boolean {
  return Boolean(host) && host !== LOCAL_HOST
}

export interface LiveSession {
  id: string
  /** Id nudo sul suo host (quello che `--id orca_session_id:` e `--chat` accettano). */
  sessionId?: string
  /** Host di questa sessione: `local` o il nome di un server abbinato (`--environment`). */
  env?: string
  kind: 'chat' | 'terminal'
  agent: string
  rawState: RawAgentState
  worktreeId: string
  workspace: string
  repo: string
  paneKey: string
  title: string
  lastAssistantMessage: string
  updatedAt: number
  /** Sub-agenti, comandi in background o worker figli vivi sotto questa sessione. */
  activeChildCount?: number
  /** È un worker subordinato con un coordinatore ancora vivo. */
  hasLiveParent?: boolean
  /** Nome del Bot quando la sessione è di un Bot (`worktree ps` `bot` / `repo === 'Bots'`). */
  botName?: string
  /** Vera per le chat di Bot elencate da `orca bot chats`, anche senza una scheda aperta. */
  isBotChat?: boolean
  /** Vera per la Home Chat del Bot. */
  botChatHome?: boolean
  /** `orca bot chats --all` la dà come chiusa (non prende posta finché non la si riapre). */
  botChatClosed?: boolean
  activeWorkspace?: boolean
  activityTitle?: string
  prompt?: string
  stateStartedAt?: number
  promptMailType?: string
  promptMailFromSessionId?: string
  promptMailFromBotName?: string
  promptMailFromRemoteHost?: string
  promptMailFromRunId?: string
  isDispatchedWorkerPrompt?: boolean
  isSupervisedWorker?: boolean
  isAgentLaunchedDelegation?: boolean
  delegatedLaunchTargetSessionId?: string
  lastOutgoingAgentReplyAt?: number
  lastOutgoingAgentReplyToIsBot?: boolean
  lastIncomingDelegationAt?: number
  delegatedReviewerName?: string
}

export interface StoredSessionRecord {
  id: string
  bucket: ReviewBucket
  lastRawState: RawAgentState
  lastUpdatedAt: number
  lastReplyHash: string
  reviewSinceAt: number | null
  completedAt: number | null
  completedTurnAt: number | null
  completedReplyHash: string | null
  pendingReplyAt?: number | null
  pendingBaseUpdatedAt?: number | null
  pendingBaseReplyHash?: string | null
  waitingForChildren?: boolean
  waitingChildrenBaseUpdatedAt?: number | null
  waitingChildrenBaseReplyHash?: string | null
  childrenClearedAt?: number | null
  lastPromptHash?: string | null
  lastHumanPromptAt?: number | null
  pendingHumanTurn?: boolean
  agentDelegatedPromptHash?: string | null
  manualReopenAt?: number | null
  lastSeenAt: number
}

export interface PersistedReviewStore {
  version: 1
  bootstrapped: boolean
  delegationMigrationV3?: boolean
  records: Record<string, StoredSessionRecord>
}

export interface ReviewCard {
  id: string
  sessionId: string
  host: string
  hostName: string
  kind: 'chat' | 'terminal'
  agent: string
  rawState: RawAgentState
  bucket: ReviewBucket
  needsDecision: boolean
  activeChildCount: number
  waitingForChildren: boolean
  delegatedReviewerName?: string
  env: string
  isBotChat: boolean
  worktreeId: string
  workspace: string
  repo: string
  paneKey: string
  title: string
  replyPreview: string
  updatedAt: number
  reviewSinceAt: number | null
  completedAt: number | null
  botName?: string
  botChatClosed?: boolean
}

export interface WorkspaceOption {
  name: string
  repo: string
  reviewCount: number
  workingCount: number
  host: string
}

const PRUNE_AFTER_MS = 7 * 24 * 60 * 60 * 1000
const QUICK_REPLY_GRACE_MS = 20_000
const CHILD_HANDOFF_GRACE_MS = 45_000
const COLD_AGENT_REPLY_WINDOW_MS = 3 * 60 * 1000
const STALE_DISCOVERY_MS = 10 * 60 * 1000
const TIMESTAMP_JITTER_MS = 5_000

export function emptyStore(): PersistedReviewStore {
  return { version: 1, bootstrapped: false, delegationMigrationV3: true, records: {} }
}

export function normalizeStore(raw: unknown): PersistedReviewStore {
  if (!raw || typeof raw !== 'object') return emptyStore()
  const v = raw as Partial<PersistedReviewStore>
  if (v.version !== 1 || !v.records || typeof v.records !== 'object') return emptyStore()
  return {
    version: 1,
    bootstrapped: Boolean(v.bootstrapped),
    ...(v.delegationMigrationV3 ? { delegationMigrationV3: true } : {}),
    records: { ...v.records }
  }
}

/** Hash leggero e deterministico per accorgersi di una nuova risposta anche con timestamp uguali o assenti. */
export function hashText(text: string): string {
  const input = (text || '').trim()
  let h = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return `${input.length}:${(h >>> 0).toString(36)}`
}

export function compactReply(text: string, maxLen = 140): string {
  const cleaned = (text || '')
    .replace(/```[\s\S]*?```/g, ' [code] ')
    .replace(/```[\s\S]*$/g, ' [code] ')
    .replace(/\[([^\]]+)\]\(<[^>\n]+>\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^()\n]*(?:\([^()\n]*\)[^()\n]*)*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)\n]*$/g, '$1')
    .replace(/file:\/\/\/\S+/gi, '')
    .replace(/<[^>]*\/[^>]*>/g, '')
    .replace(/[#>*_`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return ''
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen).trimEnd()}...` : cleaned
}

export function parseHiddenWorkspaces(raw: unknown): string[] {
  if (typeof raw !== 'string') return []
  return raw
    .split(/[,，\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function isWorkspaceHidden(workspaceName: string, hiddenWorkspaces: readonly string[]): boolean {
  const target = workspaceName.trim().toLowerCase()
  if (!target) return false
  return hiddenWorkspaces.some((w) => w.trim().toLowerCase() === target)
}

function hasReplyTextChanged(session: LiveSession, replyHash: string, baseReplyHash: string | null | undefined): boolean {
  return (
    baseReplyHash !== null &&
    baseReplyHash !== undefined &&
    replyHash !== baseReplyHash &&
    session.lastAssistantMessage.trim() !== ''
  )
}

function hasNewerReply(
  session: LiveSession,
  replyHash: string,
  baseUpdatedAt: number | null | undefined,
  baseReplyHash: string | null | undefined,
  promptChanged = false
): boolean {
  if (session.lastAssistantMessage.trim() === '') return false
  if (hasReplyTextChanged(session, replyHash, baseReplyHash)) return true
  // Jitter di 1 ms: una sessione storica riaperta con lo stesso testo non risorge se il tempo non è
  // avanzato in modo significativo (>5s) e il prompt non è cambiato.
  const timeAdvancedSignificantly =
    baseUpdatedAt !== null &&
    baseUpdatedAt !== undefined &&
    baseUpdatedAt > 0 &&
    session.updatedAt > 0 &&
    session.updatedAt - baseUpdatedAt > TIMESTAMP_JITTER_MS
  if (!timeAdvancedSignificantly) return false
  return promptChanged || !baseReplyHash
}

export interface ReconcileOptions {
  now: number
  seedExistingDoneOnFirstRun: boolean
}

export interface ReconcileResult {
  store: PersistedReviewStore
  newlyInReview: LiveSession[]
}

function clearPendingFields(): Pick<
  StoredSessionRecord,
  | 'pendingReplyAt'
  | 'pendingBaseUpdatedAt'
  | 'pendingBaseReplyHash'
  | 'waitingForChildren'
  | 'waitingChildrenBaseUpdatedAt'
  | 'waitingChildrenBaseReplyHash'
  | 'childrenClearedAt'
> {
  return {
    pendingReplyAt: null,
    pendingBaseUpdatedAt: null,
    pendingBaseReplyHash: null,
    waitingForChildren: false,
    waitingChildrenBaseUpdatedAt: null,
    waitingChildrenBaseReplyHash: null,
    childrenClearedAt: null
  }
}

function computeHumanTurnTracking(
  s: LiveSession,
  old: StoredSessionRecord | undefined,
  now: number,
  runLegacyDelegationMigration = false
): {
  promptHash: string | null
  humanPromptAt: number | null
  pendingHumanTurn: boolean
  agentDelegatedPromptHash: string | null
  manualReopenAt: number | null
  promptChanged: boolean
} {
  const promptText = (s.prompt || '').trim()
  const promptHash = promptText ? hashText(promptText) : (old?.lastPromptHash ?? null)
  const promptChanged = Boolean(old?.lastPromptHash && promptHash && old.lastPromptHash !== promptHash)
  const isMailPrompt = Boolean(s.promptMailType)
  const isWorkerPrompt = Boolean(s.isDispatchedWorkerPrompt)
  const persistedDelegatedPrompt = Boolean(
    !promptChanged && old?.agentDelegatedPromptHash && promptHash && old.agentDelegatedPromptHash === promptHash
  )
  const isAgentDelegatedPrompt = Boolean(s.isAgentLaunchedDelegation) || persistedDelegatedPrompt
  let humanPromptAt = old?.lastHumanPromptAt ?? null
  let pendingHumanTurn = Boolean(old?.pendingHumanTurn && humanPromptAt !== null)
  const manualReopenAt = old?.manualReopenAt ?? null

  if (isAgentDelegatedPrompt && !promptChanged && !manualReopenAt) {
    pendingHumanTurn = false
    humanPromptAt = null
  }

  if (
    runLegacyDelegationMigration &&
    pendingHumanTurn &&
    !manualReopenAt &&
    !s.botName &&
    (s.rawState === 'working' || (s.activeChildCount ?? 0) > 0) &&
    (s.promptMailType || '').toLowerCase() === 'handoff' &&
    (s.lastOutgoingAgentReplyAt ?? 0) >= (humanPromptAt ?? 0)
  ) {
    pendingHumanTurn = false
    humanPromptAt = null
  }

  if (promptText && !isMailPrompt && !isWorkerPrompt && !isAgentDelegatedPrompt) {
    const repeatFastTurn =
      Boolean(old) &&
      old!.lastRawState === 'done' &&
      s.rawState === 'done' &&
      s.updatedAt - (old?.lastUpdatedAt ?? 0) > TIMESTAMP_JITTER_MS &&
      s.lastAssistantMessage.trim() !== ''
    if (s.rawState === 'working') {
      const started = s.stateStartedAt && s.stateStartedAt > 0 ? s.stateStartedAt : now
      if (humanPromptAt === null || started > humanPromptAt || promptChanged) {
        humanPromptAt = started
      }
      pendingHumanTurn = true
    } else if (promptChanged || repeatFastTurn) {
      const turnTs = s.updatedAt > 0 ? s.updatedAt : now
      if (humanPromptAt === null || turnTs > humanPromptAt) {
        humanPromptAt = turnTs
      }
      pendingHumanTurn = true
    }
  }
  return {
    promptHash,
    humanPromptAt,
    pendingHumanTurn,
    agentDelegatedPromptHash: isAgentDelegatedPrompt ? promptHash : null,
    manualReopenAt,
    promptChanged
  }
}

/**
 * Il turno finito appartiene a un altro Bot/coordinatore vivo? Allora lo rivede lui, non la coda
 * della persona. Un prompt umano diretto nella stessa sessione torna invece in revisione.
 */
export function isAgentReviewedTurn(
  s: LiveSession,
  lastHumanPromptAt: number | null,
  pendingHumanTurn = false,
  manualReopenAt: number | null = null,
  persistedAgentDelegatedPrompt = false
): boolean {
  const outReplyAt = s.lastOutgoingAgentReplyAt ?? 0
  const inDelegAt = s.lastIncomingDelegationAt ?? 0
  const humanAt = lastHumanPromptAt ?? 0

  if (manualReopenAt && manualReopenAt >= Math.max(s.updatedAt, outReplyAt, inDelegAt)) return false

  const sentReplyThisTurn =
    outReplyAt > 0 &&
    (humanAt > 0
      ? outReplyAt >= humanAt
      : s.updatedAt > 0
        ? s.updatedAt >= outReplyAt - 5_000 && s.updatedAt - outReplyAt <= COLD_AGENT_REPLY_WINDOW_MS
        : false)

  const hasInterleavedDelegation = humanAt > 0 && inDelegAt > humanAt
  if (pendingHumanTurn && humanAt > 0) {
    if (!s.botName && sentReplyThisTurn && !hasInterleavedDelegation) return true
    return false
  }

  if (
    s.hasLiveParent ||
    s.isSupervisedWorker ||
    s.isAgentLaunchedDelegation ||
    persistedAgentDelegatedPrompt ||
    s.promptMailFromRunId ||
    s.isDispatchedWorkerPrompt
  ) {
    return true
  }

  if (s.botName) {
    if (s.promptMailFromBotName) return true
    return Boolean(s.lastOutgoingAgentReplyToIsBot && sentReplyThisTurn)
  }

  if (sentReplyThisTurn) return true

  const mailType = (s.promptMailType || '').toLowerCase()
  if (mailType) {
    if (mailType === 'question' || mailType === 'handoff' || mailType === 'directive' || mailType === 'dispatch') {
      if (humanAt <= Math.max(inDelegAt, outReplyAt, s.updatedAt)) return true
    }
    const latestUpstreamAt = Math.max(inDelegAt, outReplyAt)
    if (latestUpstreamAt > 0 && latestUpstreamAt >= humanAt) return true
  }

  return false
}

/**
 * Riconcilia le sessioni vive con le decisioni salvate.
 *
 * Invarianti:
 * 1. `working` o almeno un figlio vivo restano sempre in `working`.
 * 2. Quando i figli finiscono si aspetta una breve finestra (`CHILD_HANDOFF_GRACE_MS`) per il riassunto finale.
 * 3. `blocked` / `waiting` entrano sempre in `review`.
 * 4. I turni delegati a un Bot/coordinatore vivo non riempiono la revisione della persona.
 * 5. Le chat normali restano in `review` finché non clicchi「确认完成」; le chat dei Bot si completano da sole.
 * 6. Guardare o espandere una sessione non la toglie mai da `review`.
 * 7. Al primo avvio la storia esistente si archivia in silenzio come `done`.
 */
export function reconcileSessions(
  prevInput: PersistedReviewStore,
  sessions: readonly LiveSession[],
  options: ReconcileOptions
): ReconcileResult {
  const prev = normalizeStore(prevInput)
  const nextRecords: Record<string, StoredSessionRecord> = {}
  const liveIds = new Set<string>()
  const newlyInReview: LiveSession[] = []
  const isFirstRun = !prev.bootstrapped
  const runLegacyDelegationMigration = !prev.delegationMigrationV3 && sessions.length > 0

  for (const s of sessions) {
    liveIds.add(s.id)
    const old = prev.records[s.id]
    const replyHash = hashText(s.lastAssistantMessage)
    const activeChildren = s.activeChildCount ?? 0
    const { promptHash, humanPromptAt, pendingHumanTurn, agentDelegatedPromptHash, manualReopenAt, promptChanged } =
      computeHumanTurnTracking(s, old, options.now, runLegacyDelegationMigration)
    const promptMeta = {
      lastPromptHash: promptHash,
      lastHumanPromptAt: humanPromptAt,
      pendingHumanTurn,
      agentDelegatedPromptHash,
      manualReopenAt
    }
    const isBotSession = Boolean(
      s.isBotChat || s.botChatHome || (s.botName && (s.workspace === s.botName || s.repo === 'Bots'))
    )
    const manualReopenWins = Boolean(
      manualReopenAt && manualReopenAt >= Math.max(s.updatedAt, s.lastOutgoingAgentReplyAt ?? 0, s.lastIncomingDelegationAt ?? 0)
    )
    const botAutoDone = isBotSession && !manualReopenWins
    const botDoneRecord = (base: StoredSessionRecord | undefined): StoredSessionRecord => ({
      id: s.id,
      bucket: 'done',
      lastRawState: 'done',
      lastUpdatedAt: s.updatedAt,
      lastReplyHash: replyHash,
      reviewSinceAt: null,
      completedAt: base?.completedAt ?? (s.updatedAt > 0 ? s.updatedAt : options.now),
      completedTurnAt: s.updatedAt,
      completedReplyHash: replyHash,
      ...clearPendingFields(),
      ...promptMeta,
      pendingHumanTurn: false,
      lastSeenAt: options.now
    })
    let record: StoredSessionRecord

    // Regola A: blocked / waiting chiedono sempre una persona.
    if (s.rawState === 'blocked' || s.rawState === 'waiting') {
      const enteredReview = !old || old.bucket !== 'review'
      record = {
        id: s.id,
        bucket: 'review',
        lastRawState: s.rawState,
        lastUpdatedAt: s.updatedAt,
        lastReplyHash: replyHash,
        reviewSinceAt: old?.bucket === 'review' ? (old.reviewSinceAt ?? options.now) : options.now,
        completedAt: null,
        completedTurnAt: null,
        completedReplyHash: null,
        ...clearPendingFields(),
        ...promptMeta,
        lastSeenAt: options.now
      }
      if (enteredReview && !isFirstRun) newlyInReview.push(s)
      nextRecords[s.id] = record
      continue
    }

    // Regola B: in corso o con figli vivi resta sempre in working.
    if (s.rawState === 'working' || activeChildren > 0) {
      const waitingOnly = s.rawState !== 'working' && activeChildren > 0
      record = {
        id: s.id,
        bucket: 'working',
        lastRawState: s.rawState,
        lastUpdatedAt: s.updatedAt,
        lastReplyHash: replyHash,
        reviewSinceAt: null,
        completedAt: null,
        completedTurnAt: null,
        completedReplyHash: null,
        pendingReplyAt: null,
        pendingBaseUpdatedAt: null,
        pendingBaseReplyHash: null,
        waitingForChildren: waitingOnly,
        waitingChildrenBaseUpdatedAt: waitingOnly ? s.updatedAt : null,
        waitingChildrenBaseReplyHash: waitingOnly ? replyHash : null,
        childrenClearedAt: null,
        ...promptMeta,
        lastSeenAt: options.now
      }
      nextRecords[s.id] = record
      continue
    }

    // Da qui: rawState === 'done' e nessun figlio vivo.

    // Regola C: turno subordinato o delegato a un Bot/coordinatore.
    if (isAgentReviewedTurn(s, humanPromptAt, pendingHumanTurn, manualReopenAt, Boolean(agentDelegatedPromptHash))) {
      record = {
        id: s.id,
        bucket: 'done',
        lastRawState: 'done',
        lastUpdatedAt: s.updatedAt,
        lastReplyHash: replyHash,
        reviewSinceAt: null,
        completedAt: old?.completedAt ?? (s.updatedAt > 0 ? s.updatedAt : options.now),
        completedTurnAt: s.updatedAt,
        completedReplyHash: replyHash,
        ...clearPendingFields(),
        ...promptMeta,
        pendingHumanTurn: false,
        lastSeenAt: options.now
      }
      nextRecords[s.id] = record
      continue
    }

    if (!old) {
      if (botAutoDone) {
        nextRecords[s.id] = botDoneRecord(undefined)
        continue
      }
      const isStaleHistoricalRediscovery =
        options.seedExistingDoneOnFirstRun && s.updatedAt > 0 && options.now - s.updatedAt > STALE_DISCOVERY_MS
      if ((isFirstRun && options.seedExistingDoneOnFirstRun) || s.lastAssistantMessage.trim() === '' || isStaleHistoricalRediscovery) {
        record = {
          id: s.id,
          bucket: 'done',
          lastRawState: 'done',
          lastUpdatedAt: s.updatedAt,
          lastReplyHash: replyHash,
          reviewSinceAt: null,
          completedAt: s.updatedAt > 0 ? s.updatedAt : options.now,
          completedTurnAt: s.updatedAt,
          completedReplyHash: replyHash,
          ...clearPendingFields(),
          ...promptMeta,
          pendingHumanTurn: false,
          lastSeenAt: options.now
        }
      } else {
        record = {
          id: s.id,
          bucket: 'review',
          lastRawState: 'done',
          lastUpdatedAt: s.updatedAt,
          lastReplyHash: replyHash,
          reviewSinceAt: s.updatedAt > 0 ? s.updatedAt : options.now,
          completedAt: null,
          completedTurnAt: null,
          completedReplyHash: null,
          ...clearPendingFields(),
          ...promptMeta,
          lastSeenAt: options.now
        }
        if (!isFirstRun) newlyInReview.push(s)
      }
    } else if (old.bucket === 'done') {
      if (botAutoDone) {
        const newer = hasNewerReply(s, replyHash, old.completedTurnAt, old.completedReplyHash, promptChanged)
        record = newer
          ? { ...botDoneRecord(old), completedAt: s.updatedAt > 0 ? s.updatedAt : options.now }
          : {
              ...old,
              bucket: 'done',
              lastRawState: 'done',
              lastUpdatedAt: s.updatedAt,
              lastReplyHash: replyHash,
              ...promptMeta,
              lastSeenAt: options.now
            }
      } else if (hasNewerReply(s, replyHash, old.completedTurnAt, old.completedReplyHash, promptChanged)) {
        record = {
          ...old,
          bucket: 'review',
          lastRawState: 'done',
          lastUpdatedAt: s.updatedAt,
          lastReplyHash: replyHash,
          reviewSinceAt: s.updatedAt > 0 ? s.updatedAt : options.now,
          completedAt: null,
          completedTurnAt: null,
          completedReplyHash: null,
          ...clearPendingFields(),
          ...promptMeta,
          lastSeenAt: options.now
        }
        newlyInReview.push(s)
      } else {
        record = {
          ...old,
          lastRawState: 'done',
          lastUpdatedAt: s.updatedAt,
          ...promptMeta,
          lastSeenAt: options.now
        }
      }
    } else if (old.bucket === 'working') {
      if (old.waitingForChildren) {
        const gotFinalReply = hasReplyTextChanged(s, replyHash, old.waitingChildrenBaseReplyHash)
        const clearedAt = old.childrenClearedAt ?? options.now
        if (gotFinalReply) {
          if (botAutoDone) record = botDoneRecord(old)
          else {
            record = {
              ...old,
              bucket: 'review',
              lastRawState: 'done',
              lastUpdatedAt: s.updatedAt,
              lastReplyHash: replyHash,
              reviewSinceAt: options.now,
              completedAt: null,
              completedTurnAt: null,
              completedReplyHash: null,
              ...clearPendingFields(),
              ...promptMeta,
              lastSeenAt: options.now
            }
            newlyInReview.push(s)
          }
        } else if (options.now - clearedAt < CHILD_HANDOFF_GRACE_MS) {
          record = { ...old, bucket: 'working', lastRawState: 'done', childrenClearedAt: clearedAt, ...promptMeta, lastSeenAt: options.now }
        } else if (botAutoDone) record = botDoneRecord(old)
        else {
          record = {
            ...old,
            bucket: 'review',
            lastRawState: 'done',
            lastUpdatedAt: s.updatedAt,
            lastReplyHash: replyHash,
            reviewSinceAt: options.now,
            completedAt: null,
            completedTurnAt: null,
            completedReplyHash: null,
            ...clearPendingFields(),
            ...promptMeta,
            lastSeenAt: options.now
          }
          newlyInReview.push(s)
        }
      } else if (old.pendingReplyAt != null) {
        const gotNewReply = hasReplyTextChanged(s, replyHash, old.pendingBaseReplyHash)
        if (gotNewReply) {
          if (botAutoDone) record = botDoneRecord(old)
          else {
            record = {
              ...old,
              bucket: 'review',
              lastRawState: 'done',
              lastUpdatedAt: s.updatedAt,
              lastReplyHash: replyHash,
              reviewSinceAt: options.now,
              completedAt: null,
              completedTurnAt: null,
              completedReplyHash: null,
              ...clearPendingFields(),
              ...promptMeta,
              lastSeenAt: options.now
            }
            newlyInReview.push(s)
          }
        } else if (options.now - old.pendingReplyAt < QUICK_REPLY_GRACE_MS) {
          record = { ...old, bucket: 'working', lastRawState: 'working', ...promptMeta, lastSeenAt: options.now }
        } else if (botAutoDone) record = botDoneRecord(old)
        else {
          record = {
            ...old,
            bucket: 'review',
            lastRawState: 'done',
            lastUpdatedAt: s.updatedAt,
            lastReplyHash: replyHash,
            reviewSinceAt: old.reviewSinceAt ?? (s.updatedAt > 0 ? s.updatedAt : options.now),
            ...clearPendingFields(),
            ...promptMeta,
            lastSeenAt: options.now
          }
        }
      } else if (botAutoDone) {
        record = botDoneRecord(old)
      } else {
        record = {
          ...old,
          bucket: 'review',
          lastRawState: 'done',
          lastUpdatedAt: s.updatedAt,
          lastReplyHash: replyHash,
          reviewSinceAt: options.now,
          completedAt: null,
          completedTurnAt: null,
          completedReplyHash: null,
          ...clearPendingFields(),
          ...promptMeta,
          lastSeenAt: options.now
        }
        newlyInReview.push(s)
      }
    } else {
      if (botAutoDone) record = botDoneRecord(old)
      else {
        const replyChanged = replyHash !== old.lastReplyHash && s.lastAssistantMessage.trim() !== ''
        record = {
          ...old,
          bucket: 'review',
          lastRawState: 'done',
          lastUpdatedAt: s.updatedAt,
          lastReplyHash: replyHash,
          reviewSinceAt: replyChanged ? options.now : (old.reviewSinceAt ?? (s.updatedAt > 0 ? s.updatedAt : options.now)),
          ...clearPendingFields(),
          ...promptMeta,
          lastSeenAt: options.now
        }
      }
    }

    nextRecords[s.id] = record
  }

  for (const [id, rec] of Object.entries(prev.records)) {
    if (liveIds.has(id)) continue
    if (options.now - rec.lastSeenAt <= PRUNE_AFTER_MS) nextRecords[id] = rec
  }

  return {
    store: {
      version: 1,
      bootstrapped: prev.bootstrapped || sessions.length > 0,
      delegationMigrationV3: Boolean(prev.delegationMigrationV3 || sessions.length > 0),
      records: nextRecords
    },
    newlyInReview
  }
}

export function markCardDone(prevInput: PersistedReviewStore, session: LiveSession, now: number): PersistedReviewStore {
  const prev = normalizeStore(prevInput)
  const replyHash = hashText(session.lastAssistantMessage)
  const existing = prev.records[session.id]
  const nextRecord: StoredSessionRecord = {
    id: session.id,
    bucket: 'done',
    lastRawState: session.rawState,
    lastUpdatedAt: session.updatedAt,
    lastReplyHash: replyHash,
    reviewSinceAt: null,
    completedAt: now,
    completedTurnAt: session.updatedAt,
    completedReplyHash: replyHash,
    ...clearPendingFields(),
    lastPromptHash: session.prompt?.trim() ? hashText(session.prompt) : (existing?.lastPromptHash ?? null),
    pendingHumanTurn: false,
    manualReopenAt: null,
    lastSeenAt: now
  }
  return {
    ...prev,
    bootstrapped: true,
    records: { ...prev.records, [session.id]: existing ? { ...existing, ...nextRecord } : nextRecord }
  }
}

export function reopenCardToReview(prevInput: PersistedReviewStore, session: LiveSession, now: number): PersistedReviewStore {
  const prev = normalizeStore(prevInput)
  const replyHash = hashText(session.lastAssistantMessage)
  const existing = prev.records[session.id]
  const nextRecord: StoredSessionRecord = {
    id: session.id,
    bucket: 'review',
    lastRawState: session.rawState,
    lastUpdatedAt: session.updatedAt,
    lastReplyHash: replyHash,
    reviewSinceAt: now,
    completedAt: null,
    completedTurnAt: null,
    completedReplyHash: null,
    ...clearPendingFields(),
    lastPromptHash: session.prompt?.trim() ? hashText(session.prompt) : (existing?.lastPromptHash ?? null),
    lastHumanPromptAt: now,
    pendingHumanTurn: true,
    manualReopenAt: now,
    lastSeenAt: now
  }
  return {
    ...prev,
    bootstrapped: true,
    records: { ...prev.records, [session.id]: existing ? { ...existing, ...nextRecord } : nextRecord }
  }
}

/** Sposta subito in working dopo una risposta rapida, conservando base e hash per non farlo rimbalzare indietro. */
export function markCardWorking(
  prevInput: PersistedReviewStore,
  originalSession: LiveSession,
  now: number
): PersistedReviewStore {
  const prev = normalizeStore(prevInput)
  const baseReplyHash = hashText(originalSession.lastAssistantMessage)
  const existing = prev.records[originalSession.id]
  const nextRecord: StoredSessionRecord = {
    id: originalSession.id,
    bucket: 'working',
    lastRawState: 'working',
    lastUpdatedAt: now,
    lastReplyHash: baseReplyHash,
    reviewSinceAt: existing?.reviewSinceAt ?? null,
    completedAt: null,
    completedTurnAt: null,
    completedReplyHash: null,
    pendingReplyAt: now,
    pendingBaseUpdatedAt: originalSession.updatedAt,
    pendingBaseReplyHash: baseReplyHash,
    waitingForChildren: false,
    waitingChildrenBaseUpdatedAt: null,
    waitingChildrenBaseReplyHash: null,
    childrenClearedAt: null,
    lastPromptHash: originalSession.prompt?.trim() ? hashText(originalSession.prompt) : (existing?.lastPromptHash ?? null),
    lastHumanPromptAt: now,
    pendingHumanTurn: true,
    agentDelegatedPromptHash: null,
    manualReopenAt: null,
    lastSeenAt: now
  }
  return {
    ...prev,
    bootstrapped: true,
    records: { ...prev.records, [originalSession.id]: existing ? { ...existing, ...nextRecord } : nextRecord }
  }
}

export interface CardsResult {
  cards: ReviewCard[]
  workspaces: WorkspaceOption[]
  counts: { review: number; working: number; done: number }
}

export function buildCards(
  store: PersistedReviewStore,
  sessions: readonly LiveSession[],
  hiddenWorkspaces: readonly string[]
): CardsResult {
  const cards: ReviewCard[] = []
  const wsMap = new Map<string, WorkspaceOption>()

  for (const s of sessions) {
    if (isWorkspaceHidden(s.workspace, hiddenWorkspaces)) continue
    const rec = store.records[s.id]
    const activeChildCount = s.activeChildCount ?? 0
    const bucket: ReviewBucket = rec
      ? rec.bucket
      : s.rawState === 'working' || activeChildCount > 0
        ? 'working'
        : 'review'
    const needsDecision = s.rawState === 'blocked' || s.rawState === 'waiting'
    const waitingForChildren = bucket === 'working' && (activeChildCount > 0 || Boolean(rec?.waitingForChildren))
    const delegatedReviewerName = bucket === 'working' && !rec?.pendingHumanTurn ? s.delegatedReviewerName : undefined
    const env = s.env || LOCAL_HOST
    cards.push({
      id: s.id,
      sessionId: s.sessionId || s.id.split(SCOPE_SEPARATOR).slice(1).join(SCOPE_SEPARATOR),
      host: env,
      hostName: hostLabel(env),
      kind: s.kind,
      agent: s.agent,
      rawState: s.rawState,
      bucket,
      needsDecision,
      activeChildCount,
      waitingForChildren,
      ...(delegatedReviewerName ? { delegatedReviewerName } : {}),
      env,
      isBotChat: Boolean(s.isBotChat || (s.botName && s.workspace === s.botName)),
      worktreeId: s.worktreeId,
      workspace: s.workspace,
      repo: s.repo,
      paneKey: s.paneKey,
      title: s.title || s.workspace || 'Untitled chat',
      replyPreview: compactReply(s.lastAssistantMessage),
      updatedAt: s.updatedAt,
      reviewSinceAt: rec?.reviewSinceAt ?? null,
      completedAt: rec?.completedAt ?? null,
      ...(s.botName ? { botName: s.botName } : {}),
      ...(s.botChatClosed ? { botChatClosed: true } : {})
    })

    const wsKey = `${env}${SCOPE_SEPARATOR}${s.workspace}`
    const ws = wsMap.get(wsKey) ?? { name: s.workspace, repo: s.repo, reviewCount: 0, workingCount: 0, host: env }
    if (bucket === 'review') ws.reviewCount += 1
    if (bucket === 'working') ws.workingCount += 1
    wsMap.set(wsKey, ws)
  }

  cards.sort((a, b) => {
    if (a.bucket === 'review' && b.bucket === 'review') {
      if (a.needsDecision !== b.needsDecision) return a.needsDecision ? -1 : 1
      return (b.reviewSinceAt ?? b.updatedAt) - (a.reviewSinceAt ?? a.updatedAt)
    }
    return b.updatedAt - a.updatedAt
  })

  const workspaces = [...wsMap.values()].sort(
    (a, b) =>
      b.reviewCount - a.reviewCount || b.workingCount - a.workingCount || a.name.localeCompare(b.name)
  )

  const counts = { review: 0, working: 0, done: 0 }
  for (const c of cards) counts[c.bucket] += 1

  return { cards, workspaces, counts }
}

/** Appiattisce tutte le sessioni lette in una mappa per id: serve al worker per conferme e risposte. */
export function sessioniPerId(sessions: readonly LiveSession[]): Map<string, LiveSession> {
  return new Map(sessions.map((s) => [s.id, s]))
}
