// Le fonti fuori dall'API dei plugin: la CLI di Orca (bot, schede, messaggi, automazioni), un file
// di stato facoltativo (modello, sforzo, contesto, cache, file toccati, incroci: spento se non se ne
// indica uno) e, nelle case dei bot, i bot.json (quale foto profilo hanno in Orca) e l'immagine di chi ne ha caricata una.
//
// In lettura, con un'eccezione voluta e spenta finché non la si accende: la scelta su una domanda della
// coda. I comandi sono un elenco fisso scritto qui sotto (`COMANDI`); in lettura tutti tranne `scelta` e
// `sceltaChat`, che mandano un messaggio di stato al bot scelto nel menu «Send choices to» della Queue
// quando si preme un'opzione nella coda (`mandaScelta`), mai da soli, e mai senza un bot scelto. Nessun
// comando scrive a un agente o a un terminale, e nessuno risponde a un item: è il bot che scrive la scelta.
import { execFile } from 'node:child_process'
import { watch } from 'node:fs'
import { lstat, open, readdir, readFile, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { win32 } from 'node:path'
import { avatarDi, botUnici, oggettoScelta, type CliGrezza, type FotoBot, type FotoSua, type StatoLetto } from './norma'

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
  // Un item della coda letto un attimo prima di mandare una scelta: la domanda è ancora quella? `{item}` è il suo numero.
  item1: ['bot', 'item', 'show', '{item}'],
  // I soli comandi che scrivono: una scelta della coda, al bot scelto nel menu «Send choices to»
  // (`{bot}`), come messaggio di stato. `scelta` va nella chat dell'item `{item}`, quando l'item è di quel
  // bot; `sceltaChat` nella sua chat Home, quando l'item è di un altro bot (con la coda di tutti i bot).
  // Il corpo arriva sullo standard input (`--body-file -`), mai sulla riga di comando.
  scelta: ['orchestration', 'send', '--from', 'regia', '--to', 'bot:{bot}', '--item', '{item}', '--type', 'status', '--subject', '{oggetto}', '--body-file', '-'],
  sceltaChat: ['orchestration', 'send', '--from', 'regia', '--to', 'bot:{bot}', '--type', 'status', '--subject', '{oggetto}', '--body-file', '-']
} as const
export type NomeComando = keyof typeof COMANDI

/** L'id di un bot è un UUID: solo così entra in un comando. */
export const ID_BOT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Dove Orca mette la sua CLI su macOS: si prova dopo il percorso delle impostazioni e prima di `orca` nel PATH. */
export const ORCA_APP = '/Applications/Orca.app/Contents/Resources/bin/orca'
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
 */
export const MASCOTTE_ORCA = ['/Applications/Orca.app/Contents/Resources/app.asar.unpacked/out/renderer/assets']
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

/** Quanto aspetta la CLI, di norma: `bot list` ha la sua scadenza nelle impostazioni. */
export const SCADENZA_PREDEFINITA_MS = 10_000
/** Dopo che `bot list` o la lettura di un bot non hanno risposto, per quanto non li si richiede: ogni giro costerebbe la scadenza intera. */
export const RIPROVA_BOT_MS = 60_000

export type Dipendenze = {
  casa: string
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
  dopo: (ms: number, fn: () => void) => { annulla: () => void }
  /**
   * Tiene d'occhio una cartella (non quelle dentro): `cambia` riceve il nome di quello che è cambiato,
   * o null se non si sa. `guasto` avvisa che lo sguardo si è perso. Lancia un errore se la cartella non c'è.
   */
  osserva: (cartella: string, cambia: (nome: string | null) => void, guasto: () => void) => { chiudi: () => void }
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
        execFile(eseguibile, argomenti, { env: envPerLaCli(), timeout: scadenzaMs, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (errore, stdout) =>
          errore ? no(errore) : ok(String(stdout))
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

export function argomentiDi(comando: NomeComando, bot?: string): string[] {
  const modello: readonly string[] = COMANDI[comando]
  // `item1`, `scelta` e `sceltaChat` hanno i loro controlli: passano solo da `argomentiCon`.
  if (modello.includes('{item}') || modello.includes('{oggetto}')) throw new Error(`${comando} needs argomentiCon`)
  if (modello.includes('{bot}')) {
    if (!bot || !ID_BOT.test(bot)) throw new Error(`invalid bot id for ${comando}`)
    return [...modello.map((a) => (a === '{bot}' ? bot : a)), '--json']
  }
  return [...modello, '--json']
}

/** Il numero di un item, per i comandi: un intero positivo e basta. */
const NUMERO_ITEM = /^[1-9][0-9]{0,8}$/

/**
 * Gli argomenti di `item1`, `scelta` e `sceltaChat`, coi segnaposto riempiti e controllati: il bot è un
 * UUID, l'item un numero, l'oggetto è quello di `messaggioScelta` (testo fisso col numero dell'item).
 * Nient'altro entra.
 */
export function argomentiCon(comando: 'item1' | 'scelta' | 'sceltaChat', valori: { bot?: string; item: number; oggetto?: string }): string[] {
  const item = String(valori.item)
  if (!NUMERO_ITEM.test(item)) throw new Error(`invalid item number for ${comando}`)
  if (comando !== 'item1' && (!valori.bot || !ID_BOT.test(valori.bot))) throw new Error(`invalid bot id for ${comando}`)
  if (comando !== 'item1' && valori.oggetto !== oggettoScelta(valori.item)) throw new Error(`unexpected subject for ${comando}`)
  const modello: readonly string[] = COMANDI[comando]
  return [...modello.map((a) => (a === '{item}' ? item : a === 'bot:{bot}' ? `bot:${valori.bot}` : a === '{oggetto}' ? String(valori.oggetto) : a)), '--json']
}

/** Gli eseguibili della CLI da provare, in ordine: le impostazioni, poi la CLI dell'app (macOS, Windows), poi il PATH. */
export function eseguibiliDa(dip: Dipendenze, percorsoOrca: string, windows = cliDiWindows()): string[] {
  return [...new Set([percorsoOrca.trim() && espandi(percorsoOrca.trim(), dip.casa), ORCA_APP, ...windows, 'orca'].filter(Boolean))] as string[]
}

/** L'eseguibile della CLI per un comando fuori dai giri: quello che ha appena risposto ai giri in lettura, o il primo dell'elenco. */
export function eseguibileBuono(dip: Dipendenze, percorsoOrca: string, mem: MemoriaCli, windows = cliDiWindows()): string {
  const tutti = eseguibiliDa(dip, percorsoOrca, windows)
  return mem.buono && tutti.includes(mem.buono) ? mem.buono : tutti[0]
}

/** Un item letto da Orca adesso (`bot item show <numero>`), o un errore. */
export async function leggiItem(dip: Dipendenze, eseguibile: string, numero: number): Promise<any> {
  const dati = JSON.parse(await dip.lancia(eseguibile, argomentiCon('item1', { item: numero })))
  if (!dati?.ok) throw new Error(String(dati?.error?.message ?? dati?.error?.code ?? 'response not ok'))
  return dati.result?.item ?? null
}

/** Il motivo di un invio non riuscito, per lo schermo: corto, su una riga. */
const motivoCorto = (t: unknown): string => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 160).replace(/[.\s]+$/, '')

/**
 * Manda la scelta al bot: un solo tentativo, con un solo eseguibile, perché un secondo tentativo dopo un
 * invio riuscito a metà la manderebbe due volte. `nellItem`: nella chat dell'item (l'item è di quel bot),
 * altrimenti nella sua chat Home. Restituisce null se Orca l'ha presa, altrimenti cosa dire: «non è partito
 * niente» quando Orca l'ha rifiutata o il comando non è partito, «forse è partita» quando il comando è stato
 * fermato a metà o ha risposto qualcosa che non si legge.
 */
export async function mandaScelta(dip: Dipendenze, eseguibile: string, x: { bot: string; numero: number; oggetto: string; corpo: string; nellItem: boolean }): Promise<string | null> {
  const forse = 'Check the chat before trying again: the choice may have reached it.'
  let testo: string
  try {
    testo = await dip.lanciaCon(eseguibile, argomentiCon(x.nellItem ? 'scelta' : 'sceltaChat', { bot: x.bot, item: x.numero, oggetto: x.oggetto }), x.corpo)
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
async function comando(dip: Dipendenze, eseguibili: string[], nome: NomeComando, bot?: string, scadenzaMs?: number): Promise<any> {
  const argomenti = argomentiDi(nome, bot)
  let ultimo: unknown = new Error('no orca executable found')
  for (const eseguibile of eseguibili) {
    try {
      const dati = JSON.parse(await dip.lancia(eseguibile, argomenti, scadenzaMs))
      if (!dati?.ok) throw new Error(String(dati?.error?.message ?? dati?.error?.code ?? 'response not ok'))
      return dati.result
    } catch (errore) {
      ultimo = errore
    }
  }
  throw ultimo
}

/** Quello che si ricorda della CLI tra un giro e l'altro: l'eseguibile buono, gli ultimi dati, a che punto è la rotazione. */
export type MemoriaCli = {
  buono: string | null
  grezza: CliGrezza | null
  turno: number
  /** L'ultima lista intera di `bot list`, e quando è arrivata. `nuova`: è arrivata in sottofondo e il giro dopo la usa senza chiedere. */
  ultima: { bots: any[]; quando: number; nuova: boolean } | null
  /** `bot list` è stato fermato dalla scadenza: quando lo si è chiesto l'ultima volta (da lì si conta il minuto), con quale eseguibile, e l'errore. */
  lista: { quando: number; secondi: number; eseguibile: string; errore: unknown } | null
  /** La richiesta di `bot list` in sottofondo. */
  sonda: Promise<void> | null
  /** Letture di un bot fermate dalla scadenza (`bot work list` chiede anche ai server collegati): quando, per comando e bot. Per un minuto non si richiedono. */
  lenti: Record<string, number>
}
export const memoriaCli = (): MemoriaCli => ({ buono: null, grezza: null, turno: 0, ultima: null, lista: null, sonda: null, lenti: {} })

/**
 * Un giro sulla CLI, un comando dopo l'altro (mai in parallelo), a priorità:
 *  - sempre: `bot list`, gli item del bot `prioritario` (l'orchestratore: la coda), le schede con gli
 *    stati degli agenti, la posta (i flussi) e i worker di orchestrazione (gli agenti avviati dai bot);
 *  - a rotazione, `quanti` per giro: item, lavori e chat degli altri bot e le automazioni;
 *  - tutto insieme al primo giro, con `tutto`, e per un bot appena comparso (così arriva già intero).
 * Se `bot list` è fermato dalla scadenza il giro va avanti con l'ultima lista intera, segnata come vecchia (`parziale`); senza
 * una lista vecchia il giro fallisce, e in sottofondo `bot list` si richiede ogni minuto. Con `tutto` («refresh») si richiede sempre.
 * Un altro comando che manca lascia il dato di prima.
 */
export async function leggiCliAGiri(dip: Dipendenze, percorsoOrca: string, mem: MemoriaCli, opzioni: { tutto?: boolean; prioritario?: string; tuttiGliItem?: boolean; quanti?: number; scadenzaBotMs?: number } = {}): Promise<CliGrezza> {
  const tutti = eseguibiliDa(dip, percorsoOrca)
  // Il primo comando sceglie l'eseguibile buono: gli altri non riprovano quelli che mancano.
  const eseguibili = mem.buono && tutti.includes(mem.buono) ? [mem.buono, ...tutti.filter((e) => e !== mem.buono)] : tutti
  let bots: any[] = []
  let errore: unknown = new Error('no orca executable found')
  let buono = ''
  const scadenza = opzioni.scadenzaBotMs ?? SCADENZA_PREDEFINITA_MS
  const adesso = dip.adesso()
  let parziale: CliGrezza['parziale'] | undefined
  if (mem.ultima?.nuova && !opzioni.tutto) {
    // La richiesta in sottofondo ha avuto risposta: la lista intera, senza avviso e senza chiedere un'altra volta.
    bots = mem.ultima.bots
    mem.ultima.nuova = false
    mem.lista = null
    buono = mem.buono && eseguibili.includes(mem.buono) ? mem.buono : eseguibili[0]
    errore = null
  } else if (mem.lista && !opzioni.tutto) {
    // `bot list` non ha risposto da poco: non si aspetta un'altra scadenza a ogni giro. Resta l'ultima lista intera, segnata come vecchia.
    if (mem.ultima) {
      bots = mem.ultima.bots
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
        bots = botUnici((await comando(dip, [e], 'bot', undefined, scadenza))?.bots ?? [])
        buono = e
        errore = null
        break
      } catch (x) {
        errore = x
        // Fermato dalla scadenza: l'eseguibile c'è e non risponde, un altro non risponderebbe meglio.
        if ((x as { killed?: boolean; signal?: string | null })?.killed || (x as { signal?: string | null })?.signal) {
          fermato = e
          break
        }
      }
    }
    if (!errore) {
      mem.ultima = { bots, quando: adesso, nuova: false }
      mem.lista = null
    } else if (fermato) {
      mem.lista = { quando: adesso, secondi: Math.round(scadenza / 1000), eseguibile: fermato, errore }
      if (mem.ultima) {
        bots = mem.ultima.bots
        buono = fermato
        errore = null
        parziale = { secondi: mem.lista.secondi, da: mem.ultima.quando }
      }
    }
  }
  // Passato un minuto si riprova `bot list` senza aspettarlo: il giro non si ferma, e se risponde lo si usa dal giro dopo.
  // Prima del `throw` di sotto: senza una lista vecchia il giro fallisce, e il pannello deve tornare da solo.
  if (mem.lista && !mem.sonda && adesso - mem.lista.quando >= RIPROVA_BOT_MS) {
    mem.lista.quando = adesso
    const eseguibile = mem.lista.eseguibile
    mem.sonda = comando(dip, [eseguibile], 'bot', undefined, scadenza)
      .then((r) => {
        mem.ultima = { bots: botUnici(r?.bots ?? []), quando: dip.adesso(), nuova: true }
        // Quello che ha risposto è l'eseguibile buono: dopo un avvio senza lista non ce n'era uno, e il primo dell'elenco può non esserci.
        mem.buono = eseguibile
      })
      .catch(() => {})
      .finally(() => {
        mem.sonda = null
      })
  }
  if (errore) {
    mem.buono = null
    throw errore
  }
  mem.buono = buono

  // Una lettura fermata dalla scadenza si salta un minuto, per quel bot e quel comando: un bot lento non svuota gli altri.
  // Quelle della coda non si saltano mai. Dopo una lettura fermata, quel comando non si prova per gli altri bot in questo giro:
  // se chiede a un server che non risponde, ogni bot pagherebbe la scadenza intera. «refresh» (`tutto`) le richiede comunque.
  const fermati = new Set<NomeComando>()
  const prova = async (nome: NomeComando, bot?: string, dellaCoda = false) => {
    const chiave = `${nome}:${bot ?? ''}`
    if (!dellaCoda) {
      const lento = mem.lenti[chiave]
      if (fermati.has(nome) || (!opzioni.tutto && lento !== undefined && dip.adesso() - lento < RIPROVA_BOT_MS)) return null
    }
    try {
      const r = await comando(dip, [buono], nome, bot)
      delete mem.lenti[chiave]
      return r
    } catch (x) {
      if (!dellaCoda && ((x as { killed?: boolean })?.killed || (x as { signal?: string | null })?.signal)) {
        mem.lenti[chiave] = dip.adesso()
        fermati.add(nome)
      }
      return null
    }
  }
  const prima = mem.grezza
  const tutto = Boolean(opzioni.tutto) || !prima
  // I comandi di un bot vanno col suo id: un bot rinominato («👑 Atlas») resta lo stesso bot.
  const ids = bots.map((b) => String(b?.id ?? '')).filter((id) => ID_BOT.test(id))
  const perBot: CliGrezza['perBot'] = {}
  for (const id of ids) if (prima?.perBot[id]) perBot[id] = { ...prima.perBot[id] }
  const grezza: CliGrezza = { bots, perBot, schede: prima?.schede ?? [], automazioni: prima?.automazioni ?? [], posta: prima?.posta ?? [], operai: prima?.operai ?? [], ...(parziale ? { parziale } : {}) }
  const prioritario = opzioni.prioritario && ids.includes(opzioni.prioritario) ? opzioni.prioritario : ''
  // Quando la coda è di tutti i bot (`tuttiGliItem`), gli item di ognuno sono la coda: si leggono a ogni giro.
  const inCoda = (id: string): boolean => (opzioni.tuttiGliItem ? true : id === prioritario)
  type Passo = () => Promise<void>
  const diBot = (id: string, cosa: 'item' | 'lavori' | 'chat'): Passo => async () => {
    const r = await prova(cosa, id, cosa === 'item' && inCoda(id))
    perBot[id] = { ...perBot[id], ...(r === null && perBot[id]?.[cosa] !== undefined ? {} : { [cosa]: r }) }
  }
  const schede: Passo = async () => {
    const r = await prova('schede')
    if (r || !prima) grezza.schede = r?.worktrees ?? []
  }
  const posta: Passo = async () => {
    const r = await prova('posta')
    if (r || !prima) grezza.posta = r?.messages ?? []
  }
  const operai: Passo = async () => {
    const r = await prova('operai')
    if (r || !prima) grezza.operai = r?.workers ?? []
  }
  const automazioni: Passo = async () => {
    const r = await prova('automazioni')
    if (r || !prima) grezza.automazioni = r?.automations ?? []
  }
  const nuovi = ids.filter((id) => !perBot[id])
  // Sempre: la coda, gli stati, i flussi. Un bot nuovo si legge subito tutto.
  const subito: Passo[] = [...ids.filter((id) => inCoda(id) && !nuovi.includes(id)).map((id) => diBot(id, 'item')), ...nuovi.flatMap((id) => [diBot(id, 'item'), diBot(id, 'lavori'), diBot(id, 'chat')])]
  const resto: Passo[] = [...ids.filter((id) => !nuovi.includes(id)).flatMap((id) => [...(inCoda(id) ? [] : [diBot(id, 'item')]), diBot(id, 'lavori'), diBot(id, 'chat')]), automazioni]
  for (const passo of subito) await passo()
  const quanti = tutto ? resto.length : Math.min(resto.length, Math.max(1, Math.floor(opzioni.quanti ?? 1)))
  for (let i = 0; i < quanti; i++) await resto[(mem.turno + i) % resto.length]()
  mem.turno = tutto ? 0 : (mem.turno + quanti) % Math.max(1, resto.length)
  await schede()
  await posta()
  await operai()
  mem.grezza = grezza
  return grezza
}

/** Quanti comandi ha la rotazione, con questi bot: serve a spartirli tra i giri. */
export const comandiARotazione = (bot: number): number => Math.max(1, bot * 3 - 1 + 1)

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
      radiceVera && scelta?.tipo === 'caricata' ? await leggiPfp(dip, radiceVera, casa, scelta.chiave, gia.get(casa) ?? null) : scelta?.tipo === 'mascotte' ? await leggiMascotta(dip, scelta.id, gia.get(casa) ?? null, mascotte) : null
    foto.push({ id: String(bot.id ?? ''), nome: String(bot.name ?? casa), casa, avatar, sua })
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
