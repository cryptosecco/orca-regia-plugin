// Il worker del plugin. Tiene il quadro aggiornato in tempo reale: giri di lettura che non si
// sovrappongono, fatti partire dal tempo e dai file che cambiano (un evento di Orca non ne aggiunge); a ogni giro
// avvisa il pannello, aggiorna la voce nella barra di stato e avvisa quando qualcosa di nuovo aspetta una risposta.
//
// In lettura, con tre eccezioni volute: portare Orca su una scheda o un terminale (workspace:write),
// mostrare un avviso (notifications:show) e, solo se nel menu «Send choices to» della Queue c'è un bot,
// mandargli con la CLI di Orca la scelta premuta su un'opzione della coda (`regia.scelta`). Non scrive ad
// agenti o terminali e non risponde agli item.
//
// Dalla vista Hierarchy: i team corretti a mano e la gerarchia si salvano nello storage del plugin, e «Apply to bots»,
// solo dopo l'anteprima e la conferma, manda a ogni bot della gerarchia un messaggio con la sua regola
// (`regia.gerarchia.applica`), una volta sola per regola. Non scrive nelle case dei bot.
//
// I server Orca abbinati si leggono solo se nel menu «Paired servers» del pannello se ne sceglie uno, o tutti. Quello
// che riguarda un bot di un server (la domanda riletta, la scelta mandata, la scheda aperta) va a quel server, o niente.
import type { OrcaWorkerApi } from 'orca/worker'
import { barraSalvata, leggiBarraOrca, memoriaBarra, type BarraOrca } from './gruppi-orca'
import { apriChat, CASE_BOT, comandiARotazione, dipendenzeVere, dividiPercorso, eseguibileBuono, espandi, FILE_DI_CASA, ID_BOT, ID_CHAT, leggiCliAGiri, leggiFoto, leggiFotoDeiServer, leggiItem, mandaSposta, leggiMotore, leggiRegistro, leggiSandbox, leggiSchedeDi, depositoOrca, mandaRegola, mandaRichiestaPriorita, mandaScelta, rigaRifiuto, type Rifiuto, memoriaCli, memoriaDeposito, SANDBOX, FORSE, type Dipendenze, type Presa } from './fonti'
import { anteprimaSposta, chiesteDa, chiesteVive, type MossaChiesta, unaMossa, attesaNuove, avatarDi, livelliSceltiDa, type LivelliScelti, idIgnoto, botScelteDa, chatDiGruppo, chiaveDellaVoce, chiaveScelta, botDellaChiaveScelta, improntaDomanda, titoloItem, RICARICA_PANNELLO, senzaImpronta, stessiQuesiti, prioritaDa, prioritaVive, visteDa, visteNuove, type Ingressi, type PrioritaScelta, DI_CHI_CHIEDE, componi, corto, destinoScelte, fotoDi, gerarchiaDa, improntaRegole, legamiDa, legamiTra, linguaSceltaDa, messaggioScelta, regolePerBot, richiestePriorita, squadreCon, leadDa, leadDaGerarchia, leadVivi, tenendoGliAssenti, teamDa, testoAvvisoViolazioni, unisciLegami, violazioniNuove, NOME_SERVER, normaCli, normaDomanda, normaMotore, normaSandbox, orchestratoreTra, vociDellaFila, proveFinite, quesitiDi, richiestaScelta, schedaPer, schedeApribili, cartellaDi, scelteVive, serverDi, serverLetto, serverSceltoDa, testoAvviso, voceBarra, type FotoBot, type Legame, type ParteCli, type Squadre } from './norma'
import { applicaAvvio, avvioDi, avvioIniziale, avvioSalvatoDa, CHIAVE_AVVIO, comeArriva, proponiCoordinatore, valoreCodaBot, type AvvioSalvato } from './avvio'
import { EDIZIONE } from './edizione'
import { impostazioniDa, NOME, type Impostazioni } from './opzioni'
import type { AnteprimaRegole, AnteprimaSposta, EsitoSposta, Avvio, Bersaglio, BotScelte, PercheSaltato, EsitoRegola, EsitoScelta, Gerarchia, LinguaScelta, ModoCoda, Prova, Quadro, SceltaInviata, ServerDiBot, ServerScelto, Team } from './protocol'

/** L'id della voce nella barra di stato e quello del comando, come nel manifest. */
const VOCE = EDIZIONE.voce ?? 'status'
const COMANDO = EDIZIONE.comando ?? 'show'
/** Le impostazioni del manifest, per chiave. */
const CHIAVI: readonly string[] = EDIZIONE.chiavi ?? ['queueBot', 'titleFormat', 'laneOrder', 'animations', 'refreshSeconds', 'notifications', 'expectedBots', 'stateFile', 'orcaCli']
/** L'unica impostazione che il plugin scrive, e solo dopo un clic su «Use <bot>» o «No coordinator» dell'avvio guidato: il bot che tiene la coda. */
const CHIAVE_CODA = 'queueBot'
const PRIMO_GIRO_MS = 1500
/**
 * La pausa più corta dalla fine di un giro sulla CLI al successivo, con un pannello aperto (quella vera: `pausaCli`). In ogni giro ci sono sempre la coda dell'orchestratore, gli stati
 * degli agenti e la posta; il resto (item, lavori e chat degli altri bot, automazioni) va a rotazione, e
 * l'impostazione «refreshSeconds» dice in quanto tempo la rotazione fa il giro completo.
 */
export const GIRO_CLI_MS = 4000
/**
 * Quanto «refresh» aspetta il giro intero prima di rispondere col quadro che c'è: meno dei 30 secondi che Orca aspetta di suo.
 * Dalla 0.9.8 il pannello ne aspetta davvero 120, ma il tasto non deve restare fermo due minuti.
 */
export const ATTESA_TUTTO_MS = 25_000
/**
 * Senza un pannello aperto il worker va a riposo: il giro sulla CLI parte una volta al minuto (di più se la CLI è lenta: `pausaCli`), e gli eventi di
 * Orca non ne fanno partire altri. La barra di stato e gli avvisi restano vivi, solo più lenti. Il pannello si
 * sente da quello che chiede: a ogni giro il worker lo avvisa (`regia.cambiato`) e lui rilegge il quadro.
 */
export const GIRO_A_RIPOSO_MS = 60_000
/** Mai più di così tra due giri sulla CLI, per quanto sia lenta: la barra di stato e gli avvisi restano vivi. */
export const PAUSA_MASSIMA_MS = 300_000
/**
 * Quanto si aspetta dalla fine di un giro sulla CLI al successivo, sapendo quanto è durato l'ultimo (`durataMs`): la CLI
 * di Orca serve anche agli agenti e a chi la usa a mano, e Regia non la deve tenere occupata. Con un pannello aperto la
 * pausa è almeno lunga quanto il giro (al massimo metà del tempo sulla CLI); a riposo nove volte il giro (circa un decimo).
 * Con una CLI svelta non cambia niente: 4 secondi con un pannello aperto, un minuto a riposo.
 */
export function pausaCli(riposo: boolean, durataMs: number): number {
  const durata = Number.isFinite(durataMs) && durataMs > 0 ? durataMs : 0
  return Math.min(PAUSA_MASSIMA_MS, riposo ? Math.max(GIRO_A_RIPOSO_MS, 9 * durata) : Math.max(GIRO_CLI_MS, durata))
}
/** Se da così tanto prima della fine del giro precedente (o dell'inizio di questo, per il primo) nessun pannello ha chiesto niente, non ce n'è uno aperto. */
const PANNELLO_VIVO_MS = 15_000
/** Dopo un evento di Orca o un file che cambia si aspetta un attimo, per prenderne più d'uno insieme. */
const DOPO_EVENTO_MS = 400
/** Mai due giri più vicini di così, nemmeno sotto una raffica di eventi. */
const MINIMO_TRA_GIRI_MS = 1000

/** Dove restano le scelte già mandate, nello storage del plugin: un pannello riaperto o un worker ripartito non le rimanda. */
const CHIAVE_INVIATE = 'scelte.inviate'
/**
 * Il bot scelto nel menu «Send choices to» della Queue, nello storage del plugin (`storage:own`): non è
 * un'impostazione del manifest, così la 0.8.5 non aggiunge contributi e l'aggiornamento non chiede di
 * nuovo l'approvazione. Lo scrive solo il worker, su richiesta del pannello (`regia.botScelte`).
 */
const CHIAVE_BOT = 'scelte.bot'
/**
 * La scelta del menu «Paired servers», nello storage del plugin: nessun server (il default), tutti, o uno. Non è
 * un'impostazione del manifest, per lo stesso motivo del menu «Send choices to».
 */
const CHIAVE_SERVER = 'server.scelto'
/**
 * La lingua del pannello scelta nelle preferenze, nello storage del plugin: `{ lingua, quando }`. Non è
 * un'impostazione del manifest: una in più sarebbe un accesso nuovo da far approvare a chi aggiorna.
 */
const CHIAVE_LINGUA = 'lingua'
/**
 * Le preferenze di «platform and model» del riquadro «preferences», nello storage del plugin: le scrive il pannello
 * (panel/models.js, `CHIAVE_MODELLI`). Il worker ci legge solo se le etichette sono nascoste.
 */
const CHIAVE_MODELLI = 'modelli.preferenze'
/**
 * I team e la gerarchia della vista Hierarchy, nello storage del plugin (non nelle impostazioni, che tengono solo
 * tipi semplici): i team corretti a mano; i legami tra bot già visti, da cui si propongono gli altri; la gerarchia
 * del costruttore; a quali bot è già stata mandata quale regola (per non rimandarla); le violazioni già avvisate.
 */
const CHIAVE_TEAM = 'team.manuali'
const CHIAVE_LEGAMI = 'team.legami'
const CHIAVE_GERARCHIA = 'gerarchia'
/** Quando la gerarchia o un lead sono stati cambiati l'ultima volta da qualcuno (ms): serve dove i livelli sono condivisi. */
const CHIAVE_LIVELLI = 'gerarchia.cambiata'
/** I livelli che c'erano prima di essere sostituiti da quelli del file condiviso: gli ultimi `MASSIMO_COPIE`, dal più vecchio. */
const CHIAVE_COPIE = 'gerarchia.copie'
const MASSIMO_COPIE = 5
/** Di quanto la data di un file condiviso può stare avanti all'orologio di qui: oltre, il file non vale. */
export const LIVELLI_AVANTI_MS = 5 * 60_000
const CHIAVE_REGOLE = 'gerarchia.inviate'
const CHIAVE_VIOLAZIONI = 'gerarchia.avvisate'
/**
 * I gruppi di Orca: il lead scelto per ogni gruppo; gli ultimi gruppi letti (restano, con «not updated», se Orca
 * smette di darli); l'interruttore di «preferences», dove c'è; e com'erano fatti team e lead l'ultima volta, per non
 * avvisare di quello che cambia solo perché i team sono cambiati.
 */
const CHIAVE_LEAD = 'gruppi.lead'
const CHIAVE_BARRA = 'gruppi.ultimi'
const CHIAVE_SEGUI = 'gruppi.segui'
const CHIAVE_STRUTTURA = 'gerarchia.struttura'
const CHIAVE_CAMBIO = 'gruppi.cambio'
/** Per quanto i gruppi che non si leggono restano senza la scritta «not updated»: Chromium scrive su disco con ritardo e riordina i suoi file. */
export const PAZIENZA_GRUPPI_MS = 2 * 60_000
/**
 * Quello che la fila unica ricorda, nello storage del plugin: da quando aspetta ogni domanda (la CLI non lo dice: si
 * prende nota la prima volta che se ne vede l'evento), e le priorità scelte nel pannello, che non toccano Orca: niente
 * titolo riscritto, niente messaggio al bot. Restano finché l'item è aperto.
 */
const CHIAVE_VISTE = 'coda.viste'
const CHIAVE_PRIORITA = 'coda.priorita'
/** Come si guarda la Queue: «corsie», o la fila unica per qualunque altro valore (la board compresa) e finché nessuno ha scelto. La scrive il pannello (regia.js). */
const CHIAVE_MODO = 'coda.modo'
/** A quali bot è già stata mandata la richiesta di scrivere la priorità nel titolo, con quale testo e quando: non riparte uguale. */
const CHIAVE_RICHIESTE = 'coda.richieste'
/**
 * La board, «ask the bot»: le mosse chieste ai bot (per bot e uid dell'item: quale, e quando è partito il messaggio),
 * finché l'item resta nella colonna di partenza; e l'interruttore di «preferences», dove c'è.
 */
const CHIAVE_CHIESTE = 'coda.chieste'
const CHIAVE_SPOSTA = 'coda.sposta'
/** Tutti i server abbinati, come li sceglie il menu. */
const TUTTI_I_SERVER: ServerScelto = { via: '*', nome: '' }
/** Come finisce, col registro condiviso, il motivo di un invio che forse è arrivato. */
const FORSE_E_BASTA = 'Check the chat: the choice may have reached it. The Regia will not send it again for this question: if it is not there, answer there.'

let ferma: (() => void) | null = null

export function avvia(orca: OrcaWorkerApi, dip: Dipendenze = dipendenzeVere()): void {
  let quadro: Quadro | null = null
  let inCorso: Promise<Quadro> | null = null
  let timer: { annulla: () => void } | null = null
  let scadenza = Infinity
  let ultimoGiro = -Infinity
  let ultimoCli = -Infinity
  // Quando è finito l'ultimo giro: è da lì che un pannello aperto viene avvisato e richiede il quadro.
  let fineGiro = Infinity
  // L'ultima richiesta di un pannello, e se il worker è a riposo perché nessun pannello è aperto.
  let ultimoPannello = -Infinity
  let riposo = false
  let viva = true
  // Cosa deve fare il prossimo giro: i file locali (Motore, case dei bot) si rileggono sempre, la CLI solo
  // se `cli`, e tutta insieme se `tutto` (il primo giro, e quando si preme «refresh»).
  // `ancora`: qualcosa è cambiato mentre un giro girava, quindi ne serve un altro appena finisce.
  const daFare = { cli: true, tutto: true, ancora: false }
  let inCorsoTutto = false
  /** Quanto è durato l'ultimo giro che ha letto la CLI (ms). */
  let durataCli = 0
  const memoria = memoriaCli()
  // Ultimi dati buoni della CLI: restano a schermo, con la loro età, se la CLI smette di rispondere.
  let cli: { parte: ParteCli | null; quando: number | null; errore: string | null } = { parte: null, quando: null, errore: null }
  // I bot di cui nell'ultimo giro sulla CLI si sono letti davvero gli item.
  let itemLetti = new Set<string>()
  let schedeApi: { id: string; path: string; host: string | null }[] = []
  const daApi = (w: any): { id: string; path: string; host: string | null } => ({ id: String(w.id), path: String(w.path), host: typeof w.hostId === 'string' ? w.hostId : null })
  let workspaces: any[] | null = null
  // Le foto profilo dei bot: restano le ultime lette se una lettura fallisce.
  let foto: FotoBot[] = []
  // Quelle dei bot che vivono su un server abbinato, da quello che l'Orca di qui si tiene da parte.
  let fotoServer: FotoBot[] = []
  const deposito = memoriaDeposito()
  // Lo scaffale delle foto dei bot dei server, se c'è; i caricamenti di qui già messi da parte; e l'ultimo elenco
  // detto dei caricamenti di cui manca il file (null: ancora nessuno).
  const scaffale = dip.scaffale?.(dip.casa)
  const ricordate = new Set<string>()
  let mancantiDette: string | null = null
  // La sandbox degli audit: le prove vive e quelle appena finite. Null: su questa macchina non c'è.
  let sandbox: { prove: Prova[] } | null = null
  let barra = ''
  let chiaviAttese: string | null = null
  // Le scelte già mandate (per chiaveScelta) e quelle che stanno partendo adesso: la stessa scelta
  // non parte due volte, nemmeno con due clic di fila o due pannelli aperti. `inviate` è null finché lo storage
  // non si è letto: quello mandato intanto sta in `daSalvare`, e nello storage non si scrive.
  let inviate: Record<string, SceltaInviata> | null = null
  let daSalvare: Record<string, SceltaInviata> = {}
  // Il bot scelto nel menu «Send choices to»: undefined finché non si è letto lo storage, null se non c'è.
  let botScelte: BotScelte | null | undefined
  // La scelta del menu «Paired servers»: undefined finché non si è letto lo storage, null se è spento.
  let serverScelto: ServerScelto | null | undefined
  const inVolo = new Map<string, Promise<EsitoScelta>>()
  // I bot.json scartati (troppo grandi, o non file normali): ognuno si scrive nel registro una volta sola, non a ogni
  // giro. Se il file torna leggibile e poi si guasta di nuovo, lo si ridice.
  let scartatiDetti = new Set<string>(), scartatiDelGiro = new Set<string>()
  const botJsonScartato = (casa: string, perche: string, motivo: string): void => {
    // Per casa e per motivo (troppo grande, non un file), senza la misura: un file che cresce non lo ridice a ogni giro.
    const chiave = `${casa}\n${motivo}`
    scartatiDelGiro.add(chiave)
    if (!scartatiDetti.has(chiave)) orca.log(`bots: the bot.json of “${casa}” is ${perche}. That bot keeps working; here it has no picture of its own.`)
  }
  // I team e la gerarchia: null finché lo storage non si è letto. Le regole mandate: per id del bot, l'impronta
  // della regola e quando; null finché non si sono lette, e allora «Apply to bots» non manda niente.
  let squadre: Required<Squadre> | null = null
  // I gruppi di Orca: gli ultimi letti (undefined finché lo storage non si è letto, null se Orca non ne ha), da quando
  // non si leggono, e l'interruttore (undefined finché non si è letto lo storage).
  const memBarra = memoriaBarra()
  let ultimaBarra: BarraOrca | null | undefined
  let barraGuasta: number | null = null
  let seguiOrca: boolean | undefined
  // I lead sono già nello storage: senza, la prima volta si ricavano dalla gerarchia di prima.
  let leadSalvati = false
  let struttura: string | null | undefined
  let cambio: { forma: string; quando: number } | null = null
  let regole: Record<string, { impronta: string; quando: number }> | null = null
  let violazioniViste: string | null = null
  let applicaInVolo: Promise<{ esiti: EsitoRegola[] } | { errore: string }> | null = null
  // Le richieste di scrivere la priorità nel titolo già mandate: per id del bot, l'impronta del testo e quando. Null
  // finché lo storage non si è letto, e allora non parte niente.
  let richieste: Record<string, { impronta: string; quando: number }> | null = null
  let chiediInVolo: Promise<{ esiti: EsitoRegola[] } | { errore: string }> | null = null
  // Da quando aspetta ogni domanda e le priorità scelte nel pannello: null finché lo storage non si è letto (e allora
  // non ci si scrive sopra: quello che ricordava resta).
  let viste: Record<string, number> | null = null
  let priorita: Record<string, PrioritaScelta> | null = null
  // Le mosse chieste ai bot dalla board, dallo storage del plugin (null finché non si sono lette); quelle che stanno
  // partendo adesso, per item: due clic insieme fanno un invio solo; e l'interruttore di «preferences», dove c'è.
  let chieste: Record<string, MossaChiesta> | null = null
  const spostaInVolo = new Map<string, Promise<EsitoSposta>>()
  let chiediAlBot: boolean | undefined
  // Con cosa è stato composto `quadro`, sempre quello che c'è adesso: una priorità cambiata rifà la fila da qui, senza un giro.
  let ultimiIngressi: Ingressi | null = null
  // La lingua scelta per il pannello: undefined finché non si è letto lo storage, null se nessuno ha scelto.
  let linguaScelta: LinguaScelta | null | undefined
  // La stessa, nel file condiviso con chi mostra il pannello fuori da Orca, se c'è.
  const linguaCondivisa = dip.lingua?.(dip.casa)
  // I livelli nel file condiviso con chi mostra il pannello fuori da Orca, se c'è; e quando i miei sono cambiati
  // l'ultima volta (undefined: lo storage non si è ancora letto).
  const livelliCondivisi = dip.livelli?.(dip.casa)
  let livelliQuando: number | undefined
  // Com'erano fatti i miei livelli l'ultima volta che erano in pari con quella data (null: non si sa), e se la data
  // è già nello storage.
  let livelliImpronta: string | null = null
  let livelliSegnati = false
  // Il registro delle scelte condiviso con altri processi che le mandano, se c'è.
  const registro = dip.registro?.(dip.casa)
  // Se le scelte dello storage ci sono già entrate, e le domande (o le scelte) che erano aperte all'ultimo giro
  // coi dati nuovi: quando una non lo è più, il registro la dimentica.
  let migrata = false
  let apertePrima: string[] = []
  // Le cartelle tenute d'occhio, per percorso.
  const occhi = new Map<string, { chiudi: () => void }>()
  // Cosa fare quando in una cartella tenuta d'occhio cambia qualcosa, per percorso.
  const cambi = new Map<string, (nome: string | null) => void>()

  /**
   * Ogni scrittura nello storage del plugin passa da qui. Finché non si sa chi arriva (l'avvio guidato lo decide dalle
   * chiavi dello storage, e la lettura può fallire: allora si riprova al giro dopo), prima di scrivere una chiave per
   * la prima volta si guarda se c'era già: quelle nate in questo avvio non contano, quando poi le chiavi si leggono.
   * Così un'installazione nuova non diventa un aggiornamento solo perché il worker ha scritto prima di sapere. Una
   * chiave di cui non si riesce a sapere vale come una che c'era: nel dubbio non si mostra niente di nuovo.
   * Deciso chi arriva (o dove l'avvio è spento) è una scrittura e basta.
   */
  let arrivoDeciso = Boolean(EDIZIONE.senzaAvvio)
  const nateOra = new Set<string>()
  const cEranoGia = new Set<string>()
  async function scrivi(chiave: string, valore: Parameters<OrcaWorkerApi['storage']['set']>[1]): Promise<void> {
    if (!arrivoDeciso && chiave !== CHIAVE_AVVIO && !nateOra.has(chiave) && !cEranoGia.has(chiave)) {
      try {
        ;((await orca.storage.get(chiave)) === null ? nateOra : cEranoGia).add(chiave)
      } catch {
        cEranoGia.add(chiave)
      }
    }
    return orca.storage.set(chiave, valore)
  }

  /** Le impostazioni di adesso. Una che non si legge prende il suo valore neutro: nessun bot, nessun file. */
  const leggiImpostazioni = async (): Promise<Impostazioni> => {
    const grezze: Record<string, unknown> = {}
    for (const chiave of CHIAVI) {
      try {
        grezze[chiave] = await orca.settings.get(chiave)
      } catch {
        // Resta il valore neutro.
      }
    }
    return (EDIZIONE.impostazioni ?? impostazioniDa)(grezze)
  }
  const messaggio = (e: unknown): string => String((e as Error)?.message ?? e).slice(0, 160)

  /**
   * I file che cambiano fanno partire un giro, senza aspettare il tempo: il file di stato facoltativo
   * (solo se le impostazioni ne indicano uno), la cartella delle case dei bot (un bot nuovo) e, in ogni casa, bot.json, avatar.png e pfp.*. Si guarda
   * e basta; a ogni giro l'elenco si riallinea (case nuove, file di stato cambiato o tolto, sguardi persi).
   * Se uno sguardo perde un cambio c'è la rete di sicurezza: ogni giro a tempo (4 secondi dopo il precedente, un minuto a riposo) rilegge il
   * bot.json di ogni bot e riguarda misura e data della sua immagine, sguardi o no.
   */
  function guarda(percorsoStato: string): void {
    const radice = espandi(CASE_BOT, dip.casa)
    // Senza un file di stato nelle impostazioni non si guarda niente fuori dalle case dei bot.
    const stato = percorsoStato ? espandi(percorsoStato, dip.casa) : ''
    const dove = dividiPercorso(stato)
    const voluti = new Map<string, (nome: string | null) => void>()
    if (dove) voluti.set(dove[0], (nome) => (nome === null || nome === dove[1]) && chiedi(false))
    // Nella cartella delle case cambia qualcosa quando nasce o sparisce un bot: serve anche la CLI.
    voluti.set(radice, () => chiedi(true))
    // In una casa conta la faccia del bot. Orca riscrive bot.json e avatar.png con «scrivi e rinomina»:
    // lo sguardo sulla cartella regge (uno sul file no, resterebbe sul file vecchio), ma dopo ogni cambio
    // si ricollega lo stesso, così non resta mai appeso a qualcosa che non c'è più.
    for (const f of foto) {
      const percorso = `${radice}/${f.casa}`
      voluti.set(percorso, (nome) => {
        if (nome !== null && !FILE_DI_CASA.test(nome)) return
        ricollega(percorso)
        chiedi(false)
      })
    }
    // I file di stato della sandbox cambiano ogni secondo mentre una prova gira: si rileggono solo i file,
    // senza la CLI. La cartella si guarda solo dove la sandbox c'è.
    // La lingua scelta da un pannello fuori da Orca arriva dal file condiviso: basta rileggere i file.
    // Lo stesso per i livelli; se stanno nella stessa cartella della lingua basta uno sguardo per tutti e due.
    const condivisi = new Map<string, string[]>()
    for (const f of [linguaCondivisa, livelliCondivisi]) if (f) condivisi.set(f.cartella, [...(condivisi.get(f.cartella) ?? []), f.nome])
    for (const [cartella, nomi] of condivisi) voluti.set(cartella, (nome) => (nome === null || nomi.includes(nome)) && chiedi(false))
    // Una foto messa nello scaffale mentre un bot di un server la aspetta (o tolta mentre la mostra): si rileggono i
    // file, senza la CLI. Se nessun bot di un server ha bisogno dello scaffale, la cartella non si guarda.
    if (scaffale && fotoServer.some((f) => avatarDi(f.avatar)?.tipo === 'caricata' && (!f.sua || f.sua.impronta.includes(':scaffale:')))) voluti.set(scaffale.cartella, (nome) => (nome === null || nome.endsWith('.png')) && chiedi(false))
    if (sandbox) voluti.set(`${espandi(SANDBOX, dip.casa)}/attive`, (nome) => (nome === null || nome.endsWith('.json')) && chiedi(false))
    for (const [percorso, occhio] of occhi) {
      if (voluti.has(percorso)) continue
      occhio.chiudi()
      occhi.delete(percorso)
      cambi.delete(percorso)
    }
    for (const [percorso, cambia] of voluti) {
      cambi.set(percorso, cambia)
      if (!occhi.has(percorso)) collega(percorso)
    }
  }
  /** Mette lo sguardo su una cartella. Quello che cambia va a chi è in `cambi` adesso, non a chi c'era. */
  function collega(percorso: string): void {
    try {
      const occhio = dip.osserva(percorso, (nome) => viva && occhi.get(percorso) === occhio && cambi.get(percorso)?.(nome), () => occhi.get(percorso) === occhio && occhi.delete(percorso))
      occhi.set(percorso, occhio)
    } catch {
      // La cartella non c'è (ancora): si riprova al prossimo giro.
    }
  }
  /** Chiude lo sguardo su una cartella e lo riapre subito; se non si riapre, ci riprova il prossimo giro. */
  function ricollega(percorso: string): void {
    const vecchio = occhi.get(percorso)
    occhi.delete(percorso)
    vecchio?.chiudi()
    collega(percorso)
  }

  async function giro(): Promise<Quadro> {
    const adesso = dip.adesso()
    const conCli = daFare.cli, tutto = daFare.tutto
    daFare.cli = daFare.tutto = daFare.ancora = false
    inCorsoTutto = conCli && tutto
    ultimoGiro = adesso
    // Chi arriva si decide prima di ogni scrittura di questo giro (se le chiavi non si leggono, si riprova qui a ogni giro).
    await caricaAvvio()
    const imp = await leggiImpostazioni()
    await dichiara().catch((e) => orca.log('scelte: ' + messaggio(e)))

    const server = await caricaServer()

    if (conCli) {
      ultimoCli = adesso
      try {
        // La rotazione fa il giro completo nel tempo dell'impostazione: tra 10 e 300 secondi.
        const quanti = Math.ceil((comandiARotazione(memoria.grezza?.bots.length ?? 0, 1 + (memoria.grezza?.server?.filter((s) => s.letto).length ?? 0)) * GIRO_CLI_MS) / (imp.secondi * 1000))
        // La coda si legge a ogni giro: gli item del bot scelto, o di tutti quando non ne è scelto nessuno.
        const orchestratore = quadro?.coda.presente && !quadro.coda.diTutti ? quadro.bot.find((b) => b.nome === quadro?.coda.bot)?.id : undefined
        const grezza = await leggiCliAGiri(dip, imp.orca, memoria, { tutto, quanti, prioritario: orchestratore ?? imp.codaBot, tuttiGliItem: !imp.codaBot, server: server?.via, sforzi: await etichetteInVista(tutto) })
        itemLetti = new Set(grezza.letti)
        cli = { parte: normaCli(grezza, dip.casa), quando: adesso, errore: null }
      } catch (e) {
        cli = { ...cli, errore: messaggio(e) }
      } finally {
        // La pausa si misura dalla FINE del giro: un giro più lungo di GIRO_CLI_MS non riparte subito.
        ultimoCli = dip.adesso()
      }
    }

    // La rete di sicurezza delle foto: a ogni giro, quindi anche in quelli a tempo (4 secondi dopo il precedente, un minuto a riposo), si rilegge il bot.json
    // di ogni bot (è lui che comanda) e si riguardano misura e data della sua immagine.
    try {
      scartatiDelGiro = new Set()
      foto = await leggiFoto(dip, undefined, foto, undefined, botJsonScartato)
      scartatiDetti = scartatiDelGiro
    } catch {
      // Le case dei bot non si leggono: restano le foto di prima, o le icone disegnate.
    }
    // Un bot di un server abbinato qui non ha una casa: la sua foto è nell'elenco che l'Orca di questo computer si tiene
    // per la barra laterale. Si legge solo se `bot list` ne dà almeno uno; senza, fuori dalle case dei bot non si apre niente.
    await ricordaFoto()
    try {
      const remoti = (cli.parte?.bot ?? []).filter((b) => b.server).map((b) => b.id)
      const scaffali = scaffale ? [scaffale.cartella, ...(scaffale.memoria ? [scaffale.memoria.cartella] : [])] : []
      fotoServer = remoti.length ? await leggiFotoDeiServer(dip, remoti, fotoServer, deposito, undefined, undefined, foto, scaffali) : []
    } catch {
      // Il deposito di Orca non c'è o non si legge: restano le foto di prima, o le icone disegnate.
    }

    // La sandbox: i file di stato delle prove in corso, in sola lettura. Una prova che c'era e non c'è più
    // è finita: resta un quarto d'ora, per poterne aprire il registro.
    try {
      const letti = await leggiSandbox(dip)
      if (letti) {
        const vive = normaSandbox(letti, dip.vivo, dip.casa)
        sandbox = { prove: [...vive, ...proveFinite(sandbox?.prove ?? [], vive, adesso)] }
      } else sandbox = null
    } catch {
      // Una lettura andata storta non fa «finire» le prove: resta quello che si sapeva.
    }

    // Le fonti in più, in sola lettura. Quello che danno va in `componi` col resto.
    const inPiu = (await EDIZIONE.leggi?.(dip)) ?? {}

    // Il file di stato è facoltativo: senza un percorso nelle impostazioni la fonte è spenta, e non si
    // cerca, non si legge e non si tiene d'occhio nessun file.
    const percorsoStato = imp.fileStato
    let motore: { parte: ReturnType<typeof normaMotore> | null; errore: string | null } = { parte: null, errore: null }
    if (percorsoStato) try {
      const stato = await leggiMotore(dip, percorsoStato)
      // Una sessione del Motore è di un bot se lavora nella sua casa: la casa viene dalla CLI o dal bot.json.
      // Il file di stato parla di questo computer: le case dei bot dei server non c'entrano.
      const bots = (cli.parte?.bot ?? []).filter((b) => !b.server).map((b) => ({ nome: b.nome, casa: b.casa ?? fotoDi(foto, b)?.casa ?? null }))
      motore = { parte: normaMotore(stato, bots, dip.casa), errore: null }
    } catch (e) {
      motore = { parte: null, errore: messaggio(e) }
    }
    guarda(percorsoStato)

    // L'API dei plugin: le schede servono per aprire con un clic e come ultimo ripiego dell'ufficio.
    // Si richiedono insieme alla CLI, non a ogni file che cambia.
    if (conCli || !workspaces) {
      try {
        workspaces = (await orca.host.call('workspace.list', { includeStatus: true })).workspaces as any[]
        schedeApi = workspaces.map(daApi)
      } catch {
        workspaces = null
      }
    }

    const automazioni = cli.parte ? null : ((await EDIZIONE.automazioni?.(orca)) ?? null)

    // La CLI ha appena risposto: solo allora quello che non c'è più si può dimenticare.
    const cliLetta = conCli && !cli.errore
    const ingressi: Ingressi = { ...inPiu, adesso, cli, motore, motoreSpento: !percorsoStato, api: { workspaces, automazioni }, botInArrivo: imp.botAttesi, foto: [...foto, ...fotoServer], casa: dip.casa, opzioni: imp, fermo: !imp.animazioni, sandbox, squadre: await caricaSquadre(conCli && !cli.errore && !cli.parte?.parziale), viste: await aggiornaViste(cliLetta, adesso), priorita: (await caricaPriorita()) ?? {}, inviate: await tutteLeInviate(), chieste: (await caricaChieste()) ?? {} }
    const nuovo = componi(ingressi)
    // Gli ingressi nuovi restano qui finché non esce il loro quadro: chi intanto cambia una priorità, manda una scelta o
    // chiede una mossa rifà la coda del quadro che si vede ancora, coi suoi ingressi. Se no quel quadro avrebbe la coda
    // nuova e le attese vecchie, e la fila conterebbe un agente fermo che il pannello non può ancora disegnare.
    let usati = ingressi
    if (cliLetta) await pulisciPriorita(nuovo)
    if (cliLetta) await pulisciChieste(nuovo)
    await segnaRegole(nuovo, adesso)
    if (!EDIZIONE.scelteAllaCoda) nuovo.invioScelte = destinoScelte(nuovo.bot, await caricaBotScelte())
    if (server) nuovo.serverScelto = server
    if (!EDIZIONE.gruppiOrca) nuovo.seguiOrca = await segueOrca()
    if (!EDIZIONE.chiediAlBot) nuovo.chiediAlBot = await puoChiedere()
    const gira = coordinatoreDi(nuovo)
    if (gira) nuovo.mosseTramite = gira.nome
    const avvio = await avvioDel(nuovo)
    if (avvio) nuovo.avvio = avvio
    // Lo storage non ha ancora detto chi arriva: il pannello lo sa, e intanto spiega prima di mandare.
    else if (!EDIZIONE.senzaAvvio) nuovo.avvioInAttesa = true
    const scelta = await caricaLingua()
    if (scelta) nuovo.linguaScelta = scelta
    nuovo.scelte = await scelteDel(nuovo, conCli && !cli.errore && !cli.parte?.parziale && codaLetta(nuovo, imp), adesso)
    // Quanto è durato un giro sulla CLI: resta finché un altro giro sulla CLI non dice diverso (un giro senza CLI è istantaneo).
    if (conCli) durataCli = Math.max(0, dip.adesso() - adesso)
    if (durataCli > 0) nuovo.durataGiro = durataCli
    // Una priorità scelta nel pannello mentre questo giro finiva: il quadro che esce la porta già, senza aspettare il giro dopo.
    // Lo stesso per una scelta mandata intanto: la sua voce non è più da decidere.
    const inviateOra = await tutteLeInviate()
    // E per una mossa chiesta intanto a un bot: la sua carta dice già «asked».
    const chiesteOra = chieste ?? ingressi.chieste
    const cambiate = JSON.stringify(inviateOra) !== JSON.stringify(ingressi.inviate) || JSON.stringify(chiesteOra) !== JSON.stringify(ingressi.chieste)
    if ((priorita && priorita !== ingressi.priorita && JSON.stringify(priorita) !== JSON.stringify(ingressi.priorita)) || cambiate) {
      usati = { ...ingressi, priorita: priorita ?? ingressi.priorita, inviate: inviateOra, chieste: chiesteOra }
      nuovo.coda = componi(usati).coda
    }
    // Insieme, senza attese in mezzo.
    ultimiIngressi = usati
    quadro = nuovo
    await diciMancanti(nuovo)
    if (!viva) return nuovo

    // La barra di stato si tocca solo quando cambia; il pannello viene avvisato a ogni giro, così sa
    // sempre quanto sono freschi i dati.
    // A ogni giro completo si rilegge come si guarda la Queue: vale anche dove Orca non dice che lo storage è cambiato.
    if (tutto) modoLetto = false
    await aggiornaBarra()
    await avvisa(nuovo, imp.avvisi)
    await notaStruttura(nuovo)
    await avvisaViolazioni(nuovo, imp.avvisi)
    orca.panels.post('regia.cambiato', { quando: nuovo.quando })
    return nuovo
  }

  /**
   * Le immagini caricate dei bot di questo computer si mettono da parte nello scaffale, dove ha una memoria: un bot
   * che poi va a vivere su un server tiene lo stesso caricamento, e qui la sua casa non c'è più. Una volta per
   * caricamento; solo PNG, com'è l'`avatar.png` di Orca. Se non si riesce a scrivere si riprova al giro dopo.
   */
  async function ricordaFoto(): Promise<void> {
    const memoria = scaffale?.memoria
    if (!memoria) return
    for (const f of foto) {
      const a = avatarDi(f.avatar)
      const png = a?.tipo === 'caricata' && f.sua ? /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(f.sua.url)?.[1] : null
      if (!a || a.tipo !== 'caricata' || !png || ricordate.has(a.chiave)) continue
      try {
        await memoria.ricorda(a.chiave, Buffer.from(png, 'base64'))
        ricordate.add(a.chiave)
      } catch (e) {
        orca.log('photos: ' + messaggio(e))
      }
    }
  }

  /**
   * Un'immagine caricata in Orca che qui non si trova non resta indietro in silenzio: quando l'elenco cambia va nel
   * registro del plugin (`orca plugin logs`), una riga per bot con l'id del caricamento, e dove lo scaffale lo prevede
   * anche in un file. Nel quadro c'è sempre (`fotoMancanti`). Si dice dopo un giro che ha letto la CLI: prima i bot dei
   * server non si conoscono ancora.
   */
  async function diciMancanti(q: Quadro): Promise<void> {
    if (!q.fonti.cli.ok) return
    const elenco = q.fotoMancanti ?? []
    const adesso = JSON.stringify(elenco)
    if (adesso === mancantiDette) return
    const prima = mancantiDette
    mancantiDette = adesso
    if (elenco.length) for (const m of elenco) orca.log(`photos: no picture here for ${m.bot}${m.server ? ` (on ${m.server})` : ''}: upload ${m.caricamento}, bot ${m.id}${m.server ? (scaffale ? `. Put ${m.caricamento}.png in ${scaffale.cartella}` : '') : '. Its avatar.png in its folder under ~/.orca/bots cannot be read: upload the picture again in Orca'}`)
    else if (prima !== null) orca.log('photos: every uploaded picture is here')
    await scaffale?.mancanti?.(elenco).catch((e) => orca.log('photos: ' + messaggio(e)))
  }

  /**
   * Come si guarda la Queue, per contare come lei. Si legge una volta, poi a ogni giro completo e quando Orca dice che la
   * chiave è cambiata. Uno storage che non risponde lascia il modo che si sapeva (all'inizio la fila, come nel pannello).
   */
  let modoCoda: ModoCoda = 'fila', modoLetto = false
  async function leggiModo(): Promise<ModoCoda> {
    if (modoLetto) return modoCoda
    // Segnato prima della lettura: un cambio che arriva intanto la fa rifare.
    modoLetto = true
    try {
      modoCoda = (await orca.storage.get(CHIAVE_MODO)) === 'corsie' ? 'corsie' : 'fila'
    } catch (e) {
      modoLetto = false
      orca.log('barra di stato: ' + messaggio(e))
    }
    return modoCoda
  }
  /**
   * La voce nella barra di stato, dal quadro di adesso: si tocca solo quando cambia. Una alla volta: un giro che finisce
   * mentre si cambia modo non rimette il numero di prima.
   */
  let barraInCorso: Promise<void> = Promise.resolve()
  function aggiornaBarra(): Promise<void> {
    barraInCorso = barraInCorso.then(async () => {
      const modo = await leggiModo()
      if (!viva || !quadro) return
      try {
        const voce = voceBarra(quadro, NOME, modo)
        if (JSON.stringify(voce) === barra) return
        await orca.host.call('statusBar.update', { id: VOCE, ...voce })
        barra = JSON.stringify(voce)
      } catch (e) {
        orca.log('barra di stato: ' + messaggio(e))
      }
    })
    return barraInCorso
  }

  /** Tutte le scelte che risultano mandate: quelle di qui e quelle del registro condiviso, se c'è. */
  async function tutteLeInviate(): Promise<Record<string, SceltaInviata>> {
    return { ...(await condivise()), ...(await caricaInviate()) }
  }

  /** I server abbinati ascoltati nell'ultimo giro sulla CLI. */
  const ascoltati = (): { ok: Set<string>; interi: Set<string> } => {
    const server = cli.parte?.server ?? []
    return { ok: new Set(server.filter((s) => s.ok).map((s) => s.via)), interi: new Set(server.filter((s) => s.intero).map((s) => s.via)) }
  }

  async function avvisa(q: Quadro, attivi: boolean): Promise<void> {
    // Le stesse attese del giro prima, e gli stessi server ascoltati: niente di nuovo da dire, e niente da scrivere.
    const server = ascoltati()
    const chiavi = [...q.attese.map((a) => a.chiave), ...server.ok, '', ...server.interi].join('\n')
    if (chiavi === chiaviAttese) return
    try {
      const salvate = await orca.storage.get('avvisate')
      const prima = Array.isArray(salvate) ? (salvate as string[]) : null
      const { nuove, viste } = attesaNuove(prima, q, server)
      if (prima === null || viste.join('\n') !== prima.join('\n')) await scrivi('avvisate', viste)
      if (nuove.length && attivi) await orca.host.call('notifications.show', testoAvviso(nuove))
      chiaviAttese = chiavi
    } catch (e) {
      orca.log('avviso: ' + messaggio(e))
    }
  }

  /**
   * Da quando aspetta ogni domanda. Lo storage si legge una volta; a ogni giro che ha letto la CLI (`letta`) entrano le
   * domande nuove ed escono quelle chiuse, dei soli bot letti in quel giro, e si salva solo se qualcosa è cambiato.
   * Uno storage che non si legge vale vuoto per questo giro: l'attesa si conta dall'ultima attività dell'item.
   */
  async function aggiornaViste(letta: boolean, adesso: number): Promise<Record<string, number>> {
    if (!viste) {
      try {
        viste = visteDa(await orca.storage.get(CHIAVE_VISTE))
      } catch (e) {
        orca.log('fila: ' + messaggio(e))
        return {}
      }
    }
    if (!letta || !cli.parte) return viste
    const nuove = visteNuove(viste, cli.parte.bot, adesso, itemLetti)
    if (JSON.stringify(nuove) !== JSON.stringify(viste)) {
      viste = nuove
      await scrivi(CHIAVE_VISTE, nuove).catch((e) => orca.log('fila: ' + messaggio(e)))
    }
    return viste
  }

  /** Le priorità scelte nel pannello, lette dallo storage una volta. Null: non si leggono, e allora non si cambiano. */
  async function caricaPriorita(): Promise<Record<string, PrioritaScelta> | null> {
    if (priorita) return priorita
    try {
      priorita = prioritaDa(await orca.storage.get(CHIAVE_PRIORITA))
    } catch (e) {
      orca.log('fila: ' + messaggio(e))
    }
    return priorita
  }

  /** Un item chiuso (o un agente che non aspetta più) perde la priorità scelta: si toglie, solo dei bot letti in questo giro. */
  async function pulisciPriorita(q: Quadro): Promise<void> {
    if (!priorita) return
    const vive = prioritaVive(priorita, q, itemLetti, true)
    if (Object.keys(vive).length === Object.keys(priorita).length) return
    priorita = vive
    await scrivi(CHIAVE_PRIORITA, vive).catch((e) => orca.log('fila: ' + messaggio(e)))
  }

  /**
   * Il segno P di una riga della fila: `p` è la priorità scelta (0-3), o null per tornare a quella del bot. Si salva nello
   * storage del plugin e la fila si rifà subito, per ogni pannello aperto. Non tocca Orca: nessun comando della CLI,
   * nessun titolo riscritto, nessun messaggio al bot. `uid` dev'essere di una riga della fila di adesso.
   */
  async function scegliePriorita(chiesta: unknown): Promise<{ p: 0 | 1 | 2 | 3 | null } | { errore: string }> {
    const x = chiesta && typeof chiesta === 'object' ? (chiesta as { uid?: unknown; p?: unknown; server?: unknown; anche?: unknown }) : null
    const p = x?.p
    const buono = (u: unknown): u is string => typeof u === 'string' && u.length > 0 && u.length <= 400
    const anche = x?.anche === undefined ? [] : Array.isArray(x.anche) && x.anche.length <= 50 && x.anche.every(buono) ? (x.anche as string[]) : null
    if (!x || !buono(x.uid) || anche === null || !(p === null || p === 0 || p === 1 || p === 2 || p === 3) || (x.server !== undefined && typeof x.server !== 'string')) return { errore: 'The panel sent an invalid priority: nothing changed.' }
    const q = quadro ?? (await aggiorna())
    // La riga, e con lei gli altri item che chiedono la stessa cosa (una riga sola nel pannello): la scelta vale per
    // tutti insieme, o per nessuno se una di quelle voci non è più in fila.
    const chiavi: string[] = []
    for (const uid of [x.uid, ...anche]) {
      const riga = q.coda.fila.find((f) => f.uid === uid)
      const chiave = riga ? chiaveDellaVoce(riga) : null
      if (!chiave) return { errore: 'That row is no longer in the queue: nothing changed.' }
      if (!chiavi.includes(chiave)) chiavi.push(chiave)
    }
    const prima = await caricaPriorita()
    if (!prima) return { errore: 'Cannot read the plugin storage: nothing changed.' }
    const quando = dip.adesso()
    const nuove = Object.fromEntries(Object.entries(prima).filter(([chiave]) => !chiavi.includes(chiave)))
    if (p !== null) for (const chiave of chiavi) nuove[chiave] = { p, quando }
    try {
      await scrivi(CHIAVE_PRIORITA, nuove)
    } catch (e) {
      return { errore: 'Cannot save the priority: ' + messaggio(e) }
    }
    priorita = nuove
    // La fila si rifà con gli stessi dati dell'ultimo giro e la priorità nuova: senza leggere niente.
    if (ultimiIngressi && quadro) {
      ultimiIngressi = { ...ultimiIngressi, priorita: nuove }
      quadro.coda = componi(ultimiIngressi).coda
      // Una priorità scelta qui decide anche che cosa è «di oggi» nella fila. È già salvata: la risposta al pannello non aspetta la barra.
      void aggiornaBarra()
    }
    orca.log(p === null ? 'priority back to the bot\'s' : `priority set to P${p} in the panel`)
    orca.panels.post('regia.cambiato', { quando: (quadro ?? q).quando })
    return { p }
  }

  // ---------- la board, «ask the bot»: chiedere al bot che ha l'item di spostarlo ----------

  async function caricaChieste(): Promise<Record<string, MossaChiesta> | null> {
    if (chieste) return chieste
    try {
      chieste = chiesteDa(await orca.storage.get(CHIAVE_CHIESTE))
    } catch (e) {
      orca.log('board: ' + messaggio(e))
    }
    return chieste
  }

  /** Una mossa chiesta si dimentica quando l'item ha cambiato colonna o è chiuso: solo dei bot letti in questo giro. */
  async function pulisciChieste(q: Quadro): Promise<void> {
    if (!chieste) return
    const vive = chiesteVive(chieste, q, itemLetti)
    if (Object.keys(vive).length === Object.keys(chieste).length) return
    chieste = vive
    await orca.storage.set(CHIAVE_CHIESTE, vive).catch((e) => orca.log('board: ' + messaggio(e)))
  }

  /** L'interruttore «Ask the bot to move an item»: dove non c'è si può sempre; dove c'è, parte spento. */
  async function puoChiedere(): Promise<boolean> {
    if (EDIZIONE.chiediAlBot) return true
    if (chiediAlBot === undefined) {
      try {
        chiediAlBot = (await orca.storage.get(CHIAVE_SPOSTA)) === true
      } catch {
        return false
      }
    }
    return chiediAlBot
  }

  /** L'interruttore di «preferences»: si salva nello storage del plugin, e il quadro lo porta subito. Non manda niente. */
  async function sceglieSposta(chiesta: unknown): Promise<{ chiediAlBot: boolean } | { errore: string }> {
    const acceso = chiesta && typeof chiesta === 'object' ? (chiesta as { acceso?: unknown }).acceso : undefined
    if (acceso === undefined) return { chiediAlBot: await puoChiedere() }
    if (typeof acceso !== 'boolean') return { errore: 'The panel sent an invalid choice: nothing changed.' }
    try {
      await orca.storage.set(CHIAVE_SPOSTA, acceso)
    } catch (e) {
      return { errore: 'Cannot save the choice: ' + messaggio(e) }
    }
    chiediAlBot = acceso
    if (quadro) {
      quadro.chiediAlBot = acceso
      orca.panels.post('regia.cambiato', { quando: quadro.quando })
    }
    orca.log(acceso ? 'the board can ask a bot to move an item' : 'the board no longer asks a bot to move an item')
    return { chiediAlBot: acceso }
  }

  /**
   * Il bot a cui si chiede di girare una mossa verso un bot di un server abbinato: quello che tiene la coda, se vive su
   * questo computer. Solo dove è previsto; altrove, o se non c'è, per quegli item la mossa non si chiede.
   */
  const coordinatoreDi = (q: Quadro): Quadro['bot'][number] | undefined =>
    EDIZIONE.mosseTramite && q.coda.presente ? q.bot.find((b) => b.nome === q.coda.bot && !b.server && !b.soloMotore && ID_BOT.test(b.id)) : undefined
  const parolaMossa = (m: string): string => (m === 'parti' ? 'start' : m === 'riprendi' ? 'resume' : 'put back')

  /**
   * Una mossa chiesta dalla board. Dal pannello arrivano solo l'uid della carta, la mossa e, alla conferma, l'impronta
   * dell'anteprima vista. Senza `conferma`: l'anteprima, e non parte niente. Con `conferma`: l'item si rilegge da Orca
   * un attimo prima, e se bot, numero, stato o titolo non sono più quelli dell'anteprima non parte niente. Altrimenti
   * parte un solo messaggio al bot che ha l'item, legato all'item. Regia non riscrive l'item: si segna solo, nello
   * storage del plugin, che la mossa è stata chiesta, e la carta resta dov'è finché il bot non cambia lo stato.
   */
  async function sposta(chiesta: unknown): Promise<AnteprimaSposta | EsitoSposta> {
    const x = chiesta && typeof chiesta === 'object' ? (chiesta as { uid?: unknown; mossa?: unknown; conferma?: unknown }) : null
    if (!x || typeof x.uid !== 'string' || !x.uid || x.uid.length > 400 || !unaMossa(x.mossa) || (x.conferma !== undefined && typeof x.conferma !== 'string')) return { stato: 'errore', motivo: 'The panel sent an invalid request: nothing was sent.' }
    if (!(await puoChiedere())) return { stato: 'spento', motivo: '“Ask the bot to move an item” is off: nothing was sent.' }
    const mossa = x.mossa
    const q = quadro ?? (await aggiorna())
    const voce = vociDellaFila(q.coda).find((v) => v.uid === x.uid)
    const riga = q.coda.fila.find((f) => f.tipo === 'item' && f.uid === x.uid)
    const chiave = riga ? chiaveDellaVoce(riga) : null
    if (!voce || !riga || !chiave) return { stato: 'cambiata', motivo: 'This item is no longer in the queue: nothing was sent.' }
    const bot = q.bot.find((b) => b.id === riga.botId)
    if (!bot || bot.soloMotore || !ID_BOT.test(bot.id)) return { stato: 'errore', motivo: `Cannot find “${voce.bot || 'the bot that has this item'}” among Orca's bots: nothing was sent.` }
    // L'item di un bot di un server abbinato: Orca non lascia scrivere a quel bot da qui. Dove c'è un bot che coordina su
    // questo computer la richiesta va a lui, che la gira; altrove non si chiede, e lo si dice.
    const gira = bot.server ? coordinatoreDi(q) : undefined
    if (bot.server && (!gira || gira.id === bot.id)) {
      const motivo = `“${bot.nome}” lives on ${dettoComputer(bot.server)}, and Orca does not let Regia write to a bot on another computer: ask in its chat. Nothing was sent.`
      orca.log(`move request not sent: ${bot.nome} (${bot.id}), item ${voce.numero}, ${parolaMossa(mossa)}: its bot is on a paired server and no bot on this computer can pass it on`)
      return { stato: 'errore', motivo }
    }
    const tramite = gira && bot.server ? { id: gira.id, nome: gira.nome, server: bot.server.nome } : undefined
    // Senza un titolo la carta non dice che cosa si chiede di spostare: da qui non si chiede.
    if (!titoloItem(voce.titolo)) return { stato: 'errore', motivo: `This item has no title in Orca: ask in ${bot.nome}'s chat. Nothing was sent.` }
    const anteprima = anteprimaSposta(voce, bot, mossa, tramite)
    if (!anteprima) return { stato: 'cambiata', motivo: 'This item is no longer in that column: nothing was sent.' }
    // Una richiesta ancora aperta per questo item: non ne parte un'altra finché il bot non lo sposta o non passano dieci minuti.
    if (voce.chiesta && !voce.chiesta.fermo) return { stato: 'inviata', mossa: voce.chiesta.mossa, quando: voce.chiesta.quando, gia: true }
    if (x.conferma === undefined) return anteprima
    if (x.conferma !== anteprima.impronta) return { stato: 'cambiata', motivo: 'This item has changed since the preview: nothing was sent. Look at the new preview.' }
    const volo = spostaInVolo.get(chiave)
    if (volo) return volo
    const invio = chiediMossa(q, voce, bot, chiave, anteprima, tramite).finally(() => spostaInVolo.delete(chiave))
    spostaInVolo.set(chiave, invio)
    return invio
  }

  async function chiediMossa(q: Quadro, voce: Quadro['coda']['voci'][number], bot: Quadro['bot'][number], chiave: string, vista: AnteprimaSposta, tramite?: { id: string; nome: string; server: string }): Promise<EsitoSposta> {
    // Ogni mossa confermata che non parte lascia una riga nel registro del plugin: chi, quale item, quale mossa e perché.
    const chi = `${bot.nome} (${bot.id}), item ${voce.numero}, ${parolaMossa(vista.mossa)}${tramite ? `, through ${tramite.nome}` : ''}`
    const no = (stato: 'errore' | 'cambiata', motivo: string, perche = motivo): EsitoSposta => {
      orca.log(`move request not sent: ${chi}: ${perche}`)
      return { stato, motivo }
    }
    const prima = await caricaChieste()
    if (!prima) return no('errore', 'Cannot read which requests were already sent: nothing was sent.')
    // L'item si rilegge sul computer del suo bot, o non parte niente.
    const letti = await caricaServer()
    const computer = computerDi(bot.server, letti)
    if (computer === null) return no('errore', `“${bot.nome}” is on ${dettoComputer(bot.server)}, which Regia is not reading (Paired servers): nothing was sent.`)
    if (bot.server?.vecchio) return no('errore', `“${bot.nome}” is on ${dettoComputer(bot.server)}, which is not answering right now: nothing was sent.`)
    const imp = await leggiImpostazioni()
    const eseguibile = eseguibileBuono(dip, imp.orca, memoria)
    let item: any
    try {
      item = await leggiItem(dip, eseguibile, voce.numero, computer)
    } catch (e) {
      return no('errore', 'Cannot read the item from Orca: ' + messaggio(e) + '. Nothing was sent.')
    }
    // L'item dev'essere ancora quello dell'anteprima vista: stesso bot, stesso uid, stesso numero, stesso stato, stesso
    // titolo (quello di `titoloItem`, com'è sulla carta e nel messaggio). Il confronto è sull'impronta, rifatta coi dati letti adesso.
    const proprietario = String(item?.owner?.botId ?? bot.id)
    const suo = item && proprietario === bot.id && (item.uid === undefined || String(item.uid) === voce.uid || `${proprietario}:${item.uid}` === voce.uid)
    const adesso = suo ? anteprimaSposta({ uid: voce.uid, numero: Number(item.number) || 0, titolo: titoloItem(item.title), stato: String(item.status) }, bot, vista.mossa, tramite) : null
    if (!adesso || adesso.impronta !== vista.impronta) {
      chiedi(true)
      return no('cambiata', 'In Orca this item has changed since the preview: nothing was sent.', `the item read from Orca is not the one of the preview (${!item ? 'not found' : !suo ? 'another owner or uid' : `status ${String(item.status)}`})`)
    }
    // Al bot dell'item, nella chat dell'item (nella sua Home se quella chat è di un gruppo di bot, che accetta posta solo
    // dai suoi membri); oppure, per un bot di un server, al bot che coordina qui, nella sua Home, che la gira.
    let rifiuto: Rifiuto | undefined
    const motivo = await mandaSposta(dip, eseguibile, tramite ? { bot: tramite.id, numero: voce.numero, mossa: vista.mossa, corpo: vista.corpo, tramite: { nome: bot.nome, server: tramite.server } } : { bot: bot.id, numero: voce.numero, mossa: vista.mossa, corpo: vista.corpo, nellItem: !chatDiGruppo(item?.chat) }, (r) => (rifiuto = r))
    if (motivo) return no('errore', motivo, rifiuto ? rigaRifiuto(rifiuto) : motivo)
    const quando = dip.adesso()
    const fatta: MossaChiesta = { mossa: vista.mossa, quando, ...(computer ? { server: computer } : {}), ...(tramite ? { tramite: tramite.nome } : {}) }
    chieste = { ...(chieste ?? prima), [chiave]: fatta }
    // Segnata subito: un pannello riaperto o un worker ripartito sa che è stata chiesta, e non la rimanda.
    await orca.storage.set(CHIAVE_CHIESTE, chieste).catch((e) => orca.log('board: ' + messaggio(e)))
    orca.log(`move request sent to ${tramite ? `${tramite.nome}, to pass on to ${bot.nome}` : bot.nome}: item ${voce.numero}, ${parolaMossa(vista.mossa)}`)
    // La carta dice subito «asked … · not moved yet», per ogni pannello aperto, con gli stessi dati dell'ultimo giro.
    if (quadro && ultimiIngressi) {
      ultimiIngressi = { ...ultimiIngressi, chieste }
      quadro.coda = componi(ultimiIngressi).coda
      orca.panels.post('regia.cambiato', { quando: quadro.quando })
    }
    // Il bot cambierà lo stato: la coda si rilegge presto, e la carta si sposta quando l'ha fatto.
    chiedi(true)
    return { stato: 'inviata', mossa: vista.mossa, quando }
  }

  /**
   * Chi riceve le scelte. Dove vanno sempre a chi tiene la coda (senza menu «Send choices to»), quella su un item di un
   * altro bot, che sta nella fila unica e non nella coda, va a quel bot: è lui che ha chiesto, sul suo computer.
   */
  async function botDelleScelte(q: Quadro, voce?: { uid: string }): Promise<BotScelte | null> {
    if (!EDIZIONE.scelteAllaCoda) return caricaBotScelte()
    if (voce && q.coda.altre.some((v) => v.uid === voce.uid)) return { id: DI_CHI_CHIEDE, nome: '' }
    const b = q.coda.presente ? q.bot.find((x) => x.nome === q.coda.bot) : undefined
    return { id: String(b?.id ?? '').toLowerCase(), nome: q.coda.bot }
  }

  /**
   * Piattaforma e modello si vedono sulle schede? Sì, finché nel riquadro «preferences» non si toglie la spunta: solo
   * allora `worker-show` non si lancia. Lo storage si legge una volta, poi a ogni giro completo (`rileggi`: il primo e
   * «refresh») e quando Orca dice che quella chiave è cambiata, se lo dice. Uno storage che non risponde vale sì, come
   * nel pannello.
   */
  let etichette: boolean | undefined
  async function etichetteInVista(rileggi = false): Promise<boolean> {
    if (etichette !== undefined && !rileggi) return etichette
    try {
      etichette = ((await orca.storage.get(CHIAVE_MODELLI)) as { vedi?: unknown } | null)?.vedi !== false
    } catch {
      etichette = true
    }
    return etichette
  }
  try {
    ;(orca.storage as { onDidChange?: (fn: (cambio: { key?: string } | null) => void) => unknown }).onDidChange?.((cambio) => {
      if (!cambio || typeof cambio.key !== 'string' || cambio.key === CHIAVE_MODELLI) etichette = undefined
      // La Queue è passata dalla fila alle corsie, o viceversa: la barra di stato conta subito come lei.
      if (!cambio || typeof cambio.key !== 'string' || cambio.key === CHIAVE_MODO) {
        modoLetto = false
        void aggiornaBarra()
      }
    })
  } catch {
    // Un Orca senza questo evento: la scelta arriva al prossimo giro completo.
  }

  async function caricaBotScelte(): Promise<BotScelte | null> {
    if (botScelte !== undefined) return botScelte
    try {
      botScelte = botScelteDa(await orca.storage.get(CHIAVE_BOT))
    } catch {
      botScelte = null
    }
    return botScelte
  }

  /**
   * Il menu «Send choices to» del pannello: `bot` è l'id di uno dei bot di Orca, `DI_CHI_CHIEDE` per il bot
   * che ha l'item, o vuoto per nessuno. Si salva nello storage del plugin e vale da subito; non manda niente.
   * Un id che non è di un bot si rifiuta.
   */
  async function sceglieBot(chiesta: unknown): Promise<{ invioScelte: Quadro['invioScelte'] } | { errore: string }> {
    const id = chiesta && typeof chiesta === 'object' && typeof (chiesta as any).bot === 'string' ? String((chiesta as any).bot).toLowerCase() : null
    if (id === null) return { errore: 'The panel sent an invalid choice of bot: nothing changed.' }
    const q = quadro ?? (await aggiorna())
    const suo = id === DI_CHI_CHIEDE
    const b = id && !suo ? q.bot.find((x) => x.id.toLowerCase() === id && !x.soloMotore && ID_BOT.test(x.id)) : null
    if (id && !suo && !b) return { errore: 'That is not one of Orca\'s bots: nothing changed.' }
    const nuovo: BotScelte | null = suo ? { id: DI_CHI_CHIEDE, nome: '' } : b ? { id: b.id.toLowerCase(), nome: corto(b.nome, 80) } : null
    try {
      await scrivi(CHIAVE_BOT, nuovo)
    } catch (e) {
      return { errore: 'Cannot save the choice of bot: ' + messaggio(e) }
    }
    botScelte = nuovo
    q.invioScelte = destinoScelte(q.bot, nuovo)
    orca.log(suo ? 'choices now go to the bot that asked' : nuovo ? `choices now go to ${nuovo.nome}` : 'choices are no longer sent')
    orca.panels.post('regia.cambiato', { quando: q.quando })
    return { invioScelte: q.invioScelte }
  }

  /**
   * La lingua scelta per il pannello. Lo storage del plugin si legge una volta; il file condiviso (dove c'è) a ogni
   * giro, perché lo scrive anche chi mostra il pannello fuori da Orca. Vale la scelta più recente, e chi è rimasto
   * indietro si mette in pari: lo storage dal file, o il file dallo storage. Null: nessuno ha scelto.
   */
  async function caricaLingua(): Promise<LinguaScelta | null> {
    if (linguaScelta === undefined) {
      try {
        linguaScelta = linguaSceltaDa(await orca.storage.get(CHIAVE_LINGUA))
      } catch {
        linguaScelta = null
      }
    }
    if (!linguaCondivisa) return linguaScelta
    try {
      const altra = linguaSceltaDa(await linguaCondivisa.leggi())
      const mia = linguaScelta
      if (altra && (!mia || altra.quando > mia.quando)) {
        linguaScelta = altra
        await scrivi(CHIAVE_LINGUA, altra).catch((e) => orca.log('lingua: ' + messaggio(e)))
      } else if (mia && (!altra || mia.quando > altra.quando)) await linguaCondivisa.scrivi(mia)
    } catch (e) {
      orca.log('lingua: ' + messaggio(e))
    }
    return linguaScelta
  }

  /**
   * La lingua del pannello, scelta nelle preferenze. Senza `lingua` dice solo quella scelta finora. Con `lingua` la salva (nello
   * storage del plugin e, dove c'è, nel file condiviso: basta che uno dei due la tenga) e vale da subito per ogni
   * pannello aperto, che la trova nel quadro. Non manda niente a nessun bot.
   */
  async function sceglieLingua(chiesta: unknown): Promise<{ linguaScelta: LinguaScelta | null } | { errore: string }> {
    const voluta = chiesta && typeof chiesta === 'object' ? (chiesta as { lingua?: unknown }).lingua : undefined
    const prima = await caricaLingua()
    if (voluta === undefined) return { linguaScelta: prima }
    // Sempre dopo quella di prima, anche con un orologio che non avanza: «la più recente» resta questa.
    const nuova = linguaSceltaDa({ lingua: voluta, quando: Math.max(dip.adesso(), (prima?.quando ?? 0) + 1) })
    if (!nuova) return { errore: 'The panel sent an invalid language: nothing changed.' }
    const guasti: string[] = []
    let salvata = false
    try {
      await scrivi(CHIAVE_LINGUA, nuova)
      salvata = true
    } catch (e) {
      guasti.push(messaggio(e))
    }
    if (linguaCondivisa) {
      try {
        await linguaCondivisa.scrivi(nuova)
        salvata = true
      } catch (e) {
        guasti.push(messaggio(e))
      }
    }
    if (guasti.length) orca.log('lingua: ' + guasti.join('; '))
    if (!salvata) return { errore: 'Cannot save the language: ' + guasti.join('; ') }
    linguaScelta = nuova
    if (quadro) quadro.linguaScelta = nuova
    orca.log(`panel language: ${nuova.lingua}`)
    orca.panels.post('regia.cambiato', { quando: quadro?.quando ?? nuova.quando })
    return { linguaScelta: nuova }
  }

  /** La scelta del menu «Paired servers», letta una volta. Dove il menu non c'è, si leggono tutti. */
  async function caricaServer(): Promise<ServerScelto | null> {
    if (EDIZIONE.tuttiIServer) return TUTTI_I_SERVER
    if (serverScelto !== undefined) return serverScelto
    try {
      serverScelto = serverSceltoDa(await orca.storage.get(CHIAVE_SERVER))
    } catch {
      serverScelto = null
    }
    return serverScelto
  }

  /**
   * Il menu «Paired servers» del pannello: `server` è vuoto (spento), `*` (tutti) o il nome di uno dei server che Orca
   * nomina. Si salva nello storage del plugin e vale dal giro che parte subito; non manda niente a nessun bot.
   */
  async function sceglieServer(chiesta: unknown): Promise<{ serverScelto: ServerScelto | null } | { errore: string }> {
    const via = chiesta && typeof chiesta === 'object' && typeof (chiesta as any).server === 'string' ? String((chiesta as any).server) : null
    if (via === null) return { errore: 'The panel sent an invalid choice of server: nothing changed.' }
    const q = quadro ?? (await aggiorna())
    const noto = via === '*' ? { via, nome: '' } : q.fonti.cli.server?.find((s) => s.via === via)
    if (via && !noto) return { errore: 'That is not one of Orca\'s paired servers: nothing changed.' }
    const nuovo: ServerScelto | null = via && noto ? { via: noto.via, nome: noto.nome } : null
    try {
      await scrivi(CHIAVE_SERVER, nuovo)
    } catch (e) {
      return { errore: 'Cannot save the choice of server: ' + messaggio(e) }
    }
    serverScelto = nuovo
    if (nuovo) q.serverScelto = nuovo
    else delete q.serverScelto
    orca.log(nuovo ? `paired servers read: ${nuovo.via === '*' ? 'every one' : nuovo.nome}` : 'paired servers are no longer read')
    // Un giro intero subito: i server appena accesi arrivano, quelli spenti escono.
    void tutto().catch((e) => orca.log('giro: ' + messaggio(e)))
    return { serverScelto: nuovo }
  }

  /**
   * Le scelte già mandate. Uno storage che non si legge non vale come vuoto: si rilegge la volta dopo, e intanto
   * non ci si scrive sopra, così quello che ricordava resta.
   */
  async function caricaInviate(): Promise<Record<string, SceltaInviata>> {
    if (inviate) return inviate
    let salvate: unknown
    try {
      salvate = await orca.storage.get(CHIAVE_INVIATE)
    } catch (e) {
      orca.log('scelte: ' + messaggio(e))
      return daSalvare
    }
    // Un'altra chiamata può averlo letto intanto: vale quella, con quello che ha aggiunto.
    if (inviate) return inviate
    inviate = { ...(salvate && typeof salvate === 'object' && !Array.isArray(salvate) ? (salvate as Record<string, SceltaInviata>) : {}), ...daSalvare }
    if (Object.keys(daSalvare).length) {
      daSalvare = {}
      await salvaInviate(inviate)
    }
    return inviate
  }

  async function salvaInviate(scelte: Record<string, SceltaInviata>): Promise<void> {
    try {
      await scrivi(CHIAVE_INVIATE, scelte)
    } catch (e) {
      orca.log('scelte: ' + messaggio(e))
    }
  }

  /**
   * Il registro condiviso vale solo se sa anche le scelte mandate prima che ci fosse: prima ci entrano quelle dello
   * storage, poi si dice la presenza. Se non si leggono o non si scrivono la presenza non si dice (chi si fida di
   * quella non manda niente) e al giro dopo si riprova.
   */
  async function dichiara(): Promise<void> {
    if (!registro) return
    if (!migrata) {
      const salvate = ((await orca.storage.get(CHIAVE_INVIATE)) ?? {}) as Record<string, SceltaInviata>
      for (const [chiave, s] of Object.entries(salvate)) {
        if (!Number.isInteger(s?.o) || typeof s?.quando !== 'number') continue
        await registro.ricorda(chiave, s)
        apertePrima.push(chiave)
      }
      migrata = true
    }
    await registro.presenza()
  }

  /** Le scelte partite secondo il registro condiviso (da qui o da un altro processo). */
  async function condivise(): Promise<Record<string, SceltaInviata>> {
    try {
      return (await registro?.leggi()) ?? {}
    } catch (e) {
      // Se non si legge non si può nemmeno prendere una chiave: l'invio si ferma lì.
      orca.log('scelte: ' + messaggio(e))
      return {}
    }
  }

  /** I bot che `bot list` dà come di un altro computer (un server abbinato): da qui i loro item non si leggono. */
  const altrove = (): Set<string> => new Set((memoria.grezza?.bots ?? []).filter((b: any) => b?.server).map((b: any) => String(b.id)))

  /**
   * La coda di questo giro si è letta davvero: gli item di chi la tiene (di tutti i bot, quando la coda è di tutti)
   * sono arrivati adesso. Solo allora quello che non c'è più si può dimenticare: una lettura andata storta, che
   * lascia la coda vuota o vecchia, non cancella la memoria delle scelte inviate.
   */
  function codaLetta(q: Quadro, imp: Impostazioni): boolean {
    if (!q.coda.presente) return false
    // Chi tiene la coda si sceglie con la stessa regola con cui la si compone.
    const chi = orchestratoreTra(q.bot, imp.codaBot, imp)
    // Un bot di un altro computer non deve fare da ostacolo per quelli di questo: le sue scelte restano per conto loro.
    const diLa = altrove()
    const suoi = q.coda.diTutti ? q.bot.filter((b) => !b.soloMotore && (!diLa.has(b.id) || itemLetti.has(b.id))) : chi ? [chi] : []
    return suoi.length > 0 && suoi.every((b) => itemLetti.has(b.id))
  }

  /**
   * Le scelte inviate che valgono in questo quadro. Con la coda appena letta (`letta`) si dimenticano quelle di
   * voci uscite dalla coda o di domande cambiate; senza, si tengono tutte: anche quando `bot list` non ha risposto,
   * perché allora la coda può mancare di interi bot. Quelle sugli item di un bot di un altro computer restano finché
   * i suoi item non si leggono davvero, e quella di un item di un server abbinato finché quel server non è letto per
   * intero: spento nel menu, o muto, le sue voci mancano dalla coda ma la domanda può essere ancora lì.
   */
  async function scelteDel(q: Quadro, letta: boolean, inizio: number): Promise<Record<string, SceltaInviata>> {
    await caricaInviate()
    // Da qui a quando si scrive non si aspetta niente: quello che si toglie è tolto da quello che c'è adesso.
    const tutte = inviate ?? daSalvare
    const vive = scelteVive(tutte, q)
    const { interi } = ascoltati()
    for (const [chiave, s] of Object.entries(tutte)) if (!vive[chiave] && s?.server && !interi.has(s.server)) vive[chiave] = s
    // Con la coda di tutti i bot la chiave di una scelta comincia con l'id del bot dell'item.
    // Lo stesso per gli item dei bot che non tengono la coda (stanno nella fila, e si leggono a rotazione): la scelta si
    // dimentica solo quando gli item di quel bot si sono letti adesso e la domanda non c'è più, o è cambiata. Un bot che
    // per un giro manca da `bot list`, o i cui item non si leggono, non la fa dimenticare: tornerebbe da mandare.
    for (const [chiave, s] of Object.entries(tutte)) {
      // (L'uid di un item è un UUID come l'id di un bot: in testa alla chiave non va scambiato per quello, o la scelta
      // di un item di chi tiene la coda non si dimenticherebbe mai.)
      const id = botDellaChiaveScelta(chiave)
      if (!vive[chiave] && id && !itemLetti.has(id)) vive[chiave] = s
    }
    if (letta && inviate && Object.keys(vive).length !== Object.keys(tutte).length) {
      inviate = vive
      await salvaInviate(vive)
    }
    if (letta) await dimenticaChiuse(q, inizio)
    // Nel quadro entrano anche quelle partite altrove; nello storage restano solo le proprie.
    return { ...scelteVive(await condivise(), q), ...vive }
  }

  /**
   * Come quelle nello storage, nel registro si dimentica la scelta di una domanda che non è più aperta (l'item è
   * stato preso in carico, o chiede altro): se torna, si può mandare di nuovo. Solo con la coda letta davvero, solo
   * se qui era aperta all'ultima lettura (una coda mai vista non toglie niente), e solo quello che c'era già quando
   * il giro è cominciato (`inizio`).
   */
  async function dimenticaChiuse(q: Quadro, inizio: number): Promise<void> {
    if (!registro) return
    const aperte = vociDellaFila(q.coda).filter((v) => v.stato === 'needs_you' && v.domanda?.evento).map((v) => `${v.uid}:${v.domanda?.evento}:`)
    const chiuse = apertePrima.filter((x) => !aperte.some((a) => x.startsWith(a)))
    try {
      const rimaste = chiuse.length ? await registro.dimentica((chiave, quando) => quando < inizio && chiuse.some((c) => chiave.startsWith(c))) : []
      apertePrima = [...aperte, ...rimaste]
    } catch (e) {
      // Si riprova al giro dopo, con lo stesso elenco.
      orca.log('scelte: ' + messaggio(e))
    }
  }

  /**
   * Un'opzione premuta nella coda: con un bot nel menu «Send choices to» la scelta va a quel bot, una
   * volta sola; senza, non parte niente (`spento`: il pannello copia la risposta e apre la chat). Dal
   * pannello arrivano solo uid, evento e due numeri; domanda e opzione si rileggono da Orca un attimo
   * prima di mandare, e se non sono più quelle non parte niente.
   */
  async function scegli(chiesta: unknown): Promise<EsitoScelta> {
    // Senza l'impronta della domanda disegnata non si sa cosa c'era sul tasto: non parte niente.
    if (senzaImpronta(chiesta)) return { stato: 'errore', motivo: RICARICA_PANNELLO }
    const r = richiestaScelta(chiesta)
    if (!r) return { stato: 'errore', motivo: 'The panel sent an invalid choice: nothing was sent.' }
    if (!EDIZIONE.scelteAllaCoda && !(await caricaBotScelte())) return { stato: 'spento' }
    const imp = await leggiImpostazioni()
    const q = quadro ?? (await aggiorna())
    const voce = vociDellaFila(q.coda).find((v) => v.uid === r.item)
    const scelto = await botDelleScelte(q, voce)
    if (!scelto) return { stato: 'spento' }
    const quesito = voce?.domanda?.evento === r.evento ? voce.domanda.domande[r.q] : undefined
    if (!voce || voce.stato !== 'needs_you' || !quesito?.opzioni[r.o]) return { stato: 'cambiata', motivo: 'This question is no longer open here: nothing was sent.' }
    // Il tasto premuto porta l'impronta del titolo e della domanda com'erano disegnati: se qui sono già altri, non parte.
    if (r.impronta !== voce.domanda?.impronta) return { stato: 'cambiata', motivo: 'The title or the question of this item has changed since it was shown: nothing was sent.' }
    // Senza un titolo il messaggio non direbbe a che cosa si risponde: da qui non si risponde.
    if (!voce.titolo) return { stato: 'errore', motivo: 'This item has no title in Orca: answer it in the chat. Nothing was sent.' }
    // Orca dà più domande o opzioni di quelle che il pannello mostra: da qui non si risponde.
    if (voce.domanda?.mancano) return { stato: 'errore', motivo: 'This question has more in Orca than the panel shows: answer it in the chat. Nothing was sent.' }
    const chiave = chiaveScelta(voce.uid, r.evento, r.q, quesito.multi ? r.o : undefined)
    const gia = (await caricaInviate())[chiave] ?? (await condivise())[chiave]
    if (gia) return { stato: 'inviata', o: gia.o, quando: gia.quando, gia: true }
    const volo = inVolo.get(chiave)
    if (volo) return volo
    const invio = invia(q, imp, scelto, voce, r.q, r.o, chiave, r.impronta).finally(() => inVolo.delete(chiave))
    inVolo.set(chiave, invio)
    return invio
  }

  /** Il computer di un bot per un comando: '' questo, il nome del suo server se lo si sta leggendo, null se non ci si arriva. */
  const computerDi = (server: ServerDiBot | undefined, letti: ServerScelto | null): string | null =>
    !server ? '' : server.via && serverLetto(letti?.via, server.via) ? server.via : null
  const dettoComputer = (server: ServerDiBot | undefined): string => (server ? `the paired server “${server.nome}”` : 'this computer')

  async function invia(q: Quadro, imp: Impostazioni, scelto: BotScelte, voce: Quadro['coda']['voci'][number], qi: number, oi: number, chiave: string, impronta: string): Promise<EsitoScelta> {
    // Chi riceve: il bot del menu, per id, o con «the bot that asked» quello della voce. Chi ha l'item: il bot della voce.
    // Il bot dell'item: dall'id che la fila porta per quella voce (due bot possono avere lo stesso nome sullo stesso
    // computer); per nome e computer solo se la fila non lo dice.
    const idDellaVoce = q.coda.fila.find((f) => f.tipo === 'item' && f.uid === voce.uid)?.botId
    const suo = (idDellaVoce ? q.bot.find((b) => b.id === idDellaVoce) : undefined) ?? q.bot.find((b) => b.nome === voce.bot && (b.server?.via ?? '') === (voce.server?.via ?? ''))
    const alSuo = scelto.id === DI_CHI_CHIEDE
    // Con la coda di un bot solo le voci non dicono di chi sono: sono del bot della coda, su questo computer.
    const chiHa = voce.bot ? suo : q.bot.find((b) => b.nome === q.coda.bot && !b.server)
    if (alSuo && (!chiHa || chiHa.soloMotore || !ID_BOT.test(chiHa.id))) return { stato: 'errore', motivo: `Cannot find “${voce.bot || q.coda.bot || 'the bot that asked'}” among Orca's bots: nothing was sent.` }
    const destino = alSuo ? chiHa : q.bot.find((b) => b.id.toLowerCase() === scelto.id && !b.soloMotore)
    if (!destino || !ID_BOT.test(destino.id)) return { stato: 'errore', motivo: EDIZIONE.scelteAllaCoda ? `Cannot find ${scelto.nome} among Orca's bots: nothing was sent.` : `“${scelto.nome || 'The chosen bot'}” (Send choices to) is no longer one of Orca's bots: nothing was sent.` }
    // La scelta va al computer dell'item, o non parte: il numero di un item vale solo sul computer che lo ha, e un
    // bot di un altro computer lo scriverebbe sul suo.
    const letti = await caricaServer()
    const delItem = computerDi(voce.server, letti), delBot = computerDi(destino.server, letti)
    if (delItem === null) return { stato: 'errore', motivo: `This item is on ${dettoComputer(voce.server)}, which Regia is not reading (Paired servers): nothing was sent.` }
    if (delBot === null) return { stato: 'errore', motivo: `“${destino.nome}” is on ${dettoComputer(destino.server)}, which Regia is not reading (Paired servers): nothing was sent.` }
    if (delItem !== delBot) return { stato: 'errore', motivo: `This item is on ${dettoComputer(voce.server)} and “${destino.nome}” is on ${dettoComputer(destino.server)}: a choice only goes to a bot on the item's computer. Nothing was sent.` }
    const eseguibile = eseguibileBuono(dip, imp.orca, memoria)
    let item: any
    try {
      item = await leggiItem(dip, eseguibile, voce.numero, delItem)
    } catch (e) {
      return { stato: 'errore', motivo: 'Cannot read the item from Orca: ' + messaggio(e) + '. Nothing was sent.' }
    }
    // La domanda dev'essere ancora quella che si è vista: stesso item dello stesso bot, che aspetta ancora
    // una risposta, stesso evento, e le stesse domande con le stesse opzioni (etichette, dettagli, consigliata),
    // tutte, e lo stesso titolo. Il confronto è sull'impronta dei testi interi, titolo compreso, com'erano quando il
    // tasto è stato disegnato; il titolo che parte è quello riletto, e dev'essere quello che la riga mostra.
    const proprietario = String(item?.owner?.botId ?? suo?.id ?? '')
    const stessa =
      item &&
      (!suo || proprietario === suo.id) &&
      (item.uid === undefined || String(item.uid) === voce.uid || `${proprietario}:${item.uid}` === voce.uid) &&
      item.status === 'needs_you' &&
      String(item.question?.eventId ?? '') === voce.domanda?.evento &&
      impronta !== '' &&
      improntaDomanda(item.title, item.question) === impronta &&
      titoloItem(item.title) !== '' &&
      titoloItem(item.title) === voce.titolo &&
      stessiQuesiti(normaDomanda(item.question, dip.casa, { titolo: item.title }), voce.domanda)
    const quando = dip.adesso()
    // L'item è del bot che riceve: il messaggio va nella chat dell'item, tranne quando quella chat è di un gruppo
    // di bot, che accetta posta solo dai suoi membri: allora nella chat Home del bot. Di un altro bot: nella sua
    // chat Home, col nome di chi ha l'item. Dove le scelte vanno sempre a chi tiene la coda, un suo item in un gruppo
    // resta nella sua chat (e se Orca lo rifiuta lo si dice), come prima della fila unica; quello di un altro bot va
    // come ovunque: nella chat dell'item, o nella sua Home se la chat è di un gruppo.
    const suoItem = proprietario === destino.id
    const nellItem = suoItem && ((Boolean(EDIZIONE.scelteAllaCoda) && !alSuo) || !chatDiGruppo(item?.chat))
    const m = stessa ? messaggioScelta({ numero: voce.numero, titolo: titoloItem(item.title), quesiti: quesitiDi(item.question), q: qi, o: oi, quando, diAltro: suoItem ? undefined : voce.bot || undefined }) : null
    if (!m) {
      chiedi(true)
      return { stato: 'cambiata', motivo: 'In Orca the title or the question of this item has changed, or it is closed: nothing was sent.' }
    }
    // La chiave si prende un attimo prima di mandare: chi l'ha già presa, anche in un altro processo, la manda lui.
    let presa: Presa | undefined
    try {
      presa = await registro?.prendi(chiave, { o: oi, quando })
    } catch (e) {
      return { stato: 'errore', motivo: 'Cannot write the shared choice register: ' + messaggio(e) + '. Nothing was sent.' }
    }
    if (presa && !presa.libera) return presa.gia ? { stato: 'inviata', o: presa.gia.o, quando: presa.gia.quando, gia: true } : { stato: 'errore', motivo: presa.motivo ?? 'Nothing was sent.' }
    let rifiuto: Rifiuto | undefined
    const motivo = await mandaScelta(dip, eseguibile, { bot: destino.id, numero: voce.numero, nellItem, server: delBot, ...m }, (r) => (rifiuto = r))
    // Una scelta che Orca non ha preso lascia una riga nel registro: a chi, per quale item, e che cosa ha risposto Orca.
    if (motivo) orca.log(`choice not sent: ${destino.nome} (${destino.id}), item ${voce.numero}, question ${qi + 1}, option ${oi + 1}: ${rifiuto ? rigaRifiuto(rifiuto) : motivo}`)
    // `forse` va anche al pannello: se la scelta può essere arrivata lo dice questo, non le parole del motivo, che cambiano con la lingua.
    const forse = Boolean(motivo?.endsWith(FORSE))
    if (presa?.libera) await (!motivo ? presa.partita() : forse ? presa.forse() : presa.lascia()).catch((e) => orca.log('scelte: ' + messaggio(e)))
    // Col registro condiviso una scelta che forse è partita non si rimanda: lo si dice subito, senza invitare a riprovare.
    if (motivo) return { stato: 'errore', motivo: presa && forse ? motivo.replace(FORSE, FORSE_E_BASTA) : motivo, ...(forse ? { forse: true as const } : {}) }
    const fatta: SceltaInviata = { o: oi, quando, ...(delItem ? { server: delItem } : {}) }
    await caricaInviate()
    if (inviate) {
      inviate = { ...inviate, [chiave]: fatta }
      await salvaInviate(inviate)
    } else daSalvare = { ...daSalvare, [chiave]: fatta }
    orca.log(`choice sent to ${destino.nome}: item ${voce.numero}, question ${qi + 1}, option ${oi + 1}`)
    if (quadro) {
      quadro.scelte = { ...(quadro.scelte ?? {}), [chiave]: fatta }
      // La voce mandata esce subito dalle cose da decidere, per ogni pannello aperto e nella barra di stato: senza un
      // giro, con gli stessi dati dell'ultimo. Se la scelta è partita mentre un giro finiva, quel giro la porta comunque.
      if (ultimiIngressi) {
        ultimiIngressi = { ...ultimiIngressi, inviate: { ...(ultimiIngressi.inviate ?? {}), [chiave]: fatta } }
        quadro.coda = componi(ultimiIngressi).coda
        await aggiornaBarra()
        orca.panels.post('regia.cambiato', { quando: quadro.quando })
      }
    }
    // Il bot aggiornerà l'item: la coda si rilegge presto, e la carta esce quando l'ha fatto.
    chiedi(true)
    return { stato: 'inviata', o: oi, quando }
  }

  // ---------- i team e la gerarchia (la vista Hierarchy) ----------

  /**
   * I team corretti a mano, i legami già visti e la gerarchia, letti dallo storage una volta. `letta`: la CLI ha
   * appena risposto per intero, e i legami che si vedono adesso si aggiungono a quelli ricordati (e si salvano se
   * cambiano). Uno storage che non si legge vale vuoto per questo giro, e si rilegge al prossimo.
   */
  async function caricaSquadre(letta = false): Promise<Squadre> {
    if (!squadre) {
      try {
        const [t, l, g] = await Promise.all([orca.storage.get(CHIAVE_TEAM), orca.storage.get(CHIAVE_LEGAMI), orca.storage.get(CHIAVE_GERARCHIA)])
        const lead = leadDa(await orca.storage.get(CHIAVE_LEAD))
        leadSalvati = lead !== null
        // Solo dove i livelli sono condivisi: altrove questa data non serve, e non si legge.
        const quando = livelliCondivisi ? await orca.storage.get(CHIAVE_LIVELLI) : null
        squadre = { manuali: teamDa(t) ?? [], legami: legamiDa(l), gerarchia: gerarchiaDa(g), barra: null, lead: lead ?? {}, cambio: 0 }
        // La data dei livelli: la più nuova tra quella segnata e quella della gerarchia (una gerarchia salvata prima che
        // i livelli fossero condivisi, o da una versione che non segna, vale da quando è stata salvata). Se c'è segnato
        // anche com'erano fatti, dopo si vede se sono cambiati senza di me; se la data c'è e la forma no, non si sa:
        // valgono come cambiati. Senza niente di segnato valgono com'erano quando sono stati salvati.
        const segnata = quando && typeof quando === 'object' ? (quando as { quando?: unknown; impronta?: unknown }) : { quando }
        const data = typeof segnata.quando === 'number' && Number.isFinite(segnata.quando) && segnata.quando > 0 ? segnata.quando : 0
        livelliQuando = Math.max(data, squadre.gerarchia?.salvata ?? 0)
        livelliImpronta = typeof segnata.impronta === 'string' && segnata.impronta ? segnata.impronta : data ? null : improntaLivelli(squadre)
        livelliSegnati = Boolean(data) && typeof segnata.impronta === 'string' && data === livelliQuando
      } catch (e) {
        orca.log('gerarchia: ' + messaggio(e))
        return {}
      }
    }
    // I livelli condivisi: prima si prendono quelli più nuovi dal file, poi (letti i gruppi) si dà al file quello che manca.
    let altri: LivelliScelti | null = null, condivisiLetti = false
    try {
      altri = await prendiLivelli(squadre)
      condivisiLetti = true
    } catch (e) {
      orca.log('levels: ' + messaggio(e))
    }
    const bot = cli.parte?.bot
    if (letta && bot?.length) {
      const nuovi = unisciLegami(squadre.legami, legamiTra(bot, cli.parte?.messaggi ?? []), new Set(bot.map((b) => b.id)))
      if (JSON.stringify(nuovi) !== JSON.stringify(squadre.legami)) {
        squadre.legami = nuovi
        await scrivi(CHIAVE_LEGAMI, nuovi).catch((e) => orca.log('gerarchia: ' + messaggio(e)))
      }
    }
    await leggiGruppi(squadre)
    // Se il file non si è letto non lo si riscrive alla cieca: si riprova al giro dopo.
    if (condivisiLetti) await daiLivelli(squadre, altri).catch((e) => orca.log('levels: ' + messaggio(e)))
    return squadre
  }

  /** Com'è fatto quello che si condivide: la gerarchia e i lead, in un testo che cambia solo se cambiano loro. */
  const improntaLivelli = (sq: { gerarchia: Gerarchia | null; lead: Record<string, string> }): string =>
    JSON.stringify([sq.gerarchia ? [sq.gerarchia.livelli, sq.gerarchia.regole] : null, Object.entries(sq.lead).sort()])

  /** La data dei miei livelli e com'erano fatti allora, nello storage: così un worker ripartito sa se sono cambiati senza di lui. */
  const segnaLivelli = (): Promise<void> => scrivi(CHIAVE_LIVELLI, { quando: livelliQuando ?? 0, impronta: livelliImpronta ?? '' }).catch((e) => orca.log('levels: ' + messaggio(e)))

  /**
   * I livelli condivisi, prima di leggere i gruppi: se il file è più nuovo dei miei li prendo (e li metto nello storage,
   * così restano). Vale chi li ha cambiati per ultimo, con tre riguardi, perché i livelli salvati non si perdano:
   *   - prima di sostituirli, quelli che c'erano vanno in `gerarchia.copie` nello storage (le ultime cinque), con la
   *     data in cui sono stati sostituiti: da lì si torna indietro;
   *   - un file con una data più avanti dell'orologio non vale (un orologio sbagliato, una mano): lo riscrive chi ha i suoi;
   *   - un file senza gerarchia vale solo se dice che è stata tolta apposta (`tolta`, che scrive chi la toglie): un
   *     `gerarchia: null` qualunque non cancella dei livelli che ci sono (lo scarta già `livelliSceltiDa`).
   * Restituisce quello che c'era nel file, se valeva: serve dopo, per sapere se riscriverlo.
   */
  async function prendiLivelli(sq: Required<Squadre>): Promise<LivelliScelti | null> {
    if (!livelliCondivisi || livelliQuando === undefined) return null
    const adesso = dip.adesso()
    const letti = livelliSceltiDa(await livelliCondivisi.leggi())
    const altri = letti && letti.quando <= adesso + LIVELLI_AVANTI_MS ? letti : null
    if (!altri || altri.quando <= livelliQuando) return altri
    const cambiata = JSON.stringify(altri.gerarchia) !== JSON.stringify(sq.gerarchia)
    if (improntaLivelli(altri) !== improntaLivelli(sq) && (sq.gerarchia || Object.keys(sq.lead).length)) {
      const salvate = await orca.storage.get(CHIAVE_COPIE).catch(() => null)
      const copie = [...(Array.isArray(salvate) ? salvate : []), { sostituita: adesso, quando: livelliQuando, gerarchia: sq.gerarchia, lead: sq.lead }].slice(-MASSIMO_COPIE)
      // Se la copia non si riesce a tenere, i livelli che ci sono non si toccano: si riprova al giro dopo.
      await scrivi(CHIAVE_COPIE, copie)
      orca.log(`levels: the ones here were replaced by newer ones from the shared file; the previous ones are kept in the plugin storage (${CHIAVE_COPIE})`)
    }
    sq.gerarchia = altri.gerarchia
    sq.lead = altri.lead
    leadSalvati = true
    livelliQuando = altri.quando
    livelliImpronta = improntaLivelli(altri)
    await scrivi(CHIAVE_GERARCHIA, altri.gerarchia)
    await scrivi(CHIAVE_LEAD, altri.lead)
    await segnaLivelli()
    // Come dopo un salvataggio: con una gerarchia nuova quello che è fuori regola adesso si annota, senza avvisare.
    if (cambiata) {
      await scrivi(CHIAVE_VIOLAZIONI, null)
      violazioniViste = null
    }
    orca.log('levels: taken from the shared file')
    return altri
  }

  /**
   * I livelli condivisi, dopo aver letto i gruppi (che possono aver ricavato o tolto dei lead): se i miei non sono più
   * quelli dell'ultima volta che erano in pari (un lead ricavato al primo giro, o una gerarchia cambiata o tolta da
   * una versione che non conosce il file) sono loro i più nuovi, da adesso. Poi, se sono più nuovi del file, o il
   * file non c'è o non vale, lo riscrivo. Chi non ha mai avuto livelli non scrive mai.
   */
  async function daiLivelli(sq: Required<Squadre>, altri: LivelliScelti | null): Promise<void> {
    if (!livelliCondivisi || livelliQuando === undefined) return
    const ora = improntaLivelli(sq)
    if (ora !== livelliImpronta) {
      const niente = !sq.gerarchia && !Object.keys(sq.lead).length && !livelliQuando
      if (!niente) livelliQuando = Math.max(dip.adesso(), livelliQuando + 1)
      livelliImpronta = ora
      if (!niente) await segnaLivelli()
    } else if (livelliQuando > 0 && !livelliSegnati) await segnaLivelli()
    livelliSegnati = true
    if (livelliQuando > 0 && (!altri || livelliQuando > altri.quando)) await livelliCondivisi.scrivi({ quando: livelliQuando, gerarchia: sq.gerarchia, lead: sq.lead, ...(sq.gerarchia ? {} : { tolta: true as const }) })
  }

  /** Qualcuno ha appena cambiato la gerarchia o un lead: da adesso sono i più nuovi, nello storage e nel file condiviso. */
  async function livelliCambiati(sq: Required<Squadre>): Promise<void> {
    if (!livelliCondivisi) return
    livelliQuando = Math.max(dip.adesso(), (livelliQuando ?? 0) + 1)
    livelliImpronta = improntaLivelli(sq)
    try {
      await segnaLivelli()
      await livelliCondivisi.scrivi({ quando: livelliQuando, gerarchia: sq.gerarchia, lead: sq.lead, ...(sq.gerarchia ? {} : { tolta: true as const }) })
    } catch (e) {
      orca.log('levels: ' + messaggio(e))
    }
  }

  /**
   * L'avvio guidato: quello che ricorda sta nello storage del plugin, sotto `avvio`. La prima volta decide chi arriva
   * dalle chiavi che lo storage ha già: nessuna, è un'installazione nuova; qualcuna, è un aggiornamento, e allora la
   * lista parte nascosta e le righe d'aiuto chiuse. Se lo storage non risponde non si sa chi arriva, e un errore non
   * decide niente: non si mostra né la lista né la riga delle novità, non si salva nessuno stato, e si riprova al giro
   * dopo, senza contare le chiavi che il worker ha scritto intanto (`scrivi`). Dove l'avvio è spento non si legge nemmeno.
   */
  let avvioSalvato: AvvioSalvato | undefined
  // Le chiavi dello storage non si sono lette almeno una volta: quello che c'è dentro può averlo scritto questo avvio.
  let chiaviFallite = false
  let avvioInCorso: Promise<AvvioSalvato | null> | null = null
  function caricaAvvio(): Promise<AvvioSalvato | null> {
    if (EDIZIONE.senzaAvvio) return Promise.resolve(null)
    if (avvioSalvato) return Promise.resolve(avvioSalvato)
    avvioInCorso ??= (async () => {
      try {
        // Un errore qui non decide niente: si esce senza salvare, e al giro dopo si riprova. Prima quello che l'avvio
        // ricorda: se c'è, le chiavi non servono, e chi ha già visto la spiegazione non la rivede perché non si leggono.
        const salvato = avvioSalvatoDa(await orca.storage.get(CHIAVE_AVVIO))
        if (salvato) {
          arrivoDeciso = true
          return (avvioSalvato = salvato)
        }
        const chiavi = await orca.storage.keys()
        // Le chiavi che questo avvio ha scritto per primo, intanto che non si sapeva, non dicono che Regia c'era già.
        const da = comeArriva(chiavi.filter((k) => !nateOra.has(k)))
        // Chi aggiorna e manda già le scelte a un bot sa che cosa parte: per lui niente conferma al primo invio. Solo se è
        // certo che le mandava già prima di questo avvio: il bot delle scelte non è nato adesso, e le chiavi si sono lette
        // al primo colpo (se no una chiave può averla scritta il pannello stesso). Nel dubbio la spiegazione si mostra.
        const mandavaGia = da === 'aggiornamento' && !chiaviFallite && !nateOra.has(CHIAVE_BOT) && Boolean(await caricaBotScelte())
        const nuovo: AvvioSalvato = { ...avvioIniziale(da), ...(mandavaGia ? { primoInvio: true as const } : {}) }
        await orca.storage.set(CHIAVE_AVVIO, nuovo)
        arrivoDeciso = true
        return (avvioSalvato = nuovo)
      } catch (e) {
        chiaviFallite = true
        orca.log('setup: ' + messaggio(e))
        return null
      } finally {
        avvioInCorso = null
      }
    })()
    return avvioInCorso
  }

  /** L'avvio guidato di un quadro, dallo stato vero: i bot letti, chi tiene la coda, il bot delle scelte, i server, i gruppi. */
  async function avvioDel(q: Quadro): Promise<Avvio | null> {
    // Quello che si sa adesso: chi arriva lo ha già chiesto il giro, al suo inizio, e qui non si riprova.
    const salvato = avvioSalvato
    if (!salvato) return null
    const server = q.fonti.cli.server ?? []
    const letta = q.fonti.cli.ok && !q.fonti.cli.parziale
    return avvioDi(
      {
        bot: q.bot.filter((b) => !b.soloMotore).length,
        computer: 1 + server.filter((s) => s.letto).length,
        coordinatore: q.coda.presente && !q.coda.diTutti ? q.coda.bot : null,
        menuScelte: !EDIZIONE.scelteAllaCoda,
        invio: !EDIZIONE.scelteAllaCoda && (await caricaBotScelte()) !== null,
        server: EDIZIONE.tuttiIServer || !server.length ? null : server.map((s) => s.nome),
        serverLetti: (await caricaServer()) !== null,
        gruppi: EDIZIONE.gruppiOrca ? null : await segueOrca(),
        inviate: Object.keys(await tutteLeInviate()).length > 0,
        letta
      },
      salvato,
      // Solo se l'ultima lettura della CLI è andata bene per intero: con una lettura a metà non si propone nessuno. I
      // messaggi sono quelli dell'ultima lettura della posta, che può essere di un giro prima.
      proponiCoordinatore({ bot: q.bot, messaggi: q.messaggi, team: q.team ?? [], adesso: q.quando, letta })
    )
  }

  /**
   * «Use <bot>» e «No coordinator»: scrive l'impostazione «Bot that holds the queue» del plugin, e nient'altro. È
   * l'unico punto in cui il plugin scrive un'impostazione, parte solo da questa richiesta del pannello (un clic), e la
   * chiave è fissa. Non manda niente a nessun bot. Poi un giro, così il quadro che torna ha già la coda di quel bot.
   */
  async function coordina(chiesta: unknown): Promise<{ coordinatore: string | null } | { errore: string }> {
    const id = chiesta && typeof chiesta === 'object' && typeof (chiesta as { bot?: unknown }).bot === 'string' ? String((chiesta as { bot: string }).bot) : null
    if (id === null) return { errore: 'The panel sent an invalid choice of bot: nothing changed.' }
    const salvato = await caricaAvvio()
    if (!salvato) return { errore: 'The setup list cannot be read right now: nothing changed.' }
    const q = quadro ?? (await aggiorna())
    const valore = id === '' ? '' : valoreCodaBot(q.bot.filter((b) => !b.soloMotore && ID_BOT.test(b.id)), id)
    if (valore === null) return { errore: 'That is not one of Orca\'s bots: nothing changed.' }
    try {
      await orca.settings.set(CHIAVE_CODA, valore)
    } catch (e) {
      return { errore: 'Cannot change the “Bot that holds the queue” setting: ' + messaggio(e) }
    }
    // «No coordinator» è una risposta: la voce resta fatta anche con l'impostazione vuota.
    const detto = applicaAvvio(salvato, { fa: 'detto', voce: 'coordinatore' })
    if (detto) {
      try {
        await scrivi(CHIAVE_AVVIO, detto)
        avvioSalvato = detto
      } catch (e) {
        orca.log('setup: ' + messaggio(e))
      }
    }
    orca.log(valore ? `the queue is now held by ${valore}` : 'no bot holds the queue')
    // Il giro in corso può aver letto le impostazioni di prima: si aspetta, e se ne fa uno dopo.
    if (inCorso) await inCorso.catch(() => undefined)
    const dopo = await aggiorna()
    return { coordinatore: dopo.avvio?.coordinatore ?? null }
  }

  /** Una richiesta del pannello sull'avvio guidato: cambia solo quello che lo storage del plugin ricorda. */
  async function cambiaAvvio(chiesta: unknown): Promise<{ avvio: Avvio } | { errore: string }> {
    const salvato = await caricaAvvio()
    if (!salvato) return { errore: 'The setup list cannot be read right now: nothing changed.' }
    const nuovo = applicaAvvio(salvato, chiesta)
    if (!nuovo) return { errore: 'The panel sent an invalid setup request: nothing changed.' }
    try {
      await scrivi(CHIAVE_AVVIO, nuovo)
    } catch (e) {
      return { errore: 'Cannot save the setup list: ' + messaggio(e) }
    }
    avvioSalvato = nuovo
    const q = quadro ?? (await aggiorna())
    const avvio = await avvioDel(q)
    if (!avvio) return { errore: 'The setup list cannot be read right now: nothing changed.' }
    q.avvio = avvio
    orca.panels.post('regia.cambiato', { quando: q.quando })
    return { avvio }
  }

  /** L'interruttore «Follow Orca's groups»: dove non c'è, i gruppi si leggono sempre; dove c'è, parte spento. */
  async function segueOrca(): Promise<boolean> {
    if (EDIZIONE.gruppiOrca) return true
    if (seguiOrca === undefined) {
      try {
        seguiOrca = (await orca.storage.get(CHIAVE_SEGUI)) === true
      } catch {
        return false
      }
    }
    return seguiOrca
  }

  /**
   * I gruppi della barra di Orca, per questo giro: sola lettura, dai byte dei file del suo `localStorage`. Se non
   * si leggono (la cartella non c'è, un file è sparito mentre Chromium compattava, la forma è cambiata) restano gli
   * ultimi letti, e si riprova al giro dopo; solo dopo due minuti così portano «not updated». Se Orca non ha gruppi,
   * o non ne ha mai dati, valgono i team proposti. Gli ultimi letti stanno nello storage del plugin: ci sono anche
   * dopo un riavvio. Un lead scelto si dimentica quando il suo bot esce dal gruppo.
   */
  async function leggiGruppi(sq: Required<Squadre>): Promise<void> {
    // La barra di questo giro si prepara a parte e si mette in `sq` solo alla fine, senza attese in mezzo: una richiesta
    // del pannello arrivata intanto non trova mai i gruppi tolti a metà.
    if (!(await segueOrca())) {
      sq.barra = null
      return
    }
    const adesso = dip.adesso()
    if (ultimaBarra === undefined) {
      try {
        ultimaBarra = barraSalvata(await orca.storage.get(CHIAVE_BARRA))
        const c = (await orca.storage.get(CHIAVE_CAMBIO)) as { forma?: unknown; quando?: unknown } | null
        cambio = c && typeof c.forma === 'string' && typeof c.quando === 'number' ? { forma: c.forma, quando: c.quando } : null
      } catch {
        return
      }
    }
    let letta = false
    try {
      const esito = await leggiBarraOrca(dip, memBarra, depositoOrca(dip.casa, dip.posto))
      if (esito.stato === 'letta' || esito.stato === 'nessuno') {
        const nuova = esito.stato === 'letta' ? esito.barra : null
        barraGuasta = null
        letta = true
        if (JSON.stringify(nuova) !== JSON.stringify(ultimaBarra)) {
          ultimaBarra = nuova
          await scrivi(CHIAVE_BARRA, nuova).catch((e) => orca.log('gruppi: ' + messaggio(e)))
        }
      } else barraGuasta ??= adesso
    } catch {
      // La cartella non c'è, o un file non si è letto in questo giro: restano gli ultimi, e si riprova.
      barraGuasta ??= adesso
    }
    const barra = ultimaBarra
    if (!barra) {
      sq.barra = null
      return
    }
    let lead = sq.lead
    if (!leadSalvati || letta) {
      const vivi = leadVivi(leadSalvati ? sq.lead : leadDaGerarchia(sq.gerarchia, barra), barra)
      if (!leadSalvati || JSON.stringify(vivi) !== JSON.stringify(sq.lead)) {
        lead = vivi
        leadSalvati = true
        await scrivi(CHIAVE_LEAD, vivi).catch((e) => orca.log('gruppi: ' + messaggio(e)))
      }
    }
    await notaCambio(barra, lead, adesso)
    sq.lead = lead
    sq.cambio = cambio?.quando ?? 0
    sq.barra = { barra, vecchia: barraGuasta !== null && adesso - barraGuasta > PAZIENZA_GRUPPI_MS }
  }

  /**
   * Quando i gruppi di Orca o i lead scelti sono cambiati l'ultima volta: da lì in poi vale la posta. Un messaggio
   * partito prima non si giudica coi gruppi di adesso. La prima volta (il passaggio ai gruppi di Orca) conta come un cambio.
   */
  async function notaCambio(barra: BarraOrca, lead: Record<string, string>, adesso: number): Promise<void> {
    const forma = JSON.stringify([barra.gruppi.map((g) => [g.id, g.bot]), Object.entries(lead).sort()])
    if (cambio?.forma === forma) return
    cambio = { forma, quando: adesso }
    await scrivi(CHIAVE_CAMBIO, cambio).catch((e) => orca.log('gruppi: ' + messaggio(e)))
  }

  /**
   * Coi gruppi di Orca, dove sta ogni bot (team e livello): quando cambia perché sono cambiati i gruppi o i lead, le
   * violazioni che nascono dal cambio (quelle di un bot che ha cambiato team o livello, o verso di lui) si annotano
   * come già viste, senza avvisare. Una violazione nuova di un bot che è rimasto dov'era avvisa come sempre. La prima
   * volta è il passaggio dalla gerarchia di prima: cambiano tutti. Senza i gruppi di Orca non si tocca niente.
   */
  async function notaStruttura(q: Quadro): Promise<void> {
    if (!q.gerarchia || !q.barra) return
    const teamDi = new Map((q.team ?? []).flatMap((t) => t.bot.map((id) => [id, t.id] as [string, string])))
    const posti: Record<string, string> = {}
    q.gerarchia.livelli.forEach((l, i) => l.membri.forEach((id) => (posti[id] = `${teamDi.get(id) ?? ''}:${i}`)))
    const adesso = JSON.stringify(Object.entries(posti).sort())
    try {
      if (struttura === undefined) struttura = ((await orca.storage.get(CHIAVE_STRUTTURA)) as string | null) ?? null
      if (struttura === adesso) return
      let prima: Record<string, string> | null = null
      try {
        prima = struttura ? Object.fromEntries(JSON.parse(struttura) as [string, string][]) : null
      } catch {
        // Una forma di prima che non si legge: vale come la prima volta.
      }
      const tutti = new Set([...Object.keys(posti), ...Object.keys(prima ?? {})])
      const cambiati = new Set([...tutti].filter((id) => !prima || prima[id] !== posti[id]))
      const nate = (q.violazioni ?? []).filter((v) => cambiati.has(v.daId) || cambiati.has(v.aId)).map((v) => v.chiave)
      const salvate = await orca.storage.get(CHIAVE_VIOLAZIONI)
      // Senza niente di annotato (il primo giro) ci pensa `avvisaViolazioni`, che prende nota di tutto senza avvisare.
      if (Array.isArray(salvate) && nate.some((k) => !salvate.includes(k))) {
        await scrivi(CHIAVE_VIOLAZIONI, [...new Set([...(salvate as string[]), ...nate])])
        violazioniViste = null
      }
      await scrivi(CHIAVE_STRUTTURA, adesso)
      struttura = adesso
    } catch (e) {
      orca.log('gerarchia: ' + messaggio(e))
    }
  }

  /** Rifà team, gerarchia e violazioni del quadro che c'è, dopo un salvataggio: senza un giro, e il pannello lo sa subito. */
  async function rifaiSquadre(q: Quadro): Promise<void> {
    const nuove = squadreCon(q.bot, q.messaggi, squadre ?? {})
    delete q.team
    delete q.barra
    delete q.gerarchia
    delete q.violazioni
    Object.assign(q, nuove.quadro)
    q.bot = nuove.bot
    await notaStruttura(q)
    await segnaRegole(q, dip.adesso())
    orca.panels.post('regia.cambiato', { quando: q.quando })
  }

  async function caricaRegole(): Promise<Record<string, { impronta: string; quando: number }> | null> {
    if (regole) return regole
    try {
      const salvate = await orca.storage.get(CHIAVE_REGOLE)
      const buone: Record<string, { impronta: string; quando: number }> = {}
      for (const [id, r] of Object.entries(salvate && typeof salvate === 'object' && !Array.isArray(salvate) ? (salvate as Record<string, any>) : {})) {
        if (typeof r?.impronta === 'string' && typeof r?.quando === 'number' && Number.isFinite(r.quando)) buone[id] = { impronta: r.impronta, quando: r.quando }
      }
      regole = buone
    } catch (e) {
      orca.log('gerarchia: ' + messaggio(e))
    }
    return regole
  }

  /** Nel quadro: a quali bot la regola di adesso è già arrivata, e quando. */
  async function segnaRegole(q: Quadro, adesso: number): Promise<void> {
    delete q.regoleInviate
    if (!q.gerarchia) return
    const mandate = await caricaRegole()
    if (!mandate) return
    const gia: Record<string, number> = {}
    for (const r of regolePerBot(q.gerarchia, q.team ?? [], q.bot, adesso)) if (mandate[r.bot]?.impronta === r.impronta) gia[r.bot] = mandate[r.bot].quando
    q.regoleInviate = gia
  }

  /** Un avviso per le violazioni nuove, mai due volte la stessa: come per le attese. */
  async function avvisaViolazioni(q: Quadro, attivi: boolean): Promise<void> {
    if (!q.gerarchia) return
    const chiavi = (q.violazioni ?? []).map((v) => v.chiave).join('\n')
    if (chiavi === violazioniViste) return
    try {
      const salvate = await orca.storage.get(CHIAVE_VIOLAZIONI)
      const prima = Array.isArray(salvate) ? (salvate as string[]) : null
      const { nuove, viste } = violazioniNuove(prima, q.violazioni ?? [])
      if (prima === null || viste.join('\n') !== prima.join('\n')) await scrivi(CHIAVE_VIOLAZIONI, viste)
      if (nuove.length && attivi) await orca.host.call('notifications.show', testoAvvisoViolazioni(nuove))
      violazioniViste = chiavi
    } catch (e) {
      orca.log('avviso: ' + messaggio(e))
    }
  }

  const statoSquadre = (q: Quadro) => ({ team: q.team ?? [], gerarchia: q.gerarchia ?? null, violazioni: q.violazioni ?? [] })

  /**
   * La gerarchia del costruttore: si controlla, si salva nello storage del plugin e vale da subito. `null` la toglie.
   * Non manda niente a nessun bot: per quello c'è «Apply to bots». Le violazioni che ci sono già non fanno un avviso.
   */
  async function salvaGerarchia(chiesta: unknown): Promise<{ gerarchia: Gerarchia | null; team: Team[]; violazioni: Quadro['violazioni'] } | { errore: string }> {
    if (!chiesta || typeof chiesta !== 'object' || !('gerarchia' in chiesta)) return { errore: 'The panel sent an invalid hierarchy: nothing changed.' }
    const grezza = (chiesta as { gerarchia: unknown }).gerarchia
    let nuova = grezza === null ? null : gerarchiaDa(grezza, dip.adesso())
    if (grezza !== null && !nuova) return { errore: 'The panel sent an invalid hierarchy: nothing changed.' }
    const q = quadro ?? (await aggiorna())
    await caricaSquadre()
    if (!squadre) return { errore: 'Cannot read the plugin storage: nothing changed.' }
    // Coi gruppi di Orca il pannello vede solo i bot dei gruppi che ci sono adesso: chi adesso non ha un posto tiene
    // il livello che aveva nello storage.
    if (nuova && q.barra) nuova = tenendoGliAssenti(nuova, squadre.gerarchia, new Set((q.gerarchia?.livelli ?? []).flatMap((l) => l.membri)))
    try {
      await scrivi(CHIAVE_GERARCHIA, nuova)
      // Con una gerarchia nuova si riparte: quello che è fuori regola adesso si annota, senza avvisare.
      await scrivi(CHIAVE_VIOLAZIONI, null)
    } catch (e) {
      return { errore: 'Cannot save the hierarchy: ' + messaggio(e) }
    }
    squadre.gerarchia = nuova
    violazioniViste = null
    await livelliCambiati(squadre)
    orca.log(nuova ? `hierarchy saved: ${nuova.livelli.length} levels` : 'hierarchy removed')
    await rifaiSquadre(q)
    return statoSquadre(q)
  }

  /**
   * I team corretti a mano (rinominati, o con un bot spostato): si controllano, si salvano e vincono sulla proposta.
   * Un elenco vuoto torna alla proposta di adesso, e dimentica anche i legami ricordati. Non manda niente.
   */
  async function salvaTeam(chiesta: unknown): Promise<{ team: Team[]; violazioni: Quadro['violazioni'] } | { errore: string }> {
    const nuovi = chiesta && typeof chiesta === 'object' ? teamDa((chiesta as { team?: unknown }).team) : null
    if (!nuovi) return { errore: 'The panel sent an invalid list of teams: nothing changed.' }
    const q = quadro ?? (await aggiorna())
    await caricaSquadre()
    if (!squadre) return { errore: 'Cannot read the plugin storage: nothing changed.' }
    if (q.barra) return { errore: 'The teams are Orca\'s groups: change them in the Orca sidebar. Nothing changed.' }
    // Solo bot che ci sono: un id inventato non entra nello storage.
    const veri = new Set(q.bot.map((b) => b.id))
    if (nuovi.some((t) => t.bot.some((id) => !veri.has(id)))) return { errore: 'One of those is not one of Orca\'s bots: nothing changed.' }
    try {
      await scrivi(CHIAVE_TEAM, nuovi)
      if (!nuovi.length) await scrivi(CHIAVE_LEGAMI, [])
    } catch (e) {
      return { errore: 'Cannot save the teams: ' + messaggio(e) }
    }
    squadre.manuali = nuovi
    if (!nuovi.length) squadre.legami = []
    orca.log(nuovi.length ? `teams corrected by hand: ${nuovi.length}` : 'teams back to the proposal')
    await rifaiSquadre(q)
    const { team, violazioni } = statoSquadre(q)
    return { team, violazioni }
  }

  /**
   * Il lead di un gruppo di Orca, scelto nel pannello: uno dei bot del gruppo, o `null` per tornare al primo
   * nell'ordine di Orca. Si salva nello storage del plugin per id del gruppo. Non scrive in Orca e non manda niente.
   */
  async function sceglieLead(chiesta: unknown): Promise<{ team: Team[]; gerarchia: Gerarchia | null; violazioni: Quadro['violazioni'] } | { errore: string }> {
    const c = (chiesta ?? {}) as { team?: unknown; bot?: unknown }
    if (typeof c.team !== 'string' || !(c.bot === null || typeof c.bot === 'string')) return { errore: 'The panel sent an invalid lead: nothing changed.' }
    const q = quadro ?? (await aggiorna())
    await caricaSquadre()
    if (!squadre) return { errore: 'Cannot read the plugin storage: nothing changed.' }
    const t = q.barra ? q.team?.find((x) => x.id === c.team && x.origine === 'orca') : undefined
    if (!t) return { errore: 'That is not one of Orca\'s groups: nothing changed.' }
    if (c.bot !== null && !t.bot.includes(c.bot)) return { errore: 'That bot is not in that group: nothing changed.' }
    const { [t.id]: _, ...altri } = squadre.lead
    const nuovi = c.bot === null ? altri : { ...altri, [t.id]: c.bot }
    try {
      await scrivi(CHIAVE_LEAD, nuovi)
    } catch (e) {
      return { errore: 'Cannot save the lead: ' + messaggio(e) }
    }
    squadre.lead = nuovi
    leadSalvati = true
    await livelliCambiati(squadre)
    if (ultimaBarra) {
      await notaCambio(ultimaBarra, nuovi, dip.adesso())
      squadre.cambio = cambio?.quando ?? 0
    }
    orca.log(c.bot === null ? 'group lead back to the first bot in Orca\'s order' : 'group lead chosen')
    await rifaiSquadre(q)
    return statoSquadre(q)
  }

  /** L'interruttore «Follow Orca's groups» di «preferences»: si salva nello storage del plugin e vale dal giro che parte subito. */
  async function sceglieGruppi(chiesta: unknown): Promise<{ seguiOrca: boolean } | { errore: string }> {
    const segui = chiesta && typeof chiesta === 'object' ? (chiesta as { segui?: unknown }).segui : undefined
    if (segui === undefined) return { seguiOrca: await segueOrca() }
    if (typeof segui !== 'boolean') return { errore: 'The panel sent an invalid choice: nothing changed.' }
    try {
      await scrivi(CHIAVE_SEGUI, segui)
    } catch (e) {
      return { errore: 'Cannot save the choice: ' + messaggio(e) }
    }
    seguiOrca = segui
    if (!segui) {
      // Spento: gli ultimi gruppi letti non restano nello storage del plugin. I lead scelti sì: non dicono niente dei
      // gruppi, e servono se si riaccende.
      ultimaBarra = null
      barraGuasta = null
      await scrivi(CHIAVE_BARRA, null).catch((e) => orca.log('gruppi: ' + messaggio(e)))
    }
    if (quadro) quadro.seguiOrca = segui
    orca.log(segui ? 'Orca\'s groups are read' : 'Orca\'s groups are no longer read')
    void tutto().catch((e) => orca.log('giro: ' + messaggio(e)))
    return { seguiOrca: segui }
  }

  /** Le regole di adesso, una per bot della gerarchia, con quello che il pannello deve sapere prima di mandarle. */
  async function anteprimaRegole(q: Quadro, g: Gerarchia): Promise<{ anteprima: AnteprimaRegole; invii: { bot: string; nome: string; corpo: string; impronta: string; server: string; fermo: boolean }[] }> {
    const mandate = (await caricaRegole()) ?? {}
    const letti = await caricaServer()
    const tutte = regolePerBot(g, q.team ?? [], q.bot, dip.adesso())
    const invii = tutte.map((r) => {
      const b = q.bot.find((x) => x.id === r.bot)
      const computer = b ? computerDi(b.server, letti) : null
      const motivo = !b || b.soloMotore || !ID_BOT.test(r.bot) ? 'Orca does not list this bot right now: nothing can be sent to it.' : computer === null ? `It is on ${dettoComputer(b.server)}, which Regia is not reading (Paired servers).` : ''
      const gia = mandate[r.bot]?.impronta === r.impronta ? mandate[r.bot].quando : undefined
      return { regola: { bot: r.bot, nome: r.nome, oggetto: r.oggetto, corpo: r.corpo, ...(gia === undefined ? {} : { gia }), ...(motivo ? { motivo } : {}) }, bot: r.bot, nome: r.nome, corpo: r.corpo, impronta: r.impronta, server: computer ?? '', fermo: Boolean(motivo) || gia !== undefined }
    })
    return { anteprima: { impronta: improntaRegole(tutte), regole: invii.map((x) => x.regola) }, invii: invii.map(({ regola: _, ...resto }) => resto) }
  }

  /**
   * «Apply to bots». Senza `conferma`: l'anteprima, e non parte niente. Con `conferma`: deve essere l'impronta
   * dell'anteprima di adesso (se la gerarchia è cambiata intanto non parte niente), e a ogni bot va la sua regola,
   * un messaggio solo, uno dopo l'altro. Una regola già arrivata uguale non riparte; ognuna si segna nello storage
   * appena Orca l'ha presa. Solo da un clic nel pannello, mai da un giro.
   */
  async function applica(chiesta: unknown): Promise<AnteprimaRegole | { esiti: EsitoRegola[] } | { errore: string }> {
    const conferma = chiesta && typeof chiesta === 'object' ? (chiesta as { conferma?: unknown }).conferma : undefined
    if (conferma !== undefined && typeof conferma !== 'string') return { errore: 'The panel sent an invalid confirmation: nothing was sent.' }
    const q = quadro ?? (await aggiorna())
    await caricaSquadre()
    // Quella che vale adesso: coi gruppi di Orca è la gerarchia salvata messa dentro i gruppi.
    const g = squadre?.gerarchia ? q.gerarchia : null
    if (!g) return { errore: 'No hierarchy is defined yet: nothing was sent.' }
    const { anteprima, invii } = await anteprimaRegole(q, g)
    if (conferma === undefined) return anteprima
    if (conferma !== anteprima.impronta) return { errore: 'The hierarchy or the bots changed since the preview: nothing was sent. Look at the new preview.' }
    if (!(await caricaRegole())) return { errore: 'Cannot read which rules were already sent: nothing was sent.' }
    if (applicaInVolo) return applicaInVolo
    applicaInVolo = (async () => {
      const imp = await leggiImpostazioni()
      const eseguibile = eseguibileBuono(dip, imp.orca, memoria)
      const esiti: EsitoRegola[] = []
      for (const x of invii) {
        const prima = anteprima.regole.find((r) => r.bot === x.bot)
        if (prima?.gia !== undefined) esiti.push({ bot: x.bot, nome: x.nome, stato: 'gia', quando: prima.gia })
        else if (x.fermo) esiti.push({ bot: x.bot, nome: x.nome, stato: 'saltato', motivo: prima?.motivo ?? '' })
        else {
          const motivo = await mandaRegola(dip, eseguibile, { bot: x.bot, corpo: x.corpo, server: x.server })
          if (motivo) {
            esiti.push({ bot: x.bot, nome: x.nome, stato: 'errore', motivo })
            continue
          }
          const quando = dip.adesso()
          regole = { ...(regole ?? {}), [x.bot]: { impronta: x.impronta, quando } }
          // Segnata subito: se il worker si ferma a metà, a chi l'ha già avuta non riparte.
          await scrivi(CHIAVE_REGOLE, regole).catch((e) => orca.log('gerarchia: ' + messaggio(e)))
          orca.log(`hierarchy rule sent to ${x.nome}`)
          esiti.push({ bot: x.bot, nome: x.nome, stato: 'inviata', quando })
        }
      }
      if (quadro) await rifaiSquadre(quadro)
      return { esiti }
    })().finally(() => {
      applicaInVolo = null
    })
    return applicaInVolo
  }

  // ---------- chiedere ai bot di scrivere la priorità nel titolo (la fila unica) ----------

  async function caricaRichieste(): Promise<Record<string, { impronta: string; quando: number }> | null> {
    if (richieste) return richieste
    try {
      const salvate = await orca.storage.get(CHIAVE_RICHIESTE)
      const buone: Record<string, { impronta: string; quando: number }> = {}
      for (const [id, r] of Object.entries(salvate && typeof salvate === 'object' && !Array.isArray(salvate) ? (salvate as Record<string, any>) : {})) {
        if (typeof r?.impronta === 'string' && typeof r?.quando === 'number' && Number.isFinite(r.quando)) buone[id] = { impronta: r.impronta, quando: r.quando }
      }
      richieste = buone
    } catch (e) {
      orca.log('fila: ' + messaggio(e))
    }
    return richieste
  }

  /**
   * «Ask the bots to set it». Senza `conferma`: l'anteprima del messaggio e a chi andrebbe, e non parte niente. Con
   * `conferma` (l'impronta dell'anteprima vista): a ogni bot che ha item senza priorità va lo stesso messaggio, uno solo,
   * nella sua chat Home, uno dopo l'altro. Chi l'ha già avuto uguale non lo riceve di nuovo; un bot che Orca non elenca,
   * o di un server che non si sta leggendo o che non risponde, è saltato, e lo si dice. Solo da un clic nel pannello.
   */
  async function chiediPriorita(chiesta: unknown): Promise<AnteprimaRegole | { esiti: EsitoRegola[] } | { errore: string }> {
    const conferma = chiesta && typeof chiesta === 'object' ? (chiesta as { conferma?: unknown }).conferma : undefined
    if (conferma !== undefined && typeof conferma !== 'string') return { errore: 'The panel sent an invalid confirmation: nothing was sent.' }
    const q = quadro ?? (await aggiorna())
    const mandate = await caricaRichieste()
    const letti = await caricaServer()
    const tutte = richiestePriorita(q)
    const invii = tutte.map((r) => {
      const b = q.bot.find((x) => x.id === r.bot)
      const computer = b ? computerDi(b.server, letti) : null
      const perche: PercheSaltato | undefined =
        !b || b.soloMotore || !ID_BOT.test(r.bot) ? { codice: 'assente' } : computer === null ? { codice: 'nonLetto', server: b.server?.nome ?? '' } : b.server?.vecchio ? { codice: 'muto', server: b.server.nome } : undefined
      // La frase in inglese resta nei log e per chi non conosce il codice; il pannello la dice nella sua lingua da `perche`.
      const motivo = !perche ? '' : perche.codice === 'assente' ? 'Orca does not list this bot right now: nothing can be sent to it.' : perche.codice === 'nonLetto' ? `It is on ${dettoComputer(b?.server)}, which Regia is not reading (Paired servers).` : `It is on ${dettoComputer(b?.server)}, which is not answering right now.`
      const gia = mandate?.[r.bot]?.impronta === r.impronta ? mandate[r.bot].quando : undefined
      return { bot: r.bot, nome: r.nome, oggetto: r.oggetto, corpo: r.corpo, impronta: r.impronta, server: computer ?? '', gia, motivo, perche }
    })
    const anteprima: AnteprimaRegole = { impronta: improntaRegole(tutte), regole: invii.map((x) => ({ bot: x.bot, nome: x.nome, oggetto: x.oggetto, corpo: x.corpo, ...(x.gia === undefined ? {} : { gia: x.gia }), ...(x.motivo ? { motivo: x.motivo, ...(x.perche ? { perche: x.perche } : {}) } : {}) })) }
    if (conferma === undefined) return anteprima
    if (!tutte.length) return { errore: 'Every item in the queue has a priority in its title: nothing was sent.' }
    if (conferma !== anteprima.impronta) return { errore: 'The queue or the bots changed since the preview: nothing was sent. Look at the new preview.' }
    if (!mandate) return { errore: 'Cannot read which requests were already sent: nothing was sent.' }
    if (chiediInVolo) return chiediInVolo
    chiediInVolo = (async () => {
      const imp = await leggiImpostazioni()
      const eseguibile = eseguibileBuono(dip, imp.orca, memoria)
      const esiti: EsitoRegola[] = []
      for (const x of invii) {
        if (x.gia !== undefined) esiti.push({ bot: x.bot, nome: x.nome, stato: 'gia', quando: x.gia })
        else if (x.motivo) esiti.push({ bot: x.bot, nome: x.nome, stato: 'saltato', motivo: x.motivo, ...(x.perche ? { perche: x.perche } : {}) })
        else {
          const motivo = await mandaRichiestaPriorita(dip, eseguibile, { bot: x.bot, corpo: x.corpo, server: x.server })
          if (motivo) {
            esiti.push({ bot: x.bot, nome: x.nome, stato: 'errore', motivo })
            continue
          }
          const quando = dip.adesso()
          richieste = { ...(richieste ?? {}), [x.bot]: { impronta: x.impronta, quando } }
          // Segnata subito: se il worker si ferma a metà, a chi l'ha già avuta non riparte.
          await scrivi(CHIAVE_RICHIESTE, richieste).catch((e) => orca.log('fila: ' + messaggio(e)))
          orca.log(`priority request sent to ${x.nome}`)
          esiti.push({ bot: x.bot, nome: x.nome, stato: 'inviata', quando })
        }
      }
      return { esiti }
    })().finally(() => {
      chiediInVolo = null
    })
    return chiediInVolo
  }

  /** Un giro alla volta: chi chiede mentre uno è in corso aspetta quello. */
  function aggiorna(): Promise<Quadro> {
    if (!inCorso) {
      timer?.annulla()
      scadenza = Infinity
      const finePrima = fineGiro
      inCorso = giro().finally(() => {
        inCorso = null
        fineGiro = dip.adesso()
        // Un pannello aperto chiede il quadro a ogni giro, appena il giro prima glielo dice: se nessuno ha chiesto niente
        // da prima che quello finisse, si va a riposo (un giro lento non conta come pannello chiuso, e nemmeno una pausa
        // lunga tra due giri: con una CLI lenta il pannello ha chiesto per l'ultima volta una pausa intera fa).
        riposo = ultimoPannello < Math.min(ultimoGiro, finePrima) - PANNELLO_VIVO_MS
        // Qualcuno ha chiesto un giro mentre questo girava: parte appena si può. Altrimenti il prossimo
        // è quello a tempo sulla CLI.
        if (daFare.cli || daFare.ancora) programma(DOPO_EVENTO_MS)
        else programma(traGiriCli() - (dip.adesso() - ultimoCli), true)
      })
    }
    return inCorso
  }

  /** Prenota il prossimo giro tra `traMs` (mai prima del minimo tra due giri). Una prenotazione più vicina vince. */
  function programma(traMs: number, conCli = false): void {
    if (!viva) return
    const attesa = Math.max(traMs, MINIMO_TRA_GIRI_MS - (dip.adesso() - ultimoGiro), 0)
    const quando = dip.adesso() + attesa
    // Il giro a tempo porta con sé la CLI solo se è lui a scattare: lo dice chi lo prenota.
    if (timer && quando >= scadenza) return
    timer?.annulla()
    scadenza = quando
    timer = dip.dopo(attesa, () => {
      timer = null
      scadenza = Infinity
      if (conCli || dip.adesso() - ultimoCli >= traGiriCli()) daFare.cli = true
      void aggiorna().catch((e) => orca.log('giro: ' + messaggio(e)))
    })
  }

  /** Quanto si aspetta dalla fine di un giro sulla CLI: 4 secondi con un pannello aperto, un minuto a riposo, di più se la CLI è lenta (`pausaCli`). */
  const traGiriCli = (): number => pausaCli(riposo, durataCli)

  /**
   * Un pannello ha chiesto qualcosa: è aperto. Se il worker era a riposo, un giro subito. Un giro normale, non uno
   * intero: coda, stati e posta arrivano in pochi secondi, il resto torna con la rotazione. Quello intero resta a «refresh».
   */
  function visto(): void {
    ultimoPannello = dip.adesso()
    if (!riposo) return
    riposo = false
    chiedi(true)
  }

  /** Qualcosa è cambiato (un evento di Orca, un file): un giro presto, con la CLI se serve. Mai due insieme. */
  function chiedi(conCli: boolean): void {
    // A riposo quello che vuole la CLI aspetta il giro del minuto.
    if (conCli && riposo) return
    if (conCli) daFare.cli = true
    // Il giro in corso potrebbe aver già letto: quando finisce ne parte un altro.
    daFare.ancora = true
    if (!inCorso) programma(DOPO_EVENTO_MS)
  }

  /**
   * Un evento di Orca. Il giro a tempo parte comunque entro la pausa (`traGiriCli`) dalla fine del precedente:
   * un evento non ne aggiunge, o con tanti agenti al lavoro i giri tornerebbero uno dietro l'altro.
   * Mentre un giro gira non si chiede niente, nemmeno prima che abbia cominciato a leggere.
   */
  function daEvento(): void {
    if (inCorso || dip.adesso() - ultimoCli < traGiriCli()) return
    chiedi(true)
  }

  /**
   * «Aggiorna» dal pannello: rilegge tutto adesso, e risponde col quadro nuovo. Dove la CLI è lenta (Windows, tanti bot, un
   * server lontano) un giro intero dura più di quanto il pannello aspetti una risposta: passati `ATTESA_TUTTO_MS` si risponde
   * col quadro che c'è, il giro va avanti, e quando finisce il pannello lo sa dall'evento di ogni giro e rilegge.
   */
  function tutto(): Promise<Quadro> {
    const intero = (async (): Promise<Quadro> => {
      // Due richieste insieme fanno un giro solo; un giro parziale in corso si lascia finire, poi parte quello intero.
      while (inCorso) {
        if (inCorsoTutto) return inCorso
        await inCorso.catch(() => {})
      }
      daFare.cli = daFare.tutto = true
      return aggiorna()
    })()
    if (!quadro) return intero
    return new Promise<Quadro>((ok, no) => {
      const sveglia = dip.dopo(ATTESA_TUTTO_MS, () => (quadro ? ok(quadro) : undefined))
      intero.then(
        (q) => {
          sveglia.annulla()
          ok(q)
        },
        (e) => {
          sveglia.annulla()
          no(e)
        }
      )
    })
  }

  /**
   * Un clic su «open chat» o «answer in <bot>'s chat»: la chat si apre con `bot chats open` (un comando dell'elenco fisso),
   * sul computer dove vive il bot. Il bot dev'essere uno di quelli che `bot list` ha dato, sul computer che il pannello dice;
   * l'id della chat deve avere la forma di un id di chat. Se Orca la porta davanti basta così; altrimenti (un'Orca che non ha
   * il comando, un no, una scadenza, un bot di un server abbinato, dove «davanti» è la finestra del server) si apre anche la
   * casa del bot, come prima di questo comando, e se la chat non si è aperta lo si dice.
   */
  async function apri(b: Bersaglio): Promise<{ aperto: boolean; come?: 'terminale' | 'scheda' | 'chat'; motivo?: string }> {
    const chat = typeof b?.chat === 'string' && ID_CHAT.test(b.chat) ? b.chat : ''
    const server = typeof b?.server === 'string' && NOME_SERVER.test(b.server) ? b.server : ''
    const suo = chat && typeof b?.bot === 'string' && ID_BOT.test(b.bot) ? (memoria.grezza?.bots ?? []).find((x: any) => String(x?.id).toLowerCase() === String(b.bot).toLowerCase() && (serverDi(x)?.via ?? '') === server) : undefined
    if (!suo) return apriScheda(b)
    const esito = await apriChat(dip, eseguibileBuono(dip, (await leggiImpostazioni()).orca, memoria), { bot: String(suo.id), chat, ...(server ? { server } : {}) })
    if (esito.aperta && esito.attiva && !server) return { aperto: true, come: 'chat' }
    const casa = await apriScheda(b)
    const nome = corto(String(suo.name ?? 'the bot'), 40)
    if (esito.aperta) return casa.aperto ? { aperto: true, come: 'chat' } : { aperto: true, come: 'chat', motivo: `The chat has its tab again in ${nome}'s workspace: open that workspace in Orca to see it.` }
    orca.log(`bot chats open: ${esito.motivo}`)
    return casa.aperto ? { ...casa, motivo: `Opened ${nome}'s workspace, not the chat: ${esito.motivo}.` } : casa
  }

  async function apriScheda(b: Bersaglio): Promise<{ aperto: boolean; come?: 'terminale' | 'scheda'; motivo?: string }> {
    const nonTrovato = { aperto: false, motivo: 'Cannot find this tab in Orca.' }
    const terminale = typeof b?.terminale === 'string' && /^[\w:.-]{1,120}$/.test(b.terminale) ? b.terminale : null
    // Il server abbinato su cui sta la cosa da aprire; vuoto: questo computer.
    const server = typeof b?.server === 'string' ? b.server : ''
    if (server && !NOME_SERVER.test(server)) return nonTrovato
    // Un clic si serve anche se quel server non è tra quelli letti: costa un solo `worktree ps`, e solo adesso.
    const percorso = typeof b?.percorso === 'string' && b.percorso.length < 1024 ? (server ? b.percorso : espandi(b.percorso, dip.casa)) : null
    // Un bot di un server di cui qui non si sa la casa: la si cerca, per nome, tra le cartelle del suo server.
    const idBot = server && typeof b?.bot === 'string' && ID_BOT.test(b.bot) ? b.bot : ''
    const nomeBot = idBot ? String((memoria.grezza?.bots ?? []).find((x: any) => String(x?.id) === idBot && serverDi(x)?.via === server)?.name ?? '') : ''
    if (terminale) {
      try {
        if ((await orca.host.call('terminal.focus', { terminalId: terminale })).focused) return { aperto: true, come: 'terminale' }
      } catch {
        // Il terminale non c'è più o Orca non lo riconosce: si ripiega sulla scheda.
      }
    }
    if (percorso || nomeBot) {
      if (!schedeApi.length) {
        try {
          schedeApi = ((await orca.host.call('workspace.list')).workspaces as any[]).map(daApi)
        } catch {
          schedeApi = []
        }
      }
      // Lo stesso percorso può esserci qui e su un server: vale solo una scheda del computer giusto.
      const diUnServer = (s: { host: string | null }): boolean => Boolean(s.host?.startsWith('runtime:'))
      let adatte = schedeApi.filter((s) => !diUnServer(s))
      if (server) {
        const host = cli.parte?.server?.find((s) => s.via === server)?.host || `runtime:${server}`
        adatte = schedeApi.filter((s) => s.host === host)
      } else if (percorso && !schedaPer(adatte, percorso, dip.casa) && quadro?.fonti.ufficioDa === 'api') {
        // Senza la CLI le voci vengono dall'elenco di Orca, che ha anche le schede dei server: quella è l'unica adatta.
        adatte = schedeApi
      }
      // `workspace.list` spesso elenca solo questo computer: l'id che `workspace.open` apre (`folder:<id>` per una cartella,
      // `<repo>::<percorso>` per un worktree git) di una scheda di un server abbinato sta nella riga di `worktree ps` di quel server.
      let grezze: any[] = (memoria.grezza?.schede ?? []).filter((w: any) => (w?._server ?? '') === server)
      // A freddo (dopo un riposo del worker, o un server che non si sta leggendo: nessuna riga sua) si legge solo `worktree ps` di
      // quel server, non un giro intero. Un server che non ha risposto da meno di un minuto non si richiede; uno già letto, anche senza id, aspetta il giro.
      let lette = false
      const leggi = async (): Promise<boolean> => {
        lette = true
        const righe = await leggiSchedeDi(dip, (await leggiImpostazioni()).orca, memoria, server)
        if (righe) grezze = righe
        return Boolean(righe)
      }
      // La casa di un bot di un server, per nome, tra le cartelle di quel server: da lì in poi è un percorso come gli altri.
      let dove = percorso
      if (!dove) {
        if (!grezze.length && !(await leggi())) return { aperto: false, motivo: `The paired server “${server}” is not answering: nothing was opened.` }
        const casa = grezze.find((w: any) => w?.repo === 'Bots' && typeof w.path === 'string' && w.path && (w.bot === nomeBot || w.displayName === nomeBot))
        if (!casa) return nonTrovato
        dove = String(casa.path)
      }
      let righe = schedeApribili(grezze)
      let scheda = schedaPer(adatte, dove, dip.casa) ?? schedaPer(righe, dove, dip.casa)
      if (!scheda && server && !grezze.length && !lette && (await leggi())) {
        righe = schedeApribili(grezze)
        scheda = schedaPer(righe, dove, dip.casa)
      }
      if (scheda) {
        try {
          await orca.host.call('workspace.open', { workspaceId: scheda.id })
          return { aperto: true, come: 'scheda' }
        } catch (e) {
          // Orca rifiuta un worktree git di un server abbinato perché non ne trova l'id: si apre la casa del suo bot, o la
          // cartella genitore se è una di quel server, o quella di questo computer da cui è nato. Ogni altro errore si dice com'è.
          const id = scheda.id
          const riga = server && idIgnoto(e) ? (righe.find((r) => r.id === id) ?? schedaPer(righe, dove, dip.casa)) : undefined
          if (riga && !riga.cartella) {
            let cartella = cartellaDi(riga, righe), diQui = false
            if (!cartella && riga.padreAltrove) {
              // Se questo computer non ha ancora risposto (a freddo, o nel primo giro) si legge solo il suo `worktree ps`.
              if (!memoria.mie) await leggiSchedeDi(dip, (await leggiImpostazioni()).orca, memoria, '')
              const mie = memoria.mie
              if (mie) cartella = cartellaDi(riga, righe, schedeApribili(mie.schede), mie.installazione)
              diQui = Boolean(cartella)
            }
            if (cartella) {
              try {
                await orca.host.call('workspace.open', { workspaceId: cartella.id })
                return { aperto: true, come: 'scheda', motivo: `Opened ${cartella.nome || riga.bot || server}${diQui ? ' on this computer' : ''} in Orca: Orca cannot open a git worktree of a paired server yet.` }
              } catch {
                // Resta il motivo di sotto.
              }
            }
            return { aperto: false, motivo: `Orca cannot open a git worktree of the paired server “${server}” yet.` }
          }
          return { aperto: false, motivo: messaggio(e) }
        }
      }
    }
    return nonTrovato
  }

  orca.panels.handle('regia.quadro', async () => {
    visto()
    return quadro ?? (await aggiorna())
  })
  orca.panels.handle('regia.aggiorna', () => {
    visto()
    return tutto()
  })
  orca.panels.handle('regia.apri', (bersaglio) => apri(bersaglio))
  // Un'opzione premuta nella coda: la scelta va al bot dell'impostazione, se c'è. Solo da un clic nel pannello, mai da un giro.
  orca.panels.handle('regia.scelta', (chiesta) => scegli(chiesta))
  // Il segno P di una riga della fila: la priorità scelta nel pannello. Resta nello storage del plugin: non manda niente.
  orca.panels.handle('regia.priorita', (chiesta) => scegliePriorita(chiesta))
  // «Ask the bots to set it»: l'anteprima non manda niente; la richiesta parte solo con la conferma dell'anteprima vista, da un clic.
  orca.panels.handle('regia.priorita.chiedi', (chiesta) => chiediPriorita(chiesta))
  // La board, «ask the bot»: l'anteprima non manda niente; il messaggio parte solo con la conferma dell'anteprima vista, da un clic.
  orca.panels.handle('regia.sposta', (chiesta) => sposta(chiesta))
  if (!EDIZIONE.chiediAlBot) orca.panels.handle('regia.sposta.acceso', (chiesta) => sceglieSposta(chiesta))
  // Il menu «Send choices to» della Queue: quale bot riceve le scelte. Non manda niente.
  if (!EDIZIONE.scelteAllaCoda) orca.panels.handle('regia.botScelte', (chiesta) => sceglieBot(chiesta))
  // La lingua del pannello, scelta nelle preferenze. Non manda niente.
  orca.panels.handle('regia.lingua', (chiesta) => sceglieLingua(chiesta))
  // Il menu «Paired servers»: quali server abbinati leggere. Non manda niente.
  if (!EDIZIONE.tuttiIServer) orca.panels.handle('regia.server', (chiesta) => sceglieServer(chiesta))
  // La vista Hierarchy: leggere e salvare team e gerarchia non manda niente; «Apply to bots» manda le regole solo
  // con la conferma dell'anteprima vista, da un clic.
  orca.panels.handle('regia.gerarchia.leggi', async () => {
    visto()
    return statoSquadre(quadro ?? (await aggiorna()))
  })
  orca.panels.handle('regia.gerarchia.salva', (chiesta) => salvaGerarchia(chiesta))
  orca.panels.handle('regia.team.salva', (chiesta) => salvaTeam(chiesta))
  orca.panels.handle('regia.gruppo.lead', (chiesta) => sceglieLead(chiesta))
  if (!EDIZIONE.gruppiOrca) orca.panels.handle('regia.gruppi', (chiesta) => sceglieGruppi(chiesta))
  orca.panels.handle('regia.gerarchia.applica', (chiesta) => applica(chiesta))
  // L'avvio guidato, dove c'è.
  if (!EDIZIONE.senzaAvvio) orca.panels.handle('regia.avvio', (chiesta) => cambiaAvvio(chiesta))
  // La sola richiesta che scrive un'impostazione: c'è dove c'è l'avvio guidato e l'impostazione è tra quelle del plugin.
  if (!EDIZIONE.senzaAvvio && CHIAVI.includes(CHIAVE_CODA)) orca.panels.handle('regia.avvio.coordina', (chiesta) => coordina(chiesta))
  // L'immagine caricata di un bot. Il pannello dà solo l'id di un bot del quadro: si cerca tra le
  // foto già lette (dalle case dei bot, e per quelli dei server dall'app di Orca), e da qui non parte nessuna lettura di file.
  orca.panels.handle('regia.foto', async (chiesta) => {
    const id = typeof chiesta?.bot === 'string' ? chiesta.bot : ''
    const bot = id ? quadro?.bot.find((b) => b.id === id) : undefined
    const sua = bot ? fotoDi([...foto, ...fotoServer], bot)?.sua : null
    return sua ? { impronta: sua.impronta, url: sua.url } : null
  })

  // Il registro di una prova della sandbox. Il pannello dà solo l'id di una prova del quadro: il nome del
  // file è quello letto dal suo file di stato, e si cerca soltanto nella cartella dei registri.
  orca.panels.handle('regia.registro', async (chiesta) => {
    const id = typeof chiesta?.prova === 'string' ? chiesta.prova : ''
    const prova = id ? sandbox?.prove.find((p) => p.id === id) : undefined
    if (!prova) return { stato: 'sconosciuta' as const, nome: '', testo: '' }
    const testo = prova.registro ? await leggiRegistro(dip, prova.registro) : null
    return testo === null ? { stato: 'manca' as const, nome: prova.registro, testo: '' } : { stato: 'pronto' as const, nome: prova.registro, testo }
  })

  // Il comando della palette e il clic sulla voce di stato: fanno comparire la barra destra, dove
  // sta il pannello. Un plugin non può aprire direttamente il proprio pannello.
  orca.commands.register(COMANDO, async () => {
    try {
      await orca.host.call('commands.run', { action: 'sidebar.right.toggle' })
      return `${EDIZIONE.plugin ?? NOME} is in the right sidebar.`
    } catch (e) {
      return 'Cannot open the sidebar: ' + messaggio(e)
    }
  })

  for (const evento of ['agent.status.changed', 'workspace.changed', 'workspace.created', 'workspace.removed'] as const) {
    orca.events.on(evento, () => daEvento())
  }
  orca.settings.onDidChange?.(() => chiedi(true))

  ferma = () => {
    viva = false
    timer?.annulla()
    for (const occhio of occhi.values()) occhio.chiudi()
    occhi.clear()
    cambi.clear()
  }
  // Chi arriva si decide subito, dallo storage com'è prima che questo avvio ci scriva qualcosa.
  void caricaAvvio()
  // Il primo giro parte poco dopo l'avvio, non dentro activate.
  programma(PRIMO_GIRO_MS)
}

export default function activate(orca: OrcaWorkerApi): void {
  avvia(orca)
}

export function deactivate(): void {
  ferma?.()
  ferma = null
}
