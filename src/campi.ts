// I tre campi in più delle righe della vista «Chats», spenti finché non si accendono nel riquadro «[ prefs ]»: il modello
// su cui gira una chat, i token che ha usato, e l'anteprima del testo (che viene dalla CLI, in src/chat.ts). Qui: la preferenza, l'abbinamento con la cronologia delle sessioni di Orca
// (`agent.listSessions` dell'API dei plugin), e quello che si prende dal fondo della trascrizione di Claude Code: il modello e,
// se è acceso «show context use», quanti token c'erano nel contesto dell'ultima risposta. Mai il testo.
//
// L'abbinamento per scheda e titolo, e il modello preso dal fondo della trascrizione, vengono da Mission Control 0.2.0 di
// Junior Sartori (licenza MIT, in NOTICE.md).
import { datiOrca, stessoPercorso, type Dipendenze } from './fonti'
import { titolareDalFondo, type Titolare } from './conti'
import { ms } from './norma'
import type { Misura, SenzaMisura } from './protocol'

/** La chiave della preferenza nello storage: la scrive il pannello (panel/chat.js), il worker la legge soltanto. */
export const CHIAVE_CAMPI = 'chat.campi'
export type CampiChat = { modello: boolean; token: boolean; anteprima: boolean }
/** Quello che c'è nello storage: solo un sì esplicito accende un campo. */
export const campiDa = (x: any): CampiChat => ({ modello: x?.modello === true, token: x?.token === true, anteprima: x?.anteprima === true })

/** Una sessione della cronologia di Orca, per quanto serve qui. */
export type Sessione = { id: string; agente: string; titolo: string; scheda: string; quando: number; gira: boolean; token: number }
/** Quante sessioni si chiedono (le più nuove), e per quanto vale la risposta. */
export const MASSIMO_SESSIONI = 200
export const SESSIONI_VALGONO_MS = 30_000

const numero = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0)
/** Le righe buone di `agent.listSessions`: senza una scheda o un titolo non si abbinano a niente. */
export function normaSessioni(risposta: any): Sessione[] {
  const righe: any[] = Array.isArray(risposta?.sessions) ? risposta.sessions : []
  return righe
    .filter((s) => typeof s?.sessionId === 'string' && typeof s.workspaceId === 'string' && s.workspaceId && typeof s.title === 'string' && s.title.trim())
    .map((s) => ({ id: s.sessionId, agente: String(s.agent ?? ''), titolo: s.title.trim(), scheda: s.workspaceId, quando: numero(s.updatedAt), gira: s.running === true, token: numero(s.totalTokens) }))
}

/**
 * La sessione di una chat: stessa scheda e stesso titolo, perché la cronologia non dice l'id della chat. Tra più d'una,
 * quella che gira, poi la più nuova. Null: nessuna, e allora non si scrive niente.
 */
export function sessioneDi(sessioni: Sessione[], schede: string[], titoli: unknown[]): Sessione | null {
  let migliore: Sessione | null = null
  for (const s of sessioniCon(sessioni, schede, titoli)) {
    if (!migliore || Number(s.gira) > Number(migliore.gira) || (s.gira === migliore.gira && s.quando > migliore.quando)) migliore = s
  }
  return migliore
}

/** Tutte le sessioni di quella scheda con uno di quei titoli. */
export function sessioniCon(sessioni: Sessione[], schede: string[], titoli: unknown[]): Sessione[] {
  const nomi = titoli.filter((t): t is string => typeof t === 'string').map((t) => t.trim()).filter(Boolean)
  return sessioni.filter((s) => schede.includes(s.scheda) && nomi.includes(s.titolo))
}

/** Una sessione che non gira in un terminale, ferma da più di così quando l'agente ha cambiato stato, è una di prima con lo stesso titolo. */
const SESSIONE_DI_PRIMA_MS = 2 * 60_000
/**
 * Come `sessioneDi`, ma per un numero che va detto di quell'agente e di nessun altro. Se più d'una sessione con quel titolo
 * gira nella stessa scheda non si sa quale sia: `ambigua`. Una che non gira vale solo se è stata scritta anche dopo che
 * l'agente è entrato nel suo stato (`da`): se no è una chat vecchia, e quella nuova non è ancora nella cronologia.
 */
export function sessioneCerta(sessioni: Sessione[], schede: string[], titoli: unknown[], da: number | null = null): Sessione | 'ambigua' | null {
  const s = sessioneDi(sessioni, schede, titoli)
  if (s?.gira) return sessioneDi(sessioni.filter((x) => x !== s && x.gira), schede, titoli) ? 'ambigua' : s
  return s && da !== null && da - s.quando > SESSIONE_DI_PRIMA_MS ? null : s
}

/**
 * Di quale sessione è ogni agente di `worktree ps`, o perché non si sa. `righe`: la cronologia (null: non risponde).
 * `idDi`: gli id con cui Orca può chiamare una scheda. `chat`: le chat dei bot, per id. Due agenti sulla stessa sessione non
 * si distinguono: nessuno dei due la prende.
 */
export function abbina(schede: any[], righe: Sessione[] | null, idDi: (scheda: any) => string[], chat: Map<string, { titolo: unknown; home: boolean }>): Map<any, { sessione: string } | { manca: SenzaMisura }> {
  const esiti = new Map<any, { sessione: string } | { manca: SenzaMisura }>(), presa = new Map<string, any>()
  for (const w of schede) {
    for (const g of w?.agents ?? []) {
      const sua = chat.get(String(g?.orcaSessionId ?? ''))
      const s = w._server ? 'server' : String(g?.agentType ?? '').toLowerCase() !== 'claude' ? 'programma' : !righe ? 'cronologia' : (sessioneCerta(righe, idDi(w), sua ? [sua.titolo, sua.home ? 'Home' : ''] : [g.conversationName, g.taskTitle], ms(g.stateStartedAt)) ?? 'sessione')
      if (typeof s === 'string' || s.agente !== 'claude') {
        esiti.set(g, { manca: typeof s === 'string' ? s : 'sessione' })
        continue
      }
      const altro = presa.get(s.id)
      if (altro) esiti.set(altro, { manca: 'ambigua' })
      else presa.set(s.id, g)
      esiti.set(g, altro ? { manca: 'ambigua' } : { sessione: s.id })
    }
  }
  return esiti
}

/** Le trascrizioni di Claude Code: una cartella per progetto, un file `<sessione>.jsonl` per sessione. */
export const TRASCRIZIONI = '.claude/projects'
/** Di una trascrizione si legge solo il fondo. */
export const FONDO_BYTE = 256 * 1024
/** Dopo quanto si ricerca una trascrizione, e si rilegge l'elenco delle radici. */
const RICERCA_MS = 60_000
/** Dopo quanto una che c'è già si ricerca in tutte le cartelle, non solo in quella col nome della sua. */
const RICERCA_INTERA_MS = 10 * 60_000
/** Dopo quanto si rilegge il fondo di una trascrizione che sembra non essere cambiata. */
const RILETTURA_MS = 60_000
const ID_SESSIONE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ID_MODELLO = /^[A-Za-z0-9][A-Za-z0-9._:/@[\]+-]{0,79}$/

// ---------- il contesto in uso, e l'account ----------

/** La chiave delle preferenze «show context use» e «show last recorded account» nello storage: la scrive il pannello (panel/contesto.js), il worker la legge soltanto. */
export const CHIAVE_AGENTI = 'agenti.campi'
export type CampiAgenti = { contesto: boolean; conto: boolean }
export const campiAgentiDa = (x: any): CampiAgenti => ({ contesto: x?.contesto === true, conto: x?.conto === true })

/** Quanto contesto usava l'ultima risposta, e con che modello. `compattata`: dopo non c'è ancora una risposta. `nessuna`: non ce n'è. `lontana`: è più su del fondo che si legge. */
export type Uso = { token: number; modello: string } | 'compattata' | 'nessuna' | 'lontana'

/**
 * La finestra dei modelli che Claude Code fa girare sempre con la stessa, per nome esatto. Un milione: «Extended context» in
 * code.claude.com/docs/en/model-config (i Fable, Sonnet 5 e successivi, Haiku 5.5, Opus 4.7 e successivi, senza suffisso
 * `[1m]`). Duecentomila: «All models» in platform.claude.com/docs/en/models/overview. Opus 4.6 e Sonnet 4.6 non ci sono:
 * hanno l'una o l'altra, e la trascrizione non dice quale. Un modello che non è qui ha una finestra che non si sa.
 */
const FINESTRE: Record<string, number> = {
  ...Object.fromEntries(['fable-5', 'fable-5-1', 'fable-5-2', 'opus-4-7', 'opus-4-8', 'opus-5', 'opus-5-5', 'opus-5-6', 'sonnet-5', 'sonnet-5-5', 'sonnet-5-6', 'haiku-5-5'].map((m) => [m, 1_000_000])),
  ...Object.fromEntries(['opus-4', 'opus-4-1', 'opus-4-5', 'sonnet-4', 'sonnet-4-5', 'haiku-4-5'].map((m) => [m, 200_000]))
}
/** La finestra di un modello: `[1m]` in fondo al nome lo dice, se no la tabella. Null: non si sa, anche quando i token non ci starebbero. */
export function finestraDi(modello: string, token = 0): number | null {
  const m = /^claude-([a-z]+-\d{1,2}(?:-\d{1,2})?)(?:-\d{8})?(\[1m\])?$/i.exec(modello)
  const finestra = m ? (m[2] ? 1_000_000 : Object.hasOwn(FINESTRE, m[1].toLowerCase()) ? FINESTRE[m[1].toLowerCase()] : null) : null
  return finestra !== null && token <= finestra ? finestra : null
}

/** I token nel contesto di una risposta: quelli in ingresso, più quelli scritti e letti dalla cache. L'uscita non conta, come in Claude Code. */
function usoDi(usage: any, modello: string): Uso {
  const parti = [usage?.input_tokens, usage?.cache_creation_input_tokens ?? 0, usage?.cache_read_input_tokens ?? 0]
  if (!parti.every((n) => Number.isSafeInteger(n) && n >= 0)) return 'nessuna'
  const token = parti.reduce((a, b) => a + b, 0)
  return token > 0 ? { token, modello } : 'nessuna'
}

/**
 * Cosa dice il fondo di una trascrizione, dall'ultima riga in su: il modello dell'ultima risposta della chat, e il suo uso
 * del contesto. Non contano i sotto-agenti (`isSidechain`), né le risposte finte e gli errori (`<synthetic>`). Se prima di
 * una risposta si trova una compattazione, il numero di prima non vale più. `uso` null: qui non c'è né l'una né l'altra. Una
 * riga tagliata o che non si legge si salta.
 */
export function dalFondo(testo: string): { modello: string; uso: Uso | null } {
  const righe = testo.split('\n')
  let modello = '', uso: Uso | null = null
  for (let i = righe.length - 1; i >= 0 && !(modello && uso); i--) {
    if (!/"model"|"compact_boundary"|"isCompactSummary"/.test(righe[i])) continue
    let r: any
    try {
      r = JSON.parse(righe[i])
    } catch {
      // La prima riga del fondo è quasi sempre tagliata.
      continue
    }
    if (!r || typeof r !== 'object' || r.isSidechain === true) continue
    if ((r.type === 'system' && r.subtype === 'compact_boundary') || (r.type === 'user' && r.isCompactSummary === true)) {
      uso ??= 'compattata'
      continue
    }
    const m = r.type === 'assistant' && r.isApiErrorMessage !== true ? r.message?.model : ''
    if (typeof m !== 'string' || !ID_MODELLO.test(m)) continue
    modello ||= m
    uso ??= usoDi(r.message.usage, m)
  }
  return { modello, uso }
}

/** Quello che va al pannello del contesto di una sessione: due numeri, o il perché mancano. */
export const misuraDa = (uso: Uso): Misura => (typeof uso === 'string' ? { manca: uso } : { contesto: uso.token, finestra: finestraDi(uso.modello, uso.token) })

// ---------- la lettura ----------

/** Per sessione: dov'è la trascrizione (vuoto: non c'è), quando la si è cercata (`cercataTutta`: in ogni cartella), quando la si è letta (`letta`) e com'era (`impronta`: src/fonti.ts), e cosa diceva. `titolare`: di chi è (src/conti.ts); undefined finché non lo si chiede, null se non lo dice. */
export type Trascrizione = { radice: string; percorso: string; cercata: number; cercataTutta: number; letta: number; impronta: string; modello: string; uso: Uso; titolare?: Titolare | null }
/** `inCorso`: la lettura di una sessione che non è ancora finita. */
export type MemoriaTrascrizioni = { sessioni: Map<string, Trascrizione>; inCorso: Map<string, Promise<Trascrizione | null>>; radici: { quando: number; elenco: string[] } | null }
export const memoriaTrascrizioni = (): MemoriaTrascrizioni => ({ sessioni: new Map(), inCorso: new Map(), radici: null })

/** Quante cartelle di Claude Code si guardano al massimo, e quanto può essere grande l'elenco che ne tiene Orca. */
const MASSIMO_RADICI = 20
const MASSIMO_ELENCO = 64 * 1024
/**
 * Le cartelle `projects` in cui Claude Code può scrivere qui: `~/.claude`, i profili degli account di Orca, e le cartelle di
 * configurazione che Orca ha visto usare (`CLAUDE_CONFIG_DIR`), dall'elenco che tiene nella cartella dei suoi dati. Solo dentro
 * la casa di chi usa il computer, e ognuna una volta sola: più d'una può essere un collegamento alla stessa.
 */
async function radiciDi(dip: Dipendenze, mem: MemoriaTrascrizioni): Promise<string[]> {
  if (mem.radici && dip.adesso() - mem.radici.quando < RICERCA_MS) return mem.radici.elenco
  const orca = datiOrca(dip.casa, dip.posto), elencoDiOrca = `${orca}/claude-observed-config-dirs.json`
  const profili = (await dip.elenca(`${orca}/claude-profiles`).catch(() => [])).filter((n) => /^[\w-]{1,80}$/.test(n)).map((n) => `${orca}/claude-profiles/${n}/home`)
  let viste: string[] = []
  try {
    const scritte = (await dip.stato(elencoDiOrca)).file ? JSON.parse(new TextDecoder().decode(await dip.leggiByte(elencoDiOrca, MASSIMO_ELENCO))) : []
    const inCasa = (x: unknown): x is string => typeof x === 'string' && x.length <= 1000 && /^[\\/]/.test(x.slice(dip.casa.length)) && x.startsWith(dip.casa) && !x.split(/[\\/]/).includes('..')
    viste = Array.isArray(scritte) ? scritte.filter(inCasa) : []
  } catch {
    // Orca non lo tiene, o lo tiene in un altro modo: restano le altre.
  }
  const elenco = [`${dip.casa}/${TRASCRIZIONI}`], vere = new Set([await dip.vero(elenco[0]).catch(() => elenco[0])])
  for (const cartella of [...profili.slice(0, MASSIMO_RADICI), ...viste.slice(0, MASSIMO_RADICI)]) {
    const radice = `${cartella.replace(/[\\/]+$/, '')}/projects`
    const vera = await dip.vero(radice).catch(() => null)
    if (vera === null || vere.has(vera)) continue
    vere.add(vera)
    elenco.push(radice)
  }
  mem.radici = { quando: dip.adesso(), elenco }
  return elenco
}

/**
 * Com'è adesso una trascrizione. Lancia se il file, o la cartella del suo progetto, è un collegamento simbolico: si
 * leggono solo file che stanno davvero lì. La radice invece può esserlo: c'è chi tiene `~/.claude` altrove.
 */
async function comE(dip: Dipendenze, radice: string, percorso: string): Promise<{ modificato: number; nodo: string; impronta: string }> {
  const { file, modificato, nodo, impronta } = await dip.stato(percorso)
  if (!file || !stessoPercorso(await dip.vero(percorso), (await dip.vero(radice)) + percorso.slice(radice.length))) throw new Error('not a regular file')
  return { modificato, nodo, impronta }
}

const nuova = (adesso: number): Trascrizione => ({ radice: '', percorso: '', cercata: adesso, cercataTutta: adesso, letta: 0, impronta: '', modello: '', uso: 'nessuna' })

/** Quello che dice la trascrizione di una sessione di Claude Code; di chi è, solo con `conTitolare`. Un file che sembra non essere cambiato si rilegge una volta al minuto. Non lancia mai errori: null se non c'è o non si può leggere. */
export async function leggiTrascrizione(dip: Dipendenze, mem: MemoriaTrascrizioni, sessione: string, conTitolare = false): Promise<Trascrizione | null> {
  if (!ID_SESSIONE.test(sessione)) return null
  // Una lettura per volta: finché la prima cerca, una seconda (la vista «Chats» durante un giro) direbbe che il file non c'è.
  // Dopo, riparte da quello che la prima ha trovato: di solito le basta vedere che il file non è cambiato.
  const prima = mem.inCorso.get(sessione)
  const mia = (prima ?? Promise.resolve()).then(() => leggiAdesso(dip, mem, sessione, conTitolare))
  mem.inCorso.set(sessione, mia)
  try {
    return await mia
  } finally {
    if (mem.inCorso.get(sessione) === mia) mem.inCorso.delete(sessione)
  }
}
/**
 * Dov'è la trascrizione di una sessione: tra più d'una vale quella scritta per ultima. `cartella`: si guarda solo in quella, in
 * ogni radice. Claude Code dà alla cartella il nome del percorso in cui lavora, quindi una chat ripresa con un altro profilo
 * scrive in un'altra radice ma in una cartella con lo stesso nome: un file per radice, invece di uno per progetto.
 */
async function cerca(dip: Dipendenze, mem: MemoriaTrascrizioni, sessione: string, cartella?: string): Promise<{ radice: string; percorso: string; modificato: number } | null> {
  let ultima: { radice: string; percorso: string; modificato: number } | null = null
  for (const radice of await radiciDi(dip, mem)) {
    for (const nome of cartella ? [cartella] : await dip.elenca(radice).catch(() => [])) {
      const percorso = `${radice}/${nome}/${sessione}.jsonl`
      const c = await comE(dip, radice, percorso).catch(() => null)
      if (c && (!ultima || c.modificato > ultima.modificato)) ultima = { radice, percorso, modificato: c.modificato }
    }
  }
  return ultima
}

async function leggiAdesso(dip: Dipendenze, mem: MemoriaTrascrizioni, sessione: string, conTitolare: boolean): Promise<Trascrizione | null> {
  const adesso = dip.adesso()
  let sua = mem.sessioni.get(sessione)
  if (!sua || adesso - sua.cercata >= RICERCA_MS) {
    const tutta = !sua?.percorso || adesso - sua.cercataTutta >= RICERCA_INTERA_MS
    // Segnato prima di cercare: chi guarda intanto sa che la si sta già cercando.
    if (sua) sua.cercata = adesso
    else mem.sessioni.set(sessione, (sua = nuova(adesso)))
    if (tutta) sua.cercataTutta = adesso
    const trovata = await cerca(dip, mem, sessione, tutta ? undefined : sua.percorso.split('/').at(-2))
    // In un altro posto è un altro file: di quello di prima non vale niente.
    if (trovata && trovata.percorso !== sua.percorso) {
      sua = { ...nuova(adesso), cercataTutta: sua.cercataTutta, radice: trovata.radice, percorso: trovata.percorso }
      mem.sessioni.set(sessione, sua)
    }
  }
  if (!sua.percorso) return null
  try {
    const { impronta, nodo } = await comE(dip, sua.radice, sua.percorso)
    // Un'impronta uguale di solito vuol dire che il file non è cambiato, ma non lo prova: ogni tanto si guarda dentro lo stesso.
    if (impronta !== sua.impronta || adesso - sua.letta >= RILETTURA_MS || (conTitolare && sua.titolare === undefined)) {
      const { fondo, byte, impronta: letto } = await dip.leggiFondo(sua.percorso, FONDO_BYTE, nodo)
      // Vale solo quello che c'è scritto nel fondo di adesso. Quello che si sapeva da prima, e che ora è più su, non si tiene: che
      // sia ancora lì lo direbbe solo una rilettura di tutto il file, perché chi lo riscrive può lasciarne uguale la fine.
      const testo = new TextDecoder().decode(fondo), { modello, uso } = dalFondo(testo)
      Object.assign(sua, { impronta: letto, letta: adesso, modello, uso: uso ?? (byte <= FONDO_BYTE ? 'nessuna' : 'lontana') })
      if (conTitolare) sua.titolare = titolareDalFondo(testo, sessione) ?? null
      else delete sua.titolare
    }
  } catch {
    mem.sessioni.delete(sessione)
    return null
  }
  return sua
}
