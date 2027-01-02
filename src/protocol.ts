// Il contratto tra il worker (src/worker.ts) e il pannello (panel/regia.js), dichiarato una volta.

export type AgenteScheda = {
  tipo: string
  stato: string
  titolo: string
  /** Il nome della conversazione, cioè della scheda del terminale. */
  scheda: string
  cosaFa: string
  da: number | null
  worker: boolean
  terminale: string | null
  /** Il modello, com'è in `orchestration worker-list` (`claude-opus-5-5`). Assente: non si sa. */
  modello?: string
  /** Lo sforzo con cui Orca l'ha avviato, da `orchestration worker-show` (`xhigh`). Assente: non si sa. */
  sforzo?: string
}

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
  /** La PR della scheda. `gitlab`: è una merge request di GitLab, di cui Orca dà solo il numero (si scrive «MR !22»). */
  pr: { numero: number | null; titolo: string; stato: string; controlli: string; gitlab?: true } | null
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

/**
 * Le tre mosse che la board può chiedere al bot che ha l'item, e nessun'altra: `parti` (Planned → In progress),
 * `riprendi` (Waiting → In progress), `rimetti` (In progress → Planned). Mai verso o da «Needs you», mai verso «Done»
 * o «Waiting».
 */
export type Mossa = 'parti' | 'riprendi' | 'rimetti'
/** L'anteprima di `regia.sposta`: il messaggio intero che partirebbe, a chi, e l'impronta che la conferma deve riportare. */
export type AnteprimaSposta = {
  impronta: string
  uid: string
  mossa: Mossa
  bot: string
  nome: string
  numero: number
  titolo: string
  oggetto: string
  corpo: string
  /** L'item è di un bot di un server abbinato: il messaggio va a questo bot di qui, che coordina, e gli chiede di girare la richiesta. */
  tramite?: { bot: string; nome: string; server: string }
}
/**
 * Com'è andata la conferma di `regia.sposta`: `inviata` (anche quando una richiesta uguale era già aperta: allora
 * `gia`, e non è partito niente), `cambiata` (l'item non è più com'era nell'anteprima: non è partito niente), `spento`
 * (la funzione è spenta) o `errore`.
 */
export type EsitoSposta = { stato: 'inviata'; mossa: Mossa; quando: number; gia?: true } | { stato: 'cambiata' | 'errore' | 'spento'; motivo: string }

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
 * La lingua del pannello scelta nelle preferenze, e quando: la più recente vale per ogni pannello aperto
 * (in Orca e fuori). Senza: nessuno ha scelto, e ogni pannello parte dalla lingua del sistema.
 */
export type LinguaScelta = { lingua: 'en' | 'zh-CN' | 'ru'; quando: number }

/** La scelta del menu «Paired servers», com'è nello storage del plugin: `*` (tutti) o un server. Senza: spento. */
export type ServerScelto = { via: string; nome: string }

/** Cosa chiede il pannello al worker quando si preme un'opzione: solo la voce, l'evento della domanda e due numeri. */
export type RichiestaScelta = { item: string; evento: string; q: number; o: number; /** L'impronta della domanda com'era disegnata sul tasto premuto (`Domanda.impronta`): senza, non parte niente. */ impronta: string; /** Dalla 0.12.4: la pagina che manda disegna, accanto ai tasti, il titolo com'è nel messaggio. È solo un segno, non un testo: senza, non parte niente. */ titolo: true }

/**
 * Com'è andata: `inviata` (anche quando era già partita prima: allora `gia`), `cambiata` (la domanda non è
 * più quella, o l'item non aspetta più una risposta: niente è partito), `spento` (nel menu «Send choices
 * to» non c'è un bot: niente parte, il pannello copia e apre la chat), `errore` (niente è partito, o
 * non si sa: `motivo` lo dice, e `forse` vuol dire che può essere arrivata lo stesso).
 */
/** Il bot scelto nel menu «Send choices to», com'è salvato nello storage del plugin: il suo id, e il nome per dirlo se sparisce. */
export type BotScelte = { id: string; nome: string }

export type EsitoScelta =
  | { stato: 'inviata'; o: number; quando: number; gia?: boolean }
  | { stato: 'cambiata'; motivo: string }
  | { stato: 'spento' }
  | { stato: 'errore'; motivo: string; forse?: true }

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
  /**
   * L'impronta delle domande com'è in Orca: testi interi, consigliata, scelta multipla, ordine, anche di quello che
   * il pannello non mostra. Il tasto di un'opzione la porta con sé, e il worker manda la scelta solo se la domanda
   * riletta da Orca ha ancora questa impronta.
   */
  impronta: string
  /**
   * Vero se `domande` è la domanda com'è in Orca, carattere per carattere (tolti gli spazi in testa e in coda): niente
   * ripulito, niente rimasto fuori. Solo due domande intere si possono dire uguali (la riga unita della fila).
   */
  intera: boolean
  /**
   * Vero se Orca dà più di quello che il pannello mostra: una domanda o un'opzione oltre i limiti o senza testo, un
   * testo oltre il tetto. I tasti di quella domanda restano spenti, e si risponde nella chat.
   */
  mancano: boolean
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
  /** Il tipo di agente del bot, in parole («Claude Code»). Vuoto: non si sa. */
  agente: string
  specialita: string
  /** La sessione del bot nella sua casa, se Orca la elenca: di più chat quella che vale anche per l'Office (`scegliSessione`). */
  sessione: { stato: string; da: number | null; percorso: string; terminale: string | null } | null
  /**
   * `sessione` non sta lavorando, ma nella casa del bot qualcun altro sì: un'altra sua chat (la più recente) o, con
   * `worker`, un worker. Manca: nessun altro lavora, o il quadro è di una versione prima della 0.13.1.
   */
  sessioneLavoro?: { da: number | null; worker?: true }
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
    /** L'id della chat dell'item, quando Orca lo dà: è quella che «answer in <bot>'s chat» apre. */
    chat?: string
    /** `agente`, `modello` e `sforzo`: del worker della consegna, da `orchestration worker-list` e `worker-show`. Assenti: non si sa. */
    consegne: { titolo: string; stato: string; inizio: number | null; fine: number | null; esito: string; agente?: string; modello?: string; sforzo?: string }[]
    ultimaAttivita: number | null
    /** Quando è nato l'item. L'ultima attività non dice l'età: un item ritoccato per riordinarlo sembrerebbe nuovo. */
    nato?: number | null
    /** Quanti worker di orchestrazione collegati all'item sono fermi su una domanda. Assente: nessuno. */
    fermi?: number
    /** Le PR collegate, come le scrive Orca (`owner/repo#12`). Assente: nessuna. */
    pr?: string[]
    /** Fino a quando l'item è rinviato in Orca (`snoozedUntil`, ms). Nel futuro: non si mostra tra le cose da decidere. Assente: non lo è. */
    rinviataA?: number
    /** Cosa aspetta l'item, come lo scrive il bot (`wait.text`), in una riga. Assente: non lo dice. */
    attende?: string
    /** Le stesse PR di `pr`, con lo stato che Orca ne sa. Assente: nessuna. */
    prStato?: PrDiVoce[]
  }[]
  /**
   * Gli item chiusi (fatti o annullati), dal più recente, come li dà la lettura a parte: al massimo venti. Assente:
   * quella lettura non è ancora arrivata, o la CLI non la conosce.
   */
  chiusi?: { uid: string; numero: number; titolo: string; stato: string; chiusaIl: number | null; nota?: string; pr?: PrDiVoce[] }[]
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
}

/** Una sessione di un bot che non è la sua Home (o che non si sa se lo sia), per leggerne la finestra a parte. */
export type AltraChat = Pick<Agente, 'stato' | 'daSecondi' | 'da' | 'contesto' | 'finestra' | 'contestoPct' | 'terminale' | 'cartella' | 'vecchio' | 'server'> & {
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

/**
 * Una PR collegata a un item: `ref` com'è scritta da Orca (`owner/repo#12`); `stato` (`open`, `draft`, `merged`, `closed`) e
 * `controlli` (`success`, `failure`, `pending`, `neutral`) solo quando Orca li sa.
 */
export type PrDiVoce = { ref: string; stato?: string; controlli?: string }

/**
 * Un item chiuso, per la colonna «Done» della board. `uid` porta sempre il bot davanti. `progetto` e `testo`: dal titolo,
 * come per una voce aperta (vuoto: il titolo non dice il progetto). `chiusaIl`: quando è stato chiuso (ms).
 */
export type VoceChiusa = { uid: string; numero: number; titolo: string; progetto: string; testo: string; stato: string; chiusaIl: number; nota?: string; bot: string; botId: string; pr?: PrDiVoce[]; server?: ServerDiBot }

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
  /** L'id della chat dell'item, quando Orca lo dà: è quella che «answer in <bot>'s chat» apre. Senza: la Home del bot. */
  chat?: string
  /** Il server abbinato di quel bot, e quindi dell'item. Senza: questo computer. */
  server?: ServerDiBot
  /** Cosa aspetta l'item, come lo scrive il bot, in una riga. Assente: non lo dice. */
  attende?: string
  /**
   * Ogni domanda della voce ha una scelta mandata con un clic, e l'item non è ancora cambiato: `quando` è l'ora
   * dell'ultimo invio. Per chi usa il pannello è fatta: non conta tra le cose da decidere e sta tra le «sent, waiting
   * for the bot». `fermo`: da allora sono passati dieci minuti e il bot non ha toccato l'item: torna tra quelle che
   * aspettano, col motivo, e coi tasti spenti. Regia non scrive sull'item: «mandata», non «risposta».
   */
  inviata?: { quando: number; fermo?: true }
  /**
   * Dalla board è stato chiesto al bot di spostare l'item (`regia.sposta`), e l'item è ancora nella colonna in cui era:
   * quale mossa, e quando è partito il messaggio. Regia non riscrive l'item: la carta resta dov'è finché il bot non
   * cambia lo stato, e allora il campo sparisce. `fermo`: sono passati dieci minuti e il bot non l'ha spostato: la
   * carta lo dice e si può chiedere di nuovo.
   * `tramite`: la richiesta è passata dal bot che coordina (il suo nome), perché l'item è di un bot di un server abbinato.
   */
  chiesta?: { mossa: Mossa; quando: number; fermo?: true; tramite?: string }
  /** Le PR collegate, con lo stato che Orca ne sa. Assente: nessuna. */
  pr?: PrDiVoce[]
  /** Quanti worker collegati all'item stanno lavorando adesso. Assente: nessuno. */
  lavorano?: number
  /** Il progetto letto dal titolo, anche quando la corsia (`progetto`) è il bot. Assente: il titolo non lo dice. */
  progettoTitolo?: string
  /** Solo per una voce di `rinviateVoci`: fino a quando è rinviata in Orca (ms). */
  rinviataA?: number
}

/** La priorità che si mostra (null: nessuna, né scelta né scritta nel titolo), la fascia d'urgenza e i motivi, solo calcolati. */
export type Precedenza = import('./precedenza').Precedenza

/**
 * Una riga della fila unica. `tipo` `item`: `uid` è quello di una voce di `voci` o di `altre`, e il resto si legge da
 * lì. `agente`: `uid` è la chiave di un'attesa (`attese`) di un agente fermo in un terminale, senza item.
 * `bot`: il nome da mostrare; `botId`: il bot (di un agente: quello di cui è una sessione; null se non è di un bot).
 * `doppioni`: gli uid delle altre voci che chiedono la stessa cosa (stessa PR, stesso titolo o stessa domanda).
 * `diItem`: solo per un agente che è il worker di una consegna collegata a un item che non aspetta una risposta (in corso,
 * in attesa, previsto) o che è rinviato in Orca: il numero dell'item e, se l'item è nella fila, il suo `uid`.
 * `gemelle`: gli uid delle voci dello stesso bot con la stessa domanda, che nel pannello stanno in questa riga e non ne
 * hanno una loro (la regola è `stessaDomanda` in norma.ts). `aspetta`: è una riga che aspetta una risposta non ancora
 * mandata, cioè una di quelle che si contano; una voce che sta nella riga di un'altra non lo porta mai.
 */
export type VoceFila = { uid: string; tipo: 'item' | 'agente'; bot: string; botId: string | null; precedenza: Precedenza; doppioni: string[]; gemelle?: string[]; aspetta?: true; diItem?: { numero: number; uid?: string; rinviato?: true } }

/**
 * Come si contano le cose che aspettano: come la fila unica (anche per la board, che ne disegna le stesse righe in
 * colonne) o come le corsie. Il pannello ricorda tre modi di guardare la Queue; per contare sono due.
 */
export type ModoCoda = 'fila' | 'corsie'

export type Coda = {
  /** Il bot che tiene la coda, scelto nelle impostazioni. Vuoto: la coda è di tutti i bot. */
  bot: string
  /** Nessun bot scelto: in coda ci sono gli item aperti di tutti i bot, e le corsie sono i bot. */
  diTutti: boolean
  /** Falso se quel bot non c'è, o se la CLI non risponde e dei suoi item non si sa niente. */
  presente: boolean
  /** Già in ordine: per priorità; a parità prima chi aspetta una risposta, poi in corso, poi previsti; poi per scadenza. */
  voci: VoceCoda[]
  /** Gli item aperti dei bot che non tengono la coda: non stanno nelle corsie, stanno nella fila. Vuoto quando la coda è di tutti. */
  altre: VoceCoda[]
  /**
   * La fila unica, sempre di tutti i bot: prima chi aspetta una risposta (item e agenti fermi) in ordine d'urgenza, poi
   * gli altri item aperti per stato (in corso, in attesa, previsti) e ultima attività.
   */
  fila: VoceFila[]
  /** Quanti item aperti sono rinviati in Orca (`snoozedUntil` nel futuro): non sono in `voci`, `altre` o `fila`. */
  rinviate: number
  /** Gli stessi item rinviati, come voci, con `rinviataA`: quello che torna per primo in cima. Non stanno in `voci`, `altre` o `fila`. */
  rinviateVoci: VoceCoda[]
  /** Gli item chiusi negli ultimi sette giorni, di tutti i bot, dal più recente: al massimo venti. Vuoto: nessuno, o non ancora letti. */
  chiuse: VoceChiusa[]
  /** I titoli si leggono nel formato col pallino (l'impostazione «Read priority, project and due date from item titles»). Falso: nessun titolo dà una priorità, e non la si chiede ai bot. */
  titoli: boolean
  /**
   * I numeri della coda per modo, contati una volta sola qui: li leggono la scheda «Queue», la riga in fondo e la barra
   * di stato. `aspettano`: con la fila le righe con `aspetta`, di tutti i bot più gli agenti fermi (le stesse della
   * colonna «Needs you» della board); con le corsie le voci della coda che aspettano, senza il taglio di «Decidi
   * adesso». `oggi`: con la fila, quante di quelle righe sono di oggi (P0, o la sveglia entro stasera; la priorità
   * scelta nel pannello vince); con le corsie, `oggi` qui sotto.
   */
  conti: Record<ModoCoda, { aspettano: number; oggi: number }>
  /** Quanti aspettano una decisione nelle corsie, in tutto. */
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
 * Un team di bot: quelli che lavorano insieme. `origine`: `orca` è un gruppo della barra laterale di Orca (nome, icona,
 * colore, bot e ordine sono i suoi, e qui non si cambiano); `auto` l'ha proposto la Regia da quello che legge (chat di
 * gruppo, messaggi, progetti, server); `manuale` l'ha corretto chi usa il pannello (nome o membri), e la proposta non
 * lo tocca più. `bot`: gli id dei suoi bot, ognuno in un team solo.
 * Solo per un gruppo di Orca: `icona` e `colore` come in Orca; `fissato` se è fissato in cima alla barra; `lead` il
 * bot che fa da lead (quello scelto nel pannello, se `leadScelto`; altrimenti il primo del gruppo nell'ordine di Orca).
 */
export type Team = { id: string; nome: string; bot: string[]; origine: 'auto' | 'manuale' | 'orca'; icona?: IconaTeam; colore?: string; fissato?: true; lead?: string; leadScelto?: true }
/** L'icona di un gruppo di Orca: un'emoji, una o due lettere, o il nome di un'icona Lucide (il pannello non la disegna). */
export type IconaTeam = { emoji: string } | { lettere: string } | { lucide: string }

/**
 * La barra laterale di Orca, quando i team sono i suoi gruppi. `righe`: gruppi (l'id del team) e bot sciolti (in
 * nessun gruppo) nell'ordine della barra, prima i fissati; `fissati`: quante delle prime righe sono fissate.
 * `vecchia`: Orca non dà più i gruppi, o non si leggono: sono gli ultimi letti.
 */
export type Barra = { righe: ({ team: string } | { bot: string })[]; fissati: number; vecchia?: true }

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
  /**
   * Un bot può fare una domanda direttamente a chi usa il pannello (un suo item che aspetta una risposta), anche se
   * riporta a un altro bot: allora non è fuori regola e non avvisa. I messaggi tra bot restano giudicati dalle altre regole.
   */
  dirette: boolean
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
  /** Lo stesso motivo in forma che il pannello sa dire nella sua lingua (solo «Ask the bots to set it»). */
  perche?: PercheSaltato
}
/**
 * Perché un bot è saltato: `assente` (Orca non lo elenca adesso), `nonLetto` (vive su un server che Regia non sta
 * leggendo), `muto` (vive su un server che adesso non risponde). `server`: il nome di quel server.
 */
export type PercheSaltato = { codice: 'assente' | 'nonLetto' | 'muto'; server?: string }
/** Com'è andato l'invio della regola a un bot. `gia`: quella stessa regola gli era già arrivata, e non è ripartita. */
export type EsitoRegola = { bot: string; nome: string; stato: 'inviata' | 'gia' | 'saltato' | 'errore'; quando?: number; motivo?: string; perche?: PercheSaltato }
/** Quello che il pannello sa delle regole da mandare: una per bot, e l'impronta dell'insieme (la conferma deve portarla uguale). */
export type AnteprimaRegole = { impronta: string; regole: RegolaPerBot[] }

/**
 * Un bot che in Orca ha un'immagine caricata che su questo computer non si trova: chi è, l'id del caricamento
 * (`upload:<id>`: il file che manca è `<id>.png`) e il server su cui vive (null: su questo computer).
 */
export type FotoMancante = { bot: string; id: string; caricamento: string; server: string | null }

/** Una voce della lista «Set up Regia»: fatta quando la cosa è vera in Regia, o quando chi usa il pannello ha detto «lascia com'è». */
export type VoceAvvio = { id: 'bot' | 'coordinatore' | 'scelte' | 'server' | 'gruppi'; fatta: boolean }

/**
 * L'avvio guidato, per il pannello. Tutto quello che ricorda sta nello storage del plugin (`avvio`).
 * `lista`: la lista si mostra sulla Overview (c'è almeno una voce, non è nascosta, non è stata chiusa da finita).
 * `nuova`: è un'installazione nuova; chi aggiorna parte con la lista nascosta e le righe d'aiuto chiuse.
 * `bot`, `computer`: quanti bot dà Orca e su quanti computer si leggono. `coordinatore`: il nome del bot che tiene
 * la coda, se l'impostazione ne nomina uno dei bot di Orca. `server`: i server abbinati che Orca nomina, se ce ne sono.
 * `conferma`: prima del primo invio di una scelta va mostrata, una volta, la spiegazione di che cosa parte.
 * `cenni`: le viste di cui la riga d'aiuto è stata chiusa (`*`: tutte). `novita`: la riga «New in …» per chi aggiorna.
 */
/**
 * Il bot che la Regia propone come quello che coordina gli altri, col motivo. `messaggi`: ha scritto ad `a` altri bot,
 * e nessun altro a più di `altri`, nei messaggi letti degli ultimi trenta giorni, che vanno indietro di `giorni` giorni
 * (arrotondati per eccesso, almeno 1; null: non si sa).
 * `lead`: è il lead scelto del gruppo fissato in Orca. È solo una proposta: l'impostazione cambia con un clic.
 */
export type PropostaCoordinatore = { id: string; nome: string; motivo: { da: 'messaggi'; a: number; altri: number; giorni: number | null } | { da: 'lead'; gruppo: string } }

export type Avvio = {
  lista: boolean
  nuova: boolean
  voci: VoceAvvio[]
  bot: number
  computer: number
  coordinatore: string | null
  /** C'è solo finché nessun bot tiene la coda, e solo se la Regia ha letto abbastanza per proporne uno. */
  proposta?: PropostaCoordinatore
  server?: string[]
  /** La CLI di Orca ha risposto in pieno l'ultima volta che è stata letta: senza, non c'è abbastanza per proporre chi coordina. */
  letta: boolean
  conferma: boolean
  cenni: string[]
  novita: boolean
}

export type Quadro = {
  /** Quando è cominciato il giro che ha fatto questo quadro. */
  quando: number
  /** I bot che portano le iniziali perché l'immagine caricata in Orca qui non c'è. Assente: non ne manca nessuna. */
  fotoMancanti?: FotoMancante[]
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
  /** L'avvio guidato (0.12.1). Manca dove è spento, e finché lo storage del plugin non ha detto chi arriva. */
  avvio?: Avvio
  /**
   * L'avvio guidato c'è, ma lo storage del plugin non ha ancora detto chi arriva: niente lista e niente righe, e il
   * pannello, nel dubbio, spiega prima di mandare una scelta come se fosse il primo invio. Manca dove l'avvio è spento.
   */
  avvioInAttesa?: true
  /**
   * I team dei bot: la proposta della Regia con sopra le correzioni fatte a mano (salvate nello storage del plugin).
   * Ogni bot è in un team solo. Manca solo in un quadro senza bot.
   */
  team?: Team[]
  /**
   * C'è quando i team sono i gruppi di Orca: l'ordine della barra, che vale in ogni vista. I bot del quadro (`bot`) sono
   * già in quell'ordine. Un bot sciolto non sta in nessun team: non ha un lead e risponde a chi usa il pannello.
   */
  barra?: Barra
  /** Solo dove c'è l'interruttore in «preferences»: se i gruppi di Orca si leggono. Senza: si leggono sempre. */
  seguiOrca?: boolean
  /**
   * Solo dove c'è l'interruttore «Ask the bot to move an item» in «preferences»: se dalla board si può chiedere a un bot di
   * spostare un item. Senza il campo: si può sempre (dove l'interruttore non c'è).
   */
  chiediAlBot?: boolean
  /**
   * Per l'item di un bot di un server abbinato la board può chiedere la mossa al bot che coordina su questo computer,
   * che la gira: il suo nome. Senza il campo: per quegli item la mossa non si può chiedere, e la carta lo dice.
   */
  mosseTramite?: string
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
    /** Porta Orca su una scheda o su un terminale. Non scrive niente. */
    'regia.apri': { input: Bersaglio; output: { aperto: boolean; come?: 'terminale' | 'scheda' | 'chat'; motivo?: string } }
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
    'regia.lingua': { input: { lingua?: 'en' | 'zh-CN' | 'ru' }; output: { linguaScelta: LinguaScelta | null } | { errore: string } }
    /**
     * Il segno P di una riga della fila unica: `p` è la priorità scelta nel pannello, `null` torna a quella del bot.
     * Resta nello storage del plugin finché l'item è aperto. Non tocca Orca e non manda niente a nessun bot.
     * `anche`: gli uid delle altre voci della stessa riga (la stessa domanda su più item): la scelta vale per tutte, insieme.
     */
    'regia.priorita': { input: { uid: string; server?: string; p: 0 | 1 | 2 | 3 | null; anche?: string[] }; output: { p: 0 | 1 | 2 | 3 | null } | { errore: string } }
    /**
     * «Ask the bots to set it», nella Queue. Senza `conferma`: l'anteprima del messaggio (uguale per ogni bot) e a chi
     * andrebbe, e niente parte. Con `conferma` (l'impronta dell'anteprima vista): lo manda una volta a ogni bot che ha item
     * senza priorità nel titolo. Solo da un clic nel pannello.
     */
    'regia.priorita.chiedi': { input: { conferma?: string }; output: AnteprimaRegole | { esiti: EsitoRegola[] } | { errore: string } }
    /**
     * La board, «ask the bot»: chiedere al bot che ha l'item di spostarlo. Senza `conferma`: l'anteprima del messaggio
     * intero, e niente parte. Con `conferma` (l'impronta dell'anteprima vista): l'item si rilegge da Orca, e se è ancora
     * com'era parte un solo messaggio a quel bot, legato all'item. Regia non riscrive l'item. Finché la richiesta è
     * aperta (l'item non ha cambiato colonna, e non sono passati dieci minuti) una seconda non parte. Solo da un clic.
     */
    'regia.sposta': { input: { uid: string; mossa: Mossa; conferma?: string }; output: AnteprimaSposta | EsitoSposta }
    /**
     * L'interruttore «Ask the bot to move an item» di «preferences» (solo dove c'è). Senza `acceso`: com'è adesso. Con
     * `acceso`: lo salva nello storage del plugin. Non manda niente a nessun bot.
     */
    'regia.sposta.acceso': { input: { acceso?: boolean }; output: { chiediAlBot: boolean } | { errore: string } }
    /** I team e la gerarchia di adesso, come nel quadro. Non scrive niente. */
    'regia.gerarchia.leggi': { output: { team: Team[]; gerarchia: Gerarchia | null; violazioni: Violazione[] } }
    /** Salva la gerarchia del costruttore nello storage del plugin (`null`: la toglie). Non manda niente a nessun bot. */
    'regia.gerarchia.salva': { input: { gerarchia: { livelli: Livello[]; regole: RegoleGerarchia } | null }; output: { gerarchia: Gerarchia | null; team: Team[]; violazioni: Violazione[] } | { errore: string } }
    /** Salva i team corretti a mano (nome, membri) nello storage del plugin; un elenco vuoto torna alla proposta. Non manda niente. */
    'regia.team.salva': { input: { team: { id: string; nome: string; bot: string[] }[] }; output: { team: Team[]; violazioni: Violazione[] } | { errore: string } }
    /**
     * Il lead di un gruppo di Orca: `bot` è uno dei suoi, `null` torna al primo del gruppo nell'ordine di Orca. Si salva
     * nello storage del plugin per id del gruppo, e si dimentica se quel bot esce dal gruppo. Non scrive in Orca e non manda niente.
     */
    'regia.gruppo.lead': { input: { team: string; bot: string | null }; output: { team: Team[]; gerarchia: Gerarchia | null; violazioni: Violazione[] } | { errore: string } }
    /**
     * L'interruttore «Follow Orca's groups» di «preferences» (solo dove c'è). Senza `segui`: com'è adesso. Con `segui`: lo
     * salva nello storage del plugin. Acceso, la Regia legge dal `localStorage` dell'app di Orca i gruppi, i pin e
     * l'ordine dei bot; spento, non apre quei file per questo.
     */
    'regia.gruppi': { input: { segui?: boolean }; output: { seguiOrca: boolean } | { errore: string } }
    /**
     * L'avvio guidato (solo dove c'è): nascondere o mostrare la lista, chiuderla quando è finita, dire «lascia com'è» a
     * una voce, chiudere la riga d'aiuto di una vista o riaprirle tutte, chiudere la riga delle novità, segnare vista la
     * conferma del primo invio. Scrive solo nello storage del plugin: non tocca le impostazioni e non manda niente.
     */
    'regia.avvio': {
      input: { fa: 'nascondi' | 'mostra' | 'finita' | 'cenni' | 'novita' | 'primoInvio' } | { fa: 'detto'; voce: 'coordinatore' | 'scelte' | 'server' | 'gruppi' } | { fa: 'cenno'; vista: string }
      output: { avvio: Avvio } | { errore: string }
    }
    /**
     * «Use <bot>» e «No coordinator» della lista (solo dove c'è l'avvio guidato): `bot` è l'id di uno dei bot di Orca, o
     * vuoto per nessuno. È l'unica richiesta che scrive un'impostazione, e scrive solo «Bot that holds the queue» del
     * plugin: il nome del bot (o il suo id, se il nome non lo ritroverebbe), o vuoto. Non manda niente a nessun bot.
     */
    'regia.avvio.coordina': { input: { bot: string }; output: { coordinatore: string | null } | { errore: string } }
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
