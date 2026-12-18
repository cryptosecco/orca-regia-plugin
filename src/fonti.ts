// Le fonti fuori dall'API dei plugin: la CLI di Orca (bot, schede, messaggi, automazioni), un file
// di stato facoltativo (modello, sforzo, contesto, cache, file toccati, incroci: spento se non se ne
// indica uno) e, nelle case dei bot, i bot.json (quale foto profilo hanno in Orca) e l'immagine di chi ne ha caricata una.
//
// In lettura, con le eccezioni volute e solo su clic esplicito: la scelta su una domanda della coda
// (`scelta` / `sceltaChat`, spenta finché non la si accende), la pulizia degli agenti finiti di un bot
// (`rilasciaOperaio`, `chiudiTerminale`), e la pulizia dei messaggi di orchestrazione (`azzeraMessaggi`,
// globale e distruttiva). I comandi sono un elenco fisso scritto qui sotto (`COMANDI`); nessun comando
// parte mai da un giro di lettura.
//
// Una sola lettura fuori da lì, e solo se `bot list` dà almeno un bot su un server abbinato: il `localStorage` dell'app
// di Orca (`depositoOrca`), per la foto profilo di quei bot, che la CLI non dà. Ne escono id, nome e avatar; niente altro.
//
// I server Orca abbinati sono spenti finché non si accendono dal menu «Paired servers» del pannello. Accesi, lo stesso
// elenco di comandi va anche a loro (`--environment <nome>`): quello che riguarda un bot, letture e scelte, va al
// computer dove quel bot vive, o non parte.
import { EDIZIONE } from './edizione'
import { execFile } from 'node:child_process'
import { watch } from 'node:fs'
import { lstat, open, readdir, readFile, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { posix, win32 } from 'node:path'
import { botDeiServer, INIZIO_CHIAVI, soloBotDeiServer, vociDelRegistro, vociDellaTabella, type BotDiServer, type Voce } from './deposito'
import { avatarDi, botUnici, leggiAgente, leggiSforzo, NOME_SERVER, oggettoScelta, serverDi, serverLetto, serverNoti, type CliGrezza, type FotoBot, type FotoSua, type ServerNoto, type SforzoWorker, type StatoLetto } from './norma'
import type { SceltaInviata } from './protocol'

/** Gli unici comandi che il plugin lancia. `{bot}` è l'id di un bot preso da `bot list`: il nome può cambiare e portare un'emoji, l'id no. */
export const COMANDI = {
  bot: ['bot', 'list'],
  item: ['bot', 'item', 'list', '--bot', '{bot}'],
  lavori: ['bot', 'work', 'list', '--bot', '{bot}'],
  chat: ['bot', 'chats', '--bot', '{bot}'],
  schede: ['worktree', 'ps', '--limit', '300'],
  automazioni: ['automations', 'list'],
  posta: ['orchestration', 'inbox', '--limit', '40', '--full'],
  // I worker di orchestrazione con lo stato della loro consegna: dice quali agenti sono stati avviati, e com'è finita.
  operai: ['orchestration', 'worker-list'],
  // Lo sforzo (effort) con cui Orca ha avviato il worker di una consegna (`{consegna}`, un id dato da `worker-list`):
  // `launch.effective` della risposta. In sottofondo, una volta per consegna, solo per le consegne di questo computer che
  // `worker-list` elenca con l'agente (vedi `chiediSforzi`).
  sforzo: ['orchestration', 'worker-show', '--dispatch', '{consegna}', '--full'],
  // Un item della coda letto un attimo prima di mandare una scelta: la domanda è ancora quella? `{item}` è il suo numero.
  item1: ['bot', 'item', 'show', '{item}'],
  // I soli comandi che scrivono: una scelta della coda, al bot scelto nel menu «Send choices to»
  // (`{bot}`), come messaggio di stato. `scelta` va nella chat dell'item `{item}`, quando l'item è di quel
  // bot; `sceltaChat` nella sua chat Home, quando l'item è di un altro bot (con la coda di tutti i bot).
  // Il corpo arriva sullo standard input (`--body-file -`), mai sulla riga di comando.
  scelta: ['orchestration', 'send', '--from', EDIZIONE.mittente ?? 'regia', '--to', 'bot:{bot}', '--item', '{item}', '--type', 'status', '--subject', '{oggetto}', '--body-file', '-'],
  ...(EDIZIONE.scelteAllaCoda ? {} : { sceltaChat: ['orchestration', 'send', '--from', EDIZIONE.mittente ?? 'regia', '--to', 'bot:{bot}', '--type', 'status', '--subject', '{oggetto}', '--body-file', '-'] }),
  // Run / 工单: letture della vista Runs, della scansione della coda e del dettaglio (solo su richiesta).
  runList: ['orchestration', 'run-list', '--limit', '{limite}', '--full'],
  runShow: ['orchestration', 'run-show', '--id', '{run}', '--full'],
  taskList: ['orchestration', 'task-list', '--run', '{run}', '--full'],
  workerRead: ['orchestration', 'worker-read', '--dispatch', '{consegna}', '--limit', '{limite}', '--full'],
  operaiRun: ['orchestration', 'worker-list', '--run', '{run}', '--limit', '100', '--full'],
  operaiFull: ['orchestration', 'worker-list', '--limit', '100', '--full'],
  postaFull: ['orchestration', 'inbox', '--limit', '100', '--full'],
  // Sessioni e chat di Bot: letture della revisione.
  agenti: ['agent', 'list'],
  letturaAgente: ['agent', 'read', '--id', '{sessione}', '--limit', '100'],
  chatBot: ['bot', 'chats', '--bot', '{botNome}', '--all'],
  // Altre letture già usate da Regia o dal dottore.
  stato: ['status'],
  progetti: ['project', 'list'],
  terminali: ['terminal', 'list', '--limit', '10000'],
  installati: ['agent', 'installed'],
  schedePs: ['worktree', 'ps', '--limit', '200'],
  mostraOperaio: ['orchestration', 'worker-show', '--dispatch', '{consegna}', '--full'],
  mostraTerminale: ['terminal', 'show', '--terminal', '{terminale}'],
  // Scritture della revisione e dei Run: SOLO su clic esplicito della persona, mai da un giro.
  rispostaMessaggio: ['orchestration', 'reply', '--id', '{messaggio}', '--body', '{testo}', '--full'],
  rivaluta: ['orchestration', 'send', '--run', '{run}', '--to', 'run:{run}', '--from', 'run:{run}', '--type', 'question', '--subject', 'Conditions may be ready, reassess', '--body', 'Conditions may be ready, reassess', '--payload', '{payload}', '--full'],
  rispostaSessione: ['agent', 'send', '--id', '{sessione}', '--text', '{testo}'],
  apriChatBot: ['bot', 'chats', 'open', '--chat={chat}', '--bot={botNome}', '--focus'],
  // Riapre una chat di Bot chiusa prima di mandarle una risposta.
  riapriChatBot: ['bot', 'chats', 'open', '--chat={chat}', '--bot={botNome}'],
  // Pulizia esplicita degli agenti finiti di un bot (solo da un clic confermato nel pannello):
  // rilascia il terminale di un worker supervisionato concluso, oppure chiude un terminale `term_...`.
  rilasciaOperaio: ['orchestration', 'worker-release', '--dispatch', '{consegna}'],
  chiudiTerminale: ['terminal', 'close', '--terminal', '{terminale}'],
  // Pulizia globale dei messaggi di orchestrazione (`orca orchestration reset --messages`): cancella
  // TUTTI i messaggi di quel computer/server, non solo quelli di run_unbound. Solo dopo conferma esplicita.
  azzeraMessaggi: ['orchestration', 'reset', '--messages']
} as const
export type NomeComando = keyof typeof COMANDI

/** L'id di un bot è un UUID: solo così entra in un comando. */
export const ID_BOT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** L'id di una consegna come lo dà `worker-list` (`ctx_…`): lettere, cifre, `_` e `-`, mai un `-` in testa. Solo così entra in un comando. */
export const ID_CONSEGNA = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/
/** L'handle di un terminale `worktree ps` (`term_…`), mai di una chat strutturata (`orca_session_id:…`). */
export const ID_TERMINALE = /^term_[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/
/** Dove Orca mette la sua CLI su macOS: solo lì si prova, dopo il percorso delle impostazioni e prima di `orca` nel PATH. */
export const ORCA_APP = '/Applications/Orca.app/Contents/Resources/bin/orca'
/** La macchina su cui gira il worker, per quanto serve a trovare la CLI. Le prove ne passano una finta. */
export type Posto = {
  sistema: NodeJS.Platform
  ambiente: Record<string, string | undefined>
  /** La cartella `resources` dell'Orca che ha avviato il worker (Electron la dà in `process.resourcesPath`). */
  risorse?: string
  /** L'eseguibile che fa girare il worker. */
  eseguibile?: string
  /** Lo script con cui il worker è partito: dentro un'Orca installata sta in `…/app.asar.unpacked/…`. */
  script?: string
}
export const postoVero = (): Posto => ({ sistema: process.platform, ambiente: process.env, risorse: (process as { resourcesPath?: string }).resourcesPath, eseguibile: process.execPath, script: process.argv[1] })
/** Le case dei bot di Orca: in ognuna un bot.json e, se il bot ha caricato un'immagine, il suo avatar.png. Si leggono e basta. */
export const CASE_BOT = '~/.orca/bots'
/**
 * L'immagine di un bot che in Orca ha un avatar caricato (`upload:…`), nella sua casa: solo questi nomi,
 * in quest'ordine. `avatar.png` è il file che mostra Orca (512 px); i `pfp.*` sono solo il ripiego se manca.
 */
export const NOMI_PFP = ['avatar.png', 'pfp.png', 'pfp.svg', 'pfp.jpg'] as const
/** I file di una casa di bot che cambiano la sua faccia: quando cambiano, il pannello si aggiorna. */
export const FILE_DI_CASA = /^(bot\.json|avatar\.png|pfp\.(png|svg|jpg))$/
/**
 * Dove l'app di Orca tiene le sue mascotte, su questa macchina. Il plugin non le porta con sé: le legge
 * da qui, dall'Orca di chi lo usa, come legge l'immagine caricata di un bot. Se la cartella non c'è
 * (un altro sistema, un'altra versione) il bot resta con l'icona disegnata.
 * Le posizioni dipendono dal sistema: macOS ha un solo percorso noto. Su Windows prima l'Orca che ha
 * avviato il worker, dovunque sia installata (`resources`, o la cartella accanto al suo eseguibile), poi
 * sotto `%LOCALAPPDATA%\Programs` (per utente) e `Program Files`: Orca non passa `ProgramFiles` ai
 * worker, quindi lì si arriva per la prima via. Si provano nell'ordine e vince la prima che contiene il file.
 */
export function mascotteOrca(
  platform: NodeJS.Platform = process.platform,
  env: Record<string, string | undefined> = process.env,
  risorse = (process as { resourcesPath?: string }).resourcesPath,
  eseguibile = process.execPath
): readonly string[] {
  if (platform === 'win32') {
    const installate = [env.LOCALAPPDATA && `${env.LOCALAPPDATA}\\Programs\\orca`, env.ProgramFiles && `${env.ProgramFiles}\\orca`, env['ProgramFiles(x86)'] && `${env['ProgramFiles(x86)']}\\orca`]
    const radici = [risorse, eseguibile ? win32.join(win32.dirname(eseguibile), 'resources') : '', ...installate.map((x) => x && `${x}\\resources`)].filter((x): x is string => Boolean(x))
    return [...new Set(radici.map((r) => `${r}\\app.asar.unpacked\\out\\renderer\\assets`))]
  }
  return ['/Applications/Orca.app/Contents/Resources/app.asar.unpacked/out/renderer/assets']
}
/** La lista di questa macchina, calcolata una volta: con `LOCALAPPDATA` rimesso dove il worker non lo riceve. */
export const MASCOTTE_ORCA = mascotteOrca(process.platform, envPerLaCli())
/** Il file di una mascotte dentro Orca: l'id (una lettera e una cifra), un trattino, l'impronta, `.svg`. */
const FILE_MASCOTTA = /^([A-Z][0-9])-[A-Za-z0-9_-]{6,12}\.svg$/
/** Un SVG da mostrare come immagine non deve portare codice né risorse esterne. */
const SVG_VIETATO = /<script|<foreignObject|\son[a-z]+\s*=|href\s*=\s*["'](?!#)|url\(\s*["']?(?!#)/i
/** Una foto più grande non viene letta. */
export const MASSIMO_PFP = 1024 * 1024

/**
 * La sandbox degli audit, se su questa macchina c'è: `attive/<id>.json` per ogni prova in corso,
 * `registri/<…>.log` per quelle finite (formato nel README, «The audit sandbox»). Per la Regia è sola
 * lettura: qui non si scrive, non si cancella e non si lancia niente. Il percorso è fisso e non è
 * un'impostazione: un'impostazione nuova farebbe chiedere di nuovo l'approvazione a chi ha già il plugin.
 * Se la cartella non c'è, non si legge e non si guarda nient'altro.
 */
export const SANDBOX = '~/orca/sandbox'
/** Un file di stato è piccolo (mezzo kB); uno più grande non è un file di stato. */
export const MASSIMO_STATO = 64 * 1024
/** Un registro ha le sezioni già tagliate da sandbox.sh; oltre questa misura non viene letto. */
export const MASSIMO_REGISTRO = 512 * 1024
const MASSIMO_PROVE = 40
const NOME_STATO = /^[A-Za-z0-9][A-Za-z0-9._-]{0,159}\.json$/
const NOME_REGISTRO = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}\.log$/

/** Quanto si aspetta la CLI, per ogni comando in lettura. Le prove ne passano una più corta a `bot list` (`scadenzaBotMs`). */
export const SCADENZA_PREDEFINITA_MS = 10_000
/** Dopo che `bot list` o la lettura di un bot non hanno risposto, per quanto non li si richiede: ogni giro costerebbe la scadenza intera. */
export const RIPROVA_BOT_MS = 60_000

/** La chiave di una scelta presa prima di mandarla, o perché non si può prendere. */
export type Presa =
  | { libera: true; partita: () => Promise<void>; forse: () => Promise<void>; lascia: () => Promise<void> }
  | { libera: false; gia?: SceltaInviata; motivo?: string }

/**
 * Un registro delle scelte della coda condiviso tra più processi che le mandano: la stessa scelta (stessa
 * chiave) parte da uno solo, e una di cui non si sa se è partita non si rimanda finché la domanda è aperta.
 * Facoltativo: senza, vale solo la memoria del worker.
 */
export type RegistroScelte = {
  /** Le scelte che risultano partite, per chiave. */
  leggi: () => Promise<Record<string, SceltaInviata>>
  /** Segna come partita una scelta mandata prima che ci fosse il registro. */
  ricorda: (chiave: string, scelta: SceltaInviata) => Promise<void>
  /** Prima di mandare: prende la chiave. */
  prendi: (chiave: string, scelta: SceltaInviata) => Promise<Presa>
  /**
   * Toglie le scelte per cui `daTogliere` dice sì (la loro domanda non è più aperta). Restituisce le chiavi di
   * quelle che stanno ancora partendo: si tolgono più tardi.
   */
  dimentica: (daTogliere: (chiave: string, quando: number) => boolean) => Promise<string[]>
  /** Il worker dice, a ogni giro, che usa questo registro. */
  presenza: () => Promise<void>
  /** Qualcuno lo ha detto da poco? */
  presenzaRecente: () => Promise<boolean>
}

export type Dipendenze = {
  casa: string
  /** Su che macchina si cerca la CLI. Senza: quella vera. */
  posto?: Posto
  /** Quel processo c'è ancora? Serve a scartare il file di stato rimasto dopo un `kill -9`. Non manda segnali. */
  vivo: (pid: number) => boolean
  adesso: () => number
  /** Lancia `orca <argomenti> --json` e restituisce il testo stampato. */
  lancia: (eseguibile: string, argomenti: string[], scadenzaMs?: number) => Promise<string>
  /** Come `lancia`, ma scrive `ingresso` sullo standard input del comando. Solo per `scelta` e `sceltaChat`. */
  lanciaCon: (eseguibile: string, argomenti: string[], ingresso: string) => Promise<string>
  leggiFile: (percorso: string) => Promise<string>
  /** I nomi dentro una cartella. */
  elenca: (cartella: string) => Promise<string[]>
  /** Cos'è un percorso, senza seguire i collegamenti: un collegamento simbolico non è un file. */
  stato: (percorso: string) => Promise<{ file: boolean; byte: number; modificato: number }>
  /** Il percorso vero, con i collegamenti risolti. */
  vero: (percorso: string) => Promise<string>
  /** I byte di un file normale, al massimo `massimo`: uno più grande è un errore e non viene letto. */
  leggiByte: (percorso: string, massimo: number) => Promise<Uint8Array>
  /** I primi `massimo` byte di un file normale, anche se il file è più grande (per la testa di un log Codex). */
  leggiTesta?: (percorso: string, massimo: number) => Promise<Uint8Array>
  dopo: (ms: number, fn: () => void) => { annulla: () => void }
  /**
   * Tiene d'occhio una cartella (non quelle dentro): `cambia` riceve il nome di quello che è cambiato,
   * o null se non si sa. `guasto` avvisa che lo sguardo si è perso. Lancia un errore se la cartella non c'è.
   */
  osserva: (cartella: string, cambia: (nome: string | null) => void, guasto: () => void) => { chiudi: () => void }
  /** Il registro condiviso delle scelte, per quella cartella di casa. Assente: non ce n'è uno. */
  registro?: (casa: string) => RegistroScelte
}

/**
 * L'ambiente per la CLI. Orca avvia il worker con un ambiente ridotto, e su Windows in quell'ambiente
 * non ci sono APPDATA né LOCALAPPDATA: la CLI senza APPDATA non trova il runtime di Orca, e risponde
 * `runtime_unavailable` a ogni comando. Qui si rimmettono, se mancano; tutto il resto resta com'è.
 */
export function envPerLaCli(
  ambiente: Record<string, string | undefined> = process.env,
  casa = homedir(),
  sistema = process.platform
): Record<string, string | undefined> {
  const env = { ...ambiente }
  if (sistema === 'win32') {
    env.APPDATA ??= win32.join(casa, 'AppData', 'Roaming')
    env.LOCALAPPDATA ??= win32.join(casa, 'AppData', 'Local')
  }
  return env
}

/**
 * La CLI di Orca su Windows, se si trova. Serve il percorso intero: lanciata con un nome solo
 * (`orca`), la CLI cerca il suo comando nella cartella in cui si trova, e il worker gira dentro la
 * cartella dell'app: da lì il comando non c'è, e ogni chiamata muore con `MODULE_NOT_FOUND`.
 */
export function cliDiWindows(
  sistema = process.platform,
  risorse = (process as { resourcesPath?: string }).resourcesPath,
  eseguibile = process.execPath,
  casa = homedir()
): string[] {
  if (sistema !== 'win32') return []
  const basi = [
    risorse,
    eseguibile ? win32.join(win32.dirname(eseguibile), 'resources') : '',
    win32.join(casa, 'AppData', 'Local', 'Programs', 'orca', 'resources')
  ]
  return [...new Set(basi.filter((b): b is string => Boolean(b)).map((b) => win32.join(b, 'bin', 'orca.exe')))]
}

export function dipendenzeVere(): Dipendenze {
  return {
    casa: homedir(),
    registro: EDIZIONE.registro,
    vivo: (pid) => {
      try {
        // Il segnale 0 non arriva al processo: dice solo se esiste.
        process.kill(pid, 0)
        return true
      } catch (e) {
        // EPERM: esiste, ma è di un altro utente.
        return (e as NodeJS.ErrnoException)?.code === 'EPERM'
      }
    },
    adesso: () => Date.now(),
    lancia: (eseguibile, argomenti, scadenzaMs = SCADENZA_PREDEFINITA_MS) =>
      new Promise((ok, no) => {
        // Un comando rifiutato esce con un codice d'errore ma stampa lo stesso la sua risposta JSON: quella si tiene,
        // così si distingue «questo comando no» da «la CLI (o il server) non risponde». Fermato dalla scadenza resta un errore.
        execFile(eseguibile, argomenti, { env: envPerLaCli(), timeout: scadenzaMs, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (errore, stdout) =>
          errore && (errore.killed || errore.signal || !String(stdout ?? '').trimStart().startsWith('{')) ? no(errore) : ok(String(stdout))
        )
      }),
    lanciaCon: (eseguibile, argomenti, ingresso) =>
      new Promise((ok, no) => {
        const figlio = execFile(eseguibile, argomenti, { env: envPerLaCli(), timeout: 20_000, maxBuffer: 1024 * 1024, windowsHide: true }, (errore, stdout) =>
          // Un errore del comando stampa comunque la sua risposta JSON: chi chiama la legge per dire il motivo.
          errore && !String(stdout).trim() ? no(errore) : ok(String(stdout))
        )
        figlio.stdin?.on('error', () => {})
        figlio.stdin?.end(ingresso)
      }),
    leggiFile: (percorso) => readFile(percorso, 'utf8'),
    elenca: (cartella) => readdir(cartella),
    stato: async (percorso) => {
      const s = await lstat(percorso)
      return { file: s.isFile(), byte: s.size, modificato: Math.round(s.mtimeMs) }
    },
    vero: (percorso) => realpath(percorso),
    leggiByte: async (percorso, massimo) => {
      const f = await open(percorso, 'r')
      try {
        // La misura si rilegge sul file aperto: tra il controllo e la lettura non può cambiare sotto.
        const s = await f.stat()
        if (!s.isFile() || s.size > massimo) throw new Error('file too large or not a regular file')
        const { bytesRead, buffer } = await f.read(Buffer.alloc(s.size), 0, s.size, 0)
        return buffer.subarray(0, bytesRead)
      } finally {
        await f.close()
      }
    },
    leggiTesta: async (percorso, massimo) => {
      const f = await open(percorso, 'r')
      try {
        const { bytesRead, buffer } = await f.read(Buffer.alloc(massimo), 0, massimo, 0)
        return buffer.subarray(0, bytesRead)
      } finally {
        await f.close()
      }
    },
    osserva: (cartella, cambia, guasto) => {
      // Non tiene vivo il processo, e guarda solo: non apre né legge i file che cambiano.
      const occhio = watch(cartella, { persistent: false }, (_evento, nome) => cambia(nome === null ? null : String(nome)))
      occhio.on('error', () => {
        occhio.close()
        guasto()
      })
      return { chiudi: () => occhio.close() }
    },
    dopo: (ms, fn) => {
      const t = setTimeout(fn, ms)
      // Il timer non deve tenere vivo un processo di prova o di `plugin check`.
      t.unref?.()
      return { annulla: () => clearTimeout(t) }
    }
  }
}

/** `--environment <nome>`: il comando lo esegue quel server abbinato, non l'Orca di questo computer. Un nome che non sta in un comando lo ferma. */
function aServer(comando: string, server?: string): string[] {
  if (server === undefined || server === '') return []
  if (!NOME_SERVER.test(server)) throw new Error(`invalid server name for ${comando}`)
  return ['--environment', server]
}

export function argomentiDi(comando: NomeComando, bot?: string, server?: string): string[] {
  const modello: readonly string[] = COMANDI[comando]
  // Le scritture esplicite hanno i loro costruttori e i loro controlli: mai da un giro o da `argomentiDi`.
  if (comando === 'chiudiTerminale' || comando === 'rilasciaOperaio' || comando === 'azzeraMessaggi' || comando === 'apriChatBot' || comando === 'riapriChatBot') throw new Error(`${comando} needs its own explicit action builder`)
  // `item1`, `scelta` e `sceltaChat` hanno i loro controlli: passano solo da `argomentiCon`; `sforzo` da `argomentiSforzo`.
  if (modello.includes('{item}') || modello.includes('{oggetto}')) throw new Error(`${comando} needs argomentiCon`)
  if (modello.includes('{consegna}')) throw new Error(comando === 'sforzo' ? `${comando} needs argomentiSforzo` : `${comando} needs its own argomenti builder`)
  if (modello.some((a) => /\{(?:limite|run|sessione|botNome|messaggio|testo|payload|chat|terminale)\}/.test(a))) throw new Error(`${comando} needs its own argomenti builder`)
  if (modello.includes('{bot}')) {
    if (!bot || !ID_BOT.test(bot)) throw new Error(`invalid bot id for ${comando}`)
    return [...modello.map((a) => (a === '{bot}' ? bot : a)), ...aServer(comando, server), '--json']
  }
  return [...modello, ...aServer(comando, server), '--json']
}

/** Gli argomenti di `sforzo` (`worker-show`) per la consegna `consegna`: un id che non è un id di consegna lo ferma. */
export function argomentiSforzo(consegna: string): string[] {
  if (!ID_CONSEGNA.test(consegna)) throw new Error('invalid dispatch id for sforzo')
  return [...COMANDI.sforzo.map((a) => (a === '{consegna}' ? consegna : a)), '--json']
}

/** `terminal close --terminal <handle>`: solo da un clic confermato; un handle che non è `term_…` lo ferma. */
export function argomentiChiudiTerminale(terminale: string, server?: string): string[] {
  const handle = String(terminale ?? '').trim()
  if (!ID_TERMINALE.test(handle)) throw new Error('invalid terminal handle for terminal close')
  return [...COMANDI.chiudiTerminale.map((a) => (a === '{terminale}' ? handle : a)), ...aServer('chiudiTerminale', server), '--json']
}

/** `orchestration worker-release --dispatch <id>`: solo da un clic confermato; un id non valido lo ferma. */
export function argomentiRilasciaOperaio(consegna: string, server?: string): string[] {
  const id = String(consegna ?? '').trim()
  if (!ID_CONSEGNA.test(id)) throw new Error('invalid dispatch id for worker-release')
  return [...COMANDI.rilasciaOperaio.map((a) => (a === '{consegna}' ? id : a)), ...aServer('rilasciaOperaio', server), '--json']
}

/** `orchestration reset --messages`: solo dopo una conferma esplicita, perché cancella tutti i messaggi di quel computer. */
export function argomentiAzzeraMessaggi(server?: string): string[] {
  return [...COMANDI.azzeraMessaggi, ...aServer('azzeraMessaggi', server), '--json']
}

/** L'id di un Run: `run_…`, lettere, cifre, `_` e `-`. Solo così entra in un comando. */
export const ID_RUN = /^run_[A-Za-z0-9_-]{1,120}$/
/** Un handle di sessione: `orca_session_id:<uuid>` (o solo l'uuid). */
export const ID_SESSIONE = /^(?:orca_session_id:)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** L'id di un messaggio di orchestrazione: solo caratteri sicuri, mai in testa un `-`. */
const ID_MESSAGGIO = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,160}$/
const ID_CHAT_BOT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,120}$/
/** Un nome di bot (può avere emoji e spazi): niente caratteri di controllo, niente `-` in testa, lunghezza corta. */
const NOME_BOT = /^(?![-\s])[^\p{Cc}]{1,160}$/u

function valoreSicuro(nome: string, valore: unknown): string {
  const clean = String(valore ?? '').trim()
  if (!clean || clean.startsWith('-') || /[\x00-\x1f\x7f]/.test(clean) || clean.length > 400) throw new Error(`invalid ${nome}`)
  return clean
}

/** Testo che la persona scrive (risposta, messaggio): niente controlli se non a capo e tab, entro 8000 caratteri. */
function testoUtente(testo: unknown): string {
  const clean = String(testo ?? '').trim()
  if (!clean) throw new Error('empty text')
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(clean)) throw new Error('invalid characters in text')
  return clean.slice(0, 8000)
}

function limiteIntero(limite: unknown, predefinito: number, massimo = 200): string {
  const n = typeof limite === 'number' && Number.isFinite(limite) ? Math.trunc(limite) : predefinito
  return String(Math.min(massimo, Math.max(1, n)))
}

const runValido = (runId: string): string => {
  const clean = String(runId ?? '').trim()
  if (!ID_RUN.test(clean)) throw new Error('invalid run id')
  return clean
}

const sessioneValida = (sessione: string): string => {
  const clean = String(sessione ?? '').trim()
  if (!ID_SESSIONE.test(clean)) throw new Error('invalid session id')
  return clean.startsWith('orca_session_id:') ? clean : `orca_session_id:${clean}`
}

const chatValida = (chat: string): string => {
  const clean = String(chat ?? '').trim()
  if (!ID_CHAT_BOT.test(clean)) throw new Error('invalid bot chat id')
  return clean
}

const nomeBotValido = (nome: string): string => {
  const clean = String(nome ?? '').trim()
  if (!NOME_BOT.test(clean)) throw new Error('invalid bot name')
  return clean
}

/** `orchestration run-list --limit <N> --full --json`. */
export function argomentiRunList(limite = 40, server?: string): string[] {
  return [...COMANDI.runList.map((a) => (a === '{limite}' ? limiteIntero(limite, 40, 200) : a)), ...aServer('runList', server), '--json']
}

/** `orchestration run-show --id <id> --full --json`. */
export function argomentiRunShow(runId: string, server?: string): string[] {
  return [...COMANDI.runShow.map((a) => (a === '{run}' ? runValido(runId) : a)), ...aServer('runShow', server), '--json']
}

/** `orchestration task-list --run <id> --full --json`. */
export function argomentiTaskList(runId: string, server?: string): string[] {
  return [...COMANDI.taskList.map((a) => (a === '{run}' ? runValido(runId) : a)), ...aServer('taskList', server), '--json']
}

/** `orchestration worker-read --dispatch <id> --limit <N> --full --json` (+ `--cursor` per la storia). */
export function argomentiWorkerRead(dispatch: string, limite = 32, server?: string, cursor?: string): string[] {
  if (!ID_CONSEGNA.test(dispatch)) throw new Error('invalid dispatch id for worker-read')
  const base = COMANDI.workerRead.map((a) => (a === '{consegna}' ? dispatch : a === '{limite}' ? limiteIntero(limite, 32, 200) : a))
  return [...base, ...(cursor ? ['--cursor', valoreSicuro('cursor', cursor)] : []), ...aServer('workerRead', server), '--json']
}

/** `orchestration worker-list --run <id> --limit 100 --full --json`. */
export function argomentiOperaiRun(runId: string, server?: string): string[] {
  return [...COMANDI.operaiRun.map((a) => (a === '{run}' ? runValido(runId) : a)), ...aServer('operaiRun', server), '--json']
}

/** `agent list --json`. */
export function argomentiAgenti(server?: string): string[] {
  return [...COMANDI.agenti, ...aServer('agenti', server), '--json']
}

/** `agent read --id orca_session_id:<id> --limit <N> --json`. */
export function argomentiLetturaAgente(sessione: string, limite = 100, server?: string): string[] {
  const ref = sessioneValida(sessione)
  return [...COMANDI.letturaAgente.map((a) => (a === '{sessione}' ? ref : a === '100' ? limiteIntero(limite, 100, 200) : a)), ...aServer('letturaAgente', server), '--json']
}

/** `bot chats --bot <name> --all --json`. */
export function argomentiChatBot(nomeBot: string, server?: string): string[] {
  return [...COMANDI.chatBot.map((a) => (a === '{botNome}' ? nomeBotValido(nomeBot) : a)), ...aServer('chatBot', server), '--json']
}

/** `orchestration reply --id <msg> --body <text> --full --json`: solo su clic esplicito. */
export function argomentiRispostaMessaggio(messaggio: string, testo: string, runId?: string, server?: string): string[] {
  const id = valoreSicuro('message id', messaggio)
  if (!ID_MESSAGGIO.test(id)) throw new Error('invalid message id')
  const args = COMANDI.rispostaMessaggio.map((a) => (a === '{messaggio}' ? id : a === '{testo}' ? testoUtente(testo) : a))
  if (runId) args.push('--run', runValido(runId))
  return [...args, ...aServer('rispostaMessaggio', server), '--json']
}

/** `orchestration send` con `question` al Router del Run: solo su clic esplicito. */
export function argomentiRivaluta(runId: string, payload: string, server?: string): string[] {
  const run = runValido(runId)
  const dati = valoreSicuro('payload', payload)
  return [...COMANDI.rivaluta.map((a) => (a === '{run}' ? run : a === '{payload}' ? dati : a)), ...aServer('rivaluta', server), '--json']
}

/** `agent send --id orca_session_id:<id> --text <text> --json`: solo su clic esplicito. */
export function argomentiRispostaSessione(sessione: string, testo: string, server?: string): string[] {
  const ref = sessioneValida(sessione)
  return [...COMANDI.rispostaSessione.map((a) => (a === '{sessione}' ? ref : a === '{testo}' ? testoUtente(testo) : a)), ...aServer('rispostaSessione', server), '--json']
}

/** Apre (o riapre) la chat di un Bot: clic esplicito, o prima di una risposta rapida. */
export function argomentiApriChatBot(chat: string, nomeBot: string, opzioni: { focus?: boolean; riapri?: boolean; server?: string } = {}): string[] {
  const modello = opzioni.riapri || opzioni.focus === false ? COMANDI.riapriChatBot : COMANDI.apriChatBot
  const args = modello.map((a) => (a.includes('{chat}') ? a.replace('{chat}', chatValida(chat)) : a.includes('{botNome}') ? a.replace('{botNome}', nomeBotValido(nomeBot)) : a))
  return [...args, ...aServer('apriChatBot', opzioni.server), '--json']
}

/** Comandi di sola lettura senza segnaposto, con l'eventuale server abbinato. */
export function argomentiSemplice(comando: 'stato' | 'progetti' | 'terminali' | 'installati' | 'schedePs' | 'operaiFull' | 'postaFull', server?: string): string[] {
  return [...COMANDI[comando], ...aServer(comando, server), '--json']
}

/** Il numero di un item, per i comandi: un intero positivo e basta. */
const NUMERO_ITEM = /^[1-9][0-9]{0,8}$/

/**
 * Gli argomenti di `item1`, `scelta` e `sceltaChat`, coi segnaposto riempiti e controllati: il bot è un
 * UUID, l'item un numero, l'oggetto è quello di `messaggioScelta` (testo fisso col numero dell'item).
 * Nient'altro entra.
 */
export function argomentiCon(comando: 'item1' | 'scelta' | 'sceltaChat', valori: { bot?: string; item: number; oggetto?: string; server?: string }): string[] {
  const item = String(valori.item)
  if (!NUMERO_ITEM.test(item)) throw new Error(`invalid item number for ${comando}`)
  if (comando !== 'item1' && (!valori.bot || !ID_BOT.test(valori.bot))) throw new Error(`invalid bot id for ${comando}`)
  if (comando !== 'item1' && valori.oggetto !== oggettoScelta(valori.item)) throw new Error(`unexpected subject for ${comando}`)
  const modello: readonly string[] | undefined = COMANDI[comando]
  if (!modello) throw new Error(`${comando} is not a command`)
  return [...modello.map((a) => (a === '{item}' ? item : a === 'bot:{bot}' ? `bot:${valori.bot}` : a === '{oggetto}' ? String(valori.oggetto) : a)), ...aServer(comando, valori.server), '--json']
}

/**
 * La CLI di Orca su Linux, dove si chiama `orca-ide`: un `orca` nel PATH è il lettore di schermo di GNOME, e non si
 * lancia mai. In ordine: lo script che Orca tiene nella cartella dei suoi dati (`ORCA_USER_DATA_PATH`, che Orca dà
 * ai worker dalla 1.4.280, e `~/.config/orca` per quelle prima), la CLI dentro l'app installata, `~/.local/bin`.
 */
export function cliDiLinux(
  casa = homedir(),
  sistema = process.platform,
  ambiente: Record<string, string | undefined> = process.env,
  risorse = (process as { resourcesPath?: string }).resourcesPath,
  script = process.argv[1]
): string[] {
  if (sistema !== 'linux') return []
  const dati = ambiente.ORCA_USER_DATA_PATH?.trim()
  const appDaScript = script?.includes('/app.asar.unpacked/') ? script.slice(0, script.indexOf('/app.asar.unpacked/')) : ''
  const radici = [risorse, appDaScript, '/opt/Orca/resources', '/opt/orca-ide/resources', '/opt/orca/resources', '/usr/lib/orca-ide'].filter((r): r is string => Boolean(r))
  return [
    ...new Set([
      ...(dati ? [dati] : []).concat(posix.join(casa, '.config', 'orca')).map((d) => posix.join(d, 'linux-orca-cli-shim', 'orca')),
      ...radici.flatMap((r) => [posix.join(r, 'bin', 'orca-ide'), posix.join(r, 'bin', 'orca')]),
      posix.join(casa, '.local', 'bin', 'orca-ide')
    ])
  ]
}

/**
 * Gli eseguibili della CLI da provare, in ordine, per i giri in lettura e per una scelta: quello delle impostazioni,
 * la CLI dell'app (`ORCA_APP` solo su macOS, `orca.exe` col percorso intero su Windows, `cliDiLinux` su Linux), poi
 * il nome nel PATH: `orca`, su Linux `orca-ide`.
 */
export function eseguibiliCli(percorsoOrca: string, casa: string, posto: Posto = postoVero()): string[] {
  const { sistema, ambiente, risorse, eseguibile, script } = posto
  const dellApp =
    sistema === 'linux' ? cliDiLinux(casa, sistema, ambiente, risorse ?? '', script ?? '') : sistema === 'win32' ? cliDiWindows(sistema, risorse ?? '', eseguibile ?? '', casa) : sistema === 'darwin' ? [ORCA_APP] : []
  return [...new Set([percorsoOrca.trim() && espandi(percorsoOrca.trim(), casa), ...dellApp, sistema === 'linux' ? 'orca-ide' : 'orca'].filter(Boolean))] as string[]
}

/** L'eseguibile della CLI per un comando fuori dai giri: quello che ha appena risposto ai giri in lettura, o il primo dell'elenco. */
export function eseguibileBuono(dip: Dipendenze, percorsoOrca: string, mem: MemoriaCli): string {
  const tutti = eseguibiliCli(percorsoOrca, dip.casa, dip.posto)
  return mem.buono && tutti.includes(mem.buono) ? mem.buono : tutti[0]
}

/** Un item letto adesso (`bot item show <numero>`) dal computer che lo ha (`server`: un server abbinato), o un errore. */
export async function leggiItem(dip: Dipendenze, eseguibile: string, numero: number, server?: string): Promise<any> {
  const dati = JSON.parse(await dip.lancia(eseguibile, argomentiCon('item1', { item: numero, server })))
  if (!dati?.ok) throw new Error(String(dati?.error?.message ?? dati?.error?.code ?? 'response not ok'))
  return dati.result?.item ?? null
}

/** Come finisce il motivo di un invio che forse è arrivato lo stesso. */
export const FORSE = 'Check the chat before trying again: the choice may have reached it.'

/** Il motivo di un invio non riuscito, per lo schermo: corto, su una riga. */
const motivoCorto = (t: unknown): string => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 160).replace(/[.\s]+$/, '')

/**
 * Manda la scelta al bot: un solo tentativo, con un solo eseguibile, perché un secondo tentativo dopo un
 * invio riuscito a metà la manderebbe due volte. `nellItem`: nella chat dell'item (l'item è di quel bot; così
 * se non si dice), altrimenti nella sua chat Home. Restituisce null se Orca l'ha presa, altrimenti cosa dire: «non è partito
 * niente» quando Orca l'ha rifiutata o il comando non è partito, «forse è partita» quando il comando è stato
 * fermato a metà o ha risposto qualcosa che non si legge.
 */
export async function mandaScelta(dip: Dipendenze, eseguibile: string, x: { bot: string; numero: number; oggetto: string; corpo: string; nellItem?: boolean; server?: string }): Promise<string | null> {
  const forse = FORSE
  let testo: string
  try {
    testo = await dip.lanciaCon(eseguibile, argomentiCon(x.nellItem === false ? 'sceltaChat' : 'scelta', { bot: x.bot, item: x.numero, oggetto: x.oggetto, server: x.server }), x.corpo)
  } catch (errore) {
    const e = errore as NodeJS.ErrnoException & { killed?: boolean; signal?: string | null }
    if (e?.killed || e?.signal) return `Orca did not answer in time. ${forse}`
    return `${motivoCorto(e?.message ?? errore)}. Nothing was sent.`
  }
  try {
    const dati = JSON.parse(testo)
    return dati?.ok ? null : `${motivoCorto(dati?.error?.message ?? dati?.error?.code ?? 'Orca did not take it')}. Nothing was sent.`
  } catch {
    return `Orca answered something unreadable. ${forse}`
  }
}

export const espandi = (percorso: string, casa: string): string =>
  percorso === '~' ? casa : percorso.startsWith('~/') ? casa + percorso.slice(1) : percorso

/** Un comando, con il primo eseguibile che risponde. Restituisce `result`. */
async function comando(dip: Dipendenze, eseguibili: string[], nome: NomeComando, bot?: string, scadenzaMs?: number, server?: string): Promise<any> {
  // Dentro una funzione async: degli argomenti che non vanno diventano un errore della promessa, come prima.
  return chiama(dip, eseguibili, argomentiDi(nome, bot, server), scadenzaMs)
}

/** Degli argomenti già pronti e controllati, con il primo eseguibile che risponde. Restituisce `result`. */
async function chiama(dip: Dipendenze, eseguibili: string[], argomenti: string[], scadenzaMs?: number): Promise<any> {
  let ultimo: unknown = new Error('no orca executable found')
  for (const eseguibile of eseguibili) {
    try {
      const dati = JSON.parse(await dip.lancia(eseguibile, argomenti, scadenzaMs))
      // `rifiutato`: la CLI ha risposto, ed è questo comando che non va (un bot che non c'è più, un comando che
      // quel server non conosce); chi chiama non lo prende per un server muto. Muto è chi non si raggiunge.
      if (!dati?.ok) throw Object.assign(new Error(String(dati?.error?.message ?? dati?.error?.code ?? 'response not ok')), { rifiutato: !IRRAGGIUNGIBILE.test(`${dati?.error?.code ?? ''} ${dati?.error?.message ?? ''}`) })
      return dati.result
    } catch (errore) {
      ultimo = errore
    }
  }
  throw ultimo
}

/** Quello che un posto (questo computer o un server abbinato) dà di suo: le schede, la posta, i worker di orchestrazione e le automazioni. */
type DiPosto = { schede: any[]; posta: any[]; operai: any[]; automazioni: any[] }
const CAMPO = { schede: 'worktrees', posta: 'messages', operai: 'workers', automazioni: 'automations' } as const
/** Questo computer, tra i posti: i server abbinati hanno il loro nome. */
const QUI = ''

/** Il comando è stato fermato perché non rispondeva (la scadenza), non perché ha detto di no o perché la CLI non c'è. */
const fermatoDallaScadenza = (x: unknown): boolean => Boolean((x as { killed?: boolean })?.killed || (x as { signal?: string | null })?.signal)

/** Quello che si ricorda della CLI tra un giro e l'altro: l'eseguibile buono, gli ultimi dati, a che punto è la rotazione. */
export type MemoriaCli = {
  buono: string | null
  grezza: CliGrezza | null
  turno: number
  /**
   * L'ultima lista di `bot list`, e quando è arrivata. `nuova`: è arrivata in sottofondo e il giro dopo la usa senza chiedere.
   * `fuori`: i server abbinati che quella volta non è riuscito a leggere, e di cui perciò non dà i bot.
   */
  ultima: { bots: any[]; quando: number; nuova: boolean; fuori: string[] } | null
  /** `bot list` è stato fermato dalla scadenza: quando lo si è chiesto l'ultima volta (da lì si conta il minuto), con quale eseguibile, e l'errore. */
  lista: { quando: number; secondi: number; eseguibile: string; errore: unknown } | null
  /** La richiesta di `bot list` in sottofondo. */
  sonda: Promise<void> | null
  /** Letture di un bot fermate dalla scadenza (`bot work list` chiede anche ai server collegati): quando, per comando e bot. Per un minuto non si richiedono. */
  lenti: Record<string, number>
  /** Per posto (questo computer e ogni server abbinato letto), l'ultima risposta buona: un server che tace resta a schermo com'era. */
  posti: Record<string, DiPosto>
  /** I server abbinati che non hanno risposto, e quando: per un minuto non gli si chiede niente. «refresh» li richiede comunque. */
  muti: Record<string, number>
  /** I server abbinati che Orca ha nominato: servono quando per un giro questo computer non risponde. */
  noti: ServerNoto[]
  /** I bot dei server abbinati come `bot list` li ha dati l'ultima volta: restano finché il loro server è lasciato fuori. */
  deiServer: any[]
  /** I server (per come li si chiede) lasciati fuori da `bot list` all'ultimo giro: quando tornano si richiedono subito. */
  assenti: string[]
  /**
   * Lo sforzo dei worker, per id della consegna (`worker-show`). Lo sforzo di una consegna non cambia: si chiede una volta
   * sola. `null`: la CLI ha risposto, e la risposta non dice niente di buono; non si richiede. Si dimenticano le consegne che
   * `worker-list` non elenca più.
   */
  sforzi: Map<string, SforzoWorker | null>
  /** Le consegne di cui chiedere lo sforzo, in fila, e quelle che si stanno chiedendo adesso. */
  sforziInFila: string[]
  sforziInVolo: Set<string>
  /** Le consegne la cui `worker-show` non ha risposto (scadenza, CLI che non c'è, risposta guasta), e quando: si riprovano dopo `RIPROVA_SFORZO_MS`. */
  sforziFalliti: Map<string, number>
}
export const memoriaCli = (): MemoriaCli => ({ buono: null, grezza: null, turno: 0, ultima: null, lista: null, sonda: null, lenti: {}, posti: {}, muti: {}, noti: [], deiServer: [], assenti: [], sforzi: new Map(), sforziInFila: [], sforziInVolo: new Set(), sforziFalliti: new Map() })

/** Quante `worker-show` insieme, al massimo: ognuna costa più di mezzo secondo, e non deve pesare sui giri. */
export const SFORZI_INSIEME = 2
/** Quanto si aspetta una `worker-show`. */
export const SCADENZA_SFORZO_MS = 8_000
/** Dopo una `worker-show` che non ha risposto, per quanto non la si richiede. */
export const RIPROVA_SFORZO_MS = 60_000
/**
 * Di quante consegne si chiede lo sforzo, al massimo: le prime che `worker-list` elenca con l'agente, cioè le più
 * recenti. Oggi Orca dà l'agente solo per i worker vivi, e sono poche; se un giorno lo desse per tutta la storia
 * (centinaia di righe) ogni avvio del worker lancerebbe centinaia di comandi.
 */
export const MASSIMO_SFORZI = 24

/**
 * Lo sforzo dei worker di orchestrazione, in sottofondo: il giro non lo aspetta mai, e quello che arriva entra nel quadro
 * al giro dopo. Si chiede solo per le righe di `worker-list` di questo computer che dicono su cosa gira il worker (`agent`):
 * sono quelle che il pannello mostra, anche quelle chiuse: una consegna che riusa un worker già acceso prende lo sforzo
 * da quella che l'ha lanciato (`modelliWorker`). Una consegna per volta in fila, al massimo `SFORZI_INSIEME` insieme,
 * ognuna con la sua scadenza. Una consegna già chiesta non si richiede: né quando ha risposto (lo sforzo, o che non c'è),
 * né quando la CLI ha detto di no (una consegna che non conosce). Si riprova solo una chiamata che non ha risposto, dopo
 * un minuto. Quello che si sa delle consegne che `worker-list` non elenca più si dimentica. I worker dei server abbinati
 * restano senza sforzo. Oltre le prime `MASSIMO_SFORZI` consegne con l'agente non si chiede niente.
 */
export function chiediSforzi(dip: Dipendenze, eseguibile: string, mem: MemoriaCli, operai: any[]): void {
  const adesso = dip.adesso()
  const elencate = new Set((operai ?? []).map((w) => (typeof w?.dispatchId === 'string' ? w.dispatchId : '')))
  for (const id of [...mem.sforzi.keys()]) if (!elencate.has(id)) mem.sforzi.delete(id)
  for (const id of [...mem.sforziFalliti.keys()]) if (!elencate.has(id)) mem.sforziFalliti.delete(id)
  let viste = 0
  for (const w of operai ?? []) {
    const id = typeof w?.dispatchId === 'string' ? w.dispatchId : ''
    if (!ID_CONSEGNA.test(id) || !leggiAgente(w?.agent)) continue
    if (++viste > MASSIMO_SFORZI) break
    if (mem.sforzi.has(id) || mem.sforziInVolo.has(id) || mem.sforziInFila.includes(id)) continue
    const fallita = mem.sforziFalliti.get(id)
    if (fallita !== undefined && adesso - fallita < RIPROVA_SFORZO_MS) continue
    mem.sforziInFila.push(id)
  }
  const parti = (): void => {
    while (mem.sforziInVolo.size < SFORZI_INSIEME && mem.sforziInFila.length) {
      const id = mem.sforziInFila.shift() as string
      mem.sforziInVolo.add(id)
      const ricorda = (x: SforzoWorker | null): void => {
        mem.sforzi.set(id, x)
        mem.sforziFalliti.delete(id)
      }
      chiama(dip, [eseguibile], argomentiSforzo(id), SCADENZA_SFORZO_MS)
        .then((r) => ricorda(leggiSforzo(r)))
        // Rifiutato: la CLI ha risposto, e di quella consegna non sa niente; richiederla darebbe lo stesso no.
        .catch((x) => ((x as { rifiutato?: boolean })?.rifiutato ? ricorda(null) : mem.sforziFalliti.set(id, dip.adesso())))
        .finally(() => {
          mem.sforziInVolo.delete(id)
          parti()
        })
    }
  }
  parti()
}

/** Le risposte arrivate finora, per id della consegna: anche quelle senza sforzo, che dicono se la consegna ha lanciato il worker. */
const sforziNoti = (mem: MemoriaCli): Record<string, SforzoWorker> => Object.fromEntries([...mem.sforzi].filter((x): x is [string, SforzoWorker] => x[1] !== null))

/** Un errore della CLI che parla della strada verso un server, non del comando. */
const IRRAGGIUNGIBILE = /unreachable|unavailable|not reachable|time[d ]?[ -]?out|offline|disconnected|connect|socket|ECONN|EHOST|ENET/i

/** Più passi insieme, al massimo `n` per volta; con `n` 1 è uno dopo l'altro. */
async function aGruppi(passi: (() => Promise<void>)[], n: number): Promise<void> {
  for (let i = 0; i < passi.length; i += n) await Promise.all(passi.slice(i, i + n).map((p) => p()))
}
/** Quanti comandi insieme verso i server: ognuno passa per la rete e costa più di un secondo, sei insieme poco più di due. */
export const INSIEME_COI_SERVER = 6
/** I server che `bot list` non è riuscito a leggere in tempo (`unreachable`): ne lascia fuori i bot, e li nomina. */
const lasciatiFuori = (risposta: any): string[] => (Array.isArray(risposta?.unreachable) ? risposta.unreachable.map((u: any) => String(u?.name ?? '')).filter(Boolean) : [])

/** Per quanto un server che non ha risposto non viene richiesto: ogni giro costerebbe la scadenza intera. */
export const RIPROVA_SERVER_MS = 60_000
/** Quanti server abbinati si leggono, al massimo. */
export const MASSIMO_SERVER = 8

/**
 * Un giro sulla CLI, un comando dopo l'altro (senza server abbinati mai in parallelo), a priorità:
 *  - sempre: `bot list`, gli item del bot `prioritario` (l'orchestratore: la coda), le schede con gli
 *    stati degli agenti, la posta (i flussi) e i worker di orchestrazione (gli agenti avviati dai bot);
 *  - a rotazione, `quanti` per giro: item, lavori e chat degli altri bot e le automazioni;
 *  - tutto insieme al primo giro, con `tutto`, e per un bot appena comparso (così arriva già intero).
 * Se `bot list` è fermato dalla scadenza il giro va avanti con l'ultima lista intera, segnata come vecchia (`parziale`); senza
 * una lista vecchia il giro fallisce, e in sottofondo `bot list` si richiede ogni minuto. Con `tutto` («refresh») si richiede sempre.
 * Un altro comando che manca lascia il dato di prima.
 *
 * I server Orca abbinati (il modello client/server: l'Orca di questo computer fa da finestra, bot e progetti
 * stanno sul server). `bot list` elenca già i bot dei server, ma tutto il resto la CLI lo chiede solo all'Orca
 * di qui. Di suo (`server` vuoto) si legge solo questo computer, e di un bot che vive altrove non si chiede
 * niente. Con `server` (`*`: tutti; o il nome di uno) i comandi di quei bot vanno al loro server, e schede,
 * posta, worker e automazioni si leggono da questo computer e da ogni server letto, e si mettono insieme. I
 * server sono quelli che la CLI stessa nomina (serverNoti). Un server che non risponde salta il resto del giro
 * e per un minuto non viene richiesto; quello che aveva resta, i suoi bot compresi anche quando `bot list` li
 * lascia fuori (`unreachable`), e appena `bot list` li ridà il minuto finisce lì. Un comando a un server passa per la rete e costa più di un secondo:
 * quelli per i server partono a sei per volta, accanto a quelli per questo computer che restano uno dopo
 * l'altro, così un giro resta di pochi secondi.
 */
export async function leggiCliAGiri(dip: Dipendenze, percorsoOrca: string, mem: MemoriaCli, opzioni: { tutto?: boolean; prioritario?: string; tuttiGliItem?: boolean; quanti?: number; scadenzaBotMs?: number; server?: string | null; sforzi?: boolean } = {}): Promise<CliGrezza> {
  const tutti = eseguibiliCli(percorsoOrca, dip.casa, dip.posto)
  // Il primo comando sceglie l'eseguibile buono: gli altri non riprovano quelli che mancano.
  const eseguibili = mem.buono && tutti.includes(mem.buono) ? [mem.buono, ...tutti.filter((e) => e !== mem.buono)] : tutti
  let bots: any[] = []
  let errore: unknown = new Error('no orca executable found')
  let buono = ''
  const scadenza = opzioni.scadenzaBotMs ?? SCADENZA_PREDEFINITA_MS
  const adesso = dip.adesso()
  let parziale: CliGrezza['parziale'] | undefined
  let fuori: string[] = []
  if (mem.ultima?.nuova && !opzioni.tutto) {
    // La richiesta in sottofondo ha avuto risposta: la lista intera, senza avviso e senza chiedere un'altra volta.
    bots = mem.ultima.bots
    fuori = mem.ultima.fuori
    mem.ultima.nuova = false
    mem.lista = null
    buono = mem.buono && eseguibili.includes(mem.buono) ? mem.buono : eseguibili[0]
    errore = null
  } else if (mem.lista && !opzioni.tutto) {
    // `bot list` non ha risposto da poco: non si aspetta un'altra scadenza a ogni giro. Resta l'ultima lista intera, segnata come vecchia.
    if (mem.ultima) {
      bots = mem.ultima.bots
      fuori = mem.ultima.fuori
      buono = mem.lista.eseguibile
      errore = null
      parziale = { secondi: mem.lista.secondi, da: mem.ultima.quando }
    } else errore = mem.lista.errore
  } else {
    // Il primo giro e «refresh» (`tutto`) chiedono sempre `bot list`, anche se è appena stato fermato.
    if (mem.ultima) mem.ultima.nuova = false
    let fermato = ''
    for (const e of eseguibili) {
      try {
        // Un bot una volta sola, per id: un server collegato che è lo stesso Orca ridà gli stessi bot.
        const lista = await comando(dip, [e], 'bot', undefined, scadenza)
        bots = botUnici(lista?.bots ?? [])
        fuori = lasciatiFuori(lista)
        buono = e
        errore = null
        break
      } catch (x) {
        errore = x
        // Fermato dalla scadenza: l'eseguibile c'è e non risponde, un altro non risponderebbe meglio.
        if (fermatoDallaScadenza(x)) {
          fermato = e
          break
        }
      }
    }
    if (!errore) {
      mem.ultima = { bots, quando: adesso, nuova: false, fuori }
      mem.lista = null
    } else if (fermato) {
      mem.lista = { quando: adesso, secondi: Math.round(scadenza / 1000), eseguibile: fermato, errore }
      if (mem.ultima) {
        bots = mem.ultima.bots
        fuori = mem.ultima.fuori
        buono = fermato
        errore = null
        parziale = { secondi: mem.lista.secondi, da: mem.ultima.quando }
      }
    } else mem.lista = null // Un errore che non è la scadenza non è un server lento: niente lista vecchia al giro dopo.
  }
  // Passato un minuto si riprova `bot list` senza aspettarlo: il giro non si ferma, e se risponde lo si usa dal giro dopo.
  // Prima del `throw` di sotto: senza una lista vecchia il giro fallisce, e il pannello deve tornare da solo.
  if (mem.lista && !mem.sonda && adesso - mem.lista.quando >= RIPROVA_BOT_MS) {
    mem.lista.quando = adesso
    const eseguibile = mem.lista.eseguibile
    mem.sonda = comando(dip, [eseguibile], 'bot', undefined, scadenza)
      .then((r) => {
        mem.ultima = { bots: botUnici(r?.bots ?? []), quando: dip.adesso(), nuova: true, fuori: lasciatiFuori(r) }
        // Quello che ha risposto è l'eseguibile buono: dopo un avvio senza lista non ce n'era uno, e il primo dell'elenco può non esserci.
        mem.buono = eseguibile
      })
      .catch((x) => {
        // Se adesso la CLI non c'è o dice di no (Orca chiuso), il giro dopo lo chiede e lo dice, come sempre.
        if (!fermatoDallaScadenza(x)) mem.lista = null
      })
      .finally(() => {
        mem.sonda = null
      })
  }
  if (errore) {
    mem.buono = null
    throw errore
  }
  mem.buono = buono

  const scelta = opzioni.server || null
  // Di un server letto che `bot list` ha lasciato fuori restano i bot dell'ultima volta, e con loro i loro dati. Di
  // uno spento nel menu non resta niente, come senza questa funzione.
  const tenuti = mem.deiServer.filter((b) => fuori.includes(String(b?.server?.name ?? '')) && !bots.some((x) => String(x?.id) === String(b?.id)))
  mem.deiServer = [...bots.filter((b) => b?.server), ...tenuti]
  bots = [...bots, ...tenuti.filter((b) => serverLetto(scelta, serverDi(b)?.via ?? ''))]
  // Una lettura fermata dalla scadenza si salta un minuto, per quel bot e quel comando: un bot lento non svuota gli altri.
  // Quelle della coda non si saltano mai. Dopo una lettura fermata, quel comando non si prova per gli altri bot in questo giro:
  // se chiede a un server che non risponde, ogni bot pagherebbe la scadenza intera. «refresh» (`tutto`) le richiede comunque.
  // Per un server abbinato vale il server intero: se non risponde, per il giro e per un minuto non gli si chiede altro.
  const fermati = new Set<NomeComando>()
  const muti = new Set<string>(), risposto = new Set<string>()
  const muto = (posto: string): boolean => muti.has(posto) || (!opzioni.tutto && mem.muti[posto] !== undefined && dip.adesso() - mem.muti[posto] < RIPROVA_SERVER_MS)
  const prova = async (nome: NomeComando, bot?: string, dellaCoda = false, posto: string = QUI) => {
    if (posto && muto(posto)) return null
    const chiave = `${nome}:${bot ?? ''}`
    if (!dellaCoda && !posto) {
      const lento = mem.lenti[chiave]
      if (fermati.has(nome) || (!opzioni.tutto && lento !== undefined && dip.adesso() - lento < RIPROVA_BOT_MS)) return null
    }
    try {
      const r = await comando(dip, [buono], nome, bot, undefined, posto || undefined)
      delete mem.lenti[chiave]
      if (posto) risposto.add(posto)
      return r
    } catch (x) {
      if (posto) {
        // Un comando rifiutato (un bot che non c'è più) non dice niente del server; tutto il resto sì.
        if ((x as { rifiutato?: boolean })?.rifiutato) risposto.add(posto)
        else {
          muti.add(posto)
          mem.muti[posto] = dip.adesso()
        }
      } else if (!dellaCoda && fermatoDallaScadenza(x)) {
        mem.lenti[chiave] = dip.adesso()
        fermati.add(nome)
      }
      return null
    }
  }
  const prima = mem.grezza
  const tutto = Boolean(opzioni.tutto) || !prima

  // Quello che ogni posto dà di suo. Una scheda di un server porta il suo nome: serve ad aprire quella giusta
  // quando due computer hanno lo stesso percorso, e a non dare a un bot le schede di un altro computer.
  const posti: Record<string, DiPosto> = {}
  const tieni = (posto: string): DiPosto => (posti[posto] ??= mem.posti[posto] ?? { schede: [], posta: [], operai: [], automazioni: [] })
  const diPosto = async (posto: string, cosa: keyof DiPosto): Promise<any> => {
    const r = await prova(cosa, undefined, false, posto)
    const p = tieni(posto)
    if (r) {
      posti[posto] = {
        ...p,
        [cosa]: (r[CAMPO[cosa]] ?? []).map((x: any) => {
          if (!x || typeof x !== 'object') return x
          if (cosa === 'schede') return { ...x, _server: posto || undefined }
          if (cosa === 'posta' && posto) return { ...x, _server: posto }
          return x
        })
      }
    }
    return r
  }
  // Con i server accesi le schede di questo computer si leggono per prime: la loro risposta dice quali server ha
  // lasciato fuori. Spenti, restano al loro posto, e nessun comando va a un server.
  let qui: any = scelta ? await diPosto(QUI, 'schede') : null
  let noti = scelta ? serverNoti(bots, qui, mem.noti) : []
  const letti = new Set(noti.map((s) => s.via).filter((via) => serverLetto(scelta, via)).slice(0, MASSIMO_SERVER))
  const luoghi = [QUI, ...letti]
  // Un server che `bot list` lasciava fuori e adesso ridà è tornato: non si aspetta la fine del suo minuto.
  const assenti = noti.filter((s) => fuori.includes(s.nome)).map((s) => s.via)
  if (scelta) {
    for (const via of mem.assenti) if (!assenti.includes(via)) delete mem.muti[via]
    mem.assenti = assenti
  }

  // Dove vanno i comandi di un bot: qui, il suo server se è tra quelli letti, oppure da nessuna parte (null).
  const dove = new Map<string, string | null>(
    bots.map((b) => {
      const s = serverDi(b)
      return [String(b?.id ?? ''), !s ? QUI : s.via && letti.has(s.via) ? s.via : null]
    })
  )
  // I comandi di un bot vanno col suo id: un bot rinominato («👑 Atlas») resta lo stesso bot.
  // Un bot di un server non letto resta in elenco, ma non gli si chiede niente.
  const ids = bots.map((b) => String(b?.id ?? '')).filter((id) => ID_BOT.test(id) && dove.get(id) !== null)
  const perBot: CliGrezza['perBot'] = {}
  for (const id of ids) if (prima?.perBot[id]) perBot[id] = { ...prima.perBot[id] }
  const prioritario = opzioni.prioritario && ids.includes(opzioni.prioritario) ? opzioni.prioritario : ''
  // Quando la coda è di tutti i bot (`tuttiGliItem`), gli item di ognuno sono la coda: si leggono a ogni giro.
  const inCoda = (id: string): boolean => (opzioni.tuttiGliItem ? true : id === prioritario)
  // Un passo sa a quale posto parla: quelli per questo computer vanno in fila, quelli per i server a gruppi.
  type Passo = { posto: string; fai: () => Promise<void> }
  // I bot di cui in questo giro si sono letti davvero gli item.
  const conItem: string[] = []
  const diBot = (id: string, cosa: 'item' | 'lavori' | 'chat'): Passo => {
    const posto = dove.get(id) || QUI
    return {
      posto,
      fai: async () => {
        // Finché non si sa chi tiene la coda (il primo giro, con un nome nelle impostazioni) gli item di ognuno possono essere la coda.
        const r = await prova(cosa, id, cosa === 'item' && (!prioritario || inCoda(id)), posto)
        // Letti davvero: la risposta c'è e porta il suo elenco.
        if (cosa === 'item' && Array.isArray(r?.items)) conItem.push(id)
        // Di `bot chats` si segna quando ha risposto: i dati di prima restano, ma la loro età si vede.
        perBot[id] = { ...perBot[id], ...(r === null && perBot[id]?.[cosa] !== undefined ? {} : { [cosa]: r }), ...(cosa === 'chat' && r !== null ? { chatAlle: adesso } : {}) }
      }
    }
  }
  const passo = (posto: string, cosa: keyof DiPosto): Passo => ({ posto, fai: async () => void (await diPosto(posto, cosa)) })
  const nuovi = ids.filter((id) => !perBot[id])
  // Sempre: la coda, gli stati, i flussi. Un bot nuovo si legge subito tutto.
  const subito: Passo[] = [...ids.filter((id) => inCoda(id) && !nuovi.includes(id)).map((id) => diBot(id, 'item')), ...nuovi.flatMap((id) => [diBot(id, 'item'), diBot(id, 'lavori'), diBot(id, 'chat')])]
  const resto: Passo[] = [...ids.filter((id) => !nuovi.includes(id)).flatMap((id) => [...(inCoda(id) ? [] : [diBot(id, 'item')]), diBot(id, 'lavori'), diBot(id, 'chat')]), ...luoghi.map((l) => passo(l, 'automazioni'))]
  const quanti = tutto ? resto.length : Math.min(resto.length, Math.max(1, Math.floor(opzioni.quanti ?? 1)))
  const aTurno = Array.from({ length: quanti }, (_, i) => resto[(mem.turno + i) % resto.length])
  mem.turno = tutto ? 0 : (mem.turno + quanti) % Math.max(1, resto.length)
  const schede: Passo[] = scelta ? [...letti].map((l) => passo(l, 'schede')) : [{ posto: QUI, fai: async () => void (qui = await diPosto(QUI, 'schede')) }]
  const passi = [...subito, ...aTurno, ...schede, ...luoghi.map((l) => passo(l, 'posta')), ...luoghi.map((l) => passo(l, 'operai'))]
  const per = (remoti: boolean) => passi.filter((p) => Boolean(p.posto) === remoti).map((p) => p.fai)
  await Promise.all([aGruppi(per(false), 1), aGruppi(per(true), INSIEME_COI_SERVER)])
  if (!scelta) noti = serverNoti(bots, qui, mem.noti)
  // Lo sforzo dei worker di questo computer: in sottofondo, arriva al giro dopo. Con piattaforma e modello nascosti
  // nel riquadro «[ prefs ]» (`sforzi: false`) non si chiede niente: nessuno lo vedrebbe.
  if (opzioni.sforzi !== false) chiediSforzi(dip, buono, mem, tieni(QUI).operai)
  const sforzi = sforziNoti(mem)
  // Un server che ha risposto a tutto quello che gli è stato chiesto in questo giro non è più muto.
  for (const via of risposto) if (!muti.has(via)) delete mem.muti[via]

  const insieme = (cosa: keyof DiPosto): any[] => luoghi.flatMap((l) => tieni(l)[cosa])
  // La posta di più posti si rimette in ordine di tempo, la più nuova in cima, com'è quella di uno solo.
  const quando = (m: any): number => (typeof m?.created_at === 'number' ? m.created_at : Date.parse(String(m?.created_at ?? '')) || 0)
  const posta = insieme('posta')
  const server = noti.map((s) => {
    const letto = letti.has(s.via)
    const ok = letto && !muti.has(s.via) && mem.muti[s.via] === undefined
    // `intero`: ha risposto, `bot list` ne elenca almeno un bot (di un server appena ritrovato può non darne ancora) e
    // di ognuno gli item ci sono. Solo allora una voce che manca è davvero uscita dalla coda.
    const suoi = ids.filter((id) => dove.get(id) === s.via)
    const intero = ok && !fuori.includes(s.nome) && suoi.length > 0 && suoi.every((id) => perBot[id]?.item)
    return { ...s, letto, ok, intero }
  })
  const grezza: CliGrezza = {
    bots,
    perBot,
    schede: insieme('schede'),
    automazioni: insieme('automazioni'),
    posta: luoghi.filter((l) => tieni(l).posta.length).length > 1 ? [...posta].sort((x, y) => quando(y) - quando(x)).slice(0, 40) : posta,
    operai: insieme('operai'),
    ...(Object.keys(sforzi).length ? { sforzi } : {}),
    letti: conItem,
    ...(server.length ? { server } : {}),
    ...(parziale ? { parziale } : {})
  }
  mem.posti = Object.fromEntries(luoghi.map((l) => [l, tieni(l)]))
  mem.noti = noti
  mem.grezza = grezza
  return grezza
}

/**
 * Per un clic: solo `worktree ps --environment <server>`, non un giro intero. Un server che non ha risposto da meno di un
 * minuto non si richiede (null), come nei giri; uno che adesso non risponde diventa muto per un minuto.
 */
export async function leggiSchedeDi(dip: Dipendenze, percorsoOrca: string, mem: MemoriaCli, server: string): Promise<any[] | null> {
  if (mem.muti[server] !== undefined && dip.adesso() - mem.muti[server] < RIPROVA_SERVER_MS) return null
  const tutti = eseguibiliCli(percorsoOrca, dip.casa, dip.posto)
  let errore: unknown = null
  for (const e of mem.buono && tutti.includes(mem.buono) ? [mem.buono] : tutti) {
    try {
      const r = await comando(dip, [e], 'schede', undefined, undefined, server)
      return Array.isArray(r?.[CAMPO.schede]) ? r[CAMPO.schede] : []
    } catch (x) {
      errore = x
      // Una risposta o una scadenza: un altro eseguibile non risponderebbe meglio, e il clic non aspetta una scadenza per ognuno.
      if ((x as { rifiutato?: boolean })?.rifiutato !== undefined || fermatoDallaScadenza(x)) break
    }
  }
  if (!(errore as { rifiutato?: boolean })?.rifiutato) mem.muti[server] = dip.adesso()
  return null
}

/** Quanti comandi ha la rotazione, con questi bot e questi posti (questa macchina più i server): serve a spartirli tra i giri. */
export const comandiARotazione = (bot: number, posti = 1): number => Math.max(1, bot * 3 - 1 + Math.max(1, posti))

/** Un giro completo sulla CLI, senza memoria: tutti i comandi, uno dopo l'altro. */
export const leggiCli = (dip: Dipendenze, percorsoOrca = ''): Promise<CliGrezza> => leggiCliAGiri(dip, percorsoOrca, memoriaCli(), { tutto: true })

/** Il file di stato facoltativo. Senza un percorso non si legge niente: chi chiama non deve nemmeno arrivare qui. */
export async function leggiMotore(dip: Dipendenze, percorso: string): Promise<any> {
  if (!percorso.trim()) throw new Error('no state file set')
  return JSON.parse(await dip.leggiFile(espandi(percorso.trim(), dip.casa)))
}

const NOME_CASA = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

/**
 * Che immagine è, dai suoi byte e non dal nome: un file che non è quello che dice di essere si scarta.
 * `intera` dice come va mostrata: una figura su fondo trasparente (PNG con l'alfa, SVG) si vede tutta,
 * centrata; una foto piena (JPEG, PNG senza alfa) riempie il riquadro e si ritaglia ai lati.
 */
export function tipoImmagine(nome: string, b: Uint8Array): { mime: string; intera: boolean } | null {
  const inizio = (firma: number[]) => firma.every((x, i) => b[i] === x)
  if (nome === 'pfp.png' || nome === 'avatar.png') {
    // Firma PNG, poi IHDR: il tipo di colore (byte 25) 4 o 6 ha l'alfa.
    if (b.length < 33 || !inizio([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return null
    return { mime: 'image/png', intera: b[25] === 4 || b[25] === 6 }
  }
  if (nome === 'pfp.jpg') return b.length > 3 && inizio([0xff, 0xd8, 0xff]) ? { mime: 'image/jpeg', intera: false } : null
  if (nome === 'pfp.svg') return /^﻿?\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(new TextDecoder().decode(b.subarray(0, 2048))) ? { mime: 'image/svg+xml', intera: true } : null
  return null
}

/**
 * L'immagine di un bot che in Orca ha un avatar caricato: `avatar.png` nella sua casa e, solo se manca o
 * non è buono, pfp.png, pfp.svg, pfp.jpg. Vale il primo che è un file normale, non vuoto, fino a 1 MB, e
 * che è davvero un'immagine di quel tipo. Niente altri nomi e niente collegamenti: il percorso vero deve
 * essere proprio `<case dei bot>/<casa>/<nome>`.
 * `chiave` è l'id del caricamento scritto in bot.json (`upload:<id>`): entra nell'impronta, così una
 * foto ricaricata in Orca si rilegge sempre, anche se il file avesse la stessa misura e la stessa data.
 * `prima` è la foto letta al giro prima: se né l'id né il file sono cambiati non viene riletta.
 */
export async function leggiPfp(dip: Dipendenze, radiceVera: string, casa: string, chiave = '', prima: FotoSua | null = null): Promise<FotoSua | null> {
  if (!NOME_CASA.test(casa)) return null
  for (const nome of NOMI_PFP) {
    try {
      const percorso = `${radiceVera}/${casa}/${nome}`
      const s = await dip.stato(percorso)
      if (!s.file || s.byte < 1 || s.byte > MASSIMO_PFP) continue
      if ((await dip.vero(percorso)) !== percorso) continue
      const impronta = `${chiave ? chiave + ':' : ''}${nome}:${s.byte}:${s.modificato}`
      if (prima?.impronta === impronta) return prima
      const byte = await dip.leggiByte(percorso, MASSIMO_PFP)
      const tipo = byte.length <= MASSIMO_PFP ? tipoImmagine(nome, byte) : null
      if (!tipo) continue
      return { impronta, intera: tipo.intera, url: `data:${tipo.mime};base64,${Buffer.from(byte).toString('base64')}` }
    } catch {
      // Non c'è, o non si legge: si prova il nome dopo.
    }
  }
  return null
}

/**
 * La mascotte di Orca con quell'id, letta dall'app installata su questa macchina. Solo un file col nome
 * fatto come quelli di Orca, normale (niente collegamenti), fino a 1 MB, che sia davvero un SVG e non
 * porti codice né risorse esterne. `prima`: la foto del giro prima, che non si rilegge se il file è lo stesso.
 */
export async function leggiMascotta(dip: Dipendenze, id: string, prima: FotoSua | null = null, cartelle: readonly string[] = MASCOTTE_ORCA): Promise<FotoSua | null> {
  if (!/^[A-Z][0-9]$/.test(id)) return null
  for (const cartella of cartelle) {
    try {
      const nome = (await dip.elenca(cartella)).filter((n) => FILE_MASCOTTA.exec(n)?.[1] === id).sort()[0]
      if (!nome) continue
      const percorso = `${cartella}/${nome}`
      const s = await dip.stato(percorso)
      if (!s.file || s.byte < 1 || s.byte > MASSIMO_PFP) continue
      const impronta = `mascot:${nome}:${s.byte}:${s.modificato}`
      if (prima?.impronta === impronta) return prima
      const byte = await dip.leggiByte(percorso, MASSIMO_PFP)
      if (!tipoImmagine('pfp.svg', byte) || SVG_VIETATO.test(new TextDecoder().decode(byte))) continue
      return { impronta, intera: true, url: `data:image/svg+xml;base64,${Buffer.from(byte).toString('base64')}` }
    } catch {
      // La cartella non c'è, o il file non si legge: si prova la prossima.
    }
  }
  return null
}

/**
 * La foto profilo di ogni bot, dalla sua casa. Comanda il campo `avatar` del bot.json, come nella barra
 * laterale di Orca: un'emoji non fa leggere nessun file, una mascotte (`mascot:N1`) si legge dall'app di
 * Orca (vedi leggiMascotta), e un `pfp.*` lasciato nella casa non vince mai su di loro; solo con
 * `upload:<id>` si legge l'immagine dalla casa (vedi leggiPfp).
 * Sola lettura; dal bot.json escono solo id, nome e avatar. Una casa illeggibile si salta; un bot senza
 * avatar c'è lo stesso (la sua casa va tenuta d'occhio). `prima` sono le foto del giro prima.
 */
export async function leggiFoto(dip: Dipendenze, cartella = CASE_BOT, prima: FotoBot[] = [], mascotte: readonly string[] = MASCOTTE_ORCA): Promise<FotoBot[]> {
  const radice = espandi(cartella, dip.casa)
  const nomi = (await dip.elenca(radice)).filter((n) => NOME_CASA.test(n)).sort().slice(0, 60)
  const radiceVera = await dip.vero(radice).catch(() => '')
  const gia = new Map(prima.map((f) => [f.casa, f.sua]))
  const foto: FotoBot[] = []
  for (const casa of nomi) {
    let bot: any = null
    try {
      bot = JSON.parse(await dip.leggiFile(`${radice}/${casa}/bot.json`))
    } catch {
      // Non è la casa di un bot, o il file non si legge.
    }
    if (!bot || typeof bot !== 'object') continue
    const avatar = typeof bot.avatar === 'string' ? bot.avatar.trim().slice(0, 80) : ''
    const scelta = avatarDi(avatar)
    const sua =
      radiceVera && scelta?.tipo === 'caricata' ? await leggiPfp(dip, radiceVera, casa, scelta.chiave, gia.get(casa) ?? null) : scelta?.tipo === 'mascotte' && !EDIZIONE.mascotteNelPannello ? await leggiMascotta(dip, scelta.id, gia.get(casa) ?? null, mascotte) : null
    foto.push({ id: String(bot.id ?? ''), nome: String(bot.name ?? casa), casa, avatar, sua })
  }
  return foto
}

/**
 * Dove l'app di Orca tiene il suo `localStorage` (la cartella dei dati dell'app, poi `Local Storage/leveldb`):
 * su macOS sotto `Library/Application Support`, su Windows sotto `%APPDATA%`, altrove sotto `$XDG_CONFIG_HOME`
 * o `~/.config`. Se la cartella non c'è (un'altra versione, un'Orca installata altrove) non si legge niente.
 */
export function depositoOrca(casa: string, posto: Posto = postoVero()): string {
  if (posto.sistema === 'win32') return `${envPerLaCli(posto.ambiente, casa, 'win32').APPDATA}\\orca\\Local Storage\\leveldb`
  if (posto.sistema === 'darwin') return `${casa}/Library/Application Support/orca/Local Storage/leveldb`
  return `${posto.ambiente.XDG_CONFIG_HOME?.trim() || `${casa}/.config`}/orca/Local Storage/leveldb`
}
/** I file del deposito: il registro delle scritture e le tabelle, col nome che dà loro LevelDB. Nessun altro si apre. */
const FILE_DEPOSITO = /^\d{6}\.(log|ldb)$/
/** Un file del deposito più grande non viene letto, e se ne guardano al massimo questi (i più nuovi). */
export const MASSIMO_DEPOSITO = 8 * 1024 * 1024
const MASSIMO_FILE_DEPOSITO = 24
/**
 * Quello che si ricorda del deposito tra un giro e l'altro: com'erano i file (nome, misura, data) e cosa
 * davano. Se non sono cambiati non si rilegge niente; una tabella non cambia mai, e si legge una volta sola.
 */
export type MemoriaDeposito = { impronta: string; bot: BotDiServer[]; tabelle: Map<string, Voce[]> }
export const memoriaDeposito = (): MemoriaDeposito => ({ impronta: '', bot: [], tabelle: new Map() })

/**
 * I bot dei server abbinati come li tiene da parte l'Orca di questo computer per la sua barra laterale
 * (`orca.bots.pairedHostList…` nel suo `localStorage`): è il solo posto, qui, dove c'è la loro foto profilo.
 * `bot list` li elenca senza, e la CLI non ha un comando che la dia. Sola lettura, dai byte dei file: il
 * deposito non si apre come lo apre Orca, non si blocca e non si copia. Dai file escono solo quegli elenchi,
 * e da ogni elenco id, nome e avatar. La cartella che non c'è è un errore (chi chiama resta con quello che
 * aveva); un file che non si legge in questo giro lascia l'elenco di prima, e al giro dopo si riprova.
 */
export async function leggiBotDeiServer(dip: Dipendenze, mem: MemoriaDeposito, cartella = depositoOrca(dip.casa, dip.posto)): Promise<BotDiServer[]> {
  const nomi = (await dip.elenca(cartella)).filter((n) => FILE_DEPOSITO.test(n)).sort().slice(-MASSIMO_FILE_DEPOSITO)
  const file: { nome: string; chiave: string }[] = []
  for (const nome of nomi) {
    try {
      const s = await dip.stato(`${cartella}/${nome}`)
      if (s.file && s.byte > 0 && s.byte <= MASSIMO_DEPOSITO) file.push({ nome, chiave: `${nome}:${s.byte}:${s.modificato}` })
    } catch {
      // Sparito tra l'elenco e lo sguardo: LevelDB ha appena riordinato i suoi file.
    }
  }
  const impronta = file.map((f) => f.chiave).join('|')
  if (impronta === mem.impronta) return mem.bot
  const voci: Voce[] = []
  const tabelle = new Map<string, Voce[]>()
  let intero = true
  for (const f of file) {
    const tabella = f.nome.endsWith('.ldb')
    let sue = tabella ? mem.tabelle.get(f.chiave) : undefined
    if (!sue) {
      try {
        const byte = await dip.leggiByte(`${cartella}/${f.nome}`, MASSIMO_DEPOSITO)
        sue = soloBotDeiServer(tabella ? vociDellaTabella(byte, INIZIO_CHIAVI) : vociDelRegistro(byte, INIZIO_CHIAVI))
      } catch {
        intero = false
        continue
      }
    }
    if (tabella) tabelle.set(f.chiave, sue)
    voci.push(...sue)
  }
  mem.tabelle = tabelle
  if (!intero) return mem.bot
  mem.impronta = impronta
  mem.bot = botDeiServer(voci)
  return mem.bot
}

/**
 * La foto profilo dei bot che vivono su un server abbinato, con la stessa regola di quelli di qui (vedi
 * leggiFoto): un'emoji non fa leggere altro, una mascotte si legge dall'app di Orca di questa macchina.
 * Un'immagine caricata (`upload:…`) sta nella casa del bot, sul suo computer, e da lì non arriva (né la CLI né
 * l'API dei plugin la danno): si mostra solo se un bot di questo computer (`diQui`) ha lo stesso caricamento;
 * altrimenti quel bot porta le sue iniziali. `ids` sono i bot che `bot list` dà su un server: degli altri non esce niente.
 * `prima`: le foto del giro prima, per non rileggere una mascotte che non è cambiata.
 */
export async function leggiFotoDeiServer(dip: Dipendenze, ids: string[], prima: FotoBot[], mem: MemoriaDeposito, mascotte: readonly string[] = MASCOTTE_ORCA, cartella?: string, diQui: FotoBot[] = []): Promise<FotoBot[]> {
  const voluti = new Map(ids.map((id) => [id.toLowerCase(), id]))
  const gia = new Map(prima.map((f) => [f.id, f.sua]))
  // Le immagini caricate dei bot di questo computer, per l'id del caricamento (`upload:<id>`, nuovo a ogni caricamento).
  const caricate = new Map<string, FotoSua>()
  for (const f of diQui) {
    const a = avatarDi(f.avatar)
    if (a?.tipo === 'caricata' && f.sua && !caricate.has(a.chiave)) caricate.set(a.chiave, f.sua)
  }
  const foto: FotoBot[] = []
  for (const b of await leggiBotDeiServer(dip, mem, cartella)) {
    const id = voluti.get(b.id)
    if (!id) continue
    const scelta = avatarDi(b.avatar)
    // Un'immagine caricata sta sul computer del bot. Arriva solo se qui c'è la stessa: un bot di questo computer con lo
    // stesso caricamento (un bot spostato su un server porta con sé la sua casa, e l'id del caricamento con lei).
    const sua =
      scelta?.tipo === 'mascotte' && !EDIZIONE.mascotteNelPannello ? await leggiMascotta(dip, scelta.id, gia.get(id) ?? null, mascotte) : scelta?.tipo === 'caricata' ? (caricate.get(scelta.chiave) ?? null) : null
    foto.push({ id, nome: b.nome, casa: '', avatar: b.avatar, sua, remoto: true })
  }
  return foto
}

/**
 * I file di stato delle prove in corso, com'è scritto ognuno: `attive/<id>.json` e basta (i `.json.tmp`
 * della scrittura atomica non sono file di stato). Solo file normali, non collegamenti, fino a 64 kB.
 * Null: la sandbox non c'è su questa macchina. Vuoto: c'è, e non gira niente (o `attive/` non è ancora nata).
 * Un file che sparisce tra l'elenco e la lettura è una prova appena finita: si salta.
 */
export async function leggiSandbox(dip: Dipendenze, cartella = SANDBOX): Promise<StatoLetto[] | null> {
  const radice = espandi(cartella, dip.casa)
  try {
    await dip.elenca(radice)
  } catch {
    return null
  }
  let nomi: string[]
  try {
    nomi = (await dip.elenca(`${radice}/attive`)).filter((n) => NOME_STATO.test(n)).sort().slice(-MASSIMO_PROVE)
  } catch {
    return []
  }
  const letti: StatoLetto[] = []
  for (const nome of nomi) {
    try {
      const percorso = `${radice}/attive/${nome}`
      const s = await dip.stato(percorso)
      if (!s.file || s.byte < 2 || s.byte > MASSIMO_STATO) continue
      letti.push({ nome, testo: new TextDecoder().decode(await dip.leggiByte(percorso, MASSIMO_STATO)) })
    } catch {
      // Sparito nel frattempo, o illeggibile.
    }
  }
  return letti
}

/**
 * Il registro di una prova: `nome` è solo un nome di file (`<data>-<nome>.log`), cercato dentro
 * `registri/` e in nessun altro posto. Deve essere un file normale, non un collegamento, col percorso vero
 * proprio lì dentro, fino a 512 kB. Null: non c'è (ancora), o non è leggibile così.
 */
export async function leggiRegistro(dip: Dipendenze, nome: string, cartella = SANDBOX): Promise<string | null> {
  if (!NOME_REGISTRO.test(nome)) return null
  try {
    const radice = await dip.vero(`${espandi(cartella, dip.casa)}/registri`)
    const percorso = `${radice}/${nome}`
    const s = await dip.stato(percorso)
    if (!s.file || s.byte > MASSIMO_REGISTRO) return null
    if ((await dip.vero(percorso)) !== percorso) return null
    return new TextDecoder().decode(await dip.leggiByte(percorso, MASSIMO_REGISTRO))
  } catch {
    return null
  }
}
