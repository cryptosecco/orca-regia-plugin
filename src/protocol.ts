// Il contratto tra il worker (src/worker.ts) e il pannello (panel/regia.js), dichiarato una volta.

export type AgenteScheda = {
  tipo: string
  stato: string
  titolo: string
  /** Il nome della conversazione, cioè della scheda del terminale. */
  scheda: string
  cosaFa: string
  /** L'inizio dell'ultima cosa che ha detto, quando `cosaFa` è vuoto. Assente finché «show the text of each chat» è spento. */
  detto?: string
  da: number | null
  worker: boolean
  terminale: string | null
  /** Il modello, com'è in `orchestration worker-list` (`claude-opus-5-5`). Assente: non si sa. */
  modello?: string
  /** Lo sforzo con cui Orca l'ha avviato, da `orchestration worker-show` (`xhigh`). Assente: non si sa. */
  sforzo?: string
  /** Il contesto in uso, dalla trascrizione. Assente finché «show context use» è spento. */
  misura?: Misura
  /** È la Home Chat del suo bot, come dice `bot chats`. Solo insieme a `misura`. */
  home?: true
  /** L'ultimo account di Claude registrato. Assente finché «show last recorded account» è spento. */
  conto?: Conto
}

/**
 * Perché di una chat non si sa l'account (`T.conto.why`): i primi come `SenzaMisura`; la trascrizione non dice di chi è; Orca
 * non ha un account di quell'organizzazione; ne ha più d'uno, o ci lavora più d'una persona; l'elenco degli account non arriva.
 */
export type SenzaConto = 'programma' | 'server' | 'cronologia' | 'sessione' | 'ambigua' | 'trascrizione' | 'titolare' | 'sconosciuto' | 'condivisa' | 'elenco' | 'attesa' | 'home'
/**
 * L'ultimo account di Claude registrato per una chat. Di certo c'è solo l'organizzazione: `sigla` è il suo nome corto (vuota se
 * non ne ha uno da mostrare, o se due si chiamano uguale), `org` quello intero, per il fumetto. `nome` ed `email` sono
 * dell'unico account che Orca ha lì: chi ha usato la chat non è detto che sia quella persona. O il motivo per cui manca.
 */
export type Conto = { sigla: string; nome: string; email: string; org: string } | { manca: SenzaConto }

/**
 * Perché di un agente non c'è il contesto (il pannello lo dice a parole, `T.contesto.why`): è un altro programma; sta su un
 * server; la cronologia di Orca non risponde, o non ha la sua sessione; ce n'è più d'una; la trascrizione non si trova;
 * dopo una compattazione non ha ancora risposto; non ha ancora risposto; l'ultima risposta è troppo indietro; non si è ancora
 * letto; di un bot, non si vede una sua Home.
 */
export type SenzaMisura = 'programma' | 'server' | 'cronologia' | 'sessione' | 'ambigua' | 'trascrizione' | 'compattata' | 'nessuna' | 'lontana' | 'attesa' | 'home'
/** I token nel contesto dell'ultima risposta e la finestra del suo modello (null: non si sa, e non si dà una percentuale). O il motivo per cui mancano. */
export type Misura = { contesto: number; finestra: number | null } | { manca: SenzaMisura }

export type Scheda = {
  progetto: string
  nome: string
  percorso: string
  /** Il server abbinato su cui sta la scheda, per come lo si chiede (`--environment`). Senza: questo computer. */
  server?: string
  tipo: 'worktree' | 'cartella'
  ramo: string
  stato: string
  bot: string | null
  terminali: number
  ultimaAttivita: number | null
  pr: { numero: number | null; titolo: string; stato: string; controlli: string } | null
  agenti: AgenteScheda[]
}

/** Una domanda di un item con le sue risposte rapide, come le scrive il bot (`--ask`, `--option`, `--recommended`, `--multi`). */
export type Quesito = {
  chiede: string
  /** Le risposte rapide, nell'ordine del bot: l'etichetta e la nota che la accompagna (vuota se non c'è). */
  opzioni: { etichetta: string; dettaglio: string }[]
  /** L'indice dell'opzione consigliata. Null: nessuna. */
  consigliata: number | null
  /** Se ne può scegliere più d'una. */
  multi: boolean
}

/** Una scelta mandata con un clic al bot scelto nel menu «Send choices to»: quale opzione, e quando; `server`: l'item è di quel server abbinato. */
export type SceltaInviata = { o: number; quando: number; server?: string }

/**
 * Il server abbinato su cui vive un bot. `via`: come lo si chiede (`--environment`); null: Orca lo nomina in un modo che
 * non entra in un comando. `vecchio`: il server è acceso nel menu ma non risponde, e quello che si vede è l'ultimo letto.
 */
export type ServerDiBot = { nome: string; via: string | null; vecchio?: boolean }
/**
 * Un server abbinato che Orca nomina, per il pannello: `letto`: acceso nel menu «Paired servers»; `ok`: ha risposto all'ultimo giro.
 * `zittoDa`: non risponde da allora, senza una risposta in mezzo (solo con `ok` falso): il pannello lo segnala se dura più di un minuto.
 */
export type ServerNelQuadro = { via: string; nome: string; letto: boolean; ok: boolean; zittoDa?: number }
/**
 * La lingua del pannello scelta con l'interruttore «EN / 中文», e quando: la più recente vale per ogni pannello aperto
 * (in Orca e fuori). Senza: nessuno ha scelto, e ogni pannello parte dalla lingua del sistema.
 */
export type LinguaScelta = { lingua: 'en' | 'zh-CN'; quando: number }

/** La scelta del menu «Paired servers», com'è nello storage del plugin: `*` (tutti) o un server. Senza: spento. */
export type ServerScelto = { via: string; nome: string }

/** Cosa chiede il pannello al worker quando si preme un'opzione: solo la voce, l'evento della domanda e due numeri. */
export type RichiestaScelta = { item: string; evento: string; q: number; o: number }

/**
 * Com'è andata: `inviata` (anche quando era già partita prima: allora `gia`), `cambiata` (la domanda non è
 * più quella, o l'item non aspetta più una risposta: niente è partito), `spento` (nel menu «Send choices
 * to» non c'è un bot: niente parte, il pannello copia e apre la chat), `errore` (niente è partito, o
 * non si sa: `motivo` lo dice).
 */
/** Il bot scelto nel menu «Send choices to», com'è salvato nello storage del plugin: il suo id, e il nome per dirlo se sparisce. */
export type BotScelte = { id: string; nome: string }

export type EsitoScelta =
  | { stato: 'inviata'; o: number; quando: number; gia?: boolean }
  | { stato: 'cambiata'; motivo: string }
  | { stato: 'spento' }
  | { stato: 'errore'; motivo: string }

export type OffertaBot = {
  /** Il nome del bot proposto, solo da `--name` o dal grassetto vicino a «propos…»; vuoto altrimenti. */
  nome: string
}

export type Domanda = {
  /** L'evento della domanda: una domanda nuova è un evento nuovo. */
  evento: string
  contesto: string
  /** La prima domanda, in una riga (per avvisi e schede). Vuota: c'è solo il contesto. */
  chiede: string
  /** Tutte le domande, ognuna con le sue opzioni: al massimo 5, con al massimo 8 opzioni ciascuna, come in Orca. */
  domande: Quesito[]
}

export type Bot = {
  id: string
  /** Il nome com'è in Orca, emoji compresa («👑 Atlas»). Può cambiare: chi è il bot lo dicono l'id e la casa. */
  nome: string
  /** La cartella della sua casa sotto ~/.orca/bots (`atlas`, `echo`). Null: non si sa. Icona e foto vanno con lei. */
  casa: string | null
  /**
   * La foto profilo è quella scelta in Orca (`avatar` nel bot.json), una sola di queste tre; tutte null:
   * l'icona ricavata dal nome. `foto`: l'id di una mascotte (`N1`).
   */
  foto: string | null
  /** Un'emoji scelta come avatar. */
  emoji: string | null
  /**
   * L'immagine caricata in Orca (`upload:…`: l'`avatar.png` nella casa del bot). Qui c'è solo
   * l'impronta (cambia quando cambia l'id in bot.json o il file); l'immagine si chiede con `regia.foto`.
   * `intera`: è una figura su fondo trasparente, va mostrata tutta e non ritagliata.
   */
  fotoSua: { impronta: string; intera: boolean } | null
  /** In Orca ha un'immagine caricata che da qui non si può leggere (sta su un altro computer, o il file manca): porta le iniziali. */
  fotoManca?: true
  inPausa: boolean
  /** L'ultimo account di Claude registrato per la sua Home Chat. Solo con «show last recorded account» acceso. */
  conto?: Conto
  /** Il tipo di agente del bot, in parole («Claude Code»). Vuoto: non si sa. */
  agente: string
  specialita: string
  /** La sessione del bot nella sua casa, se Orca la elenca: dice se sta lavorando adesso. */
  sessione: { stato: string; da: number | null; percorso: string; terminale: string | null } | null
  /**
   * La Home Chat del bot come la dà `bot chats`: il suo id; se è ancora vuota (né una richiesta né una risposta); la sua
   * ultima attività (ms; null se la CLI non la dà); e quando la si è letta (manca: non si sa). Manca del tutto se la CLI
   * non dice quale chat è la Home.
   */
  chatHome?: { id: string; vuota: boolean; ultima: number | null; letta?: number }
  /** Il percorso della casa del bot, anche quando non ha ancora una sessione aperta. */
  casaPercorso?: string
  /** I titoli delle chat di gruppo in cui sta (`bot chats`, id «bot-group-member-…»): due bot nello stesso gruppo sono un team. Assente: nessuna. */
  gruppi?: string[]
  chat: { ultimaAttivita: number | null; ultimoDetto: string; ultimaRichiesta: string }[]
  item: {
    uid: string
    numero: number
    titolo: string
    stato: string
    domanda: Domanda | null
    /** Un item che parla di una carta «Create bot», che Orca mostra solo nella chat del bot. */
    creaBot?: OffertaBot
    /** Il titolo della chat dell'item, solo per una voce con `creaBot`: un indizio nell'avviso. */
    chatTitolo?: string
    /** L'id della chat da cui viene l'item. Assente: Orca non la dice, e vale la Home. */
    chat?: string
    /** `agente`, `modello` e `sforzo`: del worker della consegna, da `orchestration worker-list` e `worker-show`. Assenti: non si sa. */
    consegne: { titolo: string; stato: string; inizio: number | null; fine: number | null; esito: string; agente?: string; modello?: string; sforzo?: string }[]
    ultimaAttivita: number | null
    /** Quando è nato l'item. L'ultima attività non dice l'età: un item ritoccato per riordinarlo sembrerebbe nuovo. */
    nato?: number | null
  }[]
  worker: Scheda[]
  /**
   * Gli agenti che questo bot ha avviato e che ci sono ancora: prima chi aspetta, poi chi è in errore,
   * chi lavora, chi ha finito. Vuoto: nessuno (o non si sa: senza CLI restano solo i sub-agenti).
   */
  figli?: Figlio[]
  /** Quanti sub-agenti delle sue sessioni hanno già finito. Null: non si sa. */
  subConclusi?: number | null
  automazioni: Quadro['automazioni']
  /** Riconosciuto solo dal Motore, perché la CLI non risponde: niente item né worker. */
  soloMotore?: boolean
  /** Vive su un server abbinato: quello che lo riguarda si legge e si manda lì, o non si manda. Senza: questo computer. */
  server?: ServerDiBot
}

/**
 * Un agente avviato da un bot: un worker di orchestrazione, un agente in un terminale di un suo spazio di
 * lavoro, o un sub-agente di Claude Code di una sua sessione.
 */
export type Figlio = {
  /** Stabile finché è lo stesso agente: il pannello ci riconosce chi nasce e chi sparisce. */
  chiave: string
  nome: string
  tipo: 'worker' | 'agente' | 'sub'
  /** lavoro, aspetta (una risposta), finito, errore (la consegna è fallita o è stata abbandonata), fermo. */
  stato: 'lavoro' | 'aspetta' | 'finito' | 'errore' | 'fermo'
  /** Il tipo di agente in parole («Claude Code»). Vuoto: non si sa. */
  agente: string
  /** Il modello, da `orchestration worker-list`. Assente: non si sa. */
  modello?: string
  /** Lo sforzo, da `orchestration worker-show`. Assente: non si sa. */
  sforzo?: string
  /** Un sub-agente visto nell'ultimo file di stato, che ora è fermo: c'era allora, adesso non si sa. */
  vecchio?: boolean
  da: number | null
  apri: Bersaglio | null
}

/** Un sub-agente al lavoro, come lo descrive il file di stato. */
export type SubAgente = { cosa: string; modello?: string; da?: number }

export type Agente = {
  nome: string
  bot: boolean
  stato: string
  dettaglio: string
  /** L'inizio dell'ultima cosa che ha detto: si mostra dove `dettaglio` è vuoto. Assente finché «show the text of each chat» è spento. */
  detto?: string
  daSecondi: number | null
  da?: number | null
  /** Il tipo di agente in parole («Claude Code», «Grok», «Codex»). Vuoto: non si sa. */
  agente: string
  /** Il nome della scheda del terminale in Orca, quando la CLI lo dà. */
  scheda: string
  /** Sessione in background, fuori da un terminale interattivo. */
  inSfondo: boolean
  /** Vuoto: manca. */
  modello: string
  /** Lo sforzo (effort) come lo dichiara l'agente: low, medium, high, xhigh, max. Vuoto: manca. */
  sforzo: string
  /** Token nel contesto e ampiezza della finestra. Null: manca. */
  contesto: number | null
  finestra: number | null
  contestoPct: number | null
  /** Quei numeri vengono dalla trascrizione, non dal file di stato: `vecchio` non parla di loro. */
  ctxDa?: 'trascrizione'
  /** Con «show context use» acceso: perché mancano. */
  ctxManca?: SenzaMisura
  /** Solo con «show context use» acceso, e solo sulle sessioni: è la Home del suo bot. L'avatar dell'Office non lo porta. */
  home?: true
  /** Solo con «show last recorded account» acceso. Di un bot è quello della sua Home Chat. */
  conto?: Conto
  /** Quando scade la cache del prompt (ms). Nel passato: è fredda. Null: manca. */
  cacheScade: number | null
  ruolo: string
  inOrca: boolean
  terminale: string | null
  cartella: string
  domanda: string
  tocca: string[]
  subAttivi: number
  /**
   * I sub-agenti al lavoro, una riga per uno, da quello che il file di stato dice di ognuno: `cosa` (il tipo, la
   * descrizione, o tutti e due; vuoto se il file dà solo il modello), `modello` e `da` (da quando gira, ms) solo se il file
   * li dà. Al massimo `MASSIMO_SUB`: il totale resta `subAttivi`. Assente: nessuno, o il file dà solo quanti sono.
   */
  sub?: SubAgente[]
  /** Sub-agenti che hanno finito. Null: manca. */
  subConclusi: number | null
  /**
   * Il file di stato è fermo: modello, sforzo, contesto, cache e sub-agenti sono gli ultimi che portava, a
   * quest'ora (ms). Restano a schermo, segnati come non aggiornati. Assente: i dati sono freschi.
   */
  vecchio?: number
  /** Anche lo stato è l'ultimo del file di stato: nessun'altra fonte vede questo agente (non ha un terminale di Orca). */
  statoVecchio?: boolean
  /** La chat è stata letta da quel server abbinato. Senza: questo computer. */
  server?: string
  /** Di una sessione di un bot, come la chiama il file di stato: è così che si riconosce la Home. L'avatar dell'Office non la porta. */
  chat?: string
  /**
   * Solo sull'avatar di un bot: le sue altre sessioni che hanno il dato del contesto. `contesto`, `finestra` e
   * `contestoPct` dell'avatar sono invece quelli della sua Home, o mancano se non si sa quale sia.
   */
  altreChat?: AltraChat[]
  /** Solo sull'avatar di un bot che, dal nome che le dà il file di stato, mostra una chat che non è la Home: con o senza un terminale. */
  nonHome?: true
}

/** Una sessione di un bot che non è la sua Home (o che non si sa se lo sia), per leggerne la finestra a parte. */
export type AltraChat = Pick<Agente, 'stato' | 'daSecondi' | 'da' | 'contesto' | 'finestra' | 'contestoPct' | 'terminale' | 'cartella' | 'vecchio' | 'server' | 'ctxDa' | 'ctxManca'> & {
  /** Il nome della sessione nel file di stato. Vuoto: non ne ha. */
  titolo: string
}

export type Progetto = { nome: string; schede: string[]; agenti: Agente[] }

export type Messaggio = {
  id: string
  tipo: string
  da: { nome: string; ruolo: string }
  a: { nome: string; ruolo: string }
  oggetto: string
  primaRiga: string
  quando: number | null
}

/**
 * Dove porta un clic: una cartella di lavoro e, se c'è, il terminale dell'agente. `server`: sta su quel server abbinato.
 * `bot`: l'id di un bot di quel server di cui qui non si sa la casa; la cerca il worker, tra le cartelle del server.
 * `chat`: l'id di una chat del bot `bot` (la sua Home, o quella di un item). Con tutti e due il clic apre quella chat e non
 * solo la casa del bot; senza, o se Orca non ci riesce, vale il resto.
 */
export type Bersaglio = { percorso: string | null; terminale: string | null; server?: string; bot?: string; chat?: string }

export type Attesa = {
  /** Stabile finché la stessa cosa aspetta: serve a non ripetere l'avviso. */
  chiave: string
  origine: 'item' | 'agente'
  chi: string
  dove: string
  titolo: string
  domanda: Domanda | null
  da: number | null
  apri: Bersaglio | null
}

/** Un task nella coda dell'orchestratore: un suo item, e solo suo. */
export type VoceCoda = {
  uid: string
  numero: number
  titolo: string
  stato: string
  domanda: Domanda | null
  /** Da quando è in questo stato (ultima attività dell'item). */
  da: number | null
  /** Chi ci lavora, quando si capisce: il worker con una consegna in corso o il progetto del titolo. */
  chi: string
  /**
   * Il worker della consegna in corso: il tipo di agente in parole e il modello, da `orchestration worker-list`, e lo
   * sforzo da `worker-show`. Assente: nessuna consegna in corso. Con `agente` e `modello` vuoti: c'è, ma non si sa su cosa gira.
   */
  lavora?: { agente: string; modello: string; sforzo?: string }
  /**
   * Dal titolo, quando è scritto così: `<pallino> <Progetto> · <cosa> · ⏰ <gg/mm hh:mm>`.
   * 0 🔴 oggi o scaduto, 1 🟠 entro 3 giorni, 2 🟡 questa settimana, 3 ⚪ quando capita. Una scadenza di oggi
   * o già passata porta a 0 anche se il pallino è rimasto indietro.
   */
  priorita: 0 | 1 | 2 | 3
  /** Falso: un titolo vecchio, senza pallino. Vale P3 e si vede in grigio. */
  conPallino: boolean
  /** Il progetto, cioè la corsia. Vuoto: dal titolo non si ricava. */
  progetto: string
  /** Il titolo senza pallino, progetto e scadenza. */
  testo: string
  /** La scadenza (ms); senza ora, la fine di quel giorno. Null: non c'è. */
  scadenza: number | null
  conOra: boolean
  /** Quando è nato l'item: da qui l'età. */
  nato: number | null
  /** È di oggi: P0, oppure scade oggi o è già scaduto. */
  oggi: boolean
  /** Il bot che ha questo item: è nella sua chat che si risponde. */
  bot: string
  /** Un item che parla di una carta «Create bot», che Orca mostra solo nella chat del bot. */
  creaBot?: OffertaBot
  /** Il titolo della chat dell'item, solo per una voce con `creaBot`: un indizio nell'avviso. */
  chatTitolo?: string
  /** L'id della chat da cui viene l'item: è lì che porta «answer in …'s chat». Assente: la Home del bot. */
  chat?: string
  /** Il server abbinato di quel bot, e quindi dell'item. Senza: questo computer. */
  server?: ServerDiBot
}

export type Coda = {
  /** Il bot che tiene la coda, scelto nelle impostazioni. Vuoto: la coda è di tutti i bot. */
  bot: string
  /** Nessun bot scelto: in coda ci sono gli item aperti di tutti i bot, e le corsie sono i bot. */
  diTutti: boolean
  /** Falso se quel bot non c'è, o se la CLI non risponde e dei suoi item non si sa niente. */
  presente: boolean
  /** Già in ordine: per priorità; a parità prima chi aspetta una risposta, poi in corso, poi previsti; poi per scadenza. */
  voci: VoceCoda[]
  /** Quanti aspettano una decisione, in tutto. */
  aspettano: number
  /** «Decidi adesso»: gli uid di al massimo cinque item che aspettano una risposta, per priorità e poi per scadenza. */
  decidi: string[]
  /** Quanti item aperti sono di oggi (P0, in scadenza oggi o scaduti). */
  oggi: number
  inCorso: number
  /** Le corsie che hanno almeno un item, nell'ordine voluto. Vuoto: gli item senza progetto, in fondo. */
  progetti: string[]
}

export type Fonti = {
  /**
   * `parziale`: la CLI risponde, ma `bot list` no: i bot sono quelli dell'ultima lista intera, arrivata a `da`, e i server collegati possono essere cambiati.
   * `server`: i server abbinati che Orca nomina, quali si leggono e se rispondono. Senza server abbinati non c'è.
   */
  cli: { ok: boolean; quando: number | null; errore: string | null; parziale?: { secondi: number; da: number }; server?: ServerNelQuadro[] }
  /**
   * `spento`: il file di stato facoltativo non è stato chiesto. Non è un guasto, e non si legge niente.
   * `ok`: il file è stato aggiornato da meno di un minuto. `ultimi`: è fermo, e nel quadro ci sono i suoi
   * ultimi dati, segnati come non aggiornati.
   */
  motore: { ok: boolean; aggiornato: number | null; errore: string | null; spento: boolean; ultimi?: boolean }
  ufficioDa: 'motore' | 'cli' | 'api' | 'niente'
  /** «show context use» è acceso: chi non ha il contesto dal file di stato lo prende dalla sua trascrizione. */
  trascrizioni?: true
  incrociDisponibili: boolean
}

/**
 * Una prova nella sandbox degli audit (~/orca/sandbox): un agente sta eseguendo codice di terzi. Viene dal
 * file di stato che `sandbox.sh` tiene in `attive/<id>.json` mentre la prova gira (formato: LEGGIMI.md della
 * sandbox). Sola lettura. Un campo che nel file manca o è null qui è vuoto o null: non viene inventato.
 */
export type Prova = {
  /** `<AAAAMMGG-hhmmss>-<nome>-<pid>`, uguale al nome del file. */
  id: string
  nome: string
  /** `finita`: il file non c'è più. La prova resta qualche minuto nel quadro, per poterne aprire il registro. */
  stato: 'avvio' | 'in_corso' | 'chiusura' | 'finita'
  /** Il programma dell'agente che l'ha lanciata (`claude`, `codex`…). Vuoto: non si sa. */
  agente: string
  /** Il bot che l'ha lanciata (`--chi`, o la sua casa). Vuoto: non si sa. */
  bot: string
  /** Gli identificativi di Orca: legano la prova alla scheda dell'agente. */
  terminale: string | null
  worktree: string | null
  workspace: string | null
  scheda: string | null
  cartella: string
  comando: string
  inizio: number | null
  /** Falso: rete chiusa. Vero: aperta solo verso `dominio`. */
  rete: boolean
  dominio: string
  tempoMax: number | null
  cpuMax: number | null
  memMaxMb: number | null
  /** Tentativi bloccati finora (rete, file, servizi). */
  bloccati: number
  memoriaMb: number | null
  processi: number | null
  /** Secondi dall'inizio. Null all'avvio: il file non lo porta ancora. */
  secondi: number | null
  /** Solo il nome del file di registro: il worker lo cerca nella cartella dei registri, e solo lì. */
  registro: string
  /** Quando il worker l'ha vista finire (ms). */
  finita?: number
}

/**
 * Un team di bot: quelli che lavorano insieme. `origine`: `auto` l'ha proposto la Regia da quello che legge (chat di
 * gruppo, messaggi, progetti, server); `manuale` l'ha corretto chi usa il pannello (nome o membri), e la proposta non
 * lo tocca più. `bot`: gli id dei suoi bot, ognuno in un team solo.
 */
export type Team = { id: string; nome: string; bot: string[]; origine: 'auto' | 'manuale' }

/** Un livello della gerarchia: il suo nome («Lead») e gli id dei bot che ci stanno. Il primo livello è chi usa il pannello, e non ha bot. */
export type Livello = { nome: string; membri: string[] }

/**
 * Chi può scrivere a chi. La regola di base non si spegne: ogni bot riporta al livello subito sopra, nel suo team
 * (e il primo livello di bot riporta a chi usa il pannello).
 */
export type RegoleGerarchia = {
  /** Un bot può scrivere anche più su del livello a cui riporta (per esempio un worker a chi usa il pannello). Falso: passa da chi gli sta sopra. */
  salti: boolean
  /** Due bot dello stesso livello e dello stesso team si possono scrivere. */
  traPari: boolean
  /** Tra team diversi: `tutti` si scrivono liberamente, `lead` solo i bot del primo livello di bot, `nessuno` mai. */
  traTeam: 'tutti' | 'lead' | 'nessuno'
}

/**
 * La gerarchia definita nel costruttore del pannello: i livelli dall'alto (il primo è chi usa il pannello) e le
 * regole. `salvata`: quando (ms). Vale per ogni team: un bot riporta ai bot del livello sopra che sono nel suo team.
 */
export type Gerarchia = { livelli: Livello[]; regole: RegoleGerarchia; salvata: number }

/**
 * Qualcosa fuori dalle regole della gerarchia. `salto`: un bot chiede direttamente a chi usa il pannello (un suo
 * item aspetta una risposta) invece di passare da chi gli sta sopra. `messaggio`: un messaggio tra due bot che non
 * si potevano scrivere. `da` e `a`: i nomi (`a` vuoto: chi usa il pannello); `daId` e `aId`: gli id dei bot.
 */
export type Violazione = {
  /** Stabile finché è la stessa cosa: serve a non ripetere l'avviso. */
  chiave: string
  tipo: 'salto' | 'messaggio'
  da: string
  daId: string
  a: string
  aId: string
  /** A chi doveva scrivere invece (i nomi di chi gli sta sopra). Vuoto: nessuno in particolare. */
  via: string[]
  /** Una riga: il titolo dell'item o l'oggetto del messaggio. */
  cosa: string
  quando: number | null
}

/** La regola di un bot come gliela manda «Apply to bots»: l'anteprima, e se quella stessa regola gli è già arrivata. */
export type RegolaPerBot = {
  bot: string
  nome: string
  oggetto: string
  corpo: string
  /** Quando questa stessa regola gli è già stata mandata (ms). Assente: mai. */
  gia?: number
  /** Perché a questo bot non si può mandare. Assente: si può. */
  motivo?: string
}
/** Com'è andato l'invio della regola a un bot. `gia`: quella stessa regola gli era già arrivata, e non è ripartita. */
export type EsitoRegola = { bot: string; nome: string; stato: 'inviata' | 'gia' | 'saltato' | 'errore'; quando?: number; motivo?: string }
/** Quello che il pannello sa delle regole da mandare: una per bot, e l'impronta dell'insieme (la conferma deve portarla uguale). */
export type AnteprimaRegole = { impronta: string; regole: RegolaPerBot[] }

/** Lo stato di una chat nella vista «Chats», con le parole del resto del quadro. */
export type StatoChat = 'aspetta te' | 'al lavoro' | 'errore' | 'finito' | 'fermo'
/** Perché una chat ha quello stato: la regola che è valsa. Il pannello la dice a parole (`T.chat.perche`). */
export type PercheChat = 'risposta' | 'worker' | 'item' | 'risponde' | 'workerAlLavoro' | 'turnoFallito' | 'workerFallito' | 'nonLetto' | 'daPoco' | 'ferma' | 'senzaRiquadro' | 'chiusa'
/** Una riga della vista «Chats»: una chat di un bot, o un agente fuori dalle case dei bot. */
export type RigaChat = {
  chiave: string
  genere: 'chat' | 'agente'
  /** Vuoto: la Home, o una chat appena nata che non ha ancora un titolo. */
  titolo: string
  home: boolean
  stato: StatoChat
  perche: PercheChat
  /** Quanti (worker o item), quando il perché li conta; altrimenti 0. */
  n: number
  quando: number | null
  /** Il programma, a parole («Claude Code»). */
  agente: string
  /** I worker che questa chat ha avviato. */
  worker: { lavorano: number; aspettano: number; falliti: number }
  /** I suoi item che aspettano una risposta. */
  item: number
  /** Il bot della chat; vuoto per un agente. */
  bot: string
  /** Per un agente avviato da un bot: il nome di quel bot. */
  via: string
  progetto: string
  scheda: string
  server?: string
  /** I campi in più, solo se accesi in «[ prefs ]» e solo se si sanno: l'id del modello, e i token usati in tutto. */
  modello?: string
  token?: number
  /** Anche questo solo se acceso: l'inizio dell'ultima risposta o, in una chat di un bot che non ne ha, dell'ultima richiesta. */
  anteprima?: string
  /** L'ultimo account di Claude registrato, o perché non si sa. Solo con «show last recorded account» acceso. */
  conto?: Conto
  /** Un agente con la sua sessione, in un terminale di questo computer: lo si può chiudere (`regia.chiudi`). Mai una chat. */
  chiudibile?: true
  apri: Bersaglio
}
export type BotConChat = { id: string; nome: string; inPausa: boolean; stato: StatoChat; quando: number | null; aperte: RigaChat[]; chiuse: RigaChat[] }
export type ProgettoConChat = { nome: string; stato: StatoChat; quando: number | null; aperte: RigaChat[] }
/** Quello che mostra la vista «Chats». */
export type ElencoChat = { quando: number; bot: BotConChat[]; progetti: ProgettoConChat[] }

export type Quadro = {
  /** Quando è cominciato il giro che ha fatto questo quadro. */
  quando: number
  /** Quante chat aspettano chi usa il pannello, con le regole della vista «Chats»: il numero sulla sua scheda. */
  chatInAttesa?: number
  /**
   * Quanto è durato quel giro (ms), quando ha letto la CLI e non è stato istantaneo. Dove la CLI è lenta un giro dura decine
   * di secondi: il pannello aspetta di conseguenza prima di dire «Not updating». Assente: non si sa, o niente.
   */
  durataGiro?: number
  /** Le animazioni sono spente nelle impostazioni: il pannello si comporta come con «riduci movimento». */
  fermo: boolean
  /**
   * La sandbox degli audit: le prove in corso e quelle appena finite. Manca del tutto dove la sandbox non
   * c'è (un'altra macchina, la versione per lo store): lì il pannello non mostra niente che la riguardi.
   */
  sandbox?: { prove: Prova[] }
  /**
   * Le scelte già mandate dalla coda al bot scelto nel menu «Send choices to» e che valgono ancora (la voce
   * aspetta ancora una risposta, con la stessa domanda), per `chiaveScelta`: il pannello le mostra come
   * inviate e non le rimanda.
   */
  scelte?: Record<string, SceltaInviata>
  /**
   * Dove va una scelta premuta nella coda: il bot scelto nel menu «Send choices to» della Queue (salvato
   * nello storage del plugin). `bot` e `id`: c'è, e il clic gli manda la scelta. `manca`: il bot scelto non
   * è più tra i bot di Orca (il suo nome com'era). `suo`: al bot che ha l'item, ogni volta il suo. Null
   * (nessun bot scelto, il default): il clic non manda niente, copia la risposta e apre la chat.
   */
  invioScelte?: { bot: string; id: string } | { manca: string } | { suo: true } | null
  /** La scelta del menu «Paired servers». Senza: spento, e si legge solo questo computer. */
  serverScelto?: ServerScelto
  /** La lingua scelta per il pannello, se qualcuno l'ha scelta: il pannello la segue quando è più recente della sua. */
  linguaScelta?: LinguaScelta
  /**
   * I team dei bot: la proposta della Regia con sopra le correzioni fatte a mano (salvate nello storage del plugin).
   * Ogni bot è in un team solo. Manca solo in un quadro senza bot.
   */
  team?: Team[]
  /** La gerarchia definita nel costruttore. Manca: non ne è stata definita una. */
  gerarchia?: Gerarchia
  /** Quello che adesso è fuori dalle regole della gerarchia. Manca senza una gerarchia. */
  violazioni?: Violazione[]
  /** A quali bot la regola di adesso è già stata mandata con «Apply to bots», e quando (ms), per id del bot. */
  regoleInviate?: Record<string, number>
  fonti: Fonti
  conteggi: { agenti: number; lavoro: number; aspettano: number; errori: number; incroci: number }
  /** Tutto quello che aspetta una risposta, anche fuori dalla coda: serve agli avvisi. */
  attese: Attesa[]
  /** La coda: è lei che conta nella scheda «Coda» e nella barra di stato. */
  coda: Coda
  bot: Bot[]
  botInArrivo: string[]
  automazioni: {
    id: string
    nome: string
    botId: string | null
    regola: string | null
    attiva: boolean
    prossima: number | null
    ultima: number | null
    controlloPrima: boolean
  }[]
  messaggi: Messaggio[]
  schede: Scheda[]
  progetti: Progetto[]
  incroci: { tipo: string; percorso: string; agenti: string[] }[]
  zone: { percorso: string; agenti: { agente: string; progetto: string; stato: string }[] }[]
}

declare module 'orca' {
  interface PluginRequests {
    /** L'ultimo quadro; il primo giro parte se non ce n'è ancora uno. */
    'regia.quadro': { output: Quadro }
    /** Rilegge adesso tutte le fonti (senza sovrapporsi a un giro in corso). */
    'regia.aggiorna': { output: Quadro }
    /** Porta Orca su una chat di un bot, su una scheda o su un terminale. Non scrive a nessuno; una chat chiusa si riapre. */
    'regia.apri': { input: Bersaglio; output: { aperto: boolean; come?: 'chat' | 'terminale' | 'scheda'; motivo?: string } }
    /**
     * Le righe della vista «Chats». Finché il pannello le chiede (a ogni quadro nuovo, con la vista aperta) i giri leggono
     * anche le chat chiuse e chi ha avviato ogni worker. Non scrive niente.
     */
    'regia.chat': { output: ElencoChat }
    /**
     * Chiude il terminale di un agente della vista «Chats», per la `chiave` della sua riga, in due passi. Senza `conferma`
     * non chiude niente: dà la conferma da rimandare, che vale un minuto, una volta sola, per quell'agente com'è adesso
     * (`lavora`: sta lavorando). Con quella, il worker ritrova agente e terminale da Orca e chiude solo se l'agente non è
     * cambiato; una chat non si chiude mai. `incerto`: il comando è partito e Orca non ha risposto, quindi il terminale può
     * essersi chiuso o no.
     */
    'regia.chiudi': { input: { chiave: string; conferma?: string }; output: { chiuso: boolean; conferma?: string; lavora?: boolean; incerto?: true; motivo?: string } }
    /** L'immagine caricata di un bot (per id), tra quelle già lette dalle case dei bot. Null: non ne ha. */
    'regia.foto': { input: { bot: string }; output: { impronta: string; url: string } | null }
    /**
     * Il registro di una prova della sandbox, per id di una prova del quadro: il nome del file non arriva mai
     * dal pannello. `manca`: non è ancora stato scritto (la prova gira) o non c'è; `sconosciuta`: quell'id non è nel quadro.
     */
    'regia.registro': { input: { prova: string }; output: { stato: 'pronto' | 'manca' | 'sconosciuta'; nome: string; testo: string } }
    /**
     * La lingua del pannello. Senza `lingua`: quella scelta finora (null: nessuno ha scelto). Con `lingua`: la salva
     * nello storage del plugin, e dove c'è nel file condiviso con la regia fuori da Orca. Non manda niente a nessun bot.
     */
    'regia.lingua': { input: { lingua?: 'en' | 'zh-CN' }; output: { linguaScelta: LinguaScelta | null } | { errore: string } }
    /** I team e la gerarchia di adesso, come nel quadro. Non scrive niente. */
    'regia.gerarchia.leggi': { output: { team: Team[]; gerarchia: Gerarchia | null; violazioni: Violazione[] } }
    /** Salva la gerarchia del costruttore nello storage del plugin (`null`: la toglie). Non manda niente a nessun bot. */
    'regia.gerarchia.salva': { input: { gerarchia: { livelli: Livello[]; regole: RegoleGerarchia } | null }; output: { gerarchia: Gerarchia | null; team: Team[]; violazioni: Violazione[] } | { errore: string } }
    /** Salva i team corretti a mano (nome, membri) nello storage del plugin; un elenco vuoto torna alla proposta. Non manda niente. */
    'regia.team.salva': { input: { team: { id: string; nome: string; bot: string[] }[] }; output: { team: Team[]; violazioni: Violazione[] } | { errore: string } }
    /**
     * «Apply to bots». Senza `conferma`: l'anteprima delle regole, una per bot, e niente parte. Con `conferma` (l'impronta
     * dell'anteprima vista): manda a ogni bot la sua regola, una volta sola. Solo da un clic nel pannello.
     */
    'regia.gerarchia.applica': { input: { conferma?: string }; output: AnteprimaRegole | { esiti: EsitoRegola[] } | { errore: string } }
  }
  interface PluginPanelEvents {
    /** Il quadro è cambiato: il pannello lo richiede con regia.quadro. */
    'regia.cambiato': { quando: number }
  }
}
