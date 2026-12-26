// Il worker del plugin. Tiene il quadro aggiornato in tempo reale: giri di lettura che non si
// sovrappongono, fatti partire dal tempo e dai file che cambiano (un evento di Orca non ne aggiunge); a ogni giro
// avvisa il pannello, aggiorna la voce nella barra di stato e avvisa quando qualcosa di nuovo aspetta una risposta.
//
// In lettura, con tre eccezioni volute: portare Orca su una chat, una scheda o un terminale (workspace:write, e
// `bot chats open` della CLI per una chat: la riapre se era chiusa, e non scrive a nessuno),
// mostrare un avviso (notifications:show) e, solo se nel menu «Send choices to» della Queue c'è un bot,
// mandargli con la CLI di Orca la scelta premuta su un'opzione della coda (`regia.scelta`). Non scrive ad
// agenti o terminali e non risponde agli item.
//
// Dalla vista Hierarchy: i team corretti a mano e la gerarchia si salvano nello storage del plugin, e «Apply to bots»,
// solo dopo l'anteprima e la conferma, manda a ogni bot della gerarchia un messaggio con la sua regola
// (`regia.gerarchia.applica`), una volta sola per regola. Non scrive nelle case dei bot.
//
// Dalla vista Chats, solo con la conferma data al primo clic: chiudere il terminale di un agente (`regia.chiudi`). Mai una chat.
//
// I server Orca abbinati si leggono solo se nel menu «Paired servers» del pannello se ne sceglie uno, o tutti. Quello
// che riguarda un bot di un server (la domanda riletta, la scelta mandata, la scheda aperta) va a quel server, o niente.
import type { OrcaWorkerApi } from 'orca/worker'
import { randomUUID } from 'node:crypto'
import { agenteVisto, apriChat, CASE_BOT, CHIUSURA_INCERTA, chiudiTerminaleDi, comandiARotazione, dipendenzeVere, dividiPercorso, eseguibileBuono, espandi, FILE_DI_CASA, ID_BOT, ID_CHAT, leggiCliAGiri, leggiConti, leggiFoto, leggiFotoDeiServer, leggiItem, leggiMotore, leggiRegistro, leggiSandbox, leggiSchedeDi, legamiNoti, mandaRegola, mandaScelta, memoriaCli, memoriaDeposito, RIPROVA_SERVER_MS, SANDBOX, FORSE, type AgenteVisto, type Dipendenze, type EsitoChat, type Presa } from './fonti'
import { abbina, campiAgentiDa, campiDa, CHIAVE_AGENTI, CHIAVE_CAMPI, leggiTrascrizione, MASSIMO_SESSIONI, memoriaTrascrizioni, misuraDa, normaSessioni, sessioneDi, SESSIONI_VALGONO_MS, type CampiAgenti, type Sessione } from './campi'
import { contiDelle, type ContoNoto } from './conti'
import { agenteDaChiudere, chatCheAspettano, chiaveAgente, componiChat, type Dettagli } from './chat'
import { attesaNuove, botScelteDa, chatDiGruppo, chiaveScelta, DI_CHI_CHIEDE, componi, corto, destinoScelte, fotoDi, gerarchiaDa, improntaRegole, legamiDa, legamiTra, linguaSceltaDa, messaggioScelta, regolePerBot, squadreDi, teamDa, testoAvvisoViolazioni, unisciLegami, violazioniNuove, NOME_SERVER, dettoDi, normaCli, normaDomanda, normaMotore, normaSandbox, orchestratoreTra, proveFinite, quesitiDi, richiestaScelta, schedaPer, schedeApribili, cartellaDi, scelteVive, serverDi, serverLetto, serverSceltoDa, testoAvviso, voceBarra, type FotoBot, type Legame, type ParteCli, type Squadre } from './norma'
import { EDIZIONE } from './edizione'
import { impostazioniDa, NOME, type Impostazioni } from './opzioni'
import type { AnteprimaRegole, Bersaglio, BotScelte, Conto, EsitoRegola, ElencoChat, EsitoScelta, Gerarchia, LinguaScelta, Misura, Prova, Quadro, SceltaInviata, ServerDiBot, ServerScelto, Team } from './protocol'

/** Per quanto vale l'elenco degli account, e dopo quanto si richiede se non è arrivato o se manca quello di una chat. */
const CONTI_VALGONO_MS = 5 * 60_000
const CONTI_RIPROVA_MS = 60_000
/** Chi dà l'account di una riga delle chat. */
type FonteConto = ReturnType<typeof contiDelle>['conto']

/** L'id della voce nella barra di stato e quello del comando, come nel manifest. */
const VOCE = EDIZIONE.voce ?? 'status'
const COMANDO = EDIZIONE.comando ?? 'show'
/** Le impostazioni del manifest, per chiave. */
const CHIAVI: readonly string[] = EDIZIONE.chiavi ?? ['queueBot', 'titleFormat', 'laneOrder', 'animations', 'refreshSeconds', 'notifications', 'expectedBots', 'stateFile', 'orcaCli']
const PRIMO_GIRO_MS = 1500
/**
 * La pausa dalla fine di un giro sulla CLI al successivo. In ogni giro ci sono sempre la coda dell'orchestratore, gli stati
 * degli agenti e la posta; il resto (item, lavori e chat degli altri bot, automazioni) va a rotazione, e
 * l'impostazione «refreshSeconds» dice in quanto tempo la rotazione fa il giro completo.
 */
export const GIRO_CLI_MS = 4000
/** Quanto «refresh» aspetta il giro intero prima di rispondere col quadro che c'è: meno dei 30 secondi che un pannello aspetta di suo. */
export const ATTESA_TUTTO_MS = 25_000
/**
 * Senza un pannello aperto il worker va a riposo: il giro sulla CLI parte una volta al minuto, e gli eventi di
 * Orca non ne fanno partire altri. La barra di stato e gli avvisi restano vivi, solo più lenti. Il pannello si
 * sente da quello che chiede: a ogni giro il worker lo avvisa (`regia.cambiato`) e lui rilegge il quadro.
 */
export const GIRO_A_RIPOSO_MS = 60_000
/** Se dall'inizio del giro prima, e ancora da così, nessun pannello ha chiesto niente, non ce n'è uno aperto. */
const PANNELLO_VIVO_MS = 15_000
/** Dopo un evento di Orca o un file che cambia si aspetta un attimo, per prenderne più d'uno insieme. */
const DOPO_EVENTO_MS = 400
/** Per quanto vale la conferma di «close»: il tempo di leggere la domanda e rispondere. */
const CONFERMA_VALE_MS = 60_000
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
 * La lingua del pannello scelta con l'interruttore «EN / 中文», nello storage del plugin: `{ lingua, quando }`. Non è
 * un'impostazione del manifest: una in più sarebbe un accesso nuovo da far approvare a chi aggiorna.
 */
const CHIAVE_LINGUA = 'lingua'
/**
 * Le preferenze di «platform and model» del riquadro «[ prefs ]», nello storage del plugin: le scrive il pannello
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
const CHIAVE_REGOLE = 'gerarchia.inviate'
const CHIAVE_VIOLAZIONI = 'gerarchia.avvisate'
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
  // L'ultima richiesta di un pannello, e se il worker è a riposo perché nessun pannello è aperto.
  let ultimoPannello = -Infinity
  let riposo = false
  // L'ultima volta che un pannello ha chiesto le righe della vista «Chats»: finché la mostra, le chiede a ogni quadro nuovo.
  // `a`: l'ora a cui si guarda.
  let ultimaVistaChat = -Infinity
  const vistaChat = (a = dip.adesso()): boolean => a - ultimaVistaChat < PANNELLO_VIVO_MS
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
  // Le righe di `worktree ps` da cui viene `cli.parte`, nello stesso ordine.
  let schedeGrezze: any[] = []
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
  // I team e la gerarchia: null finché lo storage non si è letto. Le regole mandate: per id del bot, l'impronta
  // della regola e quando; null finché non si sono lette, e allora «Apply to bots» non manda niente.
  let squadre: Required<Squadre> | null = null
  let regole: Record<string, { impronta: string; quando: number }> | null = null
  let violazioniViste: string | null = null
  let applicaInVolo: Promise<{ esiti: EsitoRegola[] } | { errore: string }> | null = null
  // La lingua scelta per il pannello: undefined finché non si è letto lo storage, null se nessuno ha scelto.
  let linguaScelta: LinguaScelta | null | undefined
  // La stessa, nel file condiviso con chi mostra il pannello fuori da Orca, se c'è.
  const linguaCondivisa = dip.lingua?.(dip.casa)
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
    if (linguaCondivisa) voluti.set(linguaCondivisa.cartella, (nome) => (nome === null || nome === linguaCondivisa.nome) && chiedi(false))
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
    const conCli = daFare.cli, tutto = daFare.tutto, chatTutte = vistaChat()
    daFare.cli = daFare.tutto = daFare.ancora = false
    inCorsoTutto = conCli && tutto
    ultimoGiro = adesso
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
        const grezza = await leggiCliAGiri(dip, imp.orca, memoria, { tutto, quanti, prioritario: orchestratore ?? imp.codaBot, tuttiGliItem: !imp.codaBot, server: server?.via, sforzi: await etichetteInVista(tutto), chatTutte })
        itemLetti = new Set(grezza.letti)
        cli = { parte: normaCli(grezza, dip.casa), quando: adesso, errore: null }
        schedeGrezze = (grezza.schede ?? []).map((w) => ({ ...w }))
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
      foto = await leggiFoto(dip, undefined, foto)
    } catch {
      // Le case dei bot non si leggono: restano le foto di prima, o le icone disegnate.
    }
    // Un bot di un server abbinato qui non ha una casa: la sua foto è nell'elenco che l'Orca di questo computer si tiene
    // per la barra laterale. Si legge solo se `bot list` ne dà almeno uno; senza, fuori dalle case dei bot non si apre niente.
    try {
      const remoti = (cli.parte?.bot ?? []).filter((b) => b.server).map((b) => b.id)
      fotoServer = remoti.length ? await leggiFotoDeiServer(dip, remoti, fotoServer, deposito, undefined, undefined, foto) : []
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

    await conMisure(adesso)
    await conTesto()
    const automazioni = cli.parte ? null : ((await EDIZIONE.automazioni?.(orca)) ?? null)

    const nuovo = componi({ ...inPiu, adesso, cli, trascrizioni: campiAgenti.contesto, contiBot, motore, motoreSpento: !percorsoStato, api: { workspaces, automazioni }, botInArrivo: imp.botAttesi, foto: [...foto, ...fotoServer], casa: dip.casa, opzioni: imp, fermo: !imp.animazioni, sandbox, squadre: await caricaSquadre(conCli && !cli.errore && !cli.parte?.parziale) })
    await segnaRegole(nuovo, adesso)
    if (!EDIZIONE.scelteAllaCoda) nuovo.invioScelte = destinoScelte(nuovo.bot, await caricaBotScelte())
    if (server) nuovo.serverScelto = server
    const scelta = await caricaLingua()
    if (scelta) nuovo.linguaScelta = scelta
    nuovo.scelte = await scelteDel(nuovo, conCli && !cli.errore && !cli.parte?.parziale && codaLetta(nuovo, imp), adesso)
    if (cli.parte) nuovo.chatInAttesa = chatCheAspettano(elencoChat(nuovo))
    // Quanto è durato un giro sulla CLI: resta finché un altro giro sulla CLI non dice diverso (un giro senza CLI è istantaneo).
    if (conCli) durataCli = Math.max(0, dip.adesso() - adesso)
    if (durataCli > 0) nuovo.durataGiro = durataCli
    quadro = nuovo
    if (!viva) return nuovo

    // La barra di stato si tocca solo quando cambia; il pannello viene avvisato a ogni giro, così sa
    // sempre quanto sono freschi i dati.
    const voce = voceBarra(nuovo)
    if (JSON.stringify(voce) !== barra) {
      try {
        await orca.host.call('statusBar.update', { id: VOCE, ...voce })
        barra = JSON.stringify(voce)
      } catch (e) {
        orca.log('barra di stato: ' + messaggio(e))
      }
    }
    await avvisa(nuovo, imp.avvisi)
    await avvisaViolazioni(nuovo, imp.avvisi)
    orca.panels.post('regia.cambiato', { quando: nuovo.quando })
    return nuovo
  }

  /** Le righe della vista «Chats», dai dati che ci sono già: non legge niente. */
  const elencoChat = (q: Quadro, anteprime = false, dettagli?: Dettagli, conto?: FonteConto): ElencoChat =>
    componiChat(memoria.grezza, { conto, adesso: dip.adesso(), casa: dip.casa, nomi: new Map(q.bot.map((b) => [b.id, b.nome])), legami: legamiNoti(memoria), anteprime, dettagli })

  // La cronologia di Orca e quello che si è già letto delle trascrizioni (campi.ts): per la vista «Chats» e per il contesto.
  let sessioni: { quando: number; righe: Sessione[]; ok: boolean } | null = null
  let sessioniInArrivo: Promise<Sessione[]> | null = null
  const trascrizioni = memoriaTrascrizioni()
  /** Le sessioni di Orca, al massimo una lettura ogni mezzo minuto. Una che non riesce lascia le righe di prima. */
  async function cronologia(): Promise<Sessione[]> {
    if (sessioni && dip.adesso() - sessioni.quando < SESSIONI_VALGONO_MS) return sessioni.righe
    sessioniInArrivo ??= orca.host
      .call('agent.listSessions', { limit: MASSIMO_SESSIONI })
      .then((r) => ({ righe: normaSessioni(r), ok: true }), (e) => (orca.log('sessioni: ' + messaggio(e)), { righe: sessioni?.righe ?? [], ok: Boolean(sessioni?.ok) }))
      .then((x) => {
        sessioni = { quando: dip.adesso(), ...x }
        const note = new Set(x.righe.map((s) => s.id))
        for (const id of trascrizioni.sessioni.keys()) if (!note.has(id)) trascrizioni.sessioni.delete(id)
        return x.righe
      })
      .finally(() => (sessioniInArrivo = null))
    return sessioniInArrivo
  }
  // Gli account di Claude che Orca conosce, solo in memoria e solo finché la preferenza è accesa. `righe` null: non è arrivato.
  let conti: { quando: number; righe: ContoNoto[] | null } | null = null
  let contiInArrivo: Promise<void> | null = null
  // Si è vista una chat di un account che non è nell'elenco: può essere nuovo, e l'elenco si richiede prima.
  let contoNuovo = false
  /** Rilegge l'elenco degli account quando è ora. Uno che non arriva lascia quello di prima; nel log niente di quello che dice. */
  async function leggiGliAccount(): Promise<void> {
    if (conti && dip.adesso() - conti.quando < (conti.righe && !contoNuovo ? CONTI_VALGONO_MS : CONTI_RIPROVA_MS)) return
    contiInArrivo ??= leggiImpostazioni()
      .then((imp) => leggiConti(dip, imp.orca, memoria))
      .then((righe) => {
        if (!righe) orca.log('account list did not answer')
        conti = { quando: dip.adesso(), righe: righe ?? conti?.righe ?? null }
      })
      .finally(() => (contiInArrivo = null))
    return contiInArrivo
  }
  /** Chi dà l'account di ogni riga delle chat, da quello che si è letto finora. */
  const fonteConti = (aperto: boolean) =>
    contiDelle({ schede: memoria.grezza?.schede ?? [], righe: sessioni ? (sessioni.ok ? sessioni.righe : null) : 'attesa', idDi: idDiScheda, chat: chatDeiBot(), trascrizioni: trascrizioni.sessioni, conti: conti ? (conti.righe ?? 'elenco') : 'attesa', aperto })
  /** Le chat dei bot, per id: il titolo, e se è la Home. */
  function chatDeiBot(): Map<string, { titolo: unknown; home: boolean }> {
    const chat = new Map<string, { titolo: unknown; home: boolean }>()
    for (const d of Object.values(memoria.grezza?.perBot ?? {})) for (const c of d.chat?.chats ?? []) if (c?.id) chat.set(String(c.id), { titolo: c.title, home: c.home === true })
    return chat
  }
  /** Orca chiama una scheda con l'id di `worktree ps` o con quello del suo elenco: vanno bene tutti e due. */
  const idDiScheda = (w: any): string[] => {
    const suo = w?.path ? schedaPer(schedeApi.filter((s) => !s.host?.startsWith('runtime:')), String(w.path), dip.casa)?.id : undefined
    return [String(w?.worktreeId ?? ''), suo ?? ''].filter(Boolean)
  }

  // I dati in più degli agenti, spenti in partenza: la preferenza, com'era all'ultimo giro, e l'account della Home di ogni bot.
  let campiAgenti: CampiAgenti = campiAgentiDa(null)
  let contiBot: Map<string, Conto> | null = null
  /**
   * Mette nelle schede della CLI il contesto (`misura`) e l'account (`conto`) di ogni agente, quelli accesi. Con le preferenze
   * spente non fa niente. Se no legge la cronologia, l'elenco degli account e il fondo delle trascrizioni cambiate, solo se un
   * pannello è aperto: se no vale quello che si sapeva.
   */
  async function conMisure(adesso: number): Promise<void> {
    campiAgenti = campiAgentiDa(await orca.storage.get(CHIAVE_AGENTI).catch(() => null))
    contiBot = null
    if (!campiAgenti.conto) dimenticaConti()
    const parte = cli.parte
    if (!parte) return
    const pulite = parte.schede.some((s) => s.agenti.some((g) => g.misura || g.conto)) ? parte.schede.map((s) => ({ ...s, agenti: s.agenti.map(({ misura: _, home: __, conto: ___, ...g }) => g) })) : parte.schede
    if (!campiAgenti.contesto && !campiAgenti.conto) {
      if (pulite !== parte.schede) cli = { ...cli, parte: { ...parte, schede: pulite } }
      return
    }
    const aperto = adesso - ultimoPannello < PANNELLO_VIVO_MS
    if (aperto) await Promise.all([cronologia(), campiAgenti.conto && leggiGliAccount()])
    const chat = chatDeiBot()
    const esiti = abbina(schedeGrezze, sessioni?.ok ? sessioni.righe : null, idDiScheda, chat)
    const daiConti = campiAgenti.conto ? fonteConti(aperto) : null
    /** Le righe di tutte le chat servono due volte: per sapere quali trascrizioni leggere, poi per l'account della Home. */
    const righeChat = () => componiChat(memoria.grezza, { adesso, casa: dip.casa, legami: legamiNoti(memoria), conto: daiConti!.conto }).bot
    if (daiConti) righeChat()
    if (aperto) {
      const servono = new Set([...[...esiti.values()].flatMap((x) => ('sessione' in x ? [x.sessione] : [])), ...(daiConti?.sessioni ?? [])])
      await Promise.all([...servono].map((id) => leggiTrascrizione(dip, trascrizioni, id, campiAgenti.conto)))
    }
    const misura = (g: any): Misura => {
      const x = esiti.get(g) ?? { manca: 'sessione' as const }
      if ('manca' in x) return { manca: !sessioni && x.manca === 'cronologia' ? 'attesa' : x.manca }
      const t = trascrizioni.sessioni.get(x.sessione)
      return !t ? { manca: aperto ? 'trascrizione' : 'attesa' } : t.percorso ? misuraDa(t.uso) : { manca: 'trascrizione' }
    }
    if (daiConti) {
      contiBot = new Map(righeChat().flatMap((b) => [...b.aperte, ...b.chiuse].flatMap((r) => (r.home && r.conto ? [[b.id, r.conto] as const] : []))))
      contoNuovo = [...trascrizioni.sessioni.values()].some((t) => t.titolare && conti?.righe && !conti.righe.some((c) => c.org === t.titolare!.org))
    }
    const schede = pulite.map((s, i) => ({
      ...s,
      agenti: s.agenti.map((a, j) => {
        const g = schedeGrezze[i]?.agents?.[j]
        return {
          ...a,
          ...(campiAgenti.contesto ? { misura: misura(g), ...(chat.get(String(g?.orcaSessionId ?? ''))?.home ? { home: true as const } : {}) } : {}),
          ...(daiConti ? { conto: daiConti.conto({ chiave: '', g, titoli: [], programma: '', server: Boolean(schedeGrezze[i]?._server) }) } : {})
        }
      })
    }))
    cli = { ...cli, parte: { ...parte, schede } }
  }
  /**
   * Mette nelle schede della CLI l'inizio dell'ultima cosa detta (`detto`) dagli agenti di cui Orca non dice cosa fanno, solo
   * con «show the text of each chat» acceso. Spento, com'è in partenza, lo toglie: quel testo non lascia il worker.
   */
  async function conTesto(): Promise<void> {
    const vedi = campiDa(await orca.storage.get(CHIAVE_CAMPI).catch(() => null)).anteprima
    const parte = cli.parte
    if (!parte || (!vedi && !parte.schede.some((s) => s.agenti.some((g) => g.detto)))) return
    const schede = parte.schede.map((s, i) => ({
      ...s,
      agenti: s.agenti.map(({ detto: _, ...a }, j) => {
        const detto = vedi && !a.cosaFa ? dettoDi(schedeGrezze[i]?.agents?.[j], schedeGrezze[i]?._server ? '' : dip.casa) : ''
        return detto ? { ...a, detto } : a
      })
    }))
    cli = { ...cli, parte: { ...parte, schede } }
  }
  /**
   * Il quadro da mandare al pannello. Può essere di un giro fatto quando il testo delle chat era ancora acceso: la preferenza si
   * rilegge adesso, a quadro pronto, e se è spenta il testo non parte.
   */
  async function daMandare(q: Quadro): Promise<Quadro> {
    if (!q.progetti.some((p) => p.agenti.some((a) => a.detto))) return q
    if (campiDa(await orca.storage.get(CHIAVE_CAMPI).catch(() => null)).anteprima) return q
    return { ...q, progetti: q.progetti.map((p) => ({ ...p, agenti: p.agenti.map(({ detto: _, ...a }) => a) })) }
  }
  /** Con la preferenza spenta non resta in memoria nessun account, né di chi è una trascrizione. */
  function dimenticaConti(): void {
    conti = null
    contoNuovo = false
    for (const t of trascrizioni.sessioni.values()) delete t.titolare
  }
  /** Le righe con i campi accesi in «[ prefs ]». Tutti spenti, com'è in partenza: non si legge niente di più. */
  async function elencoConCampi(q: Quadro): Promise<ElencoChat> {
    // La preferenza si rilegge ogni volta: così una spunta vale subito, anche dove Orca non dice che lo storage è cambiato.
    const vedi = campiDa(await orca.storage.get(CHIAVE_CAMPI).catch(() => null))
    const conAccount = campiAgentiDa(await orca.storage.get(CHIAVE_AGENTI).catch(() => null)).conto
    if (!vedi.modello && !vedi.token && !conAccount) return elencoChat(q, vedi.anteprima)
    const [righe] = await Promise.all([cronologia(), conAccount && leggiGliAccount()]), chieste = new Set<string>()
    const dettagli: Dettagli = ({ scheda, titoli, operaio }) => {
      if (!vedi.modello && !vedi.token) return {}
      const s = sessioneDi(righe, idDiScheda(scheda), titoli)
      if (vedi.modello && s?.agente === 'claude') chieste.add(s.id)
      const modello = (s && trascrizioni.sessioni.get(s.id)?.modello) || operaio
      return { ...(vedi.modello && modello ? { modello } : {}), ...(vedi.token && s?.token ? { token: s.token } : {}) }
    }
    const daiConti = conAccount ? fonteConti(true) : null
    const elenco = elencoChat(q, vedi.anteprima, dettagli, daiConti?.conto)
    if (!vedi.modello && !daiConti) return elenco
    // Il primo passaggio ha detto di quali sessioni servono il modello o l'account: solo quelle trascrizioni si guardano.
    await Promise.all([...new Set([...chieste, ...(daiConti?.sessioni ?? [])])].map((id) => leggiTrascrizione(dip, trascrizioni, id, conAccount)))
    return elencoChat(q, vedi.anteprima, dettagli, daiConti?.conto)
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
      if (prima === null || viste.join('\n') !== prima.join('\n')) await orca.storage.set('avvisate', viste)
      if (nuove.length && attivi) await orca.host.call('notifications.show', testoAvviso(nuove))
      chiaviAttese = chiavi
    } catch (e) {
      orca.log('avviso: ' + messaggio(e))
    }
  }

  /** Chi riceve le scelte. */
  async function botDelleScelte(q: Quadro): Promise<BotScelte | null> {
    if (!EDIZIONE.scelteAllaCoda) return caricaBotScelte()
    const b = q.coda.presente ? q.bot.find((x) => x.nome === q.coda.bot) : undefined
    return { id: String(b?.id ?? '').toLowerCase(), nome: q.coda.bot }
  }

  /**
   * Piattaforma e modello si vedono sulle schede? Sì, finché nel riquadro «[ prefs ]» non si toglie la spunta: solo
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
      if (cambio?.key === CHIAVE_AGENTI || cambio?.key === CHIAVE_CAMPI) chiedi(false)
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
      await orca.storage.set(CHIAVE_BOT, nuovo)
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
        await orca.storage.set(CHIAVE_LINGUA, altra).catch((e) => orca.log('lingua: ' + messaggio(e)))
      } else if (mia && (!altra || mia.quando > altra.quando)) await linguaCondivisa.scrivi(mia)
    } catch (e) {
      orca.log('lingua: ' + messaggio(e))
    }
    return linguaScelta
  }

  /**
   * L'interruttore «EN / 中文» del pannello. Senza `lingua` dice solo quella scelta finora. Con `lingua` la salva (nello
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
      await orca.storage.set(CHIAVE_LINGUA, nuova)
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
      await orca.storage.set(CHIAVE_SERVER, nuovo)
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
      await orca.storage.set(CHIAVE_INVIATE, scelte)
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
    const nonLetti = [...altrove()].filter((id) => !itemLetti.has(id))
    for (const [chiave, s] of Object.entries(tutte)) if (!vive[chiave] && nonLetti.some((id) => chiave.startsWith(id + ':'))) vive[chiave] = s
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
    const aperte = q.coda.voci.filter((v) => v.stato === 'needs_you' && v.domanda?.evento).map((v) => `${v.uid}:${v.domanda?.evento}:`)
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
    const r = richiestaScelta(chiesta)
    if (!r) return { stato: 'errore', motivo: 'The panel sent an invalid choice: nothing was sent.' }
    if (!EDIZIONE.scelteAllaCoda && !(await caricaBotScelte())) return { stato: 'spento' }
    const imp = await leggiImpostazioni()
    const q = quadro ?? (await aggiorna())
    const scelto = await botDelleScelte(q)
    if (!scelto) return { stato: 'spento' }
    const voce = q.coda.voci.find((v) => v.uid === r.item)
    const quesito = voce?.domanda?.evento === r.evento ? voce.domanda.domande[r.q] : undefined
    if (!voce || voce.stato !== 'needs_you' || !quesito?.opzioni[r.o]) return { stato: 'cambiata', motivo: 'This question is no longer open here: nothing was sent.' }
    const chiave = chiaveScelta(voce.uid, r.evento, r.q, quesito.multi ? r.o : undefined)
    const gia = (await caricaInviate())[chiave] ?? (await condivise())[chiave]
    if (gia) return { stato: 'inviata', o: gia.o, quando: gia.quando, gia: true }
    const volo = inVolo.get(chiave)
    if (volo) return volo
    const invio = invia(q, imp, scelto, voce, r.q, r.o, chiave).finally(() => inVolo.delete(chiave))
    inVolo.set(chiave, invio)
    return invio
  }

  /** Il computer di un bot per un comando: '' questo, il nome del suo server se lo si sta leggendo, null se non ci si arriva. */
  const computerDi = (server: ServerDiBot | undefined, letti: ServerScelto | null): string | null =>
    !server ? '' : server.via && serverLetto(letti?.via, server.via) ? server.via : null
  const dettoComputer = (server: ServerDiBot | undefined): string => (server ? `the paired server “${server.nome}”` : 'this computer')

  async function invia(q: Quadro, imp: Impostazioni, scelto: BotScelte, voce: Quadro['coda']['voci'][number], qi: number, oi: number, chiave: string): Promise<EsitoScelta> {
    // Chi riceve: il bot del menu, per id, o con «the bot that asked» quello della voce. Chi ha l'item: il bot della voce.
    const suo = q.bot.find((b) => b.nome === voce.bot && (b.server?.via ?? '') === (voce.server?.via ?? ''))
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
    // una risposta, stesso evento, e la stessa opzione allo stesso posto.
    const proprietario = String(item?.owner?.botId ?? suo?.id ?? '')
    const stessa =
      item &&
      (!suo || proprietario === suo.id) &&
      (item.uid === undefined || String(item.uid) === voce.uid || `${proprietario}:${item.uid}` === voce.uid) &&
      item.status === 'needs_you' &&
      String(item.question?.eventId ?? '') === voce.domanda?.evento &&
      normaDomanda(item.question, dip.casa)?.domande[qi]?.opzioni[oi]?.etichetta === voce.domanda?.domande[qi]?.opzioni[oi]?.etichetta
    const quando = dip.adesso()
    // L'item è del bot che riceve: il messaggio va nella chat dell'item, tranne quando quella chat è di un gruppo
    // di bot, che accetta posta solo dai suoi membri: allora nella chat Home del bot. Di un altro bot: nella sua
    // chat Home, col nome di chi ha l'item. Dove le scelte vanno sempre a chi tiene la coda il comando verso la
    // Home (`sceltaChat`) non c'è: un item in un gruppo resta nella sua chat, e se Orca lo rifiuta lo si dice.
    const suoItem = proprietario === destino.id
    const nellItem = suoItem && (Boolean(EDIZIONE.scelteAllaCoda) || !chatDiGruppo(item?.chat))
    const m = stessa ? messaggioScelta({ numero: voce.numero, titolo: String(item.title ?? voce.titolo), quesiti: quesitiDi(item.question), q: qi, o: oi, quando, diAltro: suoItem ? undefined : voce.bot || undefined }) : null
    if (!m) {
      chiedi(true)
      return { stato: 'cambiata', motivo: 'In Orca this question has changed or is closed: nothing was sent.' }
    }
    // La chiave si prende un attimo prima di mandare: chi l'ha già presa, anche in un altro processo, la manda lui.
    let presa: Presa | undefined
    try {
      presa = await registro?.prendi(chiave, { o: oi, quando })
    } catch (e) {
      return { stato: 'errore', motivo: 'Cannot write the shared choice register: ' + messaggio(e) + '. Nothing was sent.' }
    }
    if (presa && !presa.libera) return presa.gia ? { stato: 'inviata', o: presa.gia.o, quando: presa.gia.quando, gia: true } : { stato: 'errore', motivo: presa.motivo ?? 'Nothing was sent.' }
    const motivo = await mandaScelta(dip, eseguibile, { bot: destino.id, numero: voce.numero, nellItem, server: delBot, ...m })
    const forse = Boolean(motivo?.endsWith(FORSE))
    if (presa?.libera) await (!motivo ? presa.partita() : forse ? presa.forse() : presa.lascia()).catch((e) => orca.log('scelte: ' + messaggio(e)))
    // Col registro condiviso una scelta che forse è partita non si rimanda: lo si dice subito, senza invitare a riprovare.
    if (motivo) return { stato: 'errore', motivo: presa && forse ? motivo.replace(FORSE, FORSE_E_BASTA) : motivo }
    const fatta: SceltaInviata = { o: oi, quando, ...(delItem ? { server: delItem } : {}) }
    await caricaInviate()
    if (inviate) {
      inviate = { ...inviate, [chiave]: fatta }
      await salvaInviate(inviate)
    } else daSalvare = { ...daSalvare, [chiave]: fatta }
    orca.log(`choice sent to ${destino.nome}: item ${voce.numero}, question ${qi + 1}, option ${oi + 1}`)
    if (quadro) quadro.scelte = { ...(quadro.scelte ?? {}), [chiave]: fatta }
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
        squadre = { manuali: teamDa(t) ?? [], legami: legamiDa(l), gerarchia: gerarchiaDa(g) }
      } catch (e) {
        orca.log('gerarchia: ' + messaggio(e))
        return {}
      }
    }
    const bot = cli.parte?.bot
    if (letta && bot?.length) {
      const nuovi = unisciLegami(squadre.legami, legamiTra(bot, cli.parte?.messaggi ?? []), new Set(bot.map((b) => b.id)))
      if (JSON.stringify(nuovi) !== JSON.stringify(squadre.legami)) {
        squadre.legami = nuovi
        await orca.storage.set(CHIAVE_LEGAMI, nuovi).catch((e) => orca.log('gerarchia: ' + messaggio(e)))
      }
    }
    return squadre
  }

  /** Rifà team, gerarchia e violazioni del quadro che c'è, dopo un salvataggio: senza un giro, e il pannello lo sa subito. */
  async function rifaiSquadre(q: Quadro): Promise<void> {
    const nuove = squadreDi(q.bot, q.messaggi, squadre ?? {})
    delete q.team
    delete q.gerarchia
    delete q.violazioni
    Object.assign(q, nuove)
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
      if (prima === null || viste.join('\n') !== prima.join('\n')) await orca.storage.set(CHIAVE_VIOLAZIONI, viste)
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
    const nuova = grezza === null ? null : gerarchiaDa(grezza, dip.adesso())
    if (grezza !== null && !nuova) return { errore: 'The panel sent an invalid hierarchy: nothing changed.' }
    const q = quadro ?? (await aggiorna())
    await caricaSquadre()
    if (!squadre) return { errore: 'Cannot read the plugin storage: nothing changed.' }
    try {
      await orca.storage.set(CHIAVE_GERARCHIA, nuova)
      // Con una gerarchia nuova si riparte: quello che è fuori regola adesso si annota, senza avvisare.
      await orca.storage.set(CHIAVE_VIOLAZIONI, null)
    } catch (e) {
      return { errore: 'Cannot save the hierarchy: ' + messaggio(e) }
    }
    squadre.gerarchia = nuova
    violazioniViste = null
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
    // Solo bot che ci sono: un id inventato non entra nello storage.
    const veri = new Set(q.bot.map((b) => b.id))
    if (nuovi.some((t) => t.bot.some((id) => !veri.has(id)))) return { errore: 'One of those is not one of Orca\'s bots: nothing changed.' }
    try {
      await orca.storage.set(CHIAVE_TEAM, nuovi)
      if (!nuovi.length) await orca.storage.set(CHIAVE_LEGAMI, [])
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
    const g = squadre?.gerarchia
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
          await orca.storage.set(CHIAVE_REGOLE, regole).catch((e) => orca.log('gerarchia: ' + messaggio(e)))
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

  /** Un giro alla volta: chi chiede mentre uno è in corso aspetta quello. */
  function aggiorna(): Promise<Quadro> {
    if (!inCorso) {
      timer?.annulla()
      scadenza = Infinity
      inCorso = giro().finally(() => {
        inCorso = null
        // Un pannello aperto chiede il quadro a ogni giro: se nessuno ha chiesto niente da prima che questo
        // cominciasse, si va a riposo (un giro lento non conta come pannello chiuso).
        riposo = ultimoPannello < ultimoGiro - PANNELLO_VIVO_MS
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

  /** Quanto si aspetta dalla fine di un giro sulla CLI: 4 secondi con un pannello aperto, un minuto a riposo. */
  const traGiriCli = (): number => (riposo ? GIRO_A_RIPOSO_MS : GIRO_CLI_MS)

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
   * Un evento di Orca. Il giro a tempo parte comunque entro GIRO_CLI_MS dalla fine del precedente (un minuto a
   * riposo): un evento non ne aggiunge, o con tanti agenti al lavoro i giri tornerebbero uno dietro l'altro.
   * Mentre un giro gira non si chiede niente, nemmeno prima che abbia cominciato a leggere.
   */
  function daEvento(): void {
    if (inCorso || dip.adesso() - ultimoCli < GIRO_CLI_MS) return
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
   * casa del bot, come prima di questo comando, e se la chat non si è aperta lo si dice. Un server che non ha risposto da
   * meno di un minuto non si richiede, come nei giri.
   */
  async function apri(b: Bersaglio): Promise<{ aperto: boolean; come?: 'terminale' | 'scheda' | 'chat'; motivo?: string }> {
    const chat = typeof b?.chat === 'string' && ID_CHAT.test(b.chat) ? b.chat : ''
    // Senza server, o vuoto: questo computer. Un server detto ma malformato non diventa mai questo computer: non si apre niente.
    const detto: unknown = b?.server ?? ''
    if (detto !== '' && !(typeof detto === 'string' && NOME_SERVER.test(detto))) return { aperto: false, motivo: 'Cannot find this tab in Orca.' }
    const server = detto as string
    const suo = chat && typeof b?.bot === 'string' && ID_BOT.test(b.bot) ? (memoria.grezza?.bots ?? []).find((x: any) => String(x?.id).toLowerCase() === String(b.bot).toLowerCase() && (serverDi(x)?.via ?? '') === server) : undefined
    if (!suo) return apriScheda(b)
    const muto = server && memoria.muti[server] !== undefined && dip.adesso() - memoria.muti[server] < RIPROVA_SERVER_MS
    const esito: EsitoChat = muto ? { aperta: false, motivo: `the paired server “${server}” is not answering` } : await apriChat(dip, eseguibileBuono(dip, (await leggiImpostazioni()).orca, memoria), { bot: String(suo.id), chat, ...(server ? { server } : {}) })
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
          // Orca rifiuta un worktree git di un server abbinato con `selector_not_found`: si apre la casa del suo bot, o la
          // cartella genitore se è una di quel server. Ogni altro errore si dice com'è.
          const id = scheda.id
          const riga = server && (e as { code?: unknown })?.code === 'selector_not_found' ? (righe.find((r) => r.id === id) ?? schedaPer(righe, dove, dip.casa)) : undefined
          if (riga && !riga.cartella) {
            const cartella = cartellaDi(riga, righe)
            if (cartella) {
              try {
                await orca.host.call('workspace.open', { workspaceId: cartella.id })
                return { aperto: true, come: 'scheda', motivo: `Opened ${cartella.nome || riga.bot || server} in Orca: Orca cannot open a git worktree of a paired server yet.` }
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
    return daMandare(quadro ?? (await aggiorna()))
  })
  orca.panels.handle('regia.aggiorna', async () => {
    visto()
    return daMandare(await tutto())
  })
  // La vista «Chats»: si risponde coi dati che ci sono; quando si apre, un giro subito porta anche le chat chiuse.
  orca.panels.handle('regia.chat', async () => {
    visto()
    // Come `riposo`, si misura dall'inizio dell'ultimo giro: il pannello richiede solo quando un giro finisce, e uno lento
    // non vuol dire che la vista era chiusa.
    const aperta = vistaChat(ultimoGiro)
    ultimaVistaChat = dip.adesso()
    if (!aperta) chiedi(true)
    return elencoConCampi(quadro ?? (await aggiorna()))
  })
  // «close» su una riga: solo la riga di un agente con la sua sessione, in un terminale, tra quelle a schermo. Il primo clic
  // riceve una conferma, che vale un minuto e una volta sola per quell'agente com'è adesso; il secondo la rimanda, e solo
  // allora parte qualcosa. Una per agente: chiederla di nuovo annulla quella di prima.
  const inChiusura = new Set<string>()
  const conferme = new Map<string, { gettone: string; quando: number; visto: AgenteVisto }>()
  const scaduta = (quando: number) => Math.abs(dip.adesso() - quando) > CONFERMA_VALE_MS
  orca.panels.handle('regia.chiudi', async (chiesta) => {
    visto()
    const chiave = typeof chiesta?.chiave === 'string' ? chiesta.chiave : ''
    // Due clic, o due pannelli: una chiusura sola.
    if (inChiusura.has(chiave)) return { chiuso: false, motivo: 'Already closing it.' }
    if (chiesta?.conferma === undefined) {
      const riga = quadro && chiave ? elencoChat(quadro).progetti.flatMap((p) => p.aperte).find((r) => r.chiave === chiave) : undefined
      const suo = riga?.chiudibile && riga.genere === 'agente' ? agenteDaChiudere((memoria.grezza?.schede ?? []).filter((w: any) => !w?._server), chiave) : null
      if (!suo) return { chiuso: false, motivo: 'Only an agent with its own session, in a terminal of this computer, can be closed from here.' }
      for (const [k, c] of conferme) if (scaduta(c.quando)) conferme.delete(k)
      const gettone = randomUUID(), com = agenteVisto(suo)
      conferme.set(chiave, { gettone, quando: dip.adesso(), visto: com })
      return { chiuso: false, conferma: gettone, lavora: com.stato === 'working' }
    }
    const data = conferme.get(chiave)
    if (!data || data.gettone !== chiesta.conferma || scaduta(data.quando)) return { chiuso: false, motivo: 'That confirmation is not valid any more. Nothing was closed: click close again.' }
    conferme.delete(chiave)
    inChiusura.add(chiave)
    try {
      const motivo = await chiudiTerminaleDi(dip, (await leggiImpostazioni()).orca, memoria, chiave, data.visto)
      if (motivo === CHIUSURA_INCERTA) {
        // Può essersi chiuso lo stesso: il giro che parte adesso dice com'è andata.
        chiedi(true)
        return { chiuso: false, incerto: true as const, motivo }
      }
      if (motivo) return { chiuso: false, motivo }
      // La riga se ne va subito; il giro che parte adesso rilegge com'è davvero.
      for (const w of memoria.grezza?.schede ?? []) if (!w?._server && Array.isArray(w?.agents)) w.agents = w.agents.filter((g: any) => chiaveAgente(g) !== chiave)
      chiedi(true)
      return { chiuso: true }
    } finally {
      inChiusura.delete(chiave)
    }
  })
  orca.panels.handle('regia.apri', (bersaglio) => apri(bersaglio))
  // Un'opzione premuta nella coda: la scelta va al bot dell'impostazione, se c'è. Solo da un clic nel pannello, mai da un giro.
  orca.panels.handle('regia.scelta', (chiesta) => scegli(chiesta))
  // Il menu «Send choices to» della Queue: quale bot riceve le scelte. Non manda niente.
  if (!EDIZIONE.scelteAllaCoda) orca.panels.handle('regia.botScelte', (chiesta) => sceglieBot(chiesta))
  // L'interruttore «EN / 中文»: la lingua del pannello. Non manda niente.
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
  orca.panels.handle('regia.gerarchia.applica', (chiesta) => applica(chiesta))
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
