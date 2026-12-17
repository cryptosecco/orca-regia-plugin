// What the person who installs the plugin can choose, and what the code falls back on when they
// choose nothing. The plugin knows nothing about any particular setup: bots, projects and people come
// from what Orca reports. Pure: no Node and no Orca in here.
//
// Overrides of these defaults, if any, are in `src/edizione.ts` and `panel/edizione.js`, and nowhere else.

/** The plugin's display name, in the status bar, in notifications and in the panel. */
export const NOME = 'Regia'

/** How the queue and the titles are read. */
export type Opzioni = {
  /**
   * The bot that holds the queue: its id or its name (an emoji or punctuation in the name does not
   * matter), or its home folder under `~/.orca/bots`. Empty: no bot is assumed, and the queue shows
   * the open items of every bot, grouped by bot.
   */
  codaBot: string
  /**
   * Read `<dot> <Project> · <what> · ⏰ <dd/mm hh:mm>` from item titles. A title written any other way is
   * shown as it is. False: titles are never parsed.
   */
  leggiTitoli: boolean
  /** Project lanes in the order wanted; any other project follows in alphabetical order. */
  corsie: string[]
  /** Other spellings of a project name (lower case, letters and digits only) → the name in `corsie`. Not a setting. */
  alias: Record<string, string>
  /** Other ways to know the bot that holds the queue, when `codaBot` finds none: its home folder, then its name if no home is known. Not settings. */
  codaCasa?: string
  codaNome?: string
}

export const NEUTRE: Opzioni = { codaBot: '', leggiTitoli: true, corsie: [], alias: {} }

let predefinite: Opzioni = NEUTRE
/** The options a function uses when it is given none. Neutral unless a test sets its own. */
export const opzioniPredefinite = (): Opzioni => predefinite
/** For tests only: the options used when none are given. The worker always passes its own. */
export function impostaPredefinite(o: Partial<Opzioni> | null): void {
  predefinite = o ? { ...NEUTRE, ...o } : NEUTRE
}

/** Everything the worker reads from the plugin's settings, with the manifest's defaults. */
export type Impostazioni = Opzioni & {
  /** Seconds for the slow rotation of CLI reads to go all the way round: 10 to 300. */
  secondi: number
  avvisi: boolean
  /** Names shown dashed until a bot with that name exists. */
  botAttesi: string[]
  /** Path to an optional JSON state file with model, effort, context and overlaps. Empty: the source is off. */
  fileStato: string
  /** Path to the Orca CLI executable. Empty: the CLI of the Orca app (see `eseguibiliCli`), then the PATH. */
  orca: string
  /** False: every animation is stopped, whatever the system says. */
  animazioni: boolean
}

const testo = (v: unknown, massimo: number): string => (typeof v === 'string' ? v.trim().slice(0, massimo) : '')
const elenco = (v: unknown, massimo: number): string[] => [...new Set(testo(v, massimo).split(',').map((n) => n.trim()).filter(Boolean))].slice(0, 40)

/** From the raw settings (the keys of the manifest) to what the code uses. Anything missing or odd takes the default. */
export function impostazioniDa(s: Record<string, unknown> | null | undefined): Impostazioni {
  const g = s ?? {}
  const secondi = Number(g.refreshSeconds)
  return {
    codaBot: testo(g.queueBot, 80),
    leggiTitoli: g.titleFormat !== false,
    corsie: elenco(g.laneOrder, 600),
    alias: {},
    secondi: Number.isFinite(secondi) ? Math.min(300, Math.max(10, Math.round(secondi))) : 20,
    avvisi: g.notifications !== false,
    botAttesi: elenco(g.expectedBots, 200),
    fileStato: testo(g.stateFile, 400),
    orca: testo(g.orcaCli, 400),
    animazioni: g.animations !== 'off'
  }
}

/** The overrides, worker side (`src/edizione.ts`). Every field is optional: an empty object is the plugin as it is. */
export type Edizione = {
  plugin?: string
  voce?: string
  comando?: string
  chiavi?: readonly string[]
  impostazioni?: (grezze: Record<string, unknown>) => Impostazioni
  mittente?: string
  oggettoScelta?: (numero: number) => string
  corpoScelta?: (x: { numero: number; titolo: string; chiede: string; indice: number; quante: number; lettera: string; etichetta: string; multi: boolean; ora: string }) => string
  scelteAllaCoda?: boolean
  tuttiIServer?: boolean
  mascotteNelPannello?: boolean
  firme?: readonly { inizio: string; nome: string }[]
  testi?: { ferma: string; fermaBreve: string; nonAggiornati: string; riavvia: string; nessuna: string }
  automazioni?: (orca: any) => Promise<any[] | null>
  leggi?: (dip: any) => Promise<Record<string, unknown>>
  sessione?: (a: any, nomeBot: string | undefined) => Record<string, unknown>
  completa?: (x: any, bot: any[], progetti: any[]) => { bot: any[]; progetti: any[]; quadro: Record<string, unknown> }
  /** A register of sent queue choices shared with other processes that send them (see `RegistroScelte` in fonti.ts). */
  registro?: (casa: string) => import('./fonti').RegistroScelte
}

// ---------- Revisione e Run / 工单 ----------
// Le impostazioni della revisione e dei Run stanno in un blocco a parte: `Impostazioni` resta quella di
// sempre, così chi aggiorna non cambia il significato di niente di quello che già c'era.

export type IntervalloScansione = 'off' | '15m' | '30m' | '1h' | '6h'
export const INTERVALLI_SCANSIONE: readonly IntervalloScansione[] = ['off', '15m', '30m', '1h', '6h']

export type ImpostazioniRevisione = {
  /** Ogni quanto la scansione della coda gira da sola. `off`: solo a mano. */
  scansione: IntervalloScansione
  notificaBloccati: boolean
  notificaScaduti: boolean
  notificaFalliti: boolean
  /** Avvisa quando una conversazione entra in revisione. */
  notificaRevisione: boolean
  /** Mostra la sezione «Done» e la storia dei Run / 工单. */
  mostraCompletati: boolean
  /** Mostra l'anteprima dell'ultima risposta sulle card della revisione. */
  mostraUltimaRisposta: boolean
  includiBot: boolean
  includiServer: boolean
  /** Al primo avvio archivia in silenzio la storia come già completata. */
  seminaStorico: boolean
  cartelleNascoste: string[]
}

export const REVISIONE_NEUTRE: ImpostazioniRevisione = {
  scansione: 'off',
  notificaBloccati: true,
  notificaScaduti: true,
  notificaFalliti: true,
  notificaRevisione: true,
  mostraCompletati: false,
  mostraUltimaRisposta: true,
  includiBot: true,
  includiServer: true,
  seminaStorico: true,
  cartelleNascoste: []
}

/** Le chiavi del manifest che riguardano revisione e Run. */
export const CHIAVI_REVISIONE = [
  'queueScanEvery',
  'notifyOnBlocked',
  'notifyOnOverdue',
  'notifyOnFailed',
  'notifyOnReviewReady',
  'showCompleted',
  'showLastReply',
  'includeBots',
  'includeRemoteHosts',
  'seedExistingDoneOnFirstRun',
  'hiddenWorkspaces'
] as const

/** Dalle impostazioni grezze a quelle di revisione: valori mancanti o strani prendono il default. */
export function impostazioniRevisioneDa(s: Record<string, unknown> | null | undefined): ImpostazioniRevisione {
  const g = s ?? {}
  const intervallo = typeof g.queueScanEvery === 'string' && (INTERVALLI_SCANSIONE as readonly string[]).includes(g.queueScanEvery) ? (g.queueScanEvery as IntervalloScansione) : REVISIONE_NEUTRE.scansione
  const booleano = (v: unknown, predefinito: boolean): boolean => (typeof v === 'boolean' ? v : predefinito)
  return {
    scansione: intervallo,
    notificaBloccati: booleano(g.notifyOnBlocked, true),
    notificaScaduti: booleano(g.notifyOnOverdue, true),
    notificaFalliti: booleano(g.notifyOnFailed, true),
    notificaRevisione: booleano(g.notifyOnReviewReady, true),
    mostraCompletati: booleano(g.showCompleted, false),
    mostraUltimaRisposta: booleano(g.showLastReply, true),
    includiBot: booleano(g.includeBots, true),
    includiServer: booleano(g.includeRemoteHosts, true),
    seminaStorico: booleano(g.seedExistingDoneOnFirstRun, true),
    cartelleNascoste: parseCartelle(g.hiddenWorkspaces)
  }
}

function parseCartelle(raw: unknown): string[] {
  if (typeof raw !== 'string') return []
  return [...new Set(raw.split(/[,，\n]+/).map((s) => s.trim()).filter(Boolean))].slice(0, 40)
}

/** Millisecondi tra una scansione e l'altra; 0 per `off`. */
export function intervalloScansioneMs(intervallo: IntervalloScansione): number {
  switch (intervallo) {
    case '15m':
      return 15 * 60_000
    case '30m':
      return 30 * 60_000
    case '1h':
      return 60 * 60_000
    case '6h':
      return 6 * 60 * 60_000
    default:
      return 0
  }
}

// ---------- Usage / Context Insights ----------

export type FasciaUso = 'today' | '7d' | '30d'
export const FASCE_USO: readonly FasciaUso[] = ['today', '7d', '30d']
export type GranularitaTrend = 'step' | 'turn'
export type ModalitaTrend = 'total' | 'change'
export type OrdineStrumenti = 'time' | 'name' | 'count'
export type OrdineFile = 'recent' | 'name' | 'count'

export type ImpostazioniUso = {
  /** La fascia mostrata all'apertura: oggi, ultimi 7 giorni o ultimi 30 giorni. */
  fasciaPredefinita: FasciaUso
  /** USD per milione di token di input. 0: tariffa non impostata, il costo resta sconosciuto. */
  tariffaInput: number
  /** USD per milione di token di output. 0: tariffa non impostata, il costo resta sconosciuto. */
  tariffaOutput: number
  /** Granularità predefinita del Trend: passi (step) o turni (turn). */
  granularitaTrend: GranularitaTrend
  /** Modalità predefinita del Trend: Total (cumulativo) o Delta (per passo/turno). */
  modalitaTrend: ModalitaTrend
  /** Mostra la sezione Fleet (agenti vivi e deleghe registrate) nella vista Usage. */
  fleetVisibile: boolean
  /** Ordine degli strumenti nel dettaglio: per tempo, per nome o per numero di chiamate. */
  ordineStrumenti: OrdineStrumenti
  /** Ordine dei file toccati: per attività recente, per nome o per numero di tocchi. */
  ordineFile: OrdineFile
}

export const USO_NEUTRE: ImpostazioniUso = {
  fasciaPredefinita: '7d',
  tariffaInput: 0,
  tariffaOutput: 0,
  granularitaTrend: 'step',
  modalitaTrend: 'total',
  fleetVisibile: true,
  ordineStrumenti: 'time',
  ordineFile: 'recent'
}

/** Le chiavi del manifest che riguardano Usage. */
export const CHIAVI_USO = [
  'usageDefaultRange',
  'usageInputUsdPerM',
  'usageOutputUsdPerM',
  'usageTrendGranularity',
  'usageTrendMode',
  'usageFleetVisible',
  'usageToolOrder',
  'usageFileOrder'
] as const

const numeroNonNegativo = (v: unknown, predefinito: number): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) && n >= 0 ? Math.min(100_000, Math.round(n * 1_000_000) / 1_000_000) : predefinito
}

export function impostazioniUsoDa(s: Record<string, unknown> | null | undefined): ImpostazioniUso {
  const g = s ?? {}
  const enumDi = <T extends string>(v: unknown, valori: readonly T[], predefinito: T): T => (typeof v === 'string' && (valori as readonly string[]).includes(v) ? (v as T) : predefinito)
  const booleano = (v: unknown, predefinito: boolean): boolean => (typeof v === 'boolean' ? v : predefinito)
  return {
    fasciaPredefinita: enumDi(g.usageDefaultRange, FASCE_USO, USO_NEUTRE.fasciaPredefinita),
    tariffaInput: numeroNonNegativo(g.usageInputUsdPerM, USO_NEUTRE.tariffaInput),
    tariffaOutput: numeroNonNegativo(g.usageOutputUsdPerM, USO_NEUTRE.tariffaOutput),
    granularitaTrend: enumDi(g.usageTrendGranularity, ['step', 'turn'] as const, USO_NEUTRE.granularitaTrend),
    modalitaTrend: enumDi(g.usageTrendMode, ['total', 'change'] as const, USO_NEUTRE.modalitaTrend),
    fleetVisibile: booleano(g.usageFleetVisible, USO_NEUTRE.fleetVisibile),
    ordineStrumenti: enumDi(g.usageToolOrder, ['time', 'name', 'count'] as const, USO_NEUTRE.ordineStrumenti),
    ordineFile: enumDi(g.usageFileOrder, ['recent', 'name', 'count'] as const, USO_NEUTRE.ordineFile)
  }
}
