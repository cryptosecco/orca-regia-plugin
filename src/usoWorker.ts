// Lato worker di Usage / Context Insights. Legge i riepiloghi delle sessioni dal host Orca con
// `agent.listSessions` (capability `history:read`, host API >= 1.9, guardata con `host.has`) e li tiene in
// cache per 15 secondi; gli altri workspace si scansionano a lotti solo se la lista è troncata. Le sessioni
// locali vengono arricchite in sottofondo con i riepiloghi dei log Codex/Claude, senza bloccare il primo
// quadro; il dettaglio completo resta su richiesta esplicita (`regia.uso.sessione`). Nessuna rete, nessuna
// chiamata a modelli.
import type { OrcaWorkerApi } from 'orca/worker'
import type { Dipendenze } from './fonti'
import { CHIAVI_USO, impostazioniUsoDa, type ImpostazioniUso } from './opzioni'
import type { UsoHistoryInfo, UsoMatchRequest, UsoMatchResponse, UsoQuadro, UsoSessionRequest, UsoSessionResponse, UsoWorkspaceOption } from './protocol'
import { USO_HISTORY_CACHE_MS, USO_HISTORY_LIMIT, createHistorySession, createLocalUsageSession, mergeUsageSessions, ratesFrom, type HostSession, type UsageSession } from './uso'
import { matchCodexFolders, readLocalSession, type LogFileDeps } from './usoLog'

export interface DipUso {
  orca: OrcaWorkerApi
  dip: Dipendenze
  /** Per i test: permette di sapere quando il worker ha avvisato il pannello. */
  onCambiato?: (quando: number) => void
}

export interface UsoWorker {
  quadro(input?: { forza?: boolean }): Promise<UsoQuadro>
  sessione(input: UsoSessionRequest): Promise<UsoSessionResponse>
  match(input: UsoMatchRequest): Promise<UsoMatchResponse>
  /** Un evento del host: rilegge i riepiloghi in sottofondo, con calma. */
  evento(): void
  ferma(): void
}

type HostListResult = {
  sessions?: unknown[]
  truncated?: unknown
}

type HistoryCache = {
  at: number
  sessions: HostSession[]
  workspaces: UsoWorkspaceOption[]
  info: UsoHistoryInfo
  warnings: string[]
}

const WS_CACHE_MS = 60_000
const MAX_BATCH_WORKSPACES = 30
const MAX_TOTAL_SESSIONS = 1600
const WORKSPACE_BATCH = 4
const AUTO_LOCAL_LIMIT = 60
const AUTO_LOCAL_BATCH = 4
const AUTO_LOCAL_RETRY_MS = 60_000

type AutoLocalEntry = {
  aggiornato: number
  letto: number
  sessione: UsageSession | null
}

function msg(e: unknown): string {
  return String((e as Error)?.message ?? e).slice(0, 200)
}

function asNum(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v)
  return fallback
}

function asStr(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

function baseName(path: string): string {
  const parts = String(path || '').replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean)
  return parts[parts.length - 1] || ''
}

function normalizeHostSession(raw: unknown): HostSession | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const sessionId = asStr(r.sessionId ?? r.session_id ?? r.id)
  if (!sessionId) return null
  const updatedAt = asNum(r.updatedAt ?? r.updated_at, 0)
  if (!updatedAt) return null
  const createdAtRaw = r.createdAt ?? r.created_at
  const createdAt = createdAtRaw === null || createdAtRaw === undefined ? null : asNum(createdAtRaw, 0) || null
  return {
    sessionId,
    agent: asStr(r.agent) || 'unknown',
    title: asStr(r.title) || 'Untitled session',
    workspaceId: asStr(r.workspaceId ?? r.workspace_id) || null,
    hostId: asStr(r.hostId ?? r.host_id) || 'local',
    branch: asStr(r.branch) || null,
    createdAt,
    updatedAt,
    messageCount: Math.max(0, Math.round(asNum(r.messageCount ?? r.message_count, 0))),
    totalTokens: Math.max(0, Math.round(asNum(r.totalTokens ?? r.total_tokens, 0))),
    running: r.running === true
  }
}

function fileDeps(dip: Dipendenze): LogFileDeps {
  return {
    casa: dip.casa,
    elenca: dip.elenca,
    leggiByte: dip.leggiByte,
    ...(dip.leggiTesta ? { leggiTesta: dip.leggiTesta } : {}),
    stato: dip.stato
  }
}

export function creaUsoWorker(d: DipUso): UsoWorker {
  const { orca, dip } = d
  let historyCache: HistoryCache | null = null
  let lastQuadro: UsoQuadro | null = null
  let inFlight: Promise<UsoQuadro> | null = null
  let wsCache: { at: number; list: UsoWorkspaceOption[] } | null = null
  let timerEvento: ReturnType<typeof setTimeout> | null = null
  let fermo = false
  const autoLocali = new Map<string, AutoLocalEntry>()
  let autoTasso = ''
  let autoImpostazioni: ImpostazioniUso | null = null
  let autoInCorso = false
  let autoRipeti = false

  const hasHistory = (): boolean => {
    try {
      return typeof orca.host?.has === 'function' ? orca.host.has('agent.listSessions') : true
    } catch {
      return false
    }
  }

  async function leggiImpostazioni(): Promise<ImpostazioniUso> {
    const grezze: Record<string, unknown> = {}
    for (const k of CHIAVI_USO) {
      try {
        grezze[k] = await orca.settings.get(k)
      } catch {
        // default
      }
    }
    return impostazioniUsoDa(grezze)
  }

  async function workspaces(force = false): Promise<UsoWorkspaceOption[]> {
    if (!force && wsCache && dip.adesso() - wsCache.at < WS_CACHE_MS) return wsCache.list
    try {
      const res = await orca.host.call('workspace.list', { includeStatus: false })
      const list = (Array.isArray((res as { workspaces?: unknown }).workspaces) ? ((res as { workspaces: unknown[] }).workspaces) : [])
        .map((w) => {
          const row = (w && typeof w === 'object' ? w : {}) as Record<string, unknown>
          const id = asStr(row.id)
          if (!id) return null
          const path = asStr(row.path)
          const name = asStr(row.name) || asStr(row.displayName) || asStr(row.projectName) || baseName(path) || id
          return { id, name, ...(path ? { path } : {}), ...(asStr(row.hostId) ? { hostId: asStr(row.hostId) } : {}) }
        })
        .filter((x): x is UsoWorkspaceOption => x !== null)
      wsCache = { at: dip.adesso(), list: dedupeWs(list) }
      return wsCache.list
    } catch {
      return wsCache?.list ?? []
    }
  }

  function dedupeWs(list: UsoWorkspaceOption[]): UsoWorkspaceOption[] {
    const seen = new Set<string>()
    return list.filter((w) => {
      const k = `${w.hostId || ''}::${w.id}`
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  }

  async function fetchHistory(force: boolean): Promise<{ data: HistoryCache; warning: string | null }> {
    const now = dip.adesso()
    if (!hasHistory()) {
      return {
        data: {
          at: now,
          sessions: [],
          workspaces: wsCache?.list ?? [],
          info: { available: false, truncated: false, rawCount: 0, scannedWorkspaces: 0, error: 'agent.listSessions is not available on this Orca (needs host API 1.9 / Orca 1.4.299 or newer).', updatedAt: now },
          warnings: []
        },
        warning: null
      }
    }
    if (!force && historyCache && now - historyCache.at < USO_HISTORY_CACHE_MS) return { data: historyCache, warning: null }
    const ws = await workspaces(force)
    const collected = new Map<string, HostSession>()
    const warnings: string[] = []
    let truncated = false
    let scanned = 0
    let error: string | null = null
    const add = (rows: unknown): number => {
      let added = 0
      if (!Array.isArray(rows)) return 0
      for (const raw of rows) {
        const h = normalizeHostSession(raw)
        if (!h) continue
        const key = `${h.hostId}::${h.sessionId}`
        if (!collected.has(key)) {
          collected.set(key, h)
          added += 1
        }
      }
      return added
    }
    try {
      const first = (await orca.host.call('agent.listSessions', { limit: USO_HISTORY_LIMIT })) as HostListResult
      add(first?.sessions)
      truncated = first?.truncated === true
    } catch (e) {
      error = `Could not read session history: ${msg(e)}`
      return {
        data: {
          at: now,
          sessions: [],
          workspaces: ws,
          info: { available: true, truncated: false, rawCount: 0, scannedWorkspaces: 0, error, updatedAt: now },
          warnings: [error]
        },
        warning: error
      }
    }
    // Se la lista globale è troncata, altri workspace possono avere sessioni più vecchie: si leggono a lotti.
    if (truncated && ws.length) {
      const ids = ws.map((w) => w.id).slice(0, MAX_BATCH_WORKSPACES)
      for (let i = 0; i < ids.length; i += WORKSPACE_BATCH) {
        if (collected.size >= MAX_TOTAL_SESSIONS) {
          warnings.push(`History scan stopped at ${collected.size} sessions.`)
          break
        }
        const batch = ids.slice(i, i + WORKSPACE_BATCH)
        const results = await Promise.all(
          batch.map(async (workspaceId) => {
            try {
              const res = (await orca.host.call('agent.listSessions', { workspaceId, limit: USO_HISTORY_LIMIT })) as HostListResult
              return { workspaceId, res, error: null as string | null }
            } catch (e) {
              return { workspaceId, res: null, error: msg(e) }
            }
          })
        )
        for (const r of results) {
          scanned += 1
          if (r.error) {
            if (warnings.length < 6) warnings.push(`Workspace ${r.workspaceId}: ${r.error}`)
            continue
          }
          add(r.res?.sessions)
          if (r.res?.truncated === true && warnings.length < 6) warnings.push(`Workspace ${r.workspaceId} still has more than ${USO_HISTORY_LIMIT} sessions.`)
        }
      }
      if (ws.length > MAX_BATCH_WORKSPACES) warnings.push(`Only the first ${MAX_BATCH_WORKSPACES} workspaces were scanned.`)
    }
    const sessions = [...collected.values()].sort((a, b) => b.updatedAt - a.updatedAt)
    if (truncated && !scanned && ws.length === 0) warnings.push('Session history is truncated at 200; no workspace list was available to scan more.')
    const cache: HistoryCache = {
      at: now,
      sessions,
      workspaces: ws,
      info: {
        available: true,
        truncated,
        rawCount: sessions.length,
        scannedWorkspaces: scanned,
        error: null,
        updatedAt: now
      },
      warnings
    }
    return { data: cache, warning: null }
  }

  function buildQuadro(cache: HistoryCache, settings: ImpostazioniUso, refreshing: boolean): UsoQuadro {
    const wsName = new Map(cache.workspaces.map((w) => [w.id, w.name]))
    const hostLabel = (hostId: string): string => (hostId === 'local' || !hostId ? 'This computer' : hostId)
    const history: UsageSession[] = cache.sessions.map((h) => createHistorySession(h, h.workspaceId ? wsName.get(h.workspaceId) || '' : '', hostLabel(h.hostId)))
    const local: UsageSession[] = []
    for (const h of cache.sessions) {
      if (h.hostId && h.hostId !== 'local') continue
      const entry = autoLocali.get(`${h.hostId || 'local'}::${h.sessionId}`)
      if (entry?.sessione) local.push(entry.sessione)
    }
    const sessions = mergeUsageSessions(history, local)
    return {
      quando: dip.adesso(),
      sessions,
      workspaces: cache.workspaces,
      history: { ...cache.info, error: cache.info.error },
      settings,
      warnings: cache.warnings,
      refreshing
    }
  }

  function avvisaCambiato(quando: number): void {
    if (fermo) return
    try {
      orca.panels.post('regia.uso.cambiato', { quando })
    } catch {
      // Un worker senza pannello non ha nessuno da avvisare.
    }
    d.onCambiato?.(quando)
  }

  function avviaAutoLocali(cache: HistoryCache, settings: ImpostazioniUso, forza: boolean): void {
    if (fermo) return
    autoImpostazioni = settings
    const chiave = `${settings.tariffaInput}:${settings.tariffaOutput}`
    if (chiave !== autoTasso) {
      autoTasso = chiave
      autoLocali.clear()
    }
    const now = dip.adesso()
    const target = cache.sessions
      .filter((h) => (!h.hostId || h.hostId === 'local') && (!h.agent || /codex|openai|claude|anthropic/i.test(h.agent)))
      .sort((a, b) => Number(b.running) - Number(a.running) || b.updatedAt - a.updatedAt)
      .slice(0, AUTO_LOCAL_LIMIT)
      .filter((h) => {
        const key = `${h.hostId || 'local'}::${h.sessionId}`
        const prev = autoLocali.get(key)
        if (!prev) return true
        if (prev.aggiornato === h.updatedAt) return false
        return forza || now - prev.letto >= AUTO_LOCAL_RETRY_MS
      })
    if (!target.length) return
    if (autoInCorso) {
      autoRipeti = true
      return
    }
    autoInCorso = true
    const rates = ratesFrom(settings)
    const tassoJob = autoTasso
    void (async () => {
      let done = 0
      try {
        for (const h of target) {
          if (fermo) break
          if (autoTasso !== tassoJob) {
            autoRipeti = true
            break
          }
          const key = `${h.hostId || 'local'}::${h.sessionId}`
          let sessione: UsageSession | null = null
          try {
            const result = await readLocalSession({
              deps: fileDeps(dip),
              sessionId: h.sessionId,
              agent: h.agent,
              createdAt: h.createdAt,
              updatedAt: h.updatedAt,
              rates,
              now: dip.adesso()
            })
            if (result.ok && result.session) {
              sessione = createLocalUsageSession(result.session, { hostId: 'local', hostLabel: 'This computer' })
            }
          } catch (e) {
            orca.log('uso locale: ' + msg(e))
          }
          if (autoTasso !== tassoJob) {
            autoRipeti = true
            break
          }
          autoLocali.set(key, { aggiornato: h.updatedAt, letto: dip.adesso(), sessione })
          done += 1
          if (done % AUTO_LOCAL_BATCH === 0) avvisaCambiato(dip.adesso())
        }
        if (done % AUTO_LOCAL_BATCH !== 0) avvisaCambiato(dip.adesso())
      } finally {
        autoInCorso = false
        if (autoRipeti && !fermo) {
          autoRipeti = false
          const next = historyCache
          if (next) avviaAutoLocali(next, autoImpostazioni ?? settings, forza)
        }
      }
    })()
  }

  async function refresh(force: boolean, settings: ImpostazioniUso): Promise<UsoQuadro> {
    if (inFlight) return inFlight
    const run = (async () => {
      const fetched = await fetchHistory(force)
      historyCache = fetched.data
      const q = buildQuadro(fetched.data, settings, false)
      lastQuadro = q
      avviaAutoLocali(fetched.data, settings, force)
      avvisaCambiato(q.quando)
      return q
    })()
    inFlight = run
    try {
      return await run
    } finally {
      inFlight = null
    }
  }

  async function quadro(input?: { forza?: boolean }): Promise<UsoQuadro> {
    const settings = await leggiImpostazioni()
    const forza = input?.forza === true
    if (forza) return refresh(true, settings)
    if (!historyCache) return refresh(false, settings)
    const age = dip.adesso() - historyCache.at
    if (age < USO_HISTORY_CACHE_MS) {
      avviaAutoLocali(historyCache, settings, false)
      const q = buildQuadro(historyCache, settings, false)
      lastQuadro = q
      return q
    }
    // Dati vecchi: si restituisce subito l'ultimo quadro e si rilegge in sottofondo.
    if (!inFlight) {
      void refresh(false, settings).catch((e) => orca.log('uso: ' + msg(e)))
    }
    return lastQuadro ? { ...lastQuadro, settings, refreshing: true } : buildQuadro(historyCache, settings, true)
  }

  async function sessione(input: UsoSessionRequest): Promise<UsoSessionResponse> {
    if (!input || typeof input !== 'object' || typeof input.sessionId !== 'string') return { ok: false, error: 'Invalid request.' }
    const hostId = typeof input.hostId === 'string' ? input.hostId : ''
    if (hostId && hostId !== 'local') return { ok: false, error: 'Local logs are only available for sessions on this computer.' }
    const settings = await leggiImpostazioni()
    const result = await readLocalSession({
      deps: fileDeps(dip),
      sessionId: input.sessionId,
      agent: typeof input.agent === 'string' ? input.agent : '',
      createdAt: typeof input.createdAt === 'number' ? input.createdAt : null,
      updatedAt: typeof input.updatedAt === 'number' ? input.updatedAt : null,
      rates: ratesFrom(settings),
      now: dip.adesso()
    })
    return result
  }

  async function match(input: UsoMatchRequest): Promise<UsoMatchResponse> {
    const rows = Array.isArray(input?.sessions) ? input.sessions.slice(0, 200) : []
    const sessions = rows
      .filter((s) => s && typeof s.sessionId === 'string')
      .map((s) => ({ sessionId: s.sessionId, ...(typeof s.agent === 'string' ? { agent: s.agent } : {}), ...(typeof s.createdAt === 'number' ? { createdAt: s.createdAt } : {}), ...(typeof s.updatedAt === 'number' ? { updatedAt: s.updatedAt } : {}) }))
    const result = await matchCodexFolders({ deps: fileDeps(dip), sessions, now: dip.adesso() })
    return result
  }

  function evento(): void {
    // Solo dopo che un pannello ha chiesto Usage almeno una volta: senza pannello non si legge nulla.
    if (fermo || !historyCache || timerEvento || inFlight) return
    timerEvento = setTimeout(() => {
      timerEvento = null
      if (fermo) return
      if (!historyCache || dip.adesso() - historyCache.at < 1500) return
      void leggiImpostazioni()
        .then((settings) => refresh(false, settings))
        .catch((e) => orca.log('uso evento: ' + msg(e)))
    }, 350)
    ;(timerEvento as unknown as { unref?: () => void }).unref?.()
  }

  return {
    quadro,
    sessione,
    match,
    evento,
    ferma: () => {
      fermo = true
      if (timerEvento) clearTimeout(timerEvento)
      timerEvento = null
    }
  }
}
