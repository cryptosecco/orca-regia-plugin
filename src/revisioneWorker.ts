// Il lato worker della revisione e dei Run / 工单: legge le sessioni e i Run (con cache e degradazione),
// persiste gli stati in `review-store-v1` / `review-runs-v1`, esegue la scansione della coda con
// notifiche deduplicate, il Doctor e le azioni esplicite della persona. Il giro principale di Regia
// (src/worker.ts) resta quello di sempre: qui si entra solo quando il pannello lo chiede o quando la
// scansione a tempo è accesa nelle impostazioni.
import type { OrcaWorkerApi } from 'orca/worker'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { argomentiAzzeraMessaggi, eseguibileBuono, type Dipendenze, type MemoriaCli } from './fonti'
import { NOME_SERVER } from './norma'
import { CHIAVI_REVISIONE, impostazioniRevisioneDa, intervalloScansioneMs, type Impostazioni, type ImpostazioniRevisione } from './opzioni'
import {
  LOCAL_HOST,
  buildCards,
  emptyStore,
  markCardDone,
  markCardWorking,
  normalizeStore,
  reconcileSessions,
  reopenCardToReview,
  type LiveSession,
  type PersistedReviewStore,
  type ReviewCard
} from './revisione'
import {
  RUN_HISTORY_MAX_AGE_MS,
  RUN_LOST_GRACE_MS,
  SUPPORTED_SCHEMA_VERSION,
  applyHiddenMessages,
  buildRunDescriptors,
  buildRunRows,
  buildScanItems,
  cleanRunCards,
  confirmRunCard,
  decisioniRun,
  emptyRunBoardSnapshot,
  emptyRunStats,
  emptyRunStore,
  filterHiddenRunMessages,
  filterRunSnapshotForQuery,
  isRunCardId,
  normalizzaMessaggiNascosti,
  normalizeRunStore,
  reconcileRunCards,
  reopenRunCard,
  RUNS_HIDDEN_KEY,
  runRowIsPending,
  runRowIsUrgent,
  runRowIsWorking,
  runRowMatchesScope,
  runRowView,
  summarizeScanItems,
  workerWindowEnded,
  chiaveMessaggioNascosto,
  type DoctorReport,
  type PersistedRunStore,
  type RunAction,
  type RunBoardSnapshot,
  type RunCardDescriptor,
  type RunDetail,
  type RunRowView,
  type RunMessageHidden,
  type RunStats,
  type RunView,
  type ScanItem,
  type ScanResult,
  type ScanSummary
} from './osa'
import { cachePreview, migrateCache } from './osaCache'
import { collectRunsAcrossHosts, createRunCollectionCache, type BoardHost, type Esegui } from './osaRaccolta'
import { buildRunDetail, performRunAction, resolveRunSelection } from './osaDettaglio'
import { collectHostSessions, openBotChat, readLatestReply, sendSessionReply } from './sessioni'
import { dispatchScanNotifications } from './osaNotifiche'
import { hostCapabilities, probeRuntime, runDoctor, type DoctorManifestInfo } from './osaDoctor'
import type {
  DettaglioRevisione,
  DoctorStatusView,
  EsitoAzione,
  EsitoDoctor,
  EsitoRunsAzione,
  EsitoRunsMessaggi,
  EsitoRunsPulizia,
  EsitoScansione,
  FiltroRevisione,
  RevisioneAzione,
  RevisioneHostOption,
  RevisioneQuadro,
  RevisioneSettingsView,
  RevisioneSnapshot,
  ScanStatusView
} from './protocol'

const K_STORE = 'review-store-v1'
const K_RUN_STORE = 'review-runs-v1'
const K_RUN_CACHE = 'review-runs-cache-v1'
const K_SCAN = 'review-scan-v1'
const K_DOCTOR = 'review-doctor-v1'
const K_NOTIFY = 'review-notify-v1'
const K_FILTER = 'revisione.filtro'
const TTL_LETTURA_MS = 10_000

export const FILTRO_TUTTO: FiltroRevisione = { host: '__all__', workspace: '__all__' }

interface StoredScanRecord {
  ok: boolean
  scannedAt: string
  reason?: string
  summary: ScanSummary
  notified: Record<string, string>
  notificationCount: number
  warnings: string[]
  error?: string
}

export interface DipRevisione {
  orca: OrcaWorkerApi
  dip: Dipendenze
  memoria: MemoriaCli
  leggiImpostazioniBase: () => Promise<Impostazioni>
  serverScelto: () => Promise<{ via: string; nome: string } | null>
  serverNoti: () => { via: string; nome: string }[]
  /** Chiamata quando i riepiloghi cambiano (la barra di stato si aggiorna). */
  onCambiato?: () => void
}

export interface RevisioneWorker {
  quadro(input?: { forza?: boolean; storico?: boolean; query?: string; filtro?: FiltroRevisione }): Promise<RevisioneQuadro>
  azione(input: RevisioneAzione): Promise<EsitoAzione>
  dettaglio(id: string): Promise<DettaglioRevisione>
  runsDettaglio(input: { host?: string; runId: string; taskId?: string; dispatchId?: string; messageId?: string; cursor?: string; history?: boolean }): Promise<RunDetail>
  runsAzione(action: RunAction): Promise<EsitoRunsAzione>
  pulisci(): Promise<EsitoRunsPulizia>
  pulisciMessaggi(input: unknown): Promise<EsitoRunsMessaggi>
  scansione(input?: { motivo?: 'manual' | 'scheduled' | 'event' | 'startup'; forza?: boolean }): Promise<EsitoScansione>
  doctor(forza?: boolean): Promise<EsitoDoctor>
  riepilogo(): Promise<{ todo: number; urgent: number; working: number; review: number; runs: number }>
  aggiornaTimer(impostazioni?: ImpostazioniRevisione): Promise<void>
  ferma(): void
}

function messaggioErrore(e: unknown): string {
  return String((e as Error)?.message ?? e).slice(0, 200)
}

function normalizzaFiltro(raw: unknown): FiltroRevisione {
  if (!raw || typeof raw !== 'object') return { ...FILTRO_TUTTO }
  const x = raw as { host?: unknown; workspace?: unknown }
  return {
    host: typeof x.host === 'string' && x.host ? x.host : '__all__',
    workspace: typeof x.workspace === 'string' && x.workspace ? x.workspace : '__all__'
  }
}

/** Conteggi della revisione e dei Run sulla stessa visibilità filtrata (host/workspace). */
export function riepilogoVisibile(
  cards: readonly ReviewCard[],
  rows: readonly RunRowView[],
  filtro: FiltroRevisione = FILTRO_TUTTO
): { todo: number; urgent: number; working: number; review: number; runs: number; otherUrgent: number } {
  const inScope = (host: string, workspace: string): boolean =>
    (filtro.host === '__all__' || host === filtro.host) && (filtro.workspace === '__all__' || workspace === filtro.workspace)
  const scopeCards = cards.filter((card) => inScope(card.host, card.workspace))
  const scopeRows = rows.filter((row) => runRowMatchesScope(row, { host: filtro.host, workspace: filtro.workspace }))
  const review = scopeCards.filter((card) => card.bucket === 'review').length
  const workingCards = scopeCards.filter((card) => card.bucket === 'working').length
  const pendingRows = scopeRows.filter(runRowIsPending)
  const workingRows = scopeRows.filter(runRowIsWorking)
  const urgentRows = scopeRows.filter(runRowIsUrgent)
  const urgentCards = scopeCards.filter((card) => card.bucket === 'review' && card.needsDecision).length
  const allUrgent =
    cards.filter((card) => card.bucket === 'review' && card.needsDecision).length + rows.filter(runRowIsUrgent).length
  const urgent = urgentRows.length + urgentCards
  return {
    todo: review + pendingRows.length,
    urgent,
    working: workingCards + workingRows.length,
    review,
    runs: pendingRows.length,
    otherUrgent: Math.max(0, allUrgent - urgent)
  }
}

/** Verifica che gli argomenti siano di sola lettura o una delle scritture esplicite ammesse. */
export function controllaArgomenti(argomenti: readonly string[]): void {
  const args = argomenti.filter((a) => a !== '--json')
  if (!args.length) throw new Error('empty command')
  for (let i = 0; i < args.length; i += 1) {
    const x = args[i]
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x)) throw new Error('invalid characters in argument')
    if (x === '--environment') {
      const v = args[++i]
      if (!v || !NOME_SERVER.test(v)) throw new Error('invalid paired server name')
    }
  }
  const [a, b] = args
  const letture =
    (a === 'agent' && ['list', 'read', 'installed'].includes(b)) ||
    (a === 'bot' && (b === 'list' || b === 'chats')) ||
    (a === 'worktree' && b === 'ps') ||
    (a === 'project' && b === 'list') ||
    (a === 'terminal' && ['list', 'show'].includes(b)) ||
    (a === 'status' && (args.length === 1 || (args.length === 3 && args[1] === '--environment'))) ||
    (a === 'orchestration' && ['run-list', 'run-show', 'task-list', 'worker-list', 'worker-show', 'worker-read', 'inbox'].includes(b))
  const scritture =
    (a === 'agent' && b === 'send') ||
    (a === 'bot' && b === 'chats' && args[2] === 'open') ||
    (a === 'orchestration' && b === 'reply') ||
    (a === 'orchestration' && b === 'send' && args.includes('--type') && args.includes('question') && args.includes('Conditions may be ready, reassess')) ||
    (a === 'orchestration' && b === 'reset' && args.includes('--messages'))
  if (!letture && !scritture) throw new Error(`command not allowed: ${a} ${b || ''}`)
}

export function creaRevisioneWorker(d: DipRevisione): RevisioneWorker {
  const { orca, dip } = d
  let load = false
  let store: PersistedReviewStore = emptyStore()
  let runStore: PersistedRunStore = emptyRunStore()
  let scanRecord: StoredScanRecord | null = null
  let doctorRecord: DoctorReport | null = null
  let filtro: FiltroRevisione = { ...FILTRO_TUTTO }
  let cachedRuns: RunBoardSnapshot | null = null
  let lastSessions: LiveSession[] = []
  let lastHosts: BoardHost[] = []
  let lastHostErrors = new Map<string, string>()
  let lastRunFullRaw: RunBoardSnapshot = emptyRunBoardSnapshot()
  let lastRunFull: RunBoardSnapshot = emptyRunBoardSnapshot()
  let lastRunPreview: RunBoardSnapshot = emptyRunBoardSnapshot()
  let runHidden: RunMessageHidden[] = []
  let lastRows: RunRowView[] = []
  let lastCards: ReviewCard[] = []
  let lastDescriptors: RunCardDescriptor[] = []
  let lastWarnings: string[] = []
  let lastImpostazioni: ImpostazioniRevisione = impostazioniRevisioneDa({})
  let lastQuadro: RevisioneQuadro | null = null
  let lastLettura = -Infinity
  let inCorso: Promise<RevisioneQuadro> | null = null
  let scanInCorso: Promise<EsitoScansione> | null = null
  let timerScansione: ReturnType<typeof setInterval> | null = null
  let timerImpostazioni = ''
  const raccoltaCache = createRunCollectionCache()
  const salvati = new Map<string, string>()

  const leggi = async <T>(chiave: string, predefinito: T): Promise<T> => {
    try {
      const v = await orca.storage.get(chiave)
      return v === null || v === undefined ? predefinito : (v as T)
    } catch {
      return predefinito
    }
  }

  async function caricaStato(): Promise<void> {
    if (load) return
    load = true
    try {
      store = normalizeStore(await leggi(K_STORE, null))
      runStore = normalizeRunStore(await leggi(K_RUN_STORE, null))
      cachedRuns = migrateCache(await leggi(K_RUN_CACHE, null))
      runHidden = normalizzaMessaggiNascosti(await leggi(RUNS_HIDDEN_KEY, null))
      const scan = await leggi<StoredScanRecord | null>(K_SCAN, null)
      scanRecord = scan && typeof scan === 'object' && scan.summary ? scan : null
      const doctor = await leggi<DoctorReport | null>(K_DOCTOR, null)
      doctorRecord = doctor && typeof doctor === 'object' && 'ok' in doctor ? doctor : null
      filtro = normalizzaFiltro(await leggi(K_FILTER, null))
      for (const [chiave, valore] of [
        [K_STORE, store],
        [K_RUN_STORE, runStore],
        [RUNS_HIDDEN_KEY, runHidden],
        [K_SCAN, scanRecord],
        [K_DOCTOR, doctorRecord],
        [K_FILTER, filtro]
      ] as const) {
        try {
          salvati.set(chiave, JSON.stringify(valore))
        } catch {
          // ignore
        }
      }
    } catch {
      // Restano i valori vuoti: il primo giro riempirà tutto.
    }
  }

  async function salva(chiave: string, valore: unknown): Promise<void> {
    let seriale = ''
    try {
      seriale = JSON.stringify(valore)
    } catch {
      // write anyway
    }
    if (seriale && salvati.get(chiave) === seriale) return
    try {
      await orca.storage.set(chiave, valore as never)
      if (seriale) salvati.set(chiave, seriale)
    } catch (e) {
      orca.log(`revisione storage ${chiave}: ${messaggioErrore(e)}`)
    }
  }

  async function leggiImpostazioni(): Promise<ImpostazioniRevisione> {
    const grezze: Record<string, unknown> = {}
    for (const chiave of CHIAVI_REVISIONE) {
      try {
        grezze[chiave] = await orca.settings.get(chiave)
      } catch {
        // default
      }
    }
    const imp = impostazioniRevisioneDa(grezze)
    lastImpostazioni = imp
    return imp
  }

  function vistaImpostazioni(imp: ImpostazioniRevisione): RevisioneSettingsView {
    return {
      queueScanEvery: imp.scansione,
      notifyOnBlocked: imp.notificaBloccati,
      notifyOnOverdue: imp.notificaScaduti,
      notifyOnFailed: imp.notificaFalliti,
      notifyOnReviewReady: imp.notificaRevisione,
      showCompleted: imp.mostraCompletati,
      showLastReply: imp.mostraUltimaRisposta,
      includeBots: imp.includiBot,
      includeRemoteHosts: imp.includiServer,
      seedExistingDoneOnFirstRun: imp.seminaStorico,
      hiddenWorkspaces: imp.cartelleNascoste
    }
  }

  async function hostsSelezionati(imp: ImpostazioniRevisione): Promise<BoardHost[]> {
    const hosts: BoardHost[] = [{ key: LOCAL_HOST, name: 'This computer', kind: 'local', id: LOCAL_HOST, sshConnected: null }]
    if (!imp.includiServer) return hosts
    const scelto = await d.serverScelto().catch(() => null)
    if (!scelto) return hosts
    const noti = d.serverNoti()
    const scelti = scelto.via === '*' ? noti : [{ via: scelto.via, nome: scelto.nome || scelto.via }]
    const visti = new Set<string>()
    for (const s of scelti) {
      if (!s.via || s.via === '*' || !NOME_SERVER.test(s.via) || visti.has(s.via)) continue
      visti.add(s.via)
      hosts.push({ key: s.via, name: s.nome || s.via, kind: 'remote', id: s.via, sshConnected: null })
    }
    return hosts
  }

  async function eseguibile(): Promise<string> {
    const imp = await d.leggiImpostazioniBase().catch(() => null)
    return eseguibileBuono(dip, imp?.orca ?? '', d.memoria)
  }

  function creaEsegui(exe: string): Esegui {
    return async (argomenti: string[]) => {
      controllaArgomenti(argomenti)
      const args = argomenti.includes('--json') ? [...argomenti] : [...argomenti, '--json']
      const testo = await dip.lancia(exe, args, 20_000)
      let dati: any
      try {
        dati = JSON.parse(testo)
      } catch {
        throw new Error('Orca answered something unreadable')
      }
      if (!dati?.ok) throw new Error(String(dati?.error?.message ?? dati?.error?.code ?? 'Orca command failed'))
      return dati.result
    }
  }

  function vistaScan(): ScanStatusView | null {
    if (!scanRecord) return null
    return {
      ok: scanRecord.ok,
      scannedAt: scanRecord.scannedAt,
      ...(scanRecord.reason ? { reason: scanRecord.reason } : {}),
      summary: scanRecord.summary,
      notificationCount: scanRecord.notificationCount,
      ...(scanRecord.error ? { error: scanRecord.error } : {}),
      warnings: scanRecord.warnings || []
    }
  }

  function vistaDoctor(): DoctorStatusView | null {
    return doctorRecord ? { ...doctorRecord } : null
  }

  function hostsView(cards: readonly ReviewCard[]): RevisioneHostOption[] {
    const hosts = lastHosts.length ? lastHosts : [{ key: LOCAL_HOST, name: 'This computer', kind: 'local' as const, id: LOCAL_HOST, sshConnected: null }]
    return hosts.map((host) => {
      const sue = cards.filter((card) => card.host === host.key)
      return {
        key: host.key,
        name: host.name,
        kind: host.kind,
        reviewCount: sue.filter((c) => c.bucket === 'review').length,
        workingCount: sue.filter((c) => c.bucket === 'working').length,
        error: lastHostErrors.get(host.key) ?? null
      }
    })
  }

  /** Ricompone il quadro dalle ultime letture e dagli stati salvati, senza rileggere la CLI. */
  function ricomponi(): RevisioneQuadro {
    const now = dip.adesso()
    const cards = buildCards(store, lastSessions, lastImpostazioni.cartelleNascoste)
    const rowsFull = buildRunRows(lastRunPreview, now, RUN_HISTORY_MAX_AGE_MS, RUN_LOST_GRACE_MS, runStore.records)
    lastRows = rowsFull.map(runRowView)
    lastCards = cards.cards
    const hosts = hostsView(cards.cards)
    const revisione: RevisioneSnapshot = {
      cards: cards.cards,
      workspaces: cards.workspaces,
      hosts,
      counts: cards.counts,
      warnings: lastWarnings,
      refreshedAt: lastLettura === -Infinity ? now : lastLettura,
      settings: vistaImpostazioni(lastImpostazioni),
      error: lastHostErrors.size && !lastSessions.length ? [...lastHostErrors.values()][0] : null
    }
    const quadro: RevisioneQuadro = {
      revisione,
      runs: lastRunPreview,
      rows: lastRows,
      hosts,
      scan: vistaScan(),
      doctor: vistaDoctor(),
      impostazioni: vistaImpostazioni(lastImpostazioni),
      filtro,
      quando: now,
      warnings: lastWarnings
    }
    lastQuadro = quadro
    return quadro
  }

  function avvisaCambiato(): void {
    try {
      d.onCambiato?.()
    } catch {
      // La barra di stato non blocca il pannello.
    }
    try {
      orca.panels.post('regia.revisione.cambiato', { quando: dip.adesso() })
    } catch {
      // Best effort.
    }
  }

  function insiemeNascosti(): Set<string> {
    return new Set(runHidden.map((r) => chiaveMessaggioNascosto(r.host, r.id)))
  }

  /** I Run visibili dopo i messaggi nascosti localmente, con i descrittori e le stats ricalcolati. */
  function filtraRunsVisibili(raw: RunBoardSnapshot, now: number): { runs: RunView[]; descriptors: RunCardDescriptor[]; stats: RunStats } {
    const runs = filterHiddenRunMessages(raw.runs, insiemeNascosti())
    const { descriptors, stats } = buildRunDescriptors(runs, raw.workspaces, raw.projects, now, RUN_HISTORY_MAX_AGE_MS, RUN_LOST_GRACE_MS)
    return { runs, descriptors, stats }
  }

  /** Ricostruisce lo snapshot e l'anteprima dai soli dati già letti, applicando le dismissioni locali. */
  async function ricostruisciPreview(now: number, query?: string): Promise<void> {
    const rawBase = lastRunFullRaw.runs.length || lastRunFullRaw.workspaces.length ? lastRunFullRaw : lastRunFull
    const visibili = filtraRunsVisibili(rawBase, now)
    lastDescriptors = visibili.descriptors
    const decisioni = decisioniRun(runStore, visibili.descriptors)
    const full: RunBoardSnapshot = {
      ...rawBase,
      runs: visibili.runs,
      stats: visibili.stats,
      refreshedAt: now,
      confirmedIds: decisioni.confirmedIds,
      dismissedIds: decisioni.dismissedIds
    }
    lastRunFull = full
    const priorityRunIds = [
      ...new Set(
        visibili.descriptors
          .filter((desc) => (desc.needsDecision || desc.desiredBucket === 'working') && !desc.historical)
          .map((desc) => desc.runId)
      )
    ]
    const base = query ? filterRunSnapshotForQuery(full, query) : full
    const preview = cachePreview(base, priorityRunIds)
    lastRunPreview = preview
    cachedRuns = preview
    await salva(K_RUN_CACHE, { version: 1, snapshot: preview })
  }

  /** Riallinea il riepilogo della scansione e le impronte di notifica a ciò che il pannello mostra adesso. */
  async function aggiornaScanDaPreview(now: number): Promise<void> {
    if (!scanRecord) return
    const items = buildScanItems(lastRunPreview, now, runStore.records, RUN_HISTORY_MAX_AGE_MS, RUN_LOST_GRACE_MS, {
      host: filtro.host,
      workspace: filtro.workspace
    })
    scanRecord = { ...scanRecord, summary: summarizeScanItems(items) }
    await salva(K_SCAN, scanRecord)
    const salvate = await leggi<{ notified?: Record<string, string> } | null>(K_NOTIFY, null)
    if (!salvate || !salvate.notified || typeof salvate.notified !== 'object') return
    const notified: Record<string, string> = { ...salvate.notified }
    const kinds: [string, ScanItem['kind']][] = [
      ['blocked', 'blocked'],
      ['unanswered', 'unanswered'],
      ['overduePending', 'overdue-pending'],
      ['failed', 'failed'],
      ['noRouter', 'no-router']
    ]
    let changed = false
    for (const [categoria, kind] of kinds) {
      if (!items.some((item) => item.kind === kind) && notified[categoria]) {
        notified[categoria] = ''
        changed = true
      }
    }
    if (changed) await salva(K_NOTIFY, { notified })
  }

  async function aggiorna(input: { forza?: boolean; storico?: boolean; query?: string; filtro?: FiltroRevisione } = {}): Promise<RevisioneQuadro> {
    await caricaStato()
    const now = dip.adesso()
    if (input.filtro) {
      filtro = normalizzaFiltro(input.filtro)
      await salva(K_FILTER, filtro)
    }
    if (!input.forza && lastQuadro && now - lastLettura < TTL_LETTURA_MS) {
      if (input.filtro) {
        const quadro = ricomponi()
        avvisaCambiato()
        return quadro
      }
      return lastQuadro
    }
    if (inCorso) {
      await inCorso.catch(() => {})
      if (!input.forza) return lastQuadro ?? (await aggiorna({ ...input, forza: true }))
    }
    inCorso = faiGiro(input).finally(() => {
      inCorso = null
    })
    return inCorso
  }

  async function faiGiro(input: { forza?: boolean; storico?: boolean; query?: string }): Promise<RevisioneQuadro> {
    const now = dip.adesso()
    const imp = await leggiImpostazioni()
    const hosts = await hostsSelezionati(imp)
    lastHosts = hosts
    const exe = await eseguibile()
    const esegui = creaEsegui(exe)
    const warnings: string[] = []

    const [lettureSessioni, raccoltaRuns] = await Promise.all([
      Promise.all(
        hosts.map((host) =>
          collectHostSessions(esegui, host, { includeBots: imp.includiBot, now }).catch((e) => ({
            host,
            ok: false,
            sessions: [] as LiveSession[],
            warnings: [] as string[],
            error: messaggioErrore(e)
          }))
        )
      ),
      collectRunsAcrossHosts(esegui, hosts, {
        force: input.forza === true,
        includeHistory: input.storico ?? imp.mostraCompletati,
        limit: 40,
        maxDetailedRuns: 20,
        now,
        cache: raccoltaCache
      }).catch((e) => ({ hosts: [], warnings: [`Run/tickets read failed: ${messaggioErrore(e)}`] }))
    ])

    const errori = new Map<string, string>()
    const sessioni: LiveSession[] = []
    for (const lettura of lettureSessioni) {
      if (lettura.ok) {
        sessioni.push(...lettura.sessions)
        for (const w of lettura.warnings) warnings.push(`${lettura.host.name}: ${w}`)
      } else {
        errori.set(lettura.host.key, lettura.error || 'read failed')
        warnings.push(`${lettura.host.name}: ${lettura.error || 'read failed'}`)
      }
    }
    lastHostErrors = errori
    let sessionsForCards = sessioni
    if (!sessioni.length && lastSessions.length) {
      sessionsForCards = lastSessions
      warnings.push('No host could be read: showing the last conversations read')
    } else lastSessions = sessioni

    const reconciledSessions = reconcileSessions(store, sessionsForCards, {
      now,
      seedExistingDoneOnFirstRun: imp.seminaStorico
    })
    store = reconciledSessions.store
    await salva(K_STORE, store)

    if (reconciledSessions.newlyInReview.length && imp.notificaRevisione) {
      const nuove = reconciledSessions.newlyInReview
      const title = nuove.length === 1 ? 'Regia: a conversation is ready for review' : `Regia: ${nuove.length} conversations are ready for review`
      const body = nuove
        .slice(0, 3)
        .map((s) => `${s.workspace || s.agent}: ${s.title || 'Untitled chat'}`)
        .join('\n')
        .slice(0, 400)
      try {
        await orca.host.call('notifications.show', { title, body })
      } catch {
        // Best effort.
      }
    }

    const raccolte = raccoltaRuns.hosts ?? []
    warnings.push(...(raccoltaRuns.warnings || []))
    const okHosts = raccolte.filter((h) => h.ok)
    let runs = okHosts.flatMap((h) => h.runs)
    let workspaces = okHosts.flatMap((h) => h.workspaces)
    let projects = okHosts.flatMap((h) => h.projects)
    let agents = okHosts.flatMap((h) => h.agents)
    let more = okHosts.some((h) => h.more)
    const someRunsRead = okHosts.length > 0
    if (!someRunsRead && cachedRuns) {
      runs = cachedRuns.runs
      workspaces = cachedRuns.workspaces
      projects = cachedRuns.projects
      agents = cachedRuns.agents
      more = cachedRuns.more
      warnings.push('Run/ticket sources could not be read: showing the cached preview')
    }

    const rawFull: RunBoardSnapshot = { runs, workspaces, projects, agents, stats: emptyRunStats(), more, warnings, refreshedAt: now }
    lastRunFullRaw = rawFull
    const visibili = filtraRunsVisibili(rawFull, now)
    const { descriptors } = visibili
    lastDescriptors = descriptors
    const reconciledRuns = reconcileRunCards(runStore, descriptors, { now, bootstrapped: someRunsRead })
    runStore = reconciledRuns.store
    await salva(K_RUN_STORE, runStore)

    const decisioni = decisioniRun(runStore, descriptors)
    const fullSnapshot: RunBoardSnapshot = {
      ...rawFull,
      runs: visibili.runs,
      stats: visibili.stats,
      confirmedIds: decisioni.confirmedIds,
      dismissedIds: decisioni.dismissedIds
    }
    lastRunFull = fullSnapshot
    const priorityRunIds = [
      ...new Set(
        descriptors
          .filter((desc) => (desc.needsDecision || desc.desiredBucket === 'working') && !desc.historical)
          .map((desc) => desc.runId)
      )
    ]
    const base = input.query ? filterRunSnapshotForQuery(fullSnapshot, input.query) : fullSnapshot
    const preview = cachePreview(base, priorityRunIds)
    lastRunPreview = preview
    cachedRuns = preview
    await salva(K_RUN_CACHE, { version: 1, snapshot: preview })

    lastWarnings = warnings.filter((w, i, all) => all.indexOf(w) === i)
    lastLettura = now
    const quadro = ricomponi()
    // Persist the preview with the local decisions reflected (ascertain counts match the panel).
    avvisaCambiato()
    return quadro
  }

  async function preparaEseguibile(): Promise<{ exe: string; esegui: Esegui }> {
    const exe = await eseguibile()
    return { exe, esegui: creaEsegui(exe) }
  }

  async function openRunSelection(host: BoardHost, action: RunAction): Promise<{ ok: boolean; message: string }> {
    const { esegui } = await preparaEseguibile()
    try {
      const resolved = await resolveRunSelection(esegui, host, action)
      const worker = resolved.worker
      const workspace = worker?.workspace || resolved.run.workers.find((candidate) => candidate.workspace)?.workspace || ''
      const windowEnded = worker
        ? workerWindowEnded(worker)
        : resolved.run.workers.length > 0 && resolved.run.workers.every((candidate) => workerWindowEnded(candidate))
      if (worker?.terminal && orca.host.has('terminal.focus')) {
        try {
          const focused = await orca.host.call('terminal.focus', { terminalId: worker.terminal })
          if (focused?.focused) return { ok: true, message: windowEnded ? 'Focused the execution terminal (window ended/released).' : 'Focused the execution terminal.' }
        } catch {
          // Fall through to workspace open.
        }
      }
      if (host.key === LOCAL_HOST && orca.host.has('workspace.list') && orca.host.has('workspace.open')) {
        try {
          const listed = await orca.host.call('workspace.list', { includeStatus: false })
          const rows = Array.isArray(listed?.workspaces) ? (listed.workspaces as any[]) : []
          const target =
            rows.find((candidate) => candidate.id === workspace || candidate.id === `folder:${workspace}` || candidate.path === workspace) ??
            rows.find((candidate) => Boolean(resolved.run.project) && candidate.project === resolved.run.project)
          if (target?.id) {
            const opened = await orca.host.call('workspace.open', { workspaceId: target.id })
            if (opened?.opened) {
              return {
                ok: true,
                message: windowEnded
                  ? `Execution window ended/released; opened workspace "${target.name || target.id}" instead.`
                  : `Opened workspace "${target.name || target.id}".`
              }
            }
          }
        } catch (e) {
          orca.log(`openRun workspace: ${messaggioErrore(e)}`)
        }
      }
      if (host.kind === 'remote') {
        let headless = false
        try {
          const status = await esegui(['status', '--environment', host.key])
          const app = status?.app && typeof status.app === 'object' ? status.app : {}
          const desktop = typeof app.desktopWindowStatus === 'string' ? app.desktopWindowStatus : ''
          headless = app.running === false || ['blocked', 'unavailable', 'none'].includes(desktop)
        } catch {
          // Unknown: say the paired server has no local window, without claiming headless.
        }
        return {
          ok: false,
          message: windowEnded
            ? `Execution window ended/released${headless ? ' and the paired server is headless' : ''}: no window to jump to here; open details or confirm done.`
            : headless
              ? `The paired server "${host.name}" is headless: no window on this computer to open; inspect details or open it there.`
              : `This Run lives on paired server "${host.name}": open its workspace or terminal there.`
        }
      }
      if (windowEnded) return { ok: false, message: 'Execution window ended/released: cannot jump to the original window; open details or confirm done.' }
      return { ok: false, message: 'No jumpable window or workspace was found for this Run/ticket.' }
    } catch (e) {
      return { ok: false, message: `Open failed: ${messaggioErrore(e)}` }
    }
  }

  async function azione(input: RevisioneAzione): Promise<EsitoAzione> {
    await caricaStato()
    if (!input || typeof input.id !== 'string' || !input.id) return { ok: false, message: 'Invalid card.' }
    if (isRunCardId(input.id)) {
      const row = lastRows.find((r) => r.id === input.id)
      const hostKey = row?.host || LOCAL_HOST
      const action: RunAction = {
        host: hostKey,
        runId: row?.runId || '',
        taskId: row?.taskId,
        dispatchId: row?.dispatchId,
        messageId: row?.messageId,
        kind: input.tipo === 'rispondi' ? 'reply' : input.tipo === 'apri' ? 'open' : input.tipo === 'riapri' ? 'open' : 'open',
        ...(input.testo ? { text: input.testo } : {})
      }
      if (input.tipo === 'completa') {
        runStore = confirmRunCard(runStore, input.id, row?.fingerprint || '', dip.adesso())
        await salva(K_RUN_STORE, runStore)
        const quadro = ricomponi()
        avvisaCambiato()
        return { ok: true, message: 'Marked as done.', quadro }
      }
      if (input.tipo === 'riapri') {
        runStore = reopenRunCard(runStore, input.id, dip.adesso())
        await salva(K_RUN_STORE, runStore)
        const quadro = ricomponi()
        avvisaCambiato()
        return { ok: true, message: 'Moved back to review.', quadro }
      }
      if (input.tipo === 'rispondi') {
        if (!row?.runId || !row.messageId) return { ok: false, message: 'This ticket has no message to reply to.' }
        if (!input.testo?.trim()) return { ok: false, message: 'Reply text is empty.' }
        const esito = await runsAzione({ ...action, kind: 'reply' })
        return { ok: esito.ok, message: esito.message, quadro: esito.quadro }
      }
      const esito = await runsAzione({ ...action, kind: 'open' })
      return { ok: esito.ok, message: esito.message, quadro: esito.quadro }
    }

    const session = lastSessions.find((s) => s.id === input.id)
    const card = lastCards.find((c) => c.id === input.id)
    if (!session && !card) return { ok: false, message: 'This conversation is no longer in the last read: refresh.' }
    const now = dip.adesso()
    if (input.tipo === 'completa') {
      if (!session) return { ok: false, message: 'This conversation is no longer in the last read: refresh.' }
      store = markCardDone(store, session, now)
      await salva(K_STORE, store)
      const quadro = ricomponi()
      avvisaCambiato()
      return { ok: true, message: 'Marked as done.', quadro }
    }
    if (input.tipo === 'riapri') {
      if (!session) return { ok: false, message: 'This conversation is no longer in the last read: refresh.' }
      store = reopenCardToReview(store, session, now)
      await salva(K_STORE, store)
      const quadro = ricomponi()
      avvisaCambiato()
      return { ok: true, message: 'Moved back to review.', quadro }
    }
    if (input.tipo === 'rispondi') {
      if (!session) return { ok: false, message: 'This conversation is no longer in the last read: refresh.' }
      if (!input.testo?.trim()) return { ok: false, message: 'Reply text is empty.' }
      const { esegui } = await preparaEseguibile()
      const esito = await sendSessionReply(esegui, session, input.testo)
      if (!esito.ok) return { ok: false, message: esito.message }
      store = markCardWorking(store, session, now)
      await salva(K_STORE, store)
      const quadro = ricomponi()
      avvisaCambiato()
      return { ok: true, message: esito.message, quadro }
    }
    if (input.tipo === 'apri') {
      if (!session) return { ok: false, message: 'This conversation is no longer in the last read: refresh.' }
      const { esegui } = await preparaEseguibile()
      if ((session.isBotChat || session.botName) && session.botName) {
        const opened = await openBotChat(esegui, session)
        if (opened.ok) return { ok: true, message: 'Opened the Bot chat.' }
      }
      const locale = !session.env || session.env === LOCAL_HOST
      if (locale && session.worktreeId && orca.host.has('workspace.open')) {
        try {
          let targetId = session.worktreeId
          if (orca.host.has('workspace.list')) {
            const listed = await orca.host.call('workspace.list', { includeStatus: false }).catch(() => null)
            const rows = Array.isArray(listed?.workspaces) ? (listed.workspaces as any[]) : []
            const match = rows.find(
              (candidate) =>
                candidate.id === session.worktreeId ||
                candidate.id === `folder:${session.worktreeId}` ||
                candidate.path === session.worktreeId
            )
            if (match?.id) targetId = match.id
          }
          await orca.host.call('workspace.open', { workspaceId: targetId })
          return { ok: true, message: 'Opened the workspace.' }
        } catch {
          // Fall through to the terminal and the message.
        }
      }
      if (locale && session.paneKey && orca.host.has('terminal.focus')) {
        try {
          const focused = await orca.host.call('terminal.focus', { terminalId: session.paneKey })
          if (focused?.focused) return { ok: true, message: 'Focused the terminal.' }
        } catch {
          // Last fallback below.
        }
      }
      if (!locale) return { ok: false, message: `This conversation lives on paired server "${session.env}": open it there.` }
      return { ok: false, message: `Open "${session.title}" in workspace "${session.workspace}" in Orca.` }
    }
    return { ok: false, message: 'Unsupported action.' }
  }

  async function dettaglio(id: string): Promise<DettaglioRevisione> {
    await caricaStato()
    const session = lastSessions.find((s) => s.id === id)
    if (!session) return { ok: false, testo: '', errore: 'Conversation not found in the last read: refresh.' }
    const { esegui } = await preparaEseguibile()
    const esito = await readLatestReply(esegui, session)
    return esito.ok ? { ok: true, testo: esito.text } : { ok: false, testo: '', errore: esito.error || 'read failed' }
  }

  async function runsDettaglio(input: Parameters<RevisioneWorker['runsDettaglio']>[0]): Promise<RunDetail> {
    await caricaStato()
    const hostKey = input.host || LOCAL_HOST
    const host = lastHosts.find((h) => h.key === hostKey) || (hostKey === LOCAL_HOST ? { key: LOCAL_HOST, name: 'This computer', kind: 'local' as const, id: LOCAL_HOST, sshConnected: null } : null)
    if (!host) throw new Error('Unknown host')
    const { esegui } = await preparaEseguibile()
    return buildRunDetail(esegui, host, input)
  }

  async function runsAzione(action: RunAction): Promise<EsitoRunsAzione> {
    await caricaStato()
    if (!action || !action.runId) return { ok: false, message: 'Run/ticket not specified.' }
    const hostKey = action.host || LOCAL_HOST
    const host =
      lastHosts.find((h) => h.key === hostKey) ||
      (hostKey === LOCAL_HOST ? { key: LOCAL_HOST, name: 'This computer', kind: 'local' as const, id: LOCAL_HOST, sshConnected: null } : null)
    if (!host) return { ok: false, message: `Unknown host: ${hostKey}` }
    if (action.kind === 'open') {
      const opened = await openRunSelection(host, action)
      return { ok: opened.ok, message: opened.message, quadro: lastQuadro ?? ricomponi() }
    }
    const { esegui } = await preparaEseguibile()
    const esito = await performRunAction(esegui, host, action)
    if (esito.ok && action.kind === 'reply' && action.messageId) {
      const cardId = `runcard::${host.key}::${action.runId}::msg::${action.messageId}`
      const fingerprint = lastDescriptors.find((x) => x.id === cardId)?.fingerprint || ''
      runStore = confirmRunCard(runStore, cardId, fingerprint, dip.adesso())
      await salva(K_RUN_STORE, runStore)
      const quadro = ricomponi()
      avvisaCambiato()
      return { ...esito, quadro }
    }
    return { ...esito, quadro: lastQuadro ?? ricomponi() }
  }

  async function pulisci(): Promise<EsitoRunsPulizia> {
    await caricaStato()
    const now = dip.adesso()
    const { descriptors } = buildRunDescriptors(lastRunFull.runs, lastRunFull.workspaces, lastRunFull.projects, now, RUN_HISTORY_MAX_AGE_MS, RUN_LOST_GRACE_MS)
    const cleaned = cleanRunCards(runStore, descriptors, { now })
    if (cleaned.cleanedIds.length === 0) {
      return { ok: true, cleaned: 0, message: 'Nothing to clean.', quadro: lastQuadro ?? ricomponi() }
    }
    runStore = cleaned.store
    await salva(K_RUN_STORE, runStore)
    await aggiornaScanDaPreview(now)
    const quadro = ricomponi()
    avvisaCambiato()
    return { ok: true, cleaned: cleaned.cleanedIds.length, message: `Cleaned ${cleaned.cleanedIds.length} item(s).`, quadro }
  }

  async function pulisciMessaggi(input: unknown): Promise<EsitoRunsMessaggi> {
    await caricaStato()
    if (lastLettura === -Infinity) await aggiorna({ forza: true }).catch(() => {})
    const x = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
    const azione = x.azione === 'nascondi' || x.azione === 'azzera' || x.azione === 'conta' ? x.azione : ''
    const hostKey = typeof x.host === 'string' && x.host ? x.host : LOCAL_HOST
    const runId = x.runId === undefined || x.runId === null || x.runId === '' ? 'run_unbound' : String(x.runId)
    if (!azione) return { ok: false, message: 'Unknown message cleanup action: nothing was changed.', quadro: lastQuadro ?? ricomponi() }
    if (hostKey !== LOCAL_HOST && !NOME_SERVER.test(hostKey)) return { ok: false, message: 'Invalid host: nothing was changed.', quadro: lastQuadro ?? ricomponi() }
    if (runId !== 'run_unbound') {
      return { ok: false, message: 'Only mail from terminals in no Run (run_unbound) can be cleaned here; active Runs are untouched.', quadro: lastQuadro ?? ricomponi() }
    }
    const host =
      lastHosts.find((h) => h.key === hostKey) ||
      (hostKey === LOCAL_HOST ? { key: LOCAL_HOST, name: 'This computer', kind: 'local' as const, id: LOCAL_HOST, sshConnected: null } : null)
    if (!host) return { ok: false, message: `Unknown host "${hostKey}": nothing was changed.`, quadro: lastQuadro ?? ricomponi() }

    if (azione === 'conta') {
      // Lettura fresca dell'inbox per dire quanti messaggi ci sono davvero, in tutto l'host e in questo gruppo.
      try {
        const { esegui } = await preparaEseguibile()
        const env = host.kind === 'remote' ? ['--environment', host.key] : []
        const inbox = await esegui(['orchestration', 'inbox', '--limit', '1000', '--full', ...env])
        const messages: Record<string, any>[] = Array.isArray(inbox?.messages) ? inbox.messages : []
        const groupMessages = messages.filter((m) => String(m?.run_id ?? m?.runId ?? '') === 'run_unbound').length
        const truncated = messages.length >= 1000
        return {
          ok: true,
          message: `${groupMessages} message(s) in this group; ${truncated ? 'at least ' : ''}${messages.length} orchestration message(s) on this host in total.`,
          groupMessages,
          totalMessages: messages.length,
          ...(truncated ? { truncated: true } : {}),
          quadro: lastQuadro ?? ricomponi()
        }
      } catch (e) {
        const run = lastRunFullRaw.runs.find((r) => r.host === hostKey && r.runId === 'run_unbound')
        const groupMessages = run?.messages.length ?? lastRunFull.runs.find((r) => r.host === hostKey && r.runId === 'run_unbound')?.messages.length ?? 0
        const totalMessages = lastRunFullRaw.runs.filter((r) => r.host === hostKey).reduce((n, r) => n + r.messages.length, 0)
        return {
          ok: true,
          message: `Could not read the inbox fresh (${messaggioErrore(e)}); counts come from the last read.`,
          groupMessages,
          totalMessages,
          quadro: lastQuadro ?? ricomponi()
        }
      }
    }

    if (azione === 'nascondi') {
      const run = lastRunFull.runs.find((r) => r.host === hostKey && r.runId === 'run_unbound')
      const ids = run ? run.messages.map((m) => m.id).filter(Boolean) : []
      if (!ids.length) return { ok: true, hidden: 0, message: 'No unbound messages to hide.', quadro: lastQuadro ?? ricomponi() }
      const now = dip.adesso()
      for (const id of ids) {
        if (runHidden.some((r) => r.host === hostKey && r.id === id)) continue
        runHidden.push({ host: hostKey, id, hiddenAt: now })
      }
      runHidden = normalizzaMessaggiNascosti(runHidden)
      await salva(RUNS_HIDDEN_KEY, runHidden)
      await ricostruisciPreview(now)
      await aggiornaScanDaPreview(now)
      const quadro = ricomponi()
      avvisaCambiato()
      return {
        ok: true,
        hidden: ids.length,
        message: `Hidden ${ids.length} message(s) in Regia only. No Orca data was changed; new messages will show again.`,
        quadro
      }
    }

    // azzera: scrittura distruttiva e globale, solo dopo conferma esplicita.
    if (x.conferma !== true) {
      return { ok: false, message: 'Cleaning orchestration messages in Orca needs explicit confirmation: nothing was changed.', quadro: lastQuadro ?? ricomponi() }
    }
    const now = dip.adesso()
    let totalMessages = lastRunFullRaw.runs.filter((r) => r.host === hostKey).reduce((n, r) => n + r.messages.length, 0)
    let result: unknown
    try {
      const { esegui } = await preparaEseguibile()
      try {
        const env = host.kind === 'remote' ? ['--environment', host.key] : []
        const inbox = await esegui(['orchestration', 'inbox', '--limit', '1000', '--full', ...env])
        if (Array.isArray(inbox?.messages)) totalMessages = inbox.messages.length
      } catch {
        // The count is advisory; the reset still runs and the snapshot count is kept.
      }
      result = await esegui(argomentiAzzeraMessaggi(host.kind === 'remote' ? host.key : undefined))
    } catch (e) {
      return { ok: false, message: `Could not clear orchestration messages in Orca: ${messaggioErrore(e)}. Nothing was changed in Regia.`, quadro: lastQuadro ?? ricomponi() }
    }
    const cleared =
      typeof (result as Record<string, unknown> | null)?.cleared === 'number'
        ? Number((result as Record<string, unknown>).cleared)
        : typeof (result as Record<string, unknown> | null)?.deleted === 'number'
          ? Number((result as Record<string, unknown>).deleted)
          : typeof (result as Record<string, unknown> | null)?.messages === 'number'
            ? Number((result as Record<string, unknown>).messages)
            : undefined

    // Orca ha risposto: via le dismissioni locali di questo host e i record locali di run_unbound.
    runHidden = runHidden.filter((r) => r.host !== hostKey)
    await salva(RUNS_HIDDEN_KEY, runHidden)
    const prefisso = `runcard::${hostKey}::run_unbound::`
    const recordRimasti: Record<string, (typeof runStore.records)[string]> = {}
    let recordToccati = false
    for (const [id, record] of Object.entries(runStore.records)) {
      if (id.startsWith(prefisso)) recordToccati = true
      else recordRimasti[id] = record
    }
    if (recordToccati) {
      runStore = { ...runStore, records: recordRimasti }
      await salva(K_RUN_STORE, runStore)
    }
    // Cache e preview invalidate: la prossima lettura deve vedere l'inbox vuoto e non riusare nulla.
    cachedRuns = null
    raccoltaCache.metadata.clear()
    raccoltaCache.details.clear()
    lastQuadro = null
    lastLettura = -Infinity
    // Togli subito il Run vuoto anche se la rilettura fallisse; poi forza un giro intero.
    const senzaUnbound = (snap: RunBoardSnapshot): RunBoardSnapshot => {
      const runs = snap.runs.map((run) => (run.host === hostKey && run.runId === 'run_unbound' ? { ...run, messages: [] } : run))
      return applyHiddenMessages({ ...snap, runs }, new Set())
    }
    lastRunFullRaw = senzaUnbound(lastRunFullRaw)
    lastRunFull = senzaUnbound(lastRunFull)
    lastRunPreview = senzaUnbound(lastRunPreview)
    await ricostruisciPreview(now)
    try {
      await aggiorna({ forza: true })
    } catch (e) {
      orca.log(`unbound reset refresh: ${messaggioErrore(e)}`)
    }
    await ricostruisciPreview(dip.adesso())
    await aggiornaScanDaPreview(dip.adesso())
    const quadro = ricomponi()
    avvisaCambiato()
    const quanti = cleared !== undefined ? cleared : totalMessages
    return {
      ok: true,
      cleared: quanti,
      totalMessages,
      message: quanti
        ? `Cleared ALL orchestration messages on this Orca (${quanti}). This cannot be undone.`
        : 'Cleared ALL orchestration messages on this Orca. This cannot be undone.',
      quadro
    }
  }

  async function scansione(input: { motivo?: 'manual' | 'scheduled' | 'event' | 'startup'; forza?: boolean } = {}): Promise<EsitoScansione> {
    await caricaStato()
    if (scanInCorso) return scanInCorso
    scanInCorso = (async (): Promise<EsitoScansione> => {
      const motivo = input.motivo || 'manual'
      const now = dip.adesso()
      const imp = await leggiImpostazioni()
      const quadro = await aggiorna({ forza: input.forza === true || motivo === 'manual' })
      const items = buildScanItems(lastRunPreview, now, runStore.records, RUN_HISTORY_MAX_AGE_MS, RUN_LOST_GRACE_MS, {
        host: filtro.host,
        workspace: filtro.workspace
      })
      const summary = summarizeScanItems(items)
      const salvate = await leggi<{ notified?: Record<string, string> } | null>(K_NOTIFY, null)
      const previous = salvate && typeof salvate.notified === 'object' && salvate.notified ? salvate.notified : null
      const notify = async (title: string, body: string): Promise<boolean> => {
        try {
          const res = await orca.host.call('notifications.show', { title, body })
          return Boolean(res?.delivered)
        } catch {
          return false
        }
      }
      const notif = await dispatchScanNotifications({
        summary,
        items,
        previousNotified: previous,
        settings: {
          notifyOnBlocked: imp.notificaBloccati,
          notifyOnOverdue: imp.notificaScaduti,
          notifyOnFailed: imp.notificaFalliti
        },
        notify
      })
      const scannedAt = new Date(now).toISOString()
      scanRecord = {
        ok: true,
        scannedAt,
        reason: motivo,
        summary,
        notified: notif.notified,
        notificationCount: notif.notificationCount,
        warnings: notif.warnings
      }
      await salva(K_SCAN, scanRecord)
      await salva(K_NOTIFY, { notified: notif.notified })
      const result: ScanResult = {
        ok: true,
        scannedAt,
        summary,
        notified: notif.notified,
        notificationCount: notif.notificationCount,
        warnings: notif.warnings,
        reason: motivo
      }
      const nuovoQuadro = ricomponi()
      avvisaCambiato()
      return {
        ok: true,
        message: summary.total === 0 ? 'Scan complete: nothing pending.' : `Scan complete: ${summary.total} pending item(s), ${notif.notificationCount} notification(s).`,
        scan: result,
        quadro: nuovoQuadro
      }
    })().finally(() => {
      scanInCorso = null
    })
    return scanInCorso
  }

  function leggiManifest(): DoctorManifestInfo {
    try {
      const percorso = fileURLToPath(new URL('../orca-plugin.json', import.meta.url))
      const raw = JSON.parse(readFileSync(percorso, 'utf8'))
      return {
        version: typeof raw?.version === 'string' ? raw.version : undefined,
        engines: typeof raw?.engines?.orca === 'string' ? raw.engines.orca : undefined,
        valid: true
      }
    } catch {
      return { valid: false }
    }
  }

  async function doctor(forza = false): Promise<EsitoDoctor> {
    await caricaStato()
    if (!forza && doctorRecord) {
      return { ok: doctorRecord.ok, message: doctorRecord.ok ? 'Doctor checks passed.' : 'Doctor found problems.', report: doctorRecord, quadro: lastQuadro ?? ricomponi() }
    }
    const exe = await eseguibile()
    const esegui = creaEsegui(exe)
    const probe = await probeRuntime(
      {
        version: () => dip.lancia(exe, ['--version'], 15_000),
        status: () => esegui(['status']),
        check: () => esegui(['orchestration', 'run-list', '--limit', '1', '--full'])
      },
      { now: dip.adesso() }
    )
    let has: (method: string) => boolean
    try {
      has = typeof orca.host.has === 'function' ? orca.host.has.bind(orca.host) : () => true
    } catch {
      has = () => false
    }
    const capabilities = hostCapabilities({
      ...(orca.api ? { api: { major: orca.api.major, minor: orca.api.minor } } : {}),
      has
    })
    const schemaVersion = Math.max(SUPPORTED_SCHEMA_VERSION, Number(store?.version) || 0, Number(runStore?.version) || 0)
    const report = runDoctor({
      probe,
      host: capabilities,
      storage: {
        schemaVersion,
        supported: SUPPORTED_SCHEMA_VERSION,
        readOnly: schemaVersion > SUPPORTED_SCHEMA_VERSION
      },
      manifest: leggiManifest(),
      now: new Date(dip.adesso())
    })
    doctorRecord = report
    await salva(K_DOCTOR, report)
    const quadro = ricomponi()
    avvisaCambiato()
    return { ok: report.ok, message: report.ok ? 'Doctor checks passed.' : `Doctor found ${report.errors.length} problem(s).`, report, quadro }
  }

  async function riepilogo(): Promise<{ todo: number; urgent: number; working: number; review: number; runs: number }> {
    await caricaStato()
    const cards = buildCards(store, lastSessions, lastImpostazioni.cartelleNascoste).cards
    const r = riepilogoVisibile(cards, lastRows, filtro)
    return { todo: r.todo, urgent: r.urgent, working: r.working, review: r.review, runs: r.runs }
  }

  function fermaTimer(): void {
    if (timerScansione) {
      clearInterval(timerScansione)
      timerScansione = null
    }
  }

  async function aggiornaTimer(imp?: ImpostazioniRevisione): Promise<void> {
    const impostazioni = imp ?? (await leggiImpostazioni())
    const ms = intervalloScansioneMs(impostazioni.scansione)
    const firma = `${impostazioni.scansione}:${ms}`
    if (firma === timerImpostazioni && timerScansione) return
    fermaTimer()
    timerImpostazioni = firma
    if (ms <= 0) return
    timerScansione = setInterval(() => {
      void scansione({ motivo: 'scheduled', forza: false }).catch((e) => orca.log(`revisione scan: ${messaggioErrore(e)}`))
    }, ms)
    ;(timerScansione as unknown as { unref?: () => void }).unref?.()
  }

  return {
    quadro: (input) => aggiorna(input),
    azione,
    dettaglio,
    runsDettaglio,
    runsAzione,
    pulisci,
    pulisciMessaggi,
    scansione,
    doctor,
    riepilogo,
    aggiornaTimer,
    ferma: () => {
      fermaTimer()
    }
  }
}
