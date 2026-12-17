// Pulizia esplicita degli agenti finiti di un bot (la sezione SPAWNED della sua scheda): abbinamento con i
// worker di orchestrazione, stato di ciascun figlio, e le dismissioni locali (per le chat strutturate che
// Orca non sa chiudere da CLI). Funzioni pure: il worker fa le letture e le scritture, qui si decide.
import { ID_BOT, ID_CONSEGNA } from './fonti'
import { NOME_SERVER, corto, ms, statoAgente, statoFiglio, type Operaio } from './norma'
import type { Figlio, Quadro } from './protocol'

/** Dove restano le dismissioni locali degli agenti nascosti: una lista di record, non una mappa per id. */
export const SPAWNED_HIDDEN_KEY = 'spawned.hidden'

const MASSIMO_NASCOSTI = 500
const PESO: Record<Figlio['stato'], number> = { aspetta: 0, errore: 1, lavoro: 2, finito: 3, fermo: 4 }

/** Una riga di `orchestration worker-list --limit 100 --full`, normalizzata per l'abbinamento e il rilascio. */
export type OperaioFull = {
  dispatchId: string
  taskId: string
  terminal: string
  terminalHandle: string
  terminalState: string
  workerState: string
  liveness: string
  outcome: string
  attention: string[]
  ownershipState: string
  releaseState: string
  retainedReason: string
  endpointIncarnation: string
  worktreeId: string
  agent: string
}

export function leggiOperaioFull(raw: unknown): OperaioFull {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {}
  const res = r.resource && typeof r.resource === 'object' ? r.resource : {}
  const proj = r.projection && typeof r.projection === 'object' ? r.projection : {}
  const attenzione = Array.isArray(proj.attention?.categories)
    ? proj.attention.categories.map(String)
    : Array.isArray(r.attention)
      ? r.attention.map(String)
      : []
  return {
    dispatchId: String(r.dispatchId ?? r.dispatch_id ?? '').trim(),
    taskId: String(r.taskId ?? r.task_id ?? '').trim(),
    terminal: String(r.agentTerminalHandle ?? r.terminal ?? '').trim(),
    terminalHandle: String(res.terminalHandle ?? '').trim(),
    terminalState: String(r.terminalState ?? '').trim(),
    workerState: String(r.workerState ?? r.state ?? '').trim(),
    liveness: String(proj.liveness?.verdict ?? r.liveness ?? '').trim(),
    outcome: String(proj.outcome ?? r.outcome ?? r.workerState ?? r.state ?? '').trim(),
    attention: attenzione,
    ownershipState: String(res.ownershipState ?? '').trim(),
    releaseState: String(res.releaseState ?? '').trim(),
    retainedReason: String(res.retainedReason ?? '').trim(),
    endpointIncarnation: String(res.endpointIncarnation ?? '').trim(),
    worktreeId: String(res.worktreeId ?? proj.workspace?.id ?? r.workspace ?? '').trim(),
    agent: String(proj.provider?.id ?? r.agent ?? '').trim()
  }
}

/** Lo stato della consegna come lo legge `normaOperai`, ma dalla riga `--full`. */
export function operaioDiRiga(row: OperaioFull): Operaio {
  const esito = (row.workerState || row.outcome).toLowerCase()
  const fallita = esito === 'failed' || esito === 'abandoned' || row.outcome.toLowerCase() === 'failed' || row.attention.includes('failure')
  const chiede = row.attention.some((x) => /question|blocked|escalation|permission|needs/i.test(x))
  const stato: Operaio['stato'] = fallita ? 'errore' : esito === 'succeeded' ? 'finito' : chiede ? 'aspetta' : 'lavoro'
  return { terminale: row.terminal || row.terminalHandle, stato }
}

/** Un worker ancora vivo: non va mai rilasciato né chiuso dalla pulizia degli agenti finiti. */
export function operaioVivo(row: OperaioFull | undefined): boolean {
  if (!row) return false
  const stato = row.workerState.toLowerCase()
  if (row.liveness.toLowerCase() === 'live') return true
  return ['ready', 'working', 'running', 'dispatched', 'in_progress'].includes(stato)
}

export type FiglioFresco = {
  chiave: string
  nome: string
  tipo: 'worker' | 'agente'
  stato: Figlio['stato']
  terminale: string | null
  worktreeId: string
  workspace: string
  path: string
  agentType: string
  taskTitle: string
  conversationName: string
  da: number | null
  dispatchId?: string
  dispatchState?: string
  worker?: OperaioFull
}

function uuidDiSessione(address: string, orcaSessionId: unknown): string {
  const diretto = typeof orcaSessionId === 'string' ? orcaSessionId.trim() : ''
  if (diretto) return diretto
  return address.startsWith('orca_session_id:') ? address.slice('orca_session_id:'.length) : ''
}

/** L'abbinamento con un worker di orchestrazione: endpoint strutturato, handle del terminale, workspace+titolo, o scheda con un solo agente. */
export function trovaOperaio(
  agent: Record<string, any>,
  worktree: Record<string, any>,
  workers: readonly OperaioFull[],
  lavoriItems: readonly Record<string, any>[],
  soleAgente: boolean
): { dispatchId: string; row?: OperaioFull; state?: string } | undefined {
  const address = String(agent.address ?? agent.terminal ?? '').trim()
  const sessione = uuidDiSessione(address, agent.orcaSessionId)
  if (sessione) {
    const inc = `structured:${sessione}`
    const hit = workers.find((w) => w.dispatchId && (w.endpointIncarnation === inc || w.endpointIncarnation === address))
    if (hit) return { dispatchId: hit.dispatchId, row: hit, state: hit.workerState }
  }
  if (address) {
    const hit = workers.find((w) => w.dispatchId && (w.terminal === address || w.terminalHandle === address))
    if (hit) return { dispatchId: hit.dispatchId, row: hit, state: hit.workerState }
  }
  const titoli = [agent.taskTitle, agent.conversationName]
    .map((t) => String(t ?? '').trim().toLowerCase())
    .filter(Boolean)
  if (titoli.length) {
    const display = String(worktree.displayName ?? '').trim().toLowerCase()
    const percorso = String(worktree.path ?? '').trim().toLowerCase()
    const item = lavoriItems.find((it) => {
      if (!it || typeof it !== 'object' || !String(it.dispatchId ?? '').trim()) return false
      const titolo = String(it.title ?? '').trim().toLowerCase()
      if (!titolo || !titoli.some((t) => t === titolo || t.startsWith(titolo) || titolo.startsWith(t))) return false
      const ws = String(it.workspace ?? '').trim().toLowerCase()
      if (!ws) return true
      return ws === display || percorso.endsWith('/' + ws) || percorso.endsWith('\\' + ws)
    })
    const dispatchId = item ? String(item.dispatchId).trim() : ''
    if (dispatchId && ID_CONSEGNA.test(dispatchId)) {
      const row = workers.find((w) => w.dispatchId === dispatchId)
      return { dispatchId, ...(row ? { row, state: row.workerState } : {}), ...(item && typeof item.state === 'string' ? { state: item.state } : {}) }
    }
  }
  if (soleAgente) {
    const stessi = workers.filter((w) => w.dispatchId && w.worktreeId && w.worktreeId === String(worktree.worktreeId ?? ''))
    if (stessi.length === 1) return { dispatchId: stessi[0].dispatchId, row: stessi[0], state: stessi[0].workerState }
  }
  return undefined
}

/**
 * I figli di un bot ricalcolati da letture fresche (`worktree ps`, `bot work list`, `worker-list --full`):
 * stessa selezione di `normaCli` (schede del bot, escluse le case in `Bots`), senza i sub-agenti del Motore
 * che non hanno un handle Orca. Ogni figlio porta l'indirizzo e la consegna abbinata, se c'è.
 */
export function figliFreschiDiBot(input: {
  worktrees: readonly Record<string, any>[]
  lavori: Record<string, any> | null | undefined
  workers: readonly Record<string, any>[]
  botName: string
}): FiglioFresco[] {
  const worktrees = Array.isArray(input.worktrees) ? input.worktrees : []
  const lavori = input.lavori && typeof input.lavori === 'object' ? input.lavori : {}
  const lavoriItems: Record<string, any>[] = Array.isArray(lavori.items) ? lavori.items : []
  const spazi: Record<string, any>[] = Array.isArray(lavori.workspaces) ? lavori.workspaces : []
  const spaziId = new Set(spazi.map((w) => String(w?.id ?? '')).filter(Boolean))
  const spaziNome = new Set(spazi.map((w) => String(w?.name ?? '')).filter(Boolean))
  const workers = (Array.isArray(input.workers) ? input.workers : []).map(leggiOperaioFull)
  const nomeBot = String(input.botName ?? '').trim()
  const fuori: FiglioFresco[] = []
  for (const w of worktrees) {
    if (!w || typeof w !== 'object') continue
    if (String(w.repo ?? '') === 'Bots') continue
    const delBot =
      (nomeBot && String(w.bot ?? '') === nomeBot) ||
      (w.worktreeId && spaziId.has(String(w.worktreeId))) ||
      (w.displayName && spaziNome.has(String(w.displayName)))
    if (!delBot) continue
    const agenti: Record<string, any>[] = Array.isArray(w.agents) ? w.agents : []
    agenti.forEach((g, i) => {
      if (!g || typeof g !== 'object') return
      const address = String(g.address ?? g.terminal ?? '').trim()
      const match = trovaOperaio(g, w, workers, lavoriItems, agenti.length === 1)
      const consegna = match?.row ? operaioDiRiga(match.row) : undefined
      const stato = statoFiglio(statoAgente(g.state), consegna)
      const taskTitle = String(g.taskTitle ?? '')
      const conversationName = String(g.conversationName ?? '')
      const percorso = String(w.path ?? '')
      const workspace = String(w.displayName ?? w.repo ?? '')
      fuori.push({
        chiave: `t:${address || `${percorso}#${i}`}`,
        nome: corto(taskTitle || conversationName || workspace, 60),
        tipo: taskTitle || match ? 'worker' : 'agente',
        stato,
        terminale: address || null,
        worktreeId: String(w.worktreeId ?? ''),
        workspace,
        path: percorso,
        agentType: String(g.agentType ?? ''),
        taskTitle,
        conversationName,
        da: ms(g.stateStartedAt),
        ...(match ? { dispatchId: match.dispatchId, ...(match.state ? { dispatchState: match.state } : {}), ...(match.row ? { worker: match.row } : {}) } : {})
      })
    })
  }
  fuori.sort((x, y) => PESO[x.stato] - PESO[y.stato])
  return fuori
}

export type EsitoRilascio = {
  azione: 'released' | 'already_released' | 'retained' | 'release_pending' | 'release_unknown' | 'unknown'
  motivo: string
}

/** Legge l'esito di `orchestration worker-release` senza fidarsi di una forma sola. */
export function esitoRilascio(result: unknown): EsitoRilascio {
  const r = result && typeof result === 'object' ? (result as Record<string, any>) : {}
  const diretto = String(r.action ?? r.release?.action ?? r.releaseAction ?? r.outcome ?? r.status ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z_]/g, '_')
  const motivo = String(r.reason ?? r.retainedReason ?? r.retained_reason ?? r.release?.reason ?? '').trim()
  let blob = ''
  try {
    blob = JSON.stringify(result ?? {}).toLowerCase()
  } catch {
    blob = ''
  }
  const azione: EsitoRilascio['azione'] =
    diretto === 'already_released' || diretto === 'released' || diretto === 'retained' || diretto === 'release_pending' || diretto === 'release_unknown'
      ? (diretto as EsitoRilascio['azione'])
      : blob.includes('already_released')
        ? 'already_released'
        : blob.includes('release_pending')
          ? 'release_pending'
          : blob.includes('release_unknown')
            ? 'release_unknown'
            : blob.includes('"retained"') || blob.includes(':retained')
              ? 'retained'
              : blob.includes('"released"') || blob.includes(':released')
                ? 'released'
                : 'unknown'
  return { azione, motivo }
}

/** Un `retained` che non si può forzare: il terminale è dell'utente o è stato riusato. */
export function rilascioTenutoDallUtente(esito: EsitoRilascio): boolean {
  return esito.azione === 'retained' && /user[_-]?kept|user[_-]?requested|user[_-]?takeover|user[_-]?owned|ownership[_-]?transferred|transferred|external/i.test(esito.motivo)
}

/** Un esito che non autorizza un ripiego su `terminal close`: attesa, sconosciuto o tenuto dall'utente. */
export function rilascioNonForzabile(esito: EsitoRilascio): boolean {
  return esito.azione === 'release_pending' || esito.azione === 'release_unknown' || esito.azione === 'unknown' || rilascioTenutoDallUtente(esito)
}

export type SpawnedHidden = {
  host: string
  bot: string
  chiave: string
  address: string
  da: number | null
  hiddenAt: number
}

const sigNascosto = (host: string, bot: string, chiave: string, address: string, da: number | null): string =>
  `${host}\u0000${bot}\u0000${chiave}\u0000${address}\u0000${da === null ? '' : String(da)}`

export function chiaveNascosto(host: string, bot: string, f: Pick<Figlio, 'chiave' | 'terminale' | 'da'>): string {
  return sigNascosto(host, bot, f.chiave, f.terminale ?? '', f.da ?? null)
}

export function normalizzaNascosti(raw: unknown): SpawnedHidden[] {
  if (!Array.isArray(raw)) return []
  const fuori: SpawnedHidden[] = []
  const visti = new Set<string>()
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue
    const r = x as Record<string, unknown>
    const host = typeof r.host === 'string' ? r.host : ''
    const bot = typeof r.bot === 'string' ? r.bot : ''
    const chiave = typeof r.chiave === 'string' ? r.chiave : ''
    const address = typeof r.address === 'string' ? r.address : ''
    const da = typeof r.da === 'number' && Number.isFinite(r.da) ? r.da : null
    if (!ID_BOT.test(bot) || !chiave) continue
    if (host && !NOME_SERVER.test(host)) continue
    const rec: SpawnedHidden = { host, bot, chiave, address, da, hiddenAt: typeof r.hiddenAt === 'number' && Number.isFinite(r.hiddenAt) ? r.hiddenAt : 0 }
    const sig = sigNascosto(host, bot, chiave, address, da)
    if (visti.has(sig)) continue
    visti.add(sig)
    fuori.push(rec)
    if (fuori.length >= MASSIMO_NASCOSTI) break
  }
  return fuori
}

export function aggiungiNascosto(records: readonly SpawnedHidden[], rec: SpawnedHidden): SpawnedHidden[] {
  const sig = sigNascosto(rec.host, rec.bot, rec.chiave, rec.address, rec.da)
  const uguale = records.some((r) => sigNascosto(r.host, r.bot, r.chiave, r.address, r.da) === sig)
  if (uguale) return [...records]
  return [...records, rec].slice(-MASSIMO_NASCOSTI)
}

/**
 * Toglie dai figli di ogni bot quelli nascosti localmente e dice quanti ne restano nascosti (`figliNascosti`).
 * Per i posti che hanno risposto adesso (`ospiteFresco`) dimentica le dismissioni di agenti che Orca non elenca
 * più; per un server muto o spento le tiene, così al ritorno non ricompaiono.
 */
export function applicaNascostiSpawned(
  quadro: Quadro,
  records: readonly SpawnedHidden[],
  ospiteFresco: (host: string) => boolean
): { quadro: Quadro; records: SpawnedHidden[]; cambiato: boolean } {
  let rimasti = [...records]
  let cambiato = false
  const bots = (quadro.bot ?? []).map((b) => {
    const host = b.server?.via ?? ''
    const figli = Array.isArray(b.figli) ? b.figli : null
    if (!figli) return b
    const presenti = new Set(figli.map((f) => chiaveNascosto(host, b.id, f)))
    if (ospiteFresco(host)) {
      const prima = rimasti.length
      rimasti = rimasti.filter((r) => !(r.host === host && r.bot === b.id) || presenti.has(sigNascosto(r.host, r.bot, r.chiave, r.address, r.da)))
      if (rimasti.length !== prima) cambiato = true
    }
    const visibili = figli.filter((f) => !rimasti.some((r) => r.host === host && r.bot === b.id && sigNascosto(r.host, r.bot, r.chiave, r.address, r.da) === chiaveNascosto(host, b.id, f)))
    const nascosti = figli.length - visibili.length
    if (!nascosti && visibili.length === figli.length) return b
    const { figliNascosti: _, ...senza } = b
    return nascosti ? { ...senza, figli: visibili, figliNascosti: nascosti } : { ...senza, figli: visibili }
  })
  return { quadro: { ...quadro, bot: bots }, records: rimasti, cambiato }
}
