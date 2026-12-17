// Lettura delle sessioni vive di Orca (chat, terminali, chat di Bot) su questo computer e sui server
// abbinati scelti, arricchite con gerarchia (worker/sub-agenti/deleghe), e le azioni esplicite:
// rispondere (`orca agent send`), leggere l'ultima risposta (`orca agent read`), aprire una chat di Bot.
// Adattata (MIT) da rengaryang/orca-review-board v0.2.6 (src/orcaCli.ts).
import { LOCAL_HOST, scopeSessionId, type LiveSession, type RawAgentState } from './revisione'
import type { BoardHost, Esegui } from './osaRaccolta'

const SESSION_ID_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const MAX_CHAT_STATE_PROBES_PER_POLL = 2
const MAX_LAUNCH_PROBES_PER_POLL = 2
const LAUNCH_PROBE_RECENT_WINDOW_MS = 15 * 60 * 1000
const UNREAD_DELEGATION_WINDOW_MS = 2 * 60 * 1000

export function bareSessionId(id: string | null | undefined): string {
  return (id || '')
    .replace(/^chat:/i, '')
    .replace(/^orca_session_id:/i, '')
    .trim()
    .toLowerCase()
}

export function formatSessionRef(sessionId: string): string {
  const bare = sessionId.replace(/^chat:/i, '').replace(/^orca_session_id:/i, '').trim()
  return `orca_session_id:${bare}`
}

export function extractSessionIdFromPaneKey(paneKey: string | null | undefined): string {
  const m = (paneKey || '').trim().match(/^structured-agent-session-([a-f0-9-]+)(?::|$)/i)
  return m ? m[1].toLowerCase() : ''
}

export function isBotChatSessionId(id: string): boolean {
  return SESSION_ID_PATTERN.test(id)
}

function normalizeState(raw: unknown): RawAgentState {
  if (raw === 'working' || raw === 'blocked' || raw === 'waiting' || raw === 'done') return raw
  return 'done'
}

export interface RawBotChatRow {
  id?: string
  title?: string | null
  lastActivityAt?: number | null
  lastAsked?: string | null
  lastSaid?: string | null
  home?: boolean
  closed?: boolean
}

export function botChatTitle(chat: RawBotChatRow, botName: string): string {
  const own = (chat.title || '').trim()
  if (own) return own
  const asked = (chat.lastAsked || '').trim()
  if (!asked) return botName
  const firstLine = asked.split(/\r?\n/, 1)[0].trim()
  const worker = firstLine.match(/Your task ID is:\s*(task_[a-z0-9_]+)/i)
  if (worker) return `Bot task ${worker[1]}`
  const subject = firstLine.replace(/^.*?\)\s*─{2,}\s*(?:Subject:\s*)?/i, '').trim() || botName
  return subject.length > 60 ? `${subject.slice(0, 60).trimEnd()}…` : subject
}

export function mapBotChatSession(input: { bot: { name?: string; agent?: string }; chat: RawBotChatRow; rawState: RawAgentState }): LiveSession | null {
  const id = bareSessionId(input.chat.id)
  const botName = (input.bot.name || '').trim()
  if (!isBotChatSessionId(id) || !botName) return null
  const asked = (input.chat.lastAsked || '').trim()
  const activityAt = input.chat.lastActivityAt
  return {
    id,
    kind: 'chat',
    agent: input.bot.agent || 'agent',
    rawState: input.rawState,
    worktreeId: '',
    workspace: botName,
    repo: 'Bots',
    paneKey: '',
    title: input.chat.home ? botName : botChatTitle(input.chat, botName),
    lastAssistantMessage: (input.chat.lastSaid || '').trim(),
    updatedAt: typeof activityAt === 'number' && Number.isFinite(activityAt) ? activityAt : 0,
    activeChildCount: 0,
    hasLiveParent: false,
    botName,
    isBotChat: true,
    ...(input.chat.home ? { botChatHome: true } : {}),
    ...(input.chat.closed ? { botChatClosed: true } : {}),
    ...(asked ? { prompt: asked } : {})
  }
}

export function chatStateFromRead(result: unknown): RawAgentState | null {
  const state = result && typeof result === 'object' && 'state' in result ? (result as { state?: unknown }).state : undefined
  return state === 'working' || state === 'blocked' || state === 'waiting' || state === 'done' ? state : null
}

// ---------------------------------------------------------------------------
// Prompt envelopes and delegation detection
// ---------------------------------------------------------------------------

export interface ParsedInterAgentPrompt {
  mailType: string
  fromSessionId?: string
  fromBotName?: string
  fromRemoteMachine?: string
  fromRunId?: string
  fromStructWorkerHandle?: string
  fromDispatchHandle?: string
  fromHandleRaw: string
}

export interface ParsedDelegatedLaunchPrompt {
  targetHandle?: string
  replyMessageId?: string
}

const BARE_BOT_NAME_PATTERN = /^(?!(?:TERM|STRUCTWORKER|ORCA|RUN|DISPATCH)_)[^\s():]+$/

export function parseInterAgentPrompt(prompt: string): ParsedInterAgentPrompt | null {
  const text = (prompt || '').trimStart()
  const m = text.match(/^─{2,}\s*From:\s*(.+?)\s*\(([a-zA-Z0-9_-]+)\)\s*─{2,}/)
  if (!m) return null
  const fromPart = m[1].trim()
  const mailType = m[2].trim().toLowerCase()
  const sidMatch = fromPart.match(/orca_session_id:([a-f0-9-]+)/i)
  const botMatch = fromPart.match(/bot:([^)\r\n]+)/i)
  const runMatch = fromPart.match(/run:(run_[a-z0-9_-]+)/i)
  const swMatch = fromPart.match(/(structworker_[a-f0-9-]+)/i)
  const dispMatch = fromPart.match(/(dispatch:[a-z0-9_-]+)/i)
  const hasHandle = Boolean(sidMatch || botMatch || runMatch || swMatch || dispMatch)
  const remoteBotMatch = !hasHandle ? fromPart.match(/^(.+?)\s+on\s+(\S+)$/) : null
  let fromBotName = botMatch ? botMatch[1].trim() : undefined
  let fromRemoteMachine: string | undefined
  if (!hasHandle && remoteBotMatch && BARE_BOT_NAME_PATTERN.test(remoteBotMatch[1])) {
    fromBotName = remoteBotMatch[1]
    fromRemoteMachine = remoteBotMatch[2]
  } else if (!hasHandle && BARE_BOT_NAME_PATTERN.test(fromPart)) {
    fromBotName = fromPart
  }
  return {
    mailType,
    fromSessionId: sidMatch ? sidMatch[1].toLowerCase() : undefined,
    ...(fromBotName ? { fromBotName } : {}),
    ...(fromRemoteMachine ? { fromRemoteMachine } : {}),
    fromRunId: runMatch ? runMatch[1].toLowerCase() : undefined,
    fromStructWorkerHandle: swMatch ? swMatch[1].toLowerCase() : undefined,
    fromDispatchHandle: dispMatch ? dispMatch[1].toLowerCase() : undefined,
    fromHandleRaw: fromPart
  }
}

export function isOrcaWorkerPreamble(prompt: string): boolean {
  return /^You are working inside Orca, a multi-agent IDE\.\s*Your task ID is:\s*task_/i.test((prompt || '').trimStart())
}

export function parseDelegatedLaunchPrompt(prompt: string): ParsedDelegatedLaunchPrompt | null {
  const text = (prompt || '').trim()
  if (!text) return null
  for (const line of text.split(/\r?\n/)) {
    if (/orchestration\s+send\b/i.test(line)) {
      const hasReportType = /--type(?:=|\s+)["']?(?:status|worker_done|answer|merge_ready)\b/i.test(line)
      const toMatch = line.match(/--to(?:=|\s+)["']?((?:chat:)?orca_session_id:[a-f0-9-]{8,}|bot:[^\s"'`]+|structworker_[a-f0-9-]{8,}|dispatch:[a-z0-9_-]+|run:run_[a-z0-9_-]+)["']?/i)
      if (hasReportType && toMatch) return { targetHandle: toMatch[1].trim() }
    }
    if (/orchestration\s+reply\b/i.test(line)) {
      const idMatch = line.match(/--id(?:=|\s+)["']?(msg_[a-z0-9_]+)["']?/i)
      if (idMatch) return { replyMessageId: idMatch[1].trim() }
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// Hierarchy enrichment
// ---------------------------------------------------------------------------

export interface RawAgentRow {
  orcaSessionId?: string
  kind?: string
  agent?: string
  state?: string
  worktreeId?: string
  workspace?: string
  repo?: string
  paneKey?: string
  title?: string | null
  lastAssistantMessage?: string | null
  updatedAt?: number | null
}

export interface RawPsChild {
  state?: string
  membership?: string
}

export interface RawPsAgent {
  orcaSessionId?: string
  paneKey?: string
  parentPaneKey?: string | null
  state?: string
  prompt?: string | null
  stateStartedAt?: number | null
  children?: RawPsChild[]
  activity?: { title?: string | null } | null
}

export interface RawPsWorktree {
  worktreeId?: string | null
  isActive?: boolean | null
  repo?: string | null
  bot?: string | null
  displayName?: string | null
  agents?: RawPsAgent[]
}

export interface RawInboxMessage {
  id?: string
  type?: string
  from_handle?: string | null
  to_handle?: string | null
  thread_id?: string | null
  sender_pane_key?: string | null
  read?: number | boolean | null
  created_at?: string | null
}

export interface RawWorkerRow {
  dispatchId?: string | null
  taskId?: string | null
  runId?: string | null
  workerState?: string | null
  state?: string | null
  agentTerminalHandle?: string | null
  terminal?: string | null
  resource?: {
    terminalHandle?: string | null
    endpointIncarnation?: string | null
    originDispatchId?: string | null
    ownerDispatchId?: string | null
    priorOwnerDispatchIds?: string[] | null
  } | null
}

export interface RawRunRow {
  id?: string | null
  coordinator_handle?: string | null
}

function parseIsoMs(iso: string | null | undefined): number {
  if (!iso) return 0
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? ms : 0
}

function isChildActive(child: RawPsChild): boolean {
  const st = (child.state || '').toLowerCase()
  const mem = (child.membership || '').toLowerCase()
  if (mem === 'completed' || mem === 'exited' || mem === 'stopped') return false
  return ['working', 'running', 'queued', 'starting', 'blocked', 'waiting', 'pending', 'active'].includes(st)
}

const DELEGATION_REQUEST_TYPES = new Set(['question', 'handoff', 'directive', 'dispatch'])
const AGENT_REPLY_TYPES = new Set(['status', 'worker_done', 'answer', 'merge_ready'])

function isDynamicOrchestrationHandle(handle: string): boolean {
  const lower = handle.trim().toLowerCase()
  return lower.startsWith('structworker_') || lower.startsWith('dispatch:') || lower.startsWith('run:')
}

function normalizeDispatchHandle(id: string | null | undefined): string {
  const clean = (id || '').trim().toLowerCase()
  if (!clean) return ''
  return clean.startsWith('dispatch:') ? clean : `dispatch:${clean}`
}

function extractIncarnationSessionId(incarnation: string | null | undefined): string {
  const m = (incarnation || '').trim().match(/^structured:([a-f0-9-]+)$/i)
  return m ? m[1].toLowerCase() : ''
}

export function applyWorktreeHierarchy(
  sessions: LiveSession[],
  worktrees: readonly RawPsWorktree[],
  inboxMessages: readonly RawInboxMessage[] = [],
  nowMs = Date.now(),
  workers: readonly RawWorkerRow[] = [],
  runs: readonly RawRunRow[] = [],
  launchDelegationsBySessionId: ReadonlyMap<string, ParsedDelegatedLaunchPrompt> = new Map()
): LiveSession[] {
  const psByPane = new Map<string, RawPsAgent>()
  const psBySessionId = new Map<string, RawPsAgent>()
  const botByPane = new Map<string, string>()
  const botBySessionId = new Map<string, string>()
  const activeWorktreeIds = new Set<string>()
  const worktreeIdByPane = new Map<string, string>()
  const worktreeIdBySession = new Map<string, string>()

  for (const w of worktrees) {
    const worktreeId = (w.worktreeId || '').trim()
    if (worktreeId && w.isActive === true) activeWorktreeIds.add(worktreeId)
    const worktreeBot = (w.bot || '').trim() || (w.repo === 'Bots' ? (w.displayName || '').trim() : '')
    for (const a of w.agents ?? []) {
      if (a.paneKey) {
        psByPane.set(a.paneKey, a)
        if (worktreeBot) botByPane.set(a.paneKey, worktreeBot)
        if (worktreeId) worktreeIdByPane.set(a.paneKey, worktreeId)
      }
      const aid = bareSessionId(a.orcaSessionId)
      if (aid) {
        psBySessionId.set(aid, a)
        if (worktreeBot) botBySessionId.set(aid, worktreeBot)
        if (worktreeId) worktreeIdBySession.set(aid, worktreeId)
      }
    }
  }

  const livePaneKeys = new Set<string>()
  const sessionById = new Map<string, LiveSession>()
  const sessionByPane = new Map<string, LiveSession>()
  const sessionsByBotName = new Map<string, LiveSession[]>()
  const resolvedBotById = new Map<string, string>()

  for (const s of sessions) {
    const sid = bareSessionId(s.id)
    const ps = (s.paneKey ? psByPane.get(s.paneKey) : undefined) ?? psBySessionId.get(sid)
    const paneKey = s.paneKey || ps?.paneKey || ''
    const botName =
      (paneKey ? botByPane.get(paneKey) : undefined) ??
      botBySessionId.get(sid) ??
      (s.repo === 'Bots' ? s.workspace : undefined) ??
      s.botName
    if (paneKey) {
      livePaneKeys.add(paneKey)
      sessionByPane.set(paneKey, s)
    }
    sessionById.set(sid, s)
    if (botName) {
      resolvedBotById.set(sid, botName)
      const key = botName.toLowerCase()
      const list = sessionsByBotName.get(key) ?? []
      list.push(s)
      sessionsByBotName.set(key, list)
    }
  }

  const sessionFromPaneKey = (paneKey: string | null | undefined): LiveSession | undefined => {
    if (!paneKey) return undefined
    const exact = sessionByPane.get(paneKey)
    if (exact) return exact
    const extractedId = extractSessionIdFromPaneKey(paneKey)
    return extractedId ? sessionById.get(extractedId) : undefined
  }

  const isBotChatSession = (s: LiveSession | undefined): boolean => {
    if (!s) return false
    const resolved = resolvedBotById.get(bareSessionId(s.id))
    return Boolean(s.isBotChat || (resolved && s.workspace === resolved))
  }

  const resolveBotHome = (botName: string): LiveSession | undefined => {
    const list = sessionsByBotName.get(botName.trim().toLowerCase())
    if (!list || list.length === 0) return undefined
    if (list.length === 1) return list[0]
    return (
      list.find((s) => s.botChatHome) ??
      list.find((s) => s.title.trim().toLowerCase() === botName.trim().toLowerCase()) ??
      list.find((s) => /Home Chat/i.test(s.title)) ??
      list[0]
    )
  }

  const parsedPromptById = new Map<string, ParsedInterAgentPrompt | null>()
  for (const s of sessions) {
    const sid = bareSessionId(s.id)
    const ps = (s.paneKey ? psByPane.get(s.paneKey) : undefined) ?? psBySessionId.get(sid)
    const prompt = (ps?.prompt ?? s.prompt ?? '').trim()
    parsedPromptById.set(sid, prompt ? parseInterAgentPrompt(prompt) : null)
  }

  const msgById = new Map<string, RawInboxMessage>()
  for (const m of inboxMessages) if (m.id) msgById.set(m.id, m)

  const resolveBaseHandle = (handle: string | null | undefined): LiveSession | undefined => {
    if (!handle) return undefined
    const clean = handle.trim()
    const sidMatch = clean.match(/^(?:chat:)?orca_session_id:([a-f0-9-]+)$/i)
    if (sidMatch) return sessionById.get(sidMatch[1].toLowerCase())
    const botMatch = clean.match(/^bot:(.+)$/i)
    if (botMatch) return resolveBotHome(botMatch[1])
    return undefined
  }

  const handleToSession = new Map<string, LiveSession>()
  const supervisedWorkerIds = new Set<string>()
  const workerRunIdsBySession = new Map<string, Set<string>>()

  const registerHandle = (handle: string | null | undefined, target: LiveSession | undefined): boolean => {
    if (!handle || !target) return false
    const key = handle.trim().toLowerCase()
    if (!key || !isDynamicOrchestrationHandle(key)) return false
    if (handleToSession.has(key)) return false
    handleToSession.set(key, target)
    return true
  }

  const registerWorkerSession = (w: RawWorkerRow, target: LiveSession): boolean => {
    let added = false
    const sid = bareSessionId(target.id)
    supervisedWorkerIds.add(sid)
    if (w.runId) {
      const runKey = w.runId.trim().toLowerCase()
      if (runKey) {
        let set = workerRunIdsBySession.get(sid)
        if (!set) {
          set = new Set<string>()
          workerRunIdsBySession.set(sid, set)
        }
        set.add(runKey)
      }
    }
    for (const th of [w.agentTerminalHandle, w.resource?.terminalHandle, w.terminal]) {
      if (registerHandle(th, target)) added = true
    }
    const dispatchIds = [w.dispatchId, w.resource?.originDispatchId, w.resource?.ownerDispatchId, ...(w.resource?.priorOwnerDispatchIds ?? [])]
    for (const did of dispatchIds) {
      const dh = normalizeDispatchHandle(did)
      if (dh && registerHandle(dh, target)) added = true
    }
    return added
  }

  const resolveHandle = (handle: string | null | undefined): LiveSession | undefined => {
    const base = resolveBaseHandle(handle)
    if (base) return base
    if (!handle) return undefined
    return handleToSession.get(handle.trim().toLowerCase())
  }

  for (const w of workers) {
    const incSid = extractIncarnationSessionId(w.resource?.endpointIncarnation)
    const target = incSid ? sessionById.get(incSid) : undefined
    if (target) registerWorkerSession(w, target)
  }
  for (const m of inboxMessages) {
    const sender = sessionFromPaneKey(m.sender_pane_key)
    if (sender && m.from_handle) registerHandle(m.from_handle, sender)
  }

  for (let pass = 0; pass < 3; pass += 1) {
    let changed = false
    for (const w of workers) {
      const known =
        resolveHandle(w.agentTerminalHandle) ??
        resolveHandle(w.resource?.terminalHandle) ??
        resolveHandle(w.terminal) ??
        resolveHandle(normalizeDispatchHandle(w.dispatchId))
      if (known && registerWorkerSession(w, known)) changed = true
    }
    for (const r of runs) {
      const runId = (r.id || '').trim().toLowerCase()
      if (!runId || !r.coordinator_handle) continue
      const coord = resolveHandle(r.coordinator_handle)
      const runHandle = runId.startsWith('run:') ? runId : `run:${runId}`
      if (coord && registerHandle(runHandle, coord)) changed = true
    }
    for (const m of inboxMessages) {
      if (!m.thread_id) continue
      const orig = msgById.get(m.thread_id)
      if (!orig) continue
      const responder = resolveHandle(m.from_handle) ?? sessionFromPaneKey(m.sender_pane_key)
      if (responder && orig.to_handle && registerHandle(orig.to_handle, responder)) changed = true
      const origTarget = resolveHandle(orig.to_handle)
      if (origTarget && m.from_handle && registerHandle(m.from_handle, origTarget)) changed = true
    }
    for (const s of sessions) {
      const parsed = parsedPromptById.get(bareSessionId(s.id))
      if (!parsed || parsed.mailType !== 'worker_done') continue
      const senderHandle = parsed.fromStructWorkerHandle || parsed.fromDispatchHandle
      if (!senderHandle) continue
      for (const m of inboxMessages) {
        if ((m.type || '').toLowerCase() !== 'worker_done') continue
        if ((m.from_handle || '').trim().toLowerCase() !== senderHandle) continue
        const toHandle = (m.to_handle || '').trim().toLowerCase()
        if (toHandle.startsWith('run:') && registerHandle(toHandle, s)) changed = true
      }
    }
    if (!changed) break
  }

  const labelForSession = (target: LiveSession | undefined): string | undefined => {
    if (!target) return undefined
    return resolvedBotById.get(bareSessionId(target.id)) || target.title || target.workspace || undefined
  }

  const isParentPaneDescendant = (childId: string, ancestorId: string): boolean => {
    const child = sessionById.get(childId)
    const anc = sessionById.get(ancestorId)
    if (!child || !anc) return false
    const ancPane = anc.paneKey || psBySessionId.get(ancestorId)?.paneKey || ''
    const visited = new Set<string>()
    let cur: string | null = (child.paneKey ? psByPane.get(child.paneKey) : psBySessionId.get(childId))?.parentPaneKey || null
    while (cur && !visited.has(cur)) {
      if ((ancPane && cur === ancPane) || extractSessionIdFromPaneKey(cur) === ancestorId) return true
      visited.add(cur)
      const nextPs = psByPane.get(cur) ?? (extractSessionIdFromPaneKey(cur) ? psBySessionId.get(extractSessionIdFromPaneKey(cur)) : undefined)
      cur = nextPs?.parentPaneKey || null
    }
    return false
  }

  const runWorkersByCoord = new Map<string, Set<string>>()
  const liveRunParentBySession = new Map<string, LiveSession>()
  for (const [workerSid, runIds] of workerRunIdsBySession.entries()) {
    for (const runId of runIds) {
      const runHandle = runId.startsWith('run:') ? runId : `run:${runId}`
      const coord = resolveHandle(runHandle)
      if (!coord) continue
      const coordId = bareSessionId(coord.id)
      if (coordId === workerSid) continue
      let set = runWorkersByCoord.get(coordId)
      if (!set) {
        set = new Set<string>()
        runWorkersByCoord.set(coordId, set)
      }
      set.add(workerSid)
      if (!liveRunParentBySession.has(workerSid)) liveRunParentBySession.set(workerSid, coord)
    }
  }

  const directChildrenById = new Map<string, number>()
  for (const s of sessions) {
    const sid = bareSessionId(s.id)
    const ps = (s.paneKey ? psByPane.get(s.paneKey) : undefined) ?? psBySessionId.get(sid)
    const count = (ps?.children ?? []).filter(isChildActive).length
    if (count > 0) directChildrenById.set(sid, count)
  }

  const sortedInbox = [...inboxMessages].sort((a, b) => parseIsoMs(a.created_at) - parseIsoMs(b.created_at))
  const delegatedTargetsByCoord = new Map<string, Set<string>>()
  const lastOutReplyById = new Map<string, { ts: number; to: LiveSession }>()
  const lastInDelegById = new Map<string, { ts: number; from: LiveSession }>()
  const repliedThreadIds = new Set<string>()
  for (const m of sortedInbox) {
    if (m.thread_id && AGENT_REPLY_TYPES.has((m.type || '').toLowerCase())) repliedThreadIds.add(m.thread_id)
  }

  const isKnownSubordinate = (workerId: string, coordId: string): boolean => {
    if (isParentPaneDescendant(workerId, coordId)) return true
    if (runWorkersByCoord.get(coordId)?.has(workerId)) return true
    if (delegatedTargetsByCoord.get(coordId)?.has(workerId)) return true
    if (resolvedBotById.has(coordId) && !resolvedBotById.has(workerId)) return true
    return false
  }

  const unreadDelegationsBySender = new Map<string, number>()
  for (const m of sortedInbox) {
    const msgType = (m.type || '').toLowerCase()
    const ts = parseIsoMs(m.created_at)
    if (ts <= 0) continue
    const fromSess = resolveHandle(m.from_handle) ?? sessionFromPaneKey(m.sender_pane_key)
    const toSess = resolveHandle(m.to_handle)
    if (!fromSess || !toSess || bareSessionId(fromSess.id) === bareSessionId(toSess.id)) continue
    const fid = bareSessionId(fromSess.id)
    const tid = bareSessionId(toSess.id)
    if (DELEGATION_REQUEST_TYPES.has(msgType)) {
      if (msgType === 'question' && isKnownSubordinate(fid, tid)) continue
      let set = delegatedTargetsByCoord.get(fid)
      if (!set) {
        set = new Set<string>()
        delegatedTargetsByCoord.set(fid, set)
      }
      set.add(tid)
      const prev = lastInDelegById.get(tid)
      if (!prev || ts >= prev.ts) lastInDelegById.set(tid, { ts, from: fromSess })
      const isUnread = m.read === 0 || m.read === false
      const isReplied = Boolean(m.id && repliedThreadIds.has(m.id))
      if (isUnread && !isReplied && nowMs - ts <= UNREAD_DELEGATION_WINDOW_MS) {
        unreadDelegationsBySender.set(fid, (unreadDelegationsBySender.get(fid) ?? 0) + 1)
      }
    } else if (AGENT_REPLY_TYPES.has(msgType)) {
      if (msgType === 'worker_done') {
        let set = delegatedTargetsByCoord.get(tid)
        if (!set) {
          set = new Set<string>()
          delegatedTargetsByCoord.set(tid, set)
        }
        set.add(fid)
        const prev = lastOutReplyById.get(fid)
        if (!prev || ts >= prev.ts) lastOutReplyById.set(fid, { ts, to: toSess })
        continue
      }
      if (isKnownSubordinate(tid, fid)) continue
      const toIsDispatch = (m.to_handle || '').trim().toLowerCase().startsWith('dispatch:')
      if (toIsDispatch && (msgType === 'answer' || (supervisedWorkerIds.has(tid) && !supervisedWorkerIds.has(fid)))) continue
      const prev = lastOutReplyById.get(fid)
      if (!prev || ts >= prev.ts) lastOutReplyById.set(fid, { ts, to: toSess })
    }
  }

  const resolvePromptSender = (parsed: ParsedInterAgentPrompt | null): LiveSession | undefined => {
    if (!parsed) return undefined
    if (parsed.fromSessionId) {
      const byId = sessionById.get(parsed.fromSessionId)
      if (byId) return byId
    }
    if (parsed.fromBotName && !parsed.fromRemoteMachine) {
      const byBot = resolveBotHome(parsed.fromBotName)
      if (byBot) return byBot
    }
    if (parsed.fromStructWorkerHandle) {
      const bySw = resolveHandle(parsed.fromStructWorkerHandle)
      if (bySw) return bySw
    }
    if (parsed.fromDispatchHandle) {
      const byDisp = resolveHandle(parsed.fromDispatchHandle)
      if (byDisp) return byDisp
    }
    if (parsed.fromRunId) {
      const byRun = resolveHandle(`run:${parsed.fromRunId}`)
      if (byRun) return byRun
    }
    return undefined
  }

  const launchTargetById = new Map<string, LiveSession>()
  for (const s of sessions) {
    const sid = bareSessionId(s.id)
    if (resolvedBotById.has(sid)) continue
    const ps = (s.paneKey ? psByPane.get(s.paneKey) : undefined) ?? psBySessionId.get(sid)
    const prompt = (ps?.prompt ?? s.prompt ?? '').trim()
    const detected = launchDelegationsBySessionId.get(sid) ?? (prompt ? parseDelegatedLaunchPrompt(prompt) : null)
    if (!detected) continue
    let target: LiveSession | undefined
    if (detected.targetHandle) target = resolveHandle(detected.targetHandle)
    else if (detected.replyMessageId) {
      const orig = msgById.get(detected.replyMessageId)
      if (orig) target = resolveHandle(orig.from_handle) ?? sessionFromPaneKey(orig.sender_pane_key)
    }
    if (target && bareSessionId(target.id) !== sid) launchTargetById.set(sid, target)
  }

  const parentIdsByChild = new Map<string, Set<string>>()
  const addParentEdge = (childId: string, parentId: string): void => {
    if (!childId || !parentId || childId === parentId) return
    let set = parentIdsByChild.get(childId)
    if (!set) {
      set = new Set<string>()
      parentIdsByChild.set(childId, set)
    }
    set.add(parentId)
  }
  for (const [coordId, workerSet] of runWorkersByCoord.entries()) for (const workerSid of workerSet) addParentEdge(workerSid, coordId)
  for (const s of sessions) {
    const sid = bareSessionId(s.id)
    const ps = (s.paneKey ? psByPane.get(s.paneKey) : undefined) ?? psBySessionId.get(sid)
    const parentPane = ps?.parentPaneKey || null
    if (parentPane) {
      const parentSess = sessionFromPaneKey(parentPane)
      if (parentSess) addParentEdge(sid, bareSessionId(parentSess.id))
    }
    const parsed = parsedPromptById.get(sid)
    const stateStartedAt = typeof ps?.stateStartedAt === 'number' && Number.isFinite(ps.stateStartedAt) ? ps.stateStartedAt : s.stateStartedAt
    if (parsed && DELEGATION_REQUEST_TYPES.has(parsed.mailType)) {
      const requester = resolvePromptSender(parsed)
      if (requester) {
        const rid = bareSessionId(requester.id)
        if (!(parsed.mailType === 'question' && isKnownSubordinate(rid, sid))) addParentEdge(sid, rid)
      }
    } else if (!resolvedBotById.has(sid)) {
      const inDeleg = lastInDelegById.get(sid)
      const outReply = lastOutReplyById.get(sid)
      const hasUnrepliedUpstream = Boolean(inDeleg && (!outReply || inDeleg.ts > outReply.ts))
      if (hasUnrepliedUpstream && inDeleg && (Boolean(parsed) || supervisedWorkerIds.has(sid) || !stateStartedAt || stateStartedAt <= inDeleg.ts + 15_000)) {
        addParentEdge(sid, bareSessionId(inDeleg.from.id))
      }
    }
    const launchTarget = launchTargetById.get(sid)
    if (launchTarget) {
      const targetId = bareSessionId(launchTarget.id)
      const targetPs = (launchTarget.paneKey ? psByPane.get(launchTarget.paneKey) : undefined) ?? psBySessionId.get(targetId)
      const targetStartedAt = typeof targetPs?.stateStartedAt === 'number' && Number.isFinite(targetPs.stateStartedAt) ? targetPs.stateStartedAt : launchTarget.stateStartedAt
      const targetParsed = parsedPromptById.get(targetId)
      const targetMovedOn = Boolean(!targetParsed && targetStartedAt && stateStartedAt && targetStartedAt > stateStartedAt + 10_000)
      if (!targetMovedOn) addParentEdge(sid, targetId)
    }
  }

  const activeDescendantsById = new Map<string, Set<string>>()
  for (const s of sessions) {
    const sid = bareSessionId(s.id)
    const ownDirect = directChildrenById.get(sid) ?? 0
    if (!(s.rawState === 'working' || s.rawState === 'blocked' || s.rawState === 'waiting' || ownDirect > 0)) continue
    const visited = new Set<string>([sid])
    const queue: string[] = [...(parentIdsByChild.get(sid) ?? [])]
    while (queue.length > 0) {
      const ancId = queue.shift()!
      if (visited.has(ancId)) continue
      visited.add(ancId)
      let desc = activeDescendantsById.get(ancId)
      if (!desc) {
        desc = new Set<string>()
        activeDescendantsById.set(ancId, desc)
      }
      desc.add(sid)
      for (const nextParent of parentIdsByChild.get(ancId) ?? []) if (!visited.has(nextParent)) queue.push(nextParent)
    }
  }

  return sessions.map((s) => {
    const sid = bareSessionId(s.id)
    const ps = (s.paneKey ? psByPane.get(s.paneKey) : undefined) ?? psBySessionId.get(sid)
    const paneKey = s.paneKey || ps?.paneKey || ''
    const directChildren = directChildrenById.get(sid) ?? 0
    const delegatedDescendants = activeDescendantsById.get(sid)?.size ?? 0
    const unreadPending = unreadDelegationsBySender.get(sid) ?? 0
    const parentPane = ps?.parentPaneKey || null
    const parentSess = parentPane ? sessionFromPaneKey(parentPane) : undefined
    const runParentSess = liveRunParentBySession.get(sid)
    const hasLiveParent = Boolean((parentPane && (livePaneKeys.has(parentPane) || psByPane.has(parentPane) || parentSess)) || runParentSess)
    const isSupervisedWorker = supervisedWorkerIds.has(sid)
    const botName = resolvedBotById.get(sid)
    const activityTitle = (ps?.activity?.title || ps?.prompt || '').trim() || undefined
    const prompt = (ps?.prompt ?? s.prompt ?? '').trim() || undefined
    const stateStartedAt = typeof ps?.stateStartedAt === 'number' && Number.isFinite(ps.stateStartedAt) ? ps.stateStartedAt : s.stateStartedAt
    const parsed = parsedPromptById.get(sid) ?? null
    const outReply = lastOutReplyById.get(sid)
    const inDeleg = lastInDelegById.get(sid)
    const launchTarget = launchTargetById.get(sid)
    const sessionWorktreeId = (s.worktreeId || '').trim() || worktreeIdByPane.get(paneKey) || worktreeIdBySession.get(sid) || ''
    const workspaceActive = Boolean(sessionWorktreeId && activeWorktreeIds.has(sessionWorktreeId))
    const promptSender = parsed ? resolvePromptSender(parsed) : undefined
    const promptRequester = parsed && DELEGATION_REQUEST_TYPES.has(parsed.mailType) ? promptSender : undefined
    const promptFromBotName =
      parsed?.fromBotName ??
      (isBotChatSession(promptSender)
        ? resolvedBotById.get(bareSessionId(promptSender!.id)) || promptSender!.title || promptSender!.workspace
        : undefined)
    const validPromptRequester =
      promptRequester && !(parsed?.mailType === 'question' && isKnownSubordinate(bareSessionId(promptRequester.id), sid)) ? promptRequester : undefined
    const delegatedReviewerName =
      labelForSession(validPromptRequester) ??
      (parsed?.fromBotName && parsed.fromRemoteMachine && DELEGATION_REQUEST_TYPES.has(parsed.mailType) ? parsed.fromBotName : undefined) ??
      labelForSession(launchTarget) ??
      (hasLiveParent ? labelForSession(parentSess ?? runParentSess) : undefined) ??
      (!botName && (parsed || isSupervisedWorker || Boolean(outReply)) && (inDeleg || outReply) ? labelForSession(inDeleg?.from ?? outReply?.to) : undefined)
    const outReplyToIsBot = outReply ? resolvedBotById.has(bareSessionId(outReply.to.id)) : false
    const workerPreamble = prompt ? isOrcaWorkerPreamble(prompt) : false

    return {
      ...s,
      paneKey,
      activeChildCount: directChildren + delegatedDescendants + unreadPending,
      hasLiveParent,
      ...(isSupervisedWorker ? { isSupervisedWorker: true } : {}),
      ...(launchTarget ? { isAgentLaunchedDelegation: true, delegatedLaunchTargetSessionId: launchTarget.id } : {}),
      ...(botName ? { botName } : {}),
      ...(workspaceActive ? { activeWorkspace: true } : {}),
      ...(activityTitle ? { activityTitle } : {}),
      ...(prompt ? { prompt } : {}),
      ...(stateStartedAt ? { stateStartedAt } : {}),
      ...(parsed?.mailType ? { promptMailType: parsed.mailType } : {}),
      ...(parsed?.fromSessionId ? { promptMailFromSessionId: parsed.fromSessionId } : {}),
      ...(promptFromBotName ? { promptMailFromBotName: promptFromBotName } : {}),
      ...(parsed?.fromRemoteMachine ? { promptMailFromRemoteHost: parsed.fromRemoteMachine } : {}),
      ...(parsed?.fromRunId ? { promptMailFromRunId: parsed.fromRunId } : {}),
      ...(workerPreamble ? { isDispatchedWorkerPrompt: true } : {}),
      ...(outReply ? { lastOutgoingAgentReplyAt: outReply.ts, lastOutgoingAgentReplyToIsBot: outReplyToIsBot } : {}),
      ...(inDeleg ? { lastIncomingDelegationAt: inDeleg.ts } : {}),
      ...(delegatedReviewerName ? { delegatedReviewerName } : {})
    }
  })
}

// ---------------------------------------------------------------------------
// Reading one host
// ---------------------------------------------------------------------------

export interface HostSessionRead {
  host: BoardHost
  ok: boolean
  sessions: LiveSession[]
  warnings: string[]
  error?: string
}

export interface SessionReadOptions {
  includeBots?: boolean
  now?: number
}

const envArgs = (host: BoardHost): string[] => (host.kind === 'remote' ? ['--environment', host.key] : [])
const rowsOf = (result: unknown, key: string): Record<string, any>[] => {
  if (!result || typeof result !== 'object' || !(key in result)) return []
  const rows = (result as Record<string, unknown>)[key]
  return Array.isArray(rows) ? (rows as Record<string, any>[]) : []
}

export async function collectHostSessions(esegui: Esegui, host: BoardHost, options: SessionReadOptions = {}): Promise<HostSessionRead> {
  const env = envArgs(host)
  const includeBots = options.includeBots !== false
  const warnings: string[] = []
  const nowMs = options.now ?? Date.now()
  let listRes: any
  try {
    listRes = await esegui(['agent', 'list', ...env])
  } catch (error) {
    return { host, ok: false, sessions: [], warnings, error: error instanceof Error ? error.message : String(error) }
  }
  const [psRes, inboxRes, workersRes, runsRes, botsRes] = await Promise.all([
    esegui(['worktree', 'ps', '--limit', '200', ...env]).catch((error) => {
      warnings.push(`worktree ps failed: ${error instanceof Error ? error.message : String(error)}`)
      return null
    }),
    esegui(['orchestration', 'inbox', '--limit', '100', '--full', ...env]).catch(() => null),
    esegui(['orchestration', 'worker-list', '--limit', '100', '--full', ...env]).catch(() => null),
    esegui(['orchestration', 'run-list', '--limit', '50', '--full', ...env]).catch(() => null),
    includeBots ? esegui(['bot', 'list', ...env]).catch(() => null) : Promise.resolve(null)
  ])

  const sessions: LiveSession[] = []
  for (const row of rowsOf(listRes, 'agents')) {
    if (!row.orcaSessionId) continue
    const updatedAt = typeof row.updatedAt === 'number' && Number.isFinite(row.updatedAt) ? row.updatedAt : 0
    sessions.push({
      id: String(row.orcaSessionId),
      kind: row.kind === 'terminal' ? 'terminal' : 'chat',
      agent: row.agent || 'agent',
      rawState: normalizeState(row.state),
      worktreeId: row.worktreeId || '',
      workspace: row.workspace || 'Ungrouped workspace',
      repo: row.repo || '',
      paneKey: row.paneKey || '',
      title: (row.title || '').trim() || row.workspace || 'Untitled chat',
      lastAssistantMessage: (row.lastAssistantMessage || '').trim(),
      updatedAt,
      activeChildCount: 0,
      hasLiveParent: false
    })
  }

  const knownAgentIds = new Set(sessions.map((s) => bareSessionId(s.id)))
  const uncovered = new Map<string, LiveSession>()
  if (includeBots && botsRes) {
    const bots = rowsOf(botsRes, 'bots').filter((bot) => {
      if (!bot.name) return false
      const serverOn = typeof bot.server?.on === 'string' ? bot.server.on.trim() : ''
      if (serverOn && serverOn !== (host.kind === 'remote' ? host.key : '')) return false
      return true
    })
    let probes = 0
    for (const bot of bots) {
      let chatsRes: any
      try {
        chatsRes = await esegui(['bot', 'chats', '--bot', String(bot.name), '--all', ...env])
      } catch {
        continue
      }
      for (const chat of rowsOf(chatsRes, 'chats')) {
        const id = bareSessionId(chat.id)
        if (!isBotChatSessionId(id)) continue
        let rawState: RawAgentState = 'done'
        if (!chat.closed && !knownAgentIds.has(id) && probes < MAX_CHAT_STATE_PROBES_PER_POLL) {
          probes += 1
          try {
            const read = await esegui(['agent', 'read', '--id', formatSessionRef(id), '--limit', '1', ...env])
            rawState = chatStateFromRead(read) ?? 'done'
          } catch {
            rawState = 'done'
          }
        }
        const mapped = mapBotChatSession({ bot: { name: String(bot.name), agent: bot.agent }, chat, rawState })
        if (mapped) uncovered.set(id, mapped)
      }
    }
  }
  for (const s of sessions) {
    const chat = uncovered.get(bareSessionId(s.id))
    if (!chat) continue
    uncovered.delete(bareSessionId(s.id))
    s.isBotChat = true
    if (chat.botChatHome) s.botChatHome = true
    if (!s.botName && chat.botName) s.botName = chat.botName
    if (!s.lastAssistantMessage && chat.lastAssistantMessage) s.lastAssistantMessage = chat.lastAssistantMessage
    if (chat.title && (!s.title || s.title === s.workspace || s.title === chat.botName)) s.title = chat.title
    if (chat.updatedAt && chat.updatedAt > s.updatedAt) s.updatedAt = chat.updatedAt
    if (!s.prompt && chat.prompt) s.prompt = chat.prompt
  }
  sessions.push(...uncovered.values())

  const worktrees = rowsOf(psRes, 'worktrees') as RawPsWorktree[]
  const inboxMessages = rowsOf(inboxRes, 'messages') as RawInboxMessage[]
  const workers = rowsOf(workersRes, 'workers') as RawWorkerRow[]
  const runs = rowsOf(runsRes, 'runs') as RawRunRow[]
  const enriched = applyWorktreeHierarchy(sessions, worktrees, inboxMessages, nowMs, workers, runs)
  const scoped = enriched.map((s) => ({ ...s, id: scopeSessionId(host.key, bareSessionId(s.id)), sessionId: bareSessionId(s.id), env: host.key }))
  return { host, ok: true, sessions: scoped, warnings }
}

// ---------------------------------------------------------------------------
// Explicit user actions
// ---------------------------------------------------------------------------

export async function sendSessionReply(esegui: Esegui, session: Pick<LiveSession, 'sessionId' | 'id' | 'kind' | 'env' | 'botName' | 'botChatClosed'>, text: string): Promise<{ ok: boolean; message: string }> {
  const body = (text || '').trim()
  if (!body) return { ok: false, message: 'Reply text is empty.' }
  if (session.kind !== 'chat') return { ok: false, message: 'Terminal agents must be answered in the terminal: open the session instead.' }
  const bare = bareSessionId(session.sessionId || session.id.split('::').slice(1).join('::'))
  if (!isBotChatSessionId(bare)) return { ok: false, message: 'Invalid session id.' }
  const env = session.env && session.env !== LOCAL_HOST ? ['--environment', session.env] : []
  if (session.botChatClosed && session.botName) {
    await esegui(['bot', 'chats', 'open', `--chat=${bare}`, `--bot=${session.botName}`, ...env]).catch(() => null)
  }
  try {
    await esegui(['agent', 'send', '--id', formatSessionRef(bare), '--text', body.slice(0, 8000), ...env])
    return { ok: true, message: 'Reply sent; the conversation is back in progress.' }
  } catch (error) {
    return { ok: false, message: `Reply failed: ${error instanceof Error ? error.message : String(error)}` }
  }
}

export async function readLatestReply(esegui: Esegui, session: Pick<LiveSession, 'sessionId' | 'id' | 'env'>): Promise<{ ok: boolean; text: string; error?: string }> {
  const bare = bareSessionId(session.sessionId || session.id.split('::').slice(1).join('::'))
  const env = session.env && session.env !== LOCAL_HOST ? ['--environment', session.env] : []
  try {
    const result = await esegui(['agent', 'read', '--id', formatSessionRef(bare), '--limit', '100', ...env])
    const entries = rowsOf(result, 'entries') as { kind?: string; role?: string; text?: string }[]
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const entry = entries[i]
      if (entry.kind === 'message' && entry.role === 'assistant' && entry.text?.trim()) {
        const full = entry.text.trim()
        if (full.length > 4000) return { ok: true, text: `${full.slice(0, 4000).trimEnd()}\n\n... (reply is longer; open the conversation to read it all)` }
        return { ok: true, text: full }
      }
    }
    return { ok: true, text: 'No assistant reply text was found yet.' }
  } catch (error) {
    return { ok: false, text: '', error: error instanceof Error ? error.message : String(error) }
  }
}

export async function openBotChat(esegui: Esegui, session: Pick<LiveSession, 'sessionId' | 'id' | 'env' | 'botName'>): Promise<{ ok: boolean; message?: string }> {
  const bare = bareSessionId(session.sessionId || session.id.split('::').slice(1).join('::'))
  if (!isBotChatSessionId(bare) || !session.botName) return { ok: false, message: 'Not a Bot chat.' }
  const env = session.env && session.env !== LOCAL_HOST ? ['--environment', session.env] : []
  try {
    await esegui(['bot', 'chats', 'open', `--chat=${bare}`, `--bot=${session.botName}`, '--focus', ...env])
    return { ok: true }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
}
