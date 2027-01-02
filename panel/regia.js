// La colla del pannello: chiede il quadro al worker, lo ridisegna quando cambia e inoltra i clic.
// Tutto l'HTML viene da viste.js. Il pannello non chiama mai la rete né la CLI: parla solo col worker.
import * as V from './viste.js'
import * as GER from './gerarchia.js'
import * as BOARD from './board.js'
import { RICORDATI, impronta } from './filtri.js'
import { T } from './testi.js'
import { avviaColori, sezioneColori } from './colors.js'
import { sezioneModelli, PREF_MODELLI } from './models.js'
import { montaPrefs, sezioneGruppi, sezioneSposta } from './prefs.js'
import { avviaLingua, sezioneLingua } from './lingua.js'
import { creaMira, premuto } from './mira.js'

// L'avvio guidato (avvio.js) arriva da viste.js, che lo usa già: così qui non c'è un import in più da ordinare.
const AV = V.AVVIO
const api = globalThis.orca
const $ = (id) => document.getElementById(id)
// La Queue ha tre modi: la fila unica e le corsie le disegna viste.js, la board board.js, sotto gli stessi tasti.
const codaVista = (q, ora, v) => (v.modo === 'board' ? `<div class="vq">${V.tastiModo(q, 'board')}${BOARD.board(q, ora, v)}</div>` : V.codaVista(q, ora, v))
const VISTE = { panoramica: V.panoramica, coda: codaVista, flussi: V.flussi, ufficio: V.ufficio, gerarchia: GER.gerarchia, contesto: V.contesto, incroci: V.incroci }

// Fermo: lo chiede il sistema («riduci movimento») oppure l'impostazione «Animations: off» del plugin, che
// arriva col quadro e mette la classe `fermo` sulla pagina (il CSS ferma tutto anche lì).
const diSistema = matchMedia('(prefers-reduced-motion: reduce)').matches
let fermo = diSistema
function animazioni(q) {
  fermo = diSistema || Boolean(q && q.fermo)
  document.documentElement.classList.toggle('fermo', fermo)
}

// Un clic che manda qualcosa non vale se il tasto si è appena spostato sotto il puntatore: mira.js. Va avvisata prima di
// ogni cambiamento della pagina (`metti`, `avviso`) e di ogni scorrimento che fa il pannello.
const mira = creaMira({ dice: () => T.pannello.clickAgain })

let quadro = null
// La carta della board che si sta trascinando (più giù: «la board: trascinare»). Finché è in mano, `disegna` aspetta.
let trascino = null
// Il riquadro «preferences» (montato in fondo): un cambio di preferenza può arrivare prima che sia montato.
let prefs = null
let vista = 'panoramica'
// `aperte`: le voci della coda con la domanda aperta (per uid), così un ridisegno non le richiude.
// Della coda: `filtro` («oggi», «decidere», «corso»), `progetto` (una corsia sola; undefined: tutte) e
// `chiuse`, le corsie richiuse, che restano nello storage del plugin (storage:own) tra una volta e l'altra.
// I filtri delle viste (`stato` e `fornitore` dell'Office, `tipo` di Flows, `scheda`, `botFila`, `filtro` e `progetto` della
// Queue) si ritrovano quando il pannello si ricarica: `ricorda`, e filtri.js dice come.
// Dell'Office: `lista` (l'elenco di schede al posto della mappa; resta nello storage del pannello) e `scelto` (l'avatar con la scheda aperta).
// Della sandbox: `prova`, l'id della prova di cui è aperta la scheda (da qualsiasi vista).
// Della coda anche `esiti`: le scelte premute in questo pannello (copiate, in invio, non riuscite, cambiate), per
// V.chiaveScelta; quelle già inviate le sa il worker (`quadro.scelte`). Spariscono quando la domanda cambia
// o la voce esce dalla coda.
// Della vista Hierarchy: `ger`, cioè l'anteprima di «Apply to bots» (le regole come le manderebbe il worker), gli
// esiti dell'ultimo invio, e se una richiesta è in corso.
// Della fila unica (la Queue di default): `modo` («fila», o «corsie» per le corsie di prima; resta nello storage del
// pannello), `scheda` (aspettano te, in corso, in attesa, previsti), `botFila` (il bot a cui è ristretta), `richiuse`
// (le righe chiuse a mano: le prime due partono aperte), `menuP` (la riga col menu della priorità aperto) e `chiedi`
// (l'anteprima e gli esiti di «Ask the bots to set it»), `inviateAperte` (il gruppo «Sent, waiting for the bot» aperto).
// Della board (il terzo `modo`): `progettoBoard` e `computerBoard` (i due menu; restano nello storage del pannello con
// `fattiAperta`, la colonna «Done» aperta) e `rinviateAperte` (il gruppo «Snoozed in Orca» aperto). `scheda` è anche la
// colonna che si vede a pannello stretto, e `botFila` la foto scelta nella striscia. `notaBoard`: la riga che resta su
// una carta dopo un trascinamento che non ha cambiato niente (dice perché), per qualche secondo. `sposta`: la richiesta
// «ask the bot» in corso su una carta (`{ uid, mossa }`, poi `anteprima`, `invio` o `errore`): la conferma si legge sulla carta.
const scelte = { scavalco: '', lista: false, scelto: '', tipo: '', tutti: false, stato: '', fornitore: '', aperte: [], filtro: '', progetto: undefined, chiuse: [], prova: '', esiti: {}, ger: {}, modo: 'fila', scheda: 'tu', botFila: '', richiuse: [], menuP: '', chiedi: {}, inviateAperte: false, progettoBoard: '', computerBoard: '', fattiAperta: false, rinviateAperte: false, notaBoard: null, sposta: null }
const CHIAVE_CHIUSE = 'coda.corsieChiuse'
const CHIAVE_MODO = 'coda.modo'
const CHIAVE_BOARD = 'coda.board'
const CHIAVE_VISTA = 'vista'
/** Quello che dà `ricordato` se lo storage non ha risposto: diverso da una chiave che manca. */
const NON_LETTO = Symbol('non letto')
const CHIAVE_UFFICIO = 'ufficio.modo'
// L'ultima vista scelta, com'è nello storage: undefined finché non si è letta e nessuno ha scelto.
let vistaSalvata
// La vista ricordata all'apertura finché non si è vista: la sua scheda può mancare nel primo quadro (Hierarchy senza bot,
// quando la CLI non risponde ancora). Quando arriva ci si va, se intanto nessuno ha scelto altro.
let daRimettere = ''
/**
 * Ogni scelta di una vista passa da qui: si apre e si ricorda. Orca smonta il pannello quando si passa a un'altra scheda
 * della barra destra, e al ritorno lo carica da capo: `vista` da sola ripartiva sempre dalla Overview. Si scrive solo se la
 * scelta è diversa da quella salvata, mai a un ridisegno. Il ritorno automatico alla Overview (`disegnaQuadro`) non è una
 * scelta, e non passa da qui.
 */
function apriVista(v) {
  vista = Object.hasOwn(VISTE, v) ? v : 'panoramica'
  daRimettere = ''
  if (vista === vistaSalvata) return
  vistaSalvata = vista
  // Non salvata: la vista vale finché il pannello resta aperto, e la prossima scelta ci riprova.
  void api.storage?.set(CHIAVE_VISTA, vista).catch(() => { vistaSalvata = undefined })
}
// I filtri come sono nello storage, per chiave (i campi di `scelte`, ripuliti da filtri.js). Manca: la chiave non si è letta.
const salvati = new Map()
// I campi scelti qui e non ancora salvati, per chiave.
const daSalvare = new Map()
// Vero dopo le letture dell'apertura (in fondo): prima, un clic aspetta loro.
let filtriLetti = false
const segna = (chiave, campi) => daSalvare.set(chiave, new Set([...(daSalvare.get(chiave) ?? []), ...campi]))
/**
 * Un filtro o una scheda interna (`campi` di `scelte`) sono cambiati per un clic: si ricordano, come la vista. Si scrive solo
 * la chiave della vista in cui si è scelto, e solo se è diversa da quella salvata; mai a un ridisegno. Una chiave tiene più
 * scelte insieme: si cambiano quelle di questo clic, e le altre restano come sono nello storage. Se la chiave non si è letta
 * non si scrive alla cieca: prima si legge.
 */
function ricorda(chiave, ...campi) {
  segna(chiave, campi)
  if (salvati.has(chiave)) scriviFiltri(chiave)
  else if (filtriLetti) void rileggi(chiave).then(() => scriviFiltri(chiave))
}
function scriviFiltri(chiave) {
  const campi = daSalvare.get(chiave), prima = salvati.get(chiave)
  if (!prima || !campi) return
  daSalvare.delete(chiave)
  const dopo = { ...prima, ...Object.fromEntries([...campi].map((c) => [c, scelte[c]])) }
  if (impronta(chiave, dopo) === impronta(chiave, prima)) return
  salvati.set(chiave, dopo)
  // Non salvato: vale finché il pannello resta aperto, e la prossima scelta ci riprova.
  void api.storage?.set(chiave, RICORDATI[chiave].daSalvare(dopo)).catch(() => {
    if (salvati.get(chiave) === dopo) salvati.set(chiave, prima)
    segna(chiave, campi)
  })
}
/** Com'è adesso una chiave nello storage. Quello che è a schermo non si muove. Se non si legge, non si sa più com'è. */
async function rileggi(chiave) {
  const era = salvati.get(chiave), letto = await ricordato(chiave)
  // Se intanto si è scelto qui, vale quella scelta: per lei arriva un altro avviso.
  if (salvati.get(chiave) !== era) return
  if (letto === NON_LETTO) salvati.delete(chiave)
  else salvati.set(chiave, RICORDATI[chiave].lette(letto))
}
// La barra di stato e il numero sulla scheda contano come la vista: la board conta le righe della fila unica.
const modoConti = () => (scelte.modo === 'corsie' ? 'corsie' : 'fila')
/** I filtri della board e la colonna «Done» aperta si ricordano. Se lo storage non risponde, valgono finché il pannello resta aperto. */
const ricordaBoard = () => void api.storage?.set(CHIAVE_BOARD, BOARD.daRicordare(scelte)).catch(() => {})
/** Un gesto della board (board.js dice che cosa cambia): si applica, si ridisegna e, se serve, si ricorda. Falso: non è un gesto suo. */
function gestoBoard(d, valore) {
  const g = BOARD.gesto(scelte, d, valore)
  if (!g) return false
  Object.assign(scelte, g.cambia)
  disegna()
  if (g.ricorda) ricordaBoard()
  // «clear filters» toglie anche la foto scelta, che la board ha in comune con la fila.
  if ('botFila' in g.cambia) ricorda('coda.filtri', 'botFila')
  return true
}
// Fuori da Orca (la pagina dal vivo) qualche richiesta non c'è: lì la priorità si legge e basta.
const puo = (nome) => !(Array.isArray(api.plugin.senza) && api.plugin.senza.includes(nome))
// Piattaforma e modello sulle schede: mostrarli o no, in breve o per intero (models.js; nello storage del pannello).
let prefModelli = { ...PREF_MODELLI }
// L'elenco aperto sotto il tabellone: `fisso` l'ha aperto un clic (o un tocco), `sopra` il passaggio del mouse.
const tab = { fisso: '', sopra: '' }
const chiudiTab = () => { tab.fisso = ''; tab.sopra = '' }
// Gli agenti avviati dai bot che sono appena nati, che hanno appena finito o che non ci sono più: per un
// attimo il diagramma li disegna con la loro animazione (viste.js: nasce, spegne, esce).
// `passati`: chi è appena entrato nella stanza Sandbox dell'Office, o ne è appena uscito.
const mosse = { nati: new Map(), spenti: new Map(), usciti: [], entrati: new Map(), partiti: [], passati: new Map() }
const DURA_MOSSA = 1400
let timerMosse = 0
const ultimo = { vista: '', fonti: '', schede: '', piede: '', tabellone: '', prova: '' }
// I numeri del tabellone all'ultimo disegno: quando uno cambia, per un attimo si accende.
const contiPrima = new Map()
let timerAvviso = 0

// L'HTML di ogni riquadro all'ultimo disegno, già letto dal browser: `rattoppa` lo confronta con quello nuovo.
const modelli = new Map()
function leggi(html) {
  const t = document.createElement('template')
  if (!t.content) return null
  t.innerHTML = html
  return t.content
}
/**
 * Porta i figli di `vivo` (nella pagina) da `prima` a `dopo`, due letture dello stesso riquadro: dove i due
 * modelli sono uguali il nodo vivo non si tocca (tiene quello che gli è stato messo dopo: le classi dei lampi,
 * la foto caricata, un <details> aperto, un'animazione a metà); dove cambia un attributo o un testo si cambia
 * quello; dove cambia la forma si sostituisce il pezzo. Falso se `vivo` non ha più i figli di `prima`: chi
 * chiama riscrive tutto.
 */
function rattoppa(vivo, prima, dopo) {
  const a = prima.childNodes, b = dopo.childNodes, v = vivo.childNodes
  if (v.length !== a.length || a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i], z = v[i]
    if (x.isEqualNode(y)) continue
    if (x.nodeName !== y.nodeName || z.nodeName !== x.nodeName) {
      vivo.replaceChild(document.importNode(y, true), z)
      continue
    }
    if (y.nodeType !== 1) {
      z.nodeValue = y.nodeValue
      continue
    }
    for (const { name, value } of y.attributes) if (x.getAttribute(name) !== value) z.setAttribute(name, value)
    for (const { name } of x.attributes) if (!y.hasAttribute(name)) z.removeAttribute(name)
    if (!rattoppa(z, x, y)) z.replaceChildren(...[...y.childNodes].map((n) => document.importNode(n, true)))
  }
  return true
}

function metti(el, html, chiave) {
  // Ridisegna solo se cambia: uno scorrimento o un fuoco non saltano a ogni giro.
  if (ultimo[chiave] === html) return
  ultimo[chiave] = html
  mira.prima()
  // Un ridisegno non deve far perdere il punto: restano lo scorrimento dei riquadri che si scorrono
  // e il fuoco della tastiera, ritrovati per chiave.
  const scorsi = [...el.querySelectorAll('[data-scorre]')].map((r) => [r.dataset.scorre, r.scrollTop])
  const fuoco = el.contains(document.activeElement) ? document.activeElement.dataset.k : ''
  // Si toccano solo i nodi cambiati: quelli uguali restano dove sono, con le loro animazioni in corso. Se il
  // riquadro non è più quello dell'ultimo disegno (o il browser non ha <template>), si riscrive per intero.
  const nuovo = leggi(html), vecchio = modelli.get(chiave)
  if (!nuovo || !vecchio || !rattoppa(el, vecchio, nuovo)) el.innerHTML = html
  if (nuovo) modelli.set(chiave, nuovo)
  else modelli.delete(chiave)
  for (const [nome, alto] of scorsi) for (const r of el.querySelectorAll('[data-scorre]')) if (r.dataset.scorre === nome) r.scrollTop = alto
  if (fuoco) [...el.querySelectorAll('[data-k]')].find((x) => x.dataset.k === fuoco && x.getClientRects().length)?.focus({ preventScroll: true })
  if (chiave === 'vista') nascondiFumetto()
  if (chiave === 'vista') mostraScavalchi()
  // Una foto profilo che non si è caricata non viene ritentata a ogni giro: resta l'icona disegnata.
  for (const f of el.querySelectorAll('[data-foto]')) if (rotte.has(sorgente(f))) f.classList.add('rotta')
  vesti(el)
  misura(el)
}

/**
 * Le misure che viste.js scrive in `data-g` («x:12 y:40 l:230») diventano variabili del CSS (--x, --y, --l)
 * sull'elemento: la pagina non ammette `style=` nell'HTML (style-src 'self'), ma da qui si può.
 * Servono ai fili accesi del diagramma, che sono strisce HTML messe e girate dal CSS.
 */
const misurati = new WeakMap()
function misura(el) {
  for (const p of el.querySelectorAll('[data-g]')) {
    const g = p.dataset.g
    if (misurati.get(p) === g) continue
    misurati.set(p, g)
    for (const coppia of g.split(' ')) {
      const [nome, valore] = coppia.split(':')
      if (/^[a-z]+$/.test(nome) && /^-?[\d.]+$/.test(valore)) p.style.setProperty('--' + nome, valore)
    }
  }
}

// Foto profilo: se il file di una mascotte non si carica, al suo posto resta l'icona disegnata.
const rotte = new Set()
const sorgente = (f) => { const i = f.querySelector('img, image'); return i ? i.getAttribute('src') || i.getAttribute('href') : '' }
document.addEventListener('error', (evento) => {
  const f = evento.target instanceof Element ? evento.target.closest('[data-foto]') : null
  if (!f) return
  rotte.add(sorgente(f))
  f.classList.add('rotta')
}, true)

// ---------- le immagini caricate dei bot (avatar.png nella casa del bot) ----------
// Nel quadro c'è solo l'impronta del file: l'immagine arriva dal worker con regia.foto, una volta per
// impronta, e resta qui. viste.js lascia il posto vuoto (data-sua: l'id del bot; data-impronta) e `vesti` lo riempie.
const sue = new Map()
const chieste = new Map()
const guaste = new Set()
const IMMAGINE = /^data:image\/(png|jpeg|svg\+xml);base64,[A-Za-z0-9+/=]+$/
function vesti(el) {
  for (const f of el.querySelectorAll('[data-sua]')) {
    const { sua: id, impronta } = f.dataset
    const s = sue.get(id)
    if (s?.impronta !== impronta) {
      void chiedi(id, impronta)
      continue
    }
    const i = f.querySelector('img, image')
    i.setAttribute(i.localName === 'image' ? 'href' : 'src', s.url)
    f.classList.remove('rotta')
  }
}
async function chiedi(id, impronta) {
  if (chieste.get(id) === impronta) return
  chieste.set(id, impronta)
  try {
    const r = await api.plugin.request('regia.foto', { bot: id })
    if (!r || typeof r.url !== 'string' || !IMMAGINE.test(r.url)) return
    sue.set(id, { impronta: String(r.impronta), url: r.url })
    vesti(document)
  } catch {
    // Il worker non risponde: resta l'icona, e si riprova al prossimo ridisegno.
    chieste.delete(id)
  }
}
// Un'immagine caricata che il browser non riesce a mostrare: quel bot resta con l'icona disegnata.
const senzaGuaste = (q) => (guaste.size ? { ...q, bot: q.bot.map((b) => (b.fotoSua && guaste.has(b.id + '\n' + b.fotoSua.impronta) ? { ...b, fotoSua: null } : b)) } : q)
document.addEventListener('error', (evento) => {
  // Il simbolo di un fornitore che non si carica non c'entra con la foto del bot che gli sta sopra.
  const f = evento.target instanceof Element && !evento.target.closest('.marchio') ? evento.target.closest('[data-sua]') : null
  if (!f) return
  guaste.add(f.dataset.sua + '\n' + f.dataset.impronta)
  disegna()
}, true)

function disegna() {
  if (!quadro) return
  // Con una carta della board in mano la pagina non si tocca: un ridisegno la butterebbe via. Si rifà al rilascio.
  if (trascino && trascino.attivo) return void (trascino.daRifare = true)
  // Le poche frasi fisse che il worker scrive nei dati vanno nella lingua scelta; i clic lavorano sul quadro com'è.
  disegnaQuadro(V.nellaLingua(quadro), Date.now())
}
function disegnaQuadro(quadro, ora) {
  // Se il file di stato è stato tolto, una vista che non ha più la sua scheda torna alla Overview. Se per un giro non si
  // legge, o non porta più il dato di nessuno, no: la vista resta e dice perché, e torna com'era quando torna lui.
  const schede = V.schede(quadro, modoConti())
  const haScheda = (v) => schede.some(([id]) => id === v)
  if (daRimettere && haScheda(daRimettere)) vista = daRimettere
  if (quadro.fonti.motore.spento && !haScheda(vista)) vista = 'panoramica'
  if (vista === daRimettere) daRimettere = ''
  // Intanto la sua scheda resta, al suo posto: se no nessuna è selezionata, e Overlaps scivola dove stava Context.
  if (vista === 'contesto' && !schede.some(([id]) => id === vista)) schede.splice(4, 0, ['contesto', T.contesto.tab, 0, ''])
  metti($('fonti'), V.fonti(quadro, ora), 'fonti')
  metti(
    $('schede'),
    schede
      .map(([id, nome, n, tono]) => `<button role="tab" type="button" data-vista="${id}" class="${tono ? 'amb' : ''}" aria-selected="${id === vista}">${nome}<span class="conta">${n}</span></button>`)
      .join('<span class="p" aria-hidden="true">·</span>'),
    'schede'
  )
  metti($('scr'), V.piede(quadro, modoConti()), 'piede')
  const q = { ...senzaGuaste(quadro), prefModelli }
  metti($('tabellone'), V.tabellone(q, { vista, stato: scelte.stato, fornitore: scelte.fornitore, aperto: tab.sopra || tab.fisso, prova: scelte.prova }), 'tabellone')
  for (const el of $('tabellone').querySelectorAll('[data-conta]')) {
    const prima = contiPrima.get(el.dataset.conta)
    contiPrima.set(el.dataset.conta, el.textContent)
    // Il numero è cambiato: una piccola animazione (il CSS la spegne con «riduci movimento»).
    if (prima === undefined || prima === el.textContent || fermo) continue
    // Il nodo può essere quello di prima, con la classe dell'ultima volta: si toglie e si rimette, così riparte.
    el.classList.remove('sale', 'scende')
    void el.offsetWidth
    el.classList.add(Number(el.textContent) > Number(prima) ? 'sale' : 'scende')
  }
  // L'avvio guidato (avvio.js) sta attorno alla vista: dove il worker non lo dà, la vista è quella di sempre.
  $('prefs')?.classList.toggle('da-finire', AV.daFinire(quadro))
  if ($('prefs')) $('prefs').title = AV.daFinire(quadro) ? `${T.prefs.button} · ${T.avvio.prefs.unfinished}` : T.prefs.button
  // Il pallino è solo un segno: a chi usa un lettore di schermo lo dice il nome del tasto.
  $('prefs')?.setAttribute('aria-label', AV.daFinire(quadro) ? `${T.prefs.button} ${T.avvio.prefs.unfinished}` : T.prefs.button)
  metti($('vista'), AV.attorno(vista, q, VISTE[vista](q, ora, { ...scelte, puoPriorita: puo('regia.priorita'), puoSposta: puo('regia.sposta'), nati: [...mosse.nati.keys()], spenti: [...mosse.spenti.keys()], usciti: mosse.usciti, entrati: [...mosse.entrati.keys()], partiti: mosse.partiti, passati: [...mosse.passati.keys()] })), 'vista')
  // La scheda della prova scelta sta sotto ogni vista: dal vivo finché gira, col registro quando è finita.
  const prova = scelte.prova ? (quadro.sandbox?.prove ?? []).find((p) => p.id === scelte.prova) : null
  if (prova) copiaProva = prova
  if ($('prova')) metti($('prova'), scelte.prova ? V.schedaProva(quadro, ora, { prova: scelte.prova, registro: registri.get(scelte.prova), copia: copiaProva }) : '', 'prova')
  if (scelte.prova && (!prova || prova.stato === 'finita')) void chiediRegistro(scelte.prova)
}

// ---------- la sandbox: il registro di una prova, e il lampo a ogni tentativo bloccato ----------
// Il registro la sandbox lo scrive solo a prova finita: lo si chiede al worker allora, per id della prova.
// Se non c'è ancora si riprova qualche volta (la prova può essere finita un attimo prima del file).
const registri = new Map()
const tentativi = new Map()
const chiestoIl = new Map()
let copiaProva = null
async function chiediRegistro(id) {
  const fatti = tentativi.get(id) ?? 0
  if (registri.get(id)?.stato === 'pronto' || registri.get(id)?.attesa || fatti >= 4 || Date.now() - (chiestoIl.get(id) ?? 0) < 1500) return
  chiestoIl.set(id, Date.now())
  tentativi.set(id, fatti + 1)
  registri.set(id, { ...registri.get(id), attesa: true })
  let r
  try {
    r = await api.plugin.request('regia.registro', { prova: id })
  } catch {
    r = null
  }
  registri.set(id, r && r.stato === 'pronto' && typeof r.testo === 'string' ? { stato: 'pronto', nome: String(r.nome ?? ''), testo: r.testo } : fatti + 1 >= 4 || r?.stato === 'sconosciuta' ? { stato: 'manca' } : {})
  if (r?.stato === 'sconosciuta') tentativi.set(id, 4)
  if (scelte.prova !== id) return
  disegna()
  // La scheda cresce col registro: resta in vista.
  if (registri.get(id).stato === 'pronto') inVista($('scheda-prova'))
}
/** Quanti tentativi bloccati aveva ogni prova all'ultimo quadro. */
const bloccatiPrima = new Map()
const DURA_LAMPO = 950
let timerLampo = 0
/**
 * Un tentativo bloccato in più (rete, file, limiti): un lampo rosso sulla stanza, sul lucchetto e sul
 * conteggio di quella prova. Con «riduci movimento» niente lampo: cambia solo il numero.
 */
function lampeggia(q) {
  const scattate = new Set()
  for (const p of q.sandbox?.prove ?? []) {
    const prima = bloccatiPrima.get(p.id)
    bloccatiPrima.set(p.id, p.bloccati)
    if (prima !== undefined && p.bloccati > prima && p.stato !== 'finita') scattate.add(p.id)
  }
  for (const id of bloccatiPrima.keys()) if (!(q.sandbox?.prove ?? []).some((p) => p.id === id)) bloccatiPrima.delete(id)
  if (fermo || !scattate.size) return
  for (const el of document.querySelectorAll('[data-blocchi]')) {
    if (el.dataset.blocchi !== '*' && !scattate.has(el.dataset.blocchi)) continue
    el.classList.remove('lampo-r')
    void el.getBoundingClientRect()
    el.classList.add('lampo-r')
  }
  clearTimeout(timerLampo)
  timerLampo = setTimeout(() => { for (const el of document.querySelectorAll('.lampo-r')) el.classList.remove('lampo-r') }, DURA_LAMPO)
}
/** Gli agenti che in un quadro stanno nella stanza Sandbox, per chiave (anche gli ospiti). */
const nellaSandbox = (q) => {
  if (!q?.sandbox) return new Set()
  const s = V.inSandbox(q)
  return new Set([...s.perAgente.keys(), ...s.deiBot.map((x) => 'bot:' + x.bot.id), ...s.sciolte.map((p) => 'prova:' + p.id)])
}

function avviso(testo) {
  const el = $('avviso')
  if (el.textContent !== testo) mira.prima()
  el.textContent = testo
  el.hidden = !testo
  clearTimeout(timerAvviso)
  if (testo) timerAvviso = setTimeout(() => avviso(''), 6000)
}

/** Chi sono i figli dei bot in un quadro, per chiave. */
const figliIn = (q) => new Map((q?.bot ?? []).flatMap((b) => (b.figli ?? []).map((f) => [f.chiave, { ...f, bot: b.nome }])))
/** Gli agenti dell'Office in un quadro, per chiave, ognuno con la sua stanza. */
const agentiIn = (q) => new Map((q?.progetti ?? []).flatMap((p) => p.agenti.map((a) => [V.chiaveAgente(a, p.nome), { ...a, chiave: V.chiaveAgente(a, p.nome), progetto: p.nome }])))
/**
 * Tra un quadro e il successivo: chi è nato, chi ha appena finito, chi è sparito. Con «riduci movimento»
 * non si anima niente: i nodini compaiono e spariscono e basta. Al primo quadro nessuno «nasce».
 */
function muovi(prima, dopo) {
  if (fermo || !prima) return
  const c = Date.now() + DURA_MOSSA, vecchi = figliIn(prima), nuovi = figliIn(dopo)
  for (const [k, f] of nuovi) {
    const era = vecchi.get(k)
    if (!era) mosse.nati.set(k, c)
    else if (era.stato !== f.stato && (f.stato === 'finito' || f.stato === 'fermo')) mosse.spenti.set(k, c)
  }
  for (const [k, f] of vecchi) if (!nuovi.has(k)) mosse.usciti.push({ ...f, fino: c })
  mosse.usciti = mosse.usciti.filter((u) => !nuovi.has(u.chiave)).slice(-24)
  // Lo stesso per gli agenti nelle stanze dell'Office: chi arriva entra, chi non c'è più esce.
  const erano = agentiIn(prima), sono = agentiIn(dopo)
  for (const k of sono.keys()) if (!erano.has(k)) mosse.entrati.set(k, c)
  for (const [k, a] of erano) if (!sono.has(k)) mosse.partiti.push({ ...a, fino: c })
  mosse.partiti = mosse.partiti.filter((u) => !sono.has(u.chiave)).slice(-24)
  // Chi entra nella stanza Sandbox o ne esce compare lì (o di nuovo nella sua stanza) con un'animazione sua.
  const fuori = nellaSandbox(prima), dentro = nellaSandbox(dopo)
  for (const k of dentro) if (!fuori.has(k)) mosse.passati.set(k, c)
  for (const k of fuori) if (!dentro.has(k)) mosse.passati.set(k, c)
  if (!mosse.nati.size && !mosse.spenti.size && !mosse.usciti.length && !mosse.entrati.size && !mosse.partiti.length && !mosse.passati.size) return
  clearTimeout(timerMosse)
  timerMosse = setTimeout(posa, DURA_MOSSA + 50)
}
/** Finita l'animazione, nodini e avatar tornano fermi e quelli spariti se ne vanno. */
function posa() {
  const ora = Date.now()
  for (const m of [mosse.nati, mosse.spenti, mosse.entrati, mosse.passati]) for (const [k, fino] of m) if (fino <= ora) m.delete(k)
  mosse.usciti = mosse.usciti.filter((u) => u.fino > ora)
  mosse.partiti = mosse.partiti.filter((u) => u.fino > ora)
  disegna()
  if (mosse.nati.size || mosse.spenti.size || mosse.usciti.length || mosse.entrati.size || mosse.partiti.length || mosse.passati.size) timerMosse = setTimeout(posa, 300)
}

/**
 * Quanto aspetta il pannello un quadro. Il primo giro legge tutto, un comando della CLI dopo l'altro: dove ogni comando
 * costa secondi (Windows, tanti bot, un server lontano) i 30 secondi di default non bastano, e il pannello diceva che il
 * worker non rispondeva mentre stava solo leggendo.
 */
const ATTESA_QUADRO_MS = 120_000

async function carica(nome = 'regia.quadro') {
  try {
    const prima = quadro
    quadro = await api.plugin.request(nome, {}, { timeoutMs: ATTESA_QUADRO_MS })
    // Una lingua scelta altrove (un altro pannello, la finestra fuori da Orca) arriva col quadro: si segue la più recente.
    lingue?.segui(quadro?.linguaScelta)
    animazioni(quadro)
    muovi(prima, quadro)
    scelte.esiti = spiegazioniVive(scelte.esiti, esitiVivi(scelte.esiti, quadro))
    disegna()
    lampeggia(quadro)
  } catch (errore) {
    // Resta scritto nei log del plugin (`orca plugin logs`): un errore qui non deve passare in silenzio.
    console.error('[panel]', errore)
    if (!quadro) $('vista').innerHTML = `<p class="niente">${T.pannello.workerDown(V.e(errore?.code || errore?.message || T.pannello.errorWord))}</p>`
    else avviso(T.pannello.workerDownStale)
  }
}


// Ogni scorrimento che fa il pannello passa da qui: la pagina si muove senza che chi guarda l'abbia mossa (mira.js).
const inVista = (el, block = 'nearest', behavior = fermo ? 'auto' : 'smooth') => el && mira.scorre(() => el.scrollIntoView({ block, behavior }))
const vaiA = (top, behavior = 'auto') => mira.scorre(() => scrollTo({ top, behavior }))

// ---------- andare a una scheda: si scorre fin lì e la si evidenzia un attimo ----------
const spegni = new WeakMap()
function lampo(el) {
  clearTimeout(spegni.get(el))
  el.classList.remove('lampo')
  void el.offsetWidth
  el.classList.add('lampo')
  spegni.set(el, setTimeout(() => el.classList.remove('lampo'), 1800))
}

/** `dove` è «coda» (la vista Queue, da capo e senza filtri) oppure «bot:Nome» (la sua scheda nella Panoramica). */
function vai(dove) {
  if (dove === 'coda') {
    apriVista('coda')
    scelte.filtro = ''
    scelte.progetto = undefined
    scelte.scheda = 'tu'
    scelte.botFila = ''
    scelte.menuP = ''
    ricorda('coda.filtri', 'scheda', 'botFila', 'filtro', 'progetto')
    disegna()
    vaiA(0, fermo ? 'auto' : 'smooth')
    const cima = $('decidi')
    if (!cima) return true
    lampo(cima)
    cima.focus({ preventScroll: true })
    return true
  }
  if (vista !== 'panoramica') {
    apriVista('panoramica')
    disegna()
  }
  const nome = dove.startsWith('bot:') ? dove.slice(4) : ''
  const scheda = [...document.querySelectorAll('[data-bot]')].find((x) => x.dataset.bot === nome)
  if (!scheda) return false
  // Sotto la testata che resta ferma in alto.
  const testa = document.querySelector('.testa')
  const sopra = (getComputedStyle(testa).position === 'sticky' ? testa.offsetHeight : 0) + 12
  vaiA(Math.max(0, scheda.getBoundingClientRect().top + scrollY - sopra), fermo ? 'auto' : 'smooth')
  lampo(scheda)
  scheda.focus({ preventScroll: true })
  return true
}

async function apriInOrca(d) {
  let esito
  try {
    esito = await api.plugin.request('regia.apri', JSON.parse(d.apri))
  } catch {
    esito = { aperto: false }
  }
  if (esito.aperto) {
    if (esito.motivo) avviso(esito.motivo)
    return
  }
  // Orca non lo trova: se l'elemento ha un ripiego (la scheda del bot qui nel pannello) si va lì.
  if (d.ripiego && vai(d.ripiego)) avviso(T.pannello.openChatFallback)
  else avviso(esito.motivo || T.pannello.cannotOpen)
}

/**
 * Gli esiti di questo pannello che valgono ancora: la voce aspetta ancora una risposta, la sua domanda è la
 * stessa (stesso evento), e il worker non la sa già inviata (allora vale la sua, in `q.scelte`). Uno «in
 * invio» resta finché la richiesta non torna.
 */
function esitiVivi(esiti, q) {
  const vive = [...(q?.coda?.voci ?? []), ...(q?.coda?.altre ?? [])].filter((v) => v.stato === 'needs_you' && v.domanda?.evento).map((v) => `${v.uid}:${v.domanda.evento}:`)
  return Object.fromEntries(Object.entries(esiti).filter(([k, es]) => vive.some((t) => k.startsWith(t)) && (es.stato === 'invio' || !q?.scelte?.[k])))
}

/** Quanto aspetta il pannello il worker: rilegge l'item e manda il messaggio, due comandi della CLI. */
const ATTESA_SCELTA_MS = 45_000

/**
 * Niente parte: si segna la scelta, si prova a copiare la risposta pronta (V.testoRisposta) e si apre la
 * chat del bot che ha l'item, dove la si incolla o la si scrive.
 */
async function copiaEApri(d, voce, q, o, chiave) {
  // Prima si segna la scelta, così si vede subito; la copia può non riuscire, o non rispondere mai (un
  // pannello senza gli appunti): le si dà al massimo un attimo.
  scelte.esiti = { ...scelte.esiti, [chiave]: { o, stato: 'aperta', copiata: false } }
  disegna()
  let copiata = false
  try {
    await Promise.race([navigator.clipboard.writeText(V.testoRisposta(voce, q, o)), new Promise((_, no) => setTimeout(() => no(new Error('clipboard timeout')), 800))])
    copiata = true
  } catch {
    // Il pannello può non avere gli appunti: la scelta resta scritta sotto la domanda.
  }
  if (copiata) {
    scelte.esiti = { ...scelte.esiti, [chiave]: { o, stato: 'aperta', copiata } }
    disegna()
  }
  if (d.apri) await apriInOrca(d)
  else if (d.vai) vai(d.vai)
}

/**
 * Un'opzione di una domanda della coda. Con un bot nel menu «Send choices to» la scelta va a lui: il pannello
 * manda al worker solo la voce, l'evento della domanda e due numeri, e il worker rilegge l'item da Orca e
 * manda il messaggio. Mentre parte, e dopo, i tasti di quella domanda sono spenti; se non parte si dice
 * perché e si può riprovare. Senza un bot non parte niente: copia e apre la chat.
 */
async function scegli(d, evento) {
  const voci = quadro ? V.vociPerUid(quadro.coda) : new Map()
  const voce = voci.get(d.scelta)
  const q = Number(d.q), o = Number(d.o)
  const quesito = voce && voce.domanda?.evento === d.evento ? voce.domanda.domande?.[q] : undefined
  if (!quesito || !quesito.opzioni?.[o]) {
    // La domanda è cambiata tra il disegno e il clic: si ridisegna e non parte niente.
    avviso(T.pannello.questionChanged)
    disegna()
    return
  }
  // Il tasto porta l'impronta del titolo e della domanda com'erano quando è stato disegnato: se quella di adesso è
  // un'altra (stesso item, stesso evento, testo o titolo cambiato), o se Orca dà più di quello che qui si mostra, non parte niente.
  if ((voce.domanda.impronta || '') !== (d.impronta || '') || voce.domanda.mancano) {
    avviso(T.pannello.questionChanged)
    disegna()
    return
  }
  const chiave = V.chiaveScelta(voce.uid, voce.domanda.evento, q, quesito.multi ? o : undefined)
  const bot = V.botScelte(quadro, voce)
  if (!bot) return copiaEApri(d, voce, q, o, chiave)
  // Un item senza titolo: il messaggio non direbbe a che cosa si risponde. Non parte niente.
  // Lo stesso per una riga che risponde a più item, se uno di quelli che il tasto portava non ha un titolo.
  const altriDelTasto = String(d.anche || '').split(' ').filter(Boolean).map((x) => voci.get(x)).filter(Boolean)
  if (!V.titoloDi(voce) || altriDelTasto.some((g) => !V.titoloDi(g))) {
    avviso(V.titoloDi(voce) ? T.coda.noTitleRowShort : T.coda.noTitleShort)
    disegna()
    return
  }
  // Prima del primo invio da qui (0.12.1, dove c'è l'avvio guidato): sotto i tasti si spiega che cosa parte, una volta.
  // Niente parte; il «Send» della spiegazione è lo stesso tasto, e rifà questa strada da capo coi controlli di sempre.
  // Il «Send» di una spiegazione vale solo se quella spiegazione è aperta adesso, su questo item, questa opzione e
  // questa domanda (la sua impronta): un «Send» rimasto a schermo da prima, o di un'altra riga, non manda niente.
  const aperta = scelte.esiti[chiave]
  if ('confermata' in d && !(aperta && aperta.stato === 'conferma' && aperta.o === o && aperta.impronta === (voce.domanda.impronta || ''))) {
    disegna()
    return
  }
  // «Send» non riceve il clic che ha aperto o spostato la spiegazione: per un attimo dopo l'apertura non vale (a
  // schermo è spento), e non vale mai il secondo clic di un doppio clic. La spiegazione resta aperta.
  // Se l'opzione premuta si è spostata e non si è potuta riportare (`blocco`), non vale finché il puntatore non si è
  // mosso o non è arrivato un tasto: un secondo clic lento nello stesso punto non manda.
  if ('confermata' in d && ((evento && evento.detail > 1) || aperta.blocco || Date.now() - (aperta.quando || 0) < AV.ATTESA_SEND_MS)) {
    disegna()
    return
  }
  if (AV.daConfermare(quadro, d)) {
    // Una spiegazione aperta alla volta: aprirne una chiude l'altra. Ricorda l'item e l'impronta della domanda su cui è nata.
    // Il tasto premuto non si muove sotto il puntatore: se chiudere una spiegazione più su accorcia la pagina, la si
    // riporta dov'era, così un secondo clic nello stesso punto ritrova l'opzione e non un tasto che manda.
    const premuto = d.k ? conChiave(d.k) : null
    const alto = premuto ? premuto.getBoundingClientRect().top : null
    scelte.esiti = { ...senzaSpiegazioni(scelte.esiti), [chiave]: { o, stato: 'conferma', uid: voce.uid, impronta: voce.domanda.impronta || '', quando: Date.now() } }
    disegna()
    // Se non si è potuto tenerlo fermo (la pagina è in cima e non ha da scorrere), «Send» può essere finito dov'era il
    // tasto: resta spento finché il puntatore non si muove da lì, o non arriva un tasto.
    if (alto !== null && !tieniFermo(d.k, alto)) {
      scelte.esiti = { ...scelte.esiti, [chiave]: { ...scelte.esiti[chiave], blocco: true, x: evento?.clientX ?? null, y: evento?.clientY ?? null } }
      disegna()
    }
    // «Send» parte spento, e si riaccende con un ridisegno appena passato l'attimo.
    setTimeout(disegna, AV.ATTESA_SEND_MS + 30)
    // Il fuoco va sulla spiegazione, che non è un tasto: un Invio a vuoto non manda niente.
    document.querySelector('.av-prima')?.focus({ preventScroll: true })
    return
  }
  // La spiegazione è stata vista: lo ricorda il worker, e non torna. Se non lo salva, l'invio parte lo stesso.
  if ('confermata' in d && quadro.avvio?.conferma) {
    try {
      const r = await api.plugin.request('regia.avvio', { fa: 'primoInvio' })
      if (r?.avvio) quadro.avvio = r.avvio
    } catch {
      // Tornerà al prossimo invio.
    }
  }
  // La riga dopo questa, com'è adesso: se questa esce (tutte le sue scelte partite), il fuoco va lì.
  const righe = [...document.querySelectorAll('[data-fila-riga]')]
  const qui = righe.findIndex((x) => x.dataset.filaRiga === voce.uid)
  const dopo = qui >= 0 && righe[qui + 1] ? righe[qui + 1].dataset.k : ''
  // Gli altri item della riga, fissati adesso, al clic: solo quelli che il tasto portava quando è stato disegnato
  // (erano nell'elenco sopra i tasti), con la domanda di allora, e che in questo momento stanno ancora in quella riga.
  const anche = String(d.anche || '').split(' ').filter(Boolean)
  const gemelle = V.gemelleAlClic(quadro, voce.uid, anche, String(d.ancheImpronte || '').split(' ').filter(Boolean).map((x) => (x === '-' ? '' : x)))
  // A scelta singola la riga ha una risposta sola: se per uno dei suoi item un'opzione sta partendo o è partita, un
  // clic su un'altra non manda niente a nessuno (i tasti sono già spenti: qui arriva solo un clic più veloce del disegno).
  if (anche.length) {
    const riga = V.righeFila(quadro).find((r) => r.uid === voce.uid && r.v)
    const presa = V.opzionePresa([voce, ...(riga ? riga.gemelle : gemelle)], q, V.esitiDi(quadro, scelte.esiti))
    if (presa !== null && presa !== o) {
      avviso(T.fila.rowTaken(quesito.opzioni[presa]?.etichetta ?? ''))
      disegna()
      return
    }
  }
  const spento = await mandaScelta(voce, q, o, chiave)
  if (spento) return copiaEApri(d, voce, q, o, chiave)
  // La stessa scelta va a ognuno, uno dopo l'altro, e ognuno ha il suo esito. Prima di ogni invio l'item si riguarda
  // com'è adesso: se non aspetta più, se la sua domanda è un'altra (un altro evento) o non è più uguale parola per
  // parola a quella premuta, non riceve niente.
  for (const vista of gemelle) {
    const gemella = V.gemellaAncora(quadro, voce, vista, q, o)
    if (!gemella) continue
    await mandaScelta(gemella, q, o, V.chiaveScelta(gemella.uid, gemella.domanda.evento, q, gemella.domanda.domande[q].multi ? o : undefined))
  }
  await dopoLInvio(voce.uid, quesito.opzioni[o].etichetta, bot, dopo)
}

/**
 * Dopo un invio: il quadro del worker dice già se la voce è tutta mandata. Se lo è, la riga è uscita da quelle che
 * aspettano: lo si dice (anche a chi usa un lettore di schermo: l'avviso è una regione viva) e il fuoco va sulla riga
 * dopo, o sul gruppo delle mandate se non ce n'è un'altra. Se resta (un'altra domanda da scegliere, un invio non
 * riuscito, un item della riga rimasto indietro) non si muove niente: l'esito è scritto sotto la domanda.
 */
async function dopoLInvio(uid, etichetta, bot, dopo) {
  await carica()
  if (!quadro) return
  const voce = V.vociPerUid(quadro.coda).get(uid)
  const nellaFila = vista === 'coda' && scelte.modo !== 'corsie'
  const riga = nellaFila ? V.righeFila(quadro).find((r) => r.uid === uid || r.gemelle.some((g) => g.uid === uid)) : null
  const uscita = nellaFila ? Boolean(riga && riga.mandata) : Boolean(voce && voce.inviata && !voce.inviata.fermo)
  if (!uscita) return
  avviso(T.fila.sentAnnounce(etichetta, bot))
  if (nellaFila) (conChiave(dopo) || conChiave('fila-inviate') || conChiave('kb-inviate'))?.focus({ preventScroll: true })
}

/**
 * Manda una scelta su una voce e ne segna l'esito. Vero se il worker dice che non c'è un bot a cui mandarla (l'impostazione
 * è stata svuotata intanto): niente è partito, e chi chiama fa come senza.
 */
async function mandaScelta(voce, q, o, chiave) {
  const prima = V.esitiDi(quadro, scelte.esiti)[chiave]
  // Un secondo clic (o un doppio clic) mentre parte, o dopo che è partita, non fa niente.
  if (prima && (prima.stato === 'invio' || prima.stato === 'inviata')) return false
  scelte.esiti = { ...scelte.esiti, [chiave]: { o, stato: 'invio' } }
  disegna()
  let esito
  try {
    // `titolo: true`: questa pagina disegna, accanto ai tasti, il titolo com'è nel messaggio. Una pagina di prima non lo dice, e il worker non manda.
    esito = await api.plugin.request('regia.scelta', { item: voce.uid, evento: voce.domanda.evento, q, o, impronta: voce.domanda.impronta || '', titolo: true }, { timeoutMs: ATTESA_SCELTA_MS })
  } catch (errore) {
    // Il worker non ha risposto: la scelta può essere partita lo stesso.
    esito = { stato: 'errore', forse: true, motivo: errore?.code === 'timeout' ? T.pannello.workerSlow : T.pannello.workerNoAnswer(errore?.code || errore?.message || T.pannello.errorWord) }
  }
  if (esito?.stato === 'spento') {
    const { [chiave]: _, ...resto } = scelte.esiti
    scelte.esiti = resto
    return true
  }
  const stato = ['inviata', 'cambiata', 'errore'].includes(esito?.stato) ? esito.stato : 'errore'
  scelte.esiti = { ...scelte.esiti, [chiave]: { o: stato === 'inviata' && Number.isInteger(esito.o) ? esito.o : o, stato, quando: esito?.quando, motivo: typeof esito?.motivo === 'string' ? esito.motivo : undefined, forse: esito?.forse === true } }
  disegna()
  // Una domanda cambiata: si rilegge subito la coda, così la carta mostra quella nuova.
  if (stato === 'cambiata') void carica('regia.aggiorna')
  return false
}

// ---------- la fila unica: la priorità scelta nel pannello, e «Ask the bots to set it» ----------
const conChiave = (k) => [...document.querySelectorAll('[data-k]')].find((x) => x.dataset.k === k)
/**
 * Il segno P di una riga: la priorità scelta (0-3), o `null` per tornare a quella del bot. La salva il worker nello
 * storage del plugin e rifà la fila: non tocca Orca e non manda niente. Il fuoco torna sul segno P della riga, dov'è finita.
 */
async function cambiaPriorita(uid, p, anche = []) {
  scelte.menuP = ''
  disegna()
  let r
  try {
    // Con `anche`: gli altri item della stessa riga (la stessa domanda): la scelta vale per tutti, in una richiesta sola.
    r = await api.plugin.request('regia.priorita', anche.length ? { uid, p, anche } : { uid, p })
  } catch (errore) {
    r = { errore: errore?.code || errore?.message || T.pannello.errorWord }
  }
  if (!r || 'errore' in r) avviso(T.fila.pFailed(r?.errore || T.pannello.errorWord))
  await carica()
  conChiave('fp:' + uid)?.focus({ preventScroll: true })
}

/** «Ask the bots to set it…»: prima l'anteprima (non parte niente), poi la conferma con l'impronta dell'anteprima vista. */
async function gestoChiedi(d) {
  if (d.filaChiedi === 'chiudi') {
    scelte.chiedi = {}
    disegna()
    return fuocoChiedi()
  }
  if (d.filaChiedi === 'anteprima') {
    scelte.chiedi = { attesa: true }
    disegna()
    let r
    try {
      r = await api.plugin.request('regia.priorita.chiedi', {})
    } catch (errore) {
      r = { errore: errore?.code || errore?.message || T.pannello.errorWord }
    }
    scelte.chiedi = r && Array.isArray(r.regole) && typeof r.impronta === 'string' ? { anteprima: r } : { errore: T.fila.askFailed(r?.errore || T.pannello.errorWord) }
    disegna()
    inVista($('fila-chiedi'))
    // Il tasto premuto non c'è più: il fuoco va sull'anteprima (o sull'errore), non sulla pagina.
    fuocoChiedi()
    return
  }
  if (d.filaChiedi === 'conferma') {
    // Un secondo clic mentre parte non fa niente.
    if (scelte.chiedi.invio || !scelte.chiedi.anteprima || scelte.chiedi.anteprima.impronta !== d.id) return
    scelte.chiedi = { ...scelte.chiedi, invio: true }
    disegna()
    let r
    try {
      r = await api.plugin.request('regia.priorita.chiedi', { conferma: d.id }, { timeoutMs: ATTESA_APPLICA_MS })
    } catch (errore) {
      r = { errore: errore?.code === 'timeout' ? T.pannello.workerSlow : errore?.code || errore?.message || T.pannello.errorWord }
    }
    scelte.chiedi = r && Array.isArray(r.esiti) ? { esiti: r.esiti } : { errore: T.fila.askFailed(r?.errore || T.pannello.errorWord) }
    disegna()
    fuocoChiedi()
  }
}
/** Il fuoco nel riquadro di «Ask the bots»: sul riquadro aperto, o sul tasto che lo riapre se è stato chiuso. */
const fuocoChiedi = () => (conChiave('fq:dentro') || conChiave('fq:chiedi'))?.focus({ preventScroll: true })

/** Da un rimando («also: item 12 (Atlas)») alla sua riga: tutti i bot, la scheda di chi aspetta, la riga aperta e in vista. */
function vaiARiga(uid) {
  // La voce può stare in un'altra scheda (l'item in corso di un worker fermo): ci si va.
  const sua = quadro ? V.righeFila(quadro).find((r) => r.uid === uid || r.gemelle.some((g) => g.uid === uid)) : null
  scelte.scheda = sua?.scheda || 'tu'
  // Una voce che sta dentro una riga unita (la stessa domanda su più item) si trova nella riga del suo capo.
  uid = sua?.uid || uid
  scelte.botFila = ''
  scelte.menuP = ''
  scelte.richiuse = scelte.richiuse.filter((u) => u !== uid)
  if (!scelte.aperte.includes(uid)) scelte.aperte = [...scelte.aperte, uid]
  ricorda('coda.filtri', 'scheda', 'botFila')
  disegna()
  const riga = [...document.querySelectorAll('[data-riga]')].find((x) => x.dataset.riga === uid)
  if (!riga) return
  inVista(riga, 'center')
  lampo(riga)
  riga.querySelector('.fr-apre')?.focus({ preventScroll: true })
}

// ---------- la vista Hierarchy: team, livelli, regole e «Apply to bots» ----------
// Ogni modifica si salva subito nel worker (storage del plugin), che risponde coi team e la gerarchia come sono
// adesso. Salvare non manda niente a nessun bot. «Apply to bots» ha due passi: l'anteprima (il worker prepara le
// regole, non parte niente) e la conferma, che porta l'impronta dell'anteprima vista: solo allora partono.
const ATTESA_APPLICA_MS = 120_000
/** Ridisegna la vista per intero: menu e caselle tornano come dice il quadro, anche dopo un salvataggio rifiutato. */
function ridisegnaTutto() {
  ultimo.vista = ''
  modelli.delete('vista')
  disegna()
}
async function chiedeGerarchia(nome, dati, sbagliato) {
  let r
  try {
    r = await api.plugin.request(nome, dati)
  } catch (errore) {
    r = { errore: errore?.code || errore?.message || T.pannello.errorWord }
  }
  if (!r || 'errore' in r) avviso(sbagliato(r?.errore || T.pannello.errorWord))
  else if (quadro) {
    const { team: _t, gerarchia: _g, violazioni: _v, ...resto } = quadro
    quadro = { ...resto, team: r.team ?? quadro.team ?? [], ...((r.gerarchia === undefined ? quadro.gerarchia : r.gerarchia) ? { gerarchia: r.gerarchia === undefined ? quadro.gerarchia : r.gerarchia, violazioni: r.violazioni ?? [] } : {}) }
    // L'anteprima di prima non vale più: la gerarchia o i team sono cambiati.
    scelte.ger = {}
  }
  ridisegnaTutto()
}
const salvaGerarchia = (g) => (g === undefined ? ridisegnaTutto() : chiedeGerarchia('regia.gerarchia.salva', { gerarchia: g }, T.gerarchia.failed))
const salvaTeam = (team) => (team ? chiedeGerarchia('regia.team.salva', { team }, T.gerarchia.teamsFailed) : ridisegnaTutto())
/** `null` da una modifica vuol dire «non si può»: allora non si salva niente e la vista torna com'era. */
const oNiente = (g) => (g === null ? undefined : g)

async function gestoGerarchia(d) {
  if (!quadro) return
  const i = Number(d.i)
  if (d.ger === 'preset') return salvaGerarchia(GER.presetTreLivelli(quadro))
  if (d.ger === 'via') return salvaGerarchia(null)
  if (d.ger === 'aggiungi') return salvaGerarchia(oNiente(GER.livelloAggiunto(quadro)))
  if (d.ger === 'togli') return salvaGerarchia(oNiente(GER.livelloTolto(quadro, i)))
  if (d.ger === 'su') return salvaGerarchia(oNiente(GER.livelloSpostato(quadro, i, i - 1)))
  if (d.ger === 'giu') return salvaGerarchia(oNiente(GER.livelloSpostato(quadro, i, i + 1)))
  if (d.ger === 'team-auto') return salvaTeam([])
  if (d.ger === 'annulla') {
    scelte.ger = {}
    return disegna()
  }
  if (d.ger === 'anteprima') {
    scelte.ger = { attesa: true }
    disegna()
    let r
    try {
      r = await api.plugin.request('regia.gerarchia.applica', {})
    } catch (errore) {
      r = { errore: errore?.code || errore?.message || T.pannello.errorWord }
    }
    scelte.ger = r && Array.isArray(r.regole) && typeof r.impronta === 'string' ? { anteprima: r } : { errore: T.gerarchia.applyFailed(r?.errore || T.pannello.errorWord) }
    disegna()
    inVista($('ger-anteprima'))
    return
  }
  if (d.ger === 'conferma') {
    // Un secondo clic mentre parte non fa niente.
    if (scelte.ger.invio || !scelte.ger.anteprima || scelte.ger.anteprima.impronta !== d.id) return
    scelte.ger = { ...scelte.ger, invio: true }
    disegna()
    let r
    try {
      r = await api.plugin.request('regia.gerarchia.applica', { conferma: d.id }, { timeoutMs: ATTESA_APPLICA_MS })
    } catch (errore) {
      r = { errore: errore?.code === 'timeout' ? T.pannello.workerSlow : errore?.code || errore?.message || T.pannello.errorWord }
    }
    scelte.ger = r && Array.isArray(r.esiti) ? { esiti: r.esiti } : { errore: T.gerarchia.applyFailed(r?.errore || T.pannello.errorWord) }
    disegna()
    void carica()
  }
}

// I campi della vista Hierarchy: il nome di un team o di un livello, il team o il livello di un bot, una regola.
document.addEventListener('change', (evento) => {
  const el = evento.target instanceof Element && 'gerCampo' in evento.target.dataset ? evento.target : null
  if (!el || !quadro) return
  const d = el.dataset
  if (d.gerCampo === 'team-nome') void salvaTeam(GER.teamRinominato(quadro, d.id, el.value))
  else if (d.gerCampo === 'team-bot') void salvaTeam(GER.botSpostato(quadro, d.id, el.value))
  // Il lead di un gruppo di Orca: uno dei suoi bot, o (vuoto) il primo nell'ordine di Orca. Si salva nel plugin, non in Orca.
  else if (d.gerCampo === 'gruppo-lead') void chiedeGerarchia('regia.gruppo.lead', { team: d.id, bot: el.value || null }, T.gerarchia.leadFailed)
  else if (d.gerCampo === 'livello-nome') void salvaGerarchia(oNiente(GER.livelloRinominato(quadro, Number(d.i), el.value)))
  else if (d.gerCampo === 'livello-di') void salvaGerarchia(oNiente(GER.botNelLivello(quadro, d.id, Number(el.value))))
  else if (d.gerCampo === 'regola') void salvaGerarchia(oNiente(GER.regolaCambiata(quadro, d.id, el.type === 'checkbox' ? el.checked : el.value)))
})

// ---------- la board: trascinare una carta su e giù ne cambia la fascia, cioè la priorità in Regia ----------
// Pointer events (mouse, penna e dito) e non il drag HTML5, che nei pannelli di Orca non è affidabile. Col mouse si
// trascina da tutta la carta, tranne i tasti e la domanda (lì si seleziona il testo), e anche dalla riga di una carta
// compatta, che è un tasto: senza muoversi è un clic e la apre; col dito dalla presa, così il
// resto della carta fa scorrere la pagina. Che cosa succede al rilascio lo dice board.js (`posata`): un'altra fascia
// della sua colonna è `regia.priorita`, per la stessa strada del menu P; un'altra colonna non sposta niente, e una
// riga sulla carta dice perché. Finché la carta è in mano `disegna` non tocca la pagina.
let appenaTrascinato = false
let timerNota = 0
const DURA_NOTA = 9000
const SOGLIA_TRASCINO = 6
const cartaDi = (bersaglio) => (bersaglio instanceof Element ? bersaglio.closest('.kc[data-trascina]') : null)
const colonnaDi = (el) => (el ? el.closest('.kb-col[data-col]') : null)
/** La riga che dice perché la carta non si è mossa: resta qualche secondo, o finché si fa altro sulla board. */
function notaBoard(nota) {
  clearTimeout(timerNota)
  scelte.notaBoard = nota
  if (nota) timerNota = setTimeout(() => { scelte.notaBoard = null; disegna() }, DURA_NOTA)
}
/** L'esito di un trascinamento o di Alt+freccia su una carta: la priorità nuova, o la riga che dice perché no. */
function esitoBoard(uid, anche, esito) {
  if (!esito || esito.fa === 'priorita') notaBoard(null)
  if (!esito) return void disegna()
  if (esito.fa === 'priorita') return void cambiaPriorita(uid, esito.p, anche).then(() => mostraCarta(uid))
  // Posata su una colonna in cui il bot la può portare: la carta mostra il messaggio e chiede conferma. Niente parte da qui.
  if (esito.fa === 'sposta') return void chiediMossa(uid, esito.mossa)
  notaBoard({ uid, ...esito })
  scelte.menuP = ''
  disegna()
}
// ---------- la board, «ask the bot»: chiedere al bot che ha l'item di spostarlo ----------
// Due passi, come «Ask the bots to set it»: l'anteprima (il worker prepara il messaggio, non parte niente) e la conferma,
// che porta l'impronta dell'anteprima vista. La conferma sta dentro la carta. Regia non sposta la carta: resta dov'è con
// «asked … · not moved yet», e cambia colonna quando il quadro dice che il bot ha cambiato lo stato.
// La conferma non si dà mai con lo stesso gesto che la apre: «Send» nasce spento, e si accende dopo un momento, mai sotto
// un mouse che dall'apertura non si è mosso (board.js: `puoArmare`, `clicConferma`). La pagina non scorre da sola per
// mostrare la conferma, se non quando è tutta fuori dalla finestra.
const puntatore = { x: -1, y: -1, tipo: '' }
let timerConferma = 0
let daArmare = ''
function segnaPuntatore(evento) {
  Object.assign(puntatore, { x: evento.clientX, y: evento.clientY, tipo: evento.pointerType || 'mouse' })
  if (daArmare) armaConferma(daArmare)
}
document.addEventListener('pointermove', segnaPuntatore, true)
document.addEventListener('pointerdown', segnaPuntatore, true)
/** Accende «Send», se si può; altrimenti aspetta: il tempo che manca, o che il mouse si muova da sopra il tasto. */
function armaConferma(uid) {
  const s = scelte.sposta
  if (!s || s.uid !== uid || !s.anteprima || s.pronta || s.invio) return void (daArmare = '')
  const manca = s.vistaIl + BOARD.ATTESA_CONFERMA_MS - performance.now()
  if (manca > 0) {
    clearTimeout(timerConferma)
    timerConferma = setTimeout(() => armaConferma(uid), manca + 5)
    return
  }
  const tasto = conChiave('kcy:' + uid)
  if (!BOARD.puoArmare(s, performance.now(), puntatore, s.puntatore, tasto ? tasto.getBoundingClientRect() : null)) return void (daArmare = uid)
  daArmare = ''
  scelte.sposta = { ...s, pronta: true }
  disegna()
}
/** La conferma aperta su una carta che non si vede (dopo un trascinamento la pagina può essere altrove): si porta in vista il suo inizio. Se si vede anche solo in parte, la pagina resta ferma. */
function mostraConferma(uid) {
  const riquadro = conChiave('kcf:' + uid)
  if (riquadro && BOARD.fuoriVista(riquadro.getBoundingClientRect(), innerHeight)) inVista(riquadro.querySelector('.kc-conferma-t') || riquadro, 'center', 'auto')
}
const fuocoMossa = (uid) => (conChiave('kcf:' + uid) || conChiave('kcs:' + uid))?.focus({ preventScroll: true })
/** Il primo passo, da un rilascio o dal tasto sulla carta: chiede l'anteprima e apre la conferma sulla carta. */
async function chiediMossa(uid, mossa) {
  if (typeof uid !== 'string' || !uid || !Object.hasOwn(BOARD.MOSSE, mossa) || !BOARD.puoChiedere(quadro, puo('regia.sposta'))) return
  // Mentre un messaggio parte non se ne prepara un altro.
  if (scelte.sposta && scelte.sposta.invio) return
  notaBoard(null)
  scelte.menuP = ''
  daArmare = ''
  scelte.sposta = { uid, mossa }
  disegna()
  mostraConferma(uid)
  fuocoMossa(uid)
  let r
  try {
    r = await api.plugin.request('regia.sposta', { uid, mossa })
  } catch (errore) {
    r = { stato: 'errore', motivo: T.board.ask.noPreview(errore?.code || errore?.message || T.pannello.errorWord) }
  }
  // Intanto la conferma può essere stata chiusa, o aperta per un'altra carta: questa risposta non serve più.
  const s = scelte.sposta
  if (!s || s.uid !== uid || s.mossa !== mossa || s.anteprima || s.invio || s.errore) return
  if (r && typeof r.impronta === 'string' && typeof r.oggetto === 'string' && typeof r.corpo === 'string' && r.uid === uid && r.mossa === mossa) scelte.sposta = { uid, mossa, anteprima: r, vistaIl: performance.now(), puntatore: { x: puntatore.x, y: puntatore.y } }
  else if (r && r.stato === 'inviata') {
    // Era già stata chiesta (da un altro pannello, o un attimo fa): il quadro nuovo lo dice sulla carta.
    scelte.sposta = null
    return void (await carica())
  } else scelte.sposta = { uid, mossa, errore: r?.motivo || T.board.ask.noPreview(T.pannello.errorWord) }
  disegna()
  mostraConferma(uid)
  fuocoMossa(uid)
  // «Send» è comparso adesso, spento: si accende tra un momento.
  if (scelte.sposta.anteprima) armaConferma(uid)
}
/** Il secondo passo: «Send» manda la conferma con l'impronta dell'anteprima vista; «Cancel» chiude senza mandare niente. */
async function confermaMossa(d, colpi = 1) {
  const s = scelte.sposta
  if (!s) return
  if (d.boardConferma !== 'si') {
    // Mentre parte non si annulla: il messaggio è già in viaggio.
    if (s.invio) return
    scelte.sposta = null
    disegna()
    return void conChiave('kcs:' + s.uid)?.focus({ preventScroll: true })
  }
  // Un secondo clic mentre parte non fa niente; vale solo l'anteprima che si sta leggendo; e non vale un clic arrivato
  // prima che «Send» si accendesse, o che è il secondo di un doppio clic.
  if (!BOARD.clicConferma(s, d.id, performance.now(), colpi)) return
  scelte.sposta = { ...s, invio: true }
  disegna()
  let r
  try {
    r = await api.plugin.request('regia.sposta', { uid: s.uid, mossa: s.mossa, conferma: d.id }, { timeoutMs: ATTESA_APPLICA_MS })
  } catch (errore) {
    // Il worker non ha risposto: il messaggio può essere partito lo stesso, e lo si dice.
    r = { stato: 'errore', motivo: T.board.ask.noAnswer(errore?.code === 'timeout' ? T.pannello.workerSlow : errore?.code || errore?.message || T.pannello.errorWord) }
  }
  scelte.sposta = r && r.stato === 'inviata' ? null : { uid: s.uid, mossa: s.mossa, errore: r?.motivo || T.board.ask.noAnswer(T.pannello.errorWord) }
  // Il quadro nuovo porta «asked … · not moved yet» sulla carta, che resta dov'è (o l'item com'è adesso, se era cambiato).
  await carica()
  mostraCarta(s.uid, false)
  fuocoMossa(s.uid)
}

/** Dopo un cambio di fascia la carta è altrove nella colonna: la si porta in vista e la si fa notare. */
function mostraCarta(uid, nota = true) {
  const riga = [...document.querySelectorAll('.kc[data-riga]')].find((x) => x.dataset.riga === uid)
  if (!riga) return
  inVista(riga)
  if (nota) lampo(riga)
}
/** La fascia della sua colonna sotto il puntatore (`BOARD.fasciaSotto`): quella che tocca, o la più vicina nel filo tra due. */
function bandaSotto(colonna, y) {
  const bande = [...colonna.querySelectorAll('.kb-banda')].map((el) => ({ el, r: el.getBoundingClientRect() })).filter((b) => b.r.height > 0)
  const p = BOARD.fasciaSotto(y, bande.map((b) => ({ banda: Number(b.el.dataset.banda), su: b.r.top, giu: b.r.bottom })))
  return p === null ? null : bande.find((b) => Number(b.el.dataset.banda) === p).el
}
/**
 * Parte il trascinamento. Falso se non c'è più niente in mano: tra la pressione e il primo movimento un giro può aver
 * ridisegnato la colonna, e il nodo premuto può essere diventato la carta di un altro item (`rattoppa` cambia gli
 * attributi dello stesso nodo). Vale l'item della pressione: lo si richiede al quadro e si ritrova la sua carta per uid.
 */
function avviaTrascino() {
  const t = trascino
  if (!t.board.isConnected) return false
  const vivo = BOARD.ancoraInMano(quadro, { uid: t.uid, colonna: t.colonna.dataset.col })
  const carta = vivo ? [...t.board.querySelectorAll('.kc[data-trascina]')].find((c) => c.dataset.riga === vivo.uid) : null
  if (!carta || !colonnaDi(carta) || colonnaDi(carta).dataset.col !== vivo.colonna) return false
  // Con «ask the bot» acceso la carta può essere chiesta in un'altra colonna: quella della sua mossa resta accesa.
  Object.assign(t, { carta, colonna: colonnaDi(carta), fascia: vivo.fascia, anche: vivo.anche, chiedi: BOARD.puoChiedere(quadro, puo('regia.sposta')), item: vivo.item, aperta: vivo.aperta, server: vivo.server })
  const r = t.carta.getBoundingClientRect()
  t.attivo = true
  // La riga rimasta da un trascinamento di prima se ne va al prossimo disegno, cioè al rilascio.
  notaBoard(null)
  // La carta ritrovata può non essere più sotto il puntatore: la copia si prende comunque da dove si è premuto.
  t.dx = Math.min(Math.max(t.x0 - r.left, 0), r.width)
  t.dy = Math.min(Math.max(t.y0 - r.top, 0), r.height)
  nascondiFumetto()
  // La carta in mano è una copia che segue il puntatore; quella vera resta al suo posto, sbiadita.
  const f = t.carta.cloneNode(true)
  f.classList.add('kc-fantasma')
  f.removeAttribute('data-riga')
  f.removeAttribute('data-trascina')
  for (const x of f.querySelectorAll('[data-k], [id]')) { x.removeAttribute('data-k'); x.removeAttribute('id') }
  f.setAttribute('aria-hidden', 'true')
  f.style.width = `${r.width}px`
  const dice = document.createElement('p')
  dice.className = 'kc-dice'
  dice.hidden = true
  f.append(dice)
  t.board.parentElement.append(f)
  // Dove sta lo zero della copia: un antenato può fare da riferimento alle posizioni fisse (il contenitore del pannello).
  const zero = f.getBoundingClientRect()
  t.ox = zero.left
  t.oy = zero.top
  t.fantasma = f
  t.dice = dice
  document.documentElement.classList.add('trascina')
  getSelection()?.removeAllRanges()
  t.board.classList.add('trascina')
  t.colonna.classList.add('origine')
  const ammesse = BOARD.colonneAmmesse({ colonna: vivo.colonna, chiedi: t.chiedi, item: t.item, server: t.server })
  for (const c of t.board.querySelectorAll('.kb-col[data-col]')) if (c !== t.colonna && ammesse.includes(c.dataset.col)) c.classList.add('ammessa')
  t.carta.classList.add('via')
  // Le fasce vuote della colonna si sono aperte per ricevere la carta, e hanno spinto giù quella vera: la pagina la segue,
  // così resta sotto il puntatore e la fascia in cui sta è quella che si vede lì.
  scrollBy(0, Math.round(t.carta.getBoundingClientRect().top - r.top))
  // Il puntatore resta della carta anche fuori dal pannello: il rilascio arriva comunque.
  try { t.carta.setPointerCapture(t.pid) } catch { /* un puntatore già lasciato: il rilascio è arrivato o arriva */ }
  return true
}
function muoviTrascino(x, y) {
  const t = trascino
  t.fantasma.style.transform = `translate(${Math.round(x - t.dx - t.ox)}px, ${Math.round(y - t.dy - t.oy)}px)`
  // Vicino ai bordi la pagina scorre: una colonna è spesso più alta del pannello.
  // Col puntatore catturato i movimenti e il rilascio arrivano anche da fuori dalla finestra: lì la carta non è posata
  // su niente, e torna al suo posto.
  const dentro = BOARD.nellaFinestra(x, y, innerWidth, innerHeight)
  if (dentro && y < 70) scrollBy(0, -14)
  else if (dentro && y > innerHeight - 60) scrollBy(0, 14)
  for (const n of t.board.querySelectorAll('.su')) n.classList.remove('su')
  const sotto = dentro ? document.elementFromPoint(x, y) : null
  let colonna = sotto && t.board.contains(sotto) ? colonnaDi(sotto) : null
  // Sotto una colonna corta c'è il vuoto della board: vale la colonna che sta in quella striscia, fin dove arriva la finestra.
  if (!colonna && dentro && y >= t.board.getBoundingClientRect().top) colonna = [...t.board.querySelectorAll('.kb-col[data-col]')].find((c) => { const r = c.getBoundingClientRect(); return r.width > 0 && x >= r.left && x <= r.right }) || null
  let su = null
  if (colonna === t.colonna) {
    // Nella sua colonna conta la fascia sotto il puntatore; sulla testata, su un gruppo chiuso o nel vuoto sotto, nessuna.
    const banda = bandaSotto(colonna, y)
    if (banda) { banda.classList.add('su'); su = { colonna: colonna.dataset.col, banda: Number(banda.dataset.banda) } }
  } else if (colonna) {
    colonna.classList.add('su')
    su = { colonna: colonna.dataset.col }
  }
  t.esito = BOARD.posata({ colonna: t.colonna.dataset.col, fascia: t.fascia, chiedi: t.chiedi, item: t.item, aperta: t.aperta, server: t.server }, su)
  const { dice, si } = BOARD.diceTrascino(t.esito)
  t.dice.textContent = dice
  t.dice.hidden = !dice
  t.dice.classList.toggle('no', !si)
}
/** Via la copia e i segni del trascinamento. Dà quello che era in mano; la pagina è di nuovo di `disegna`. */
function finisciTrascino() {
  const t = trascino
  trascino = null
  if (!t || !t.attivo) return t
  t.fantasma?.remove()
  document.documentElement.classList.remove('trascina')
  t.board.classList.remove('trascina')
  for (const n of t.board.querySelectorAll('.su, .origine, .via, .ammessa')) n.classList.remove('su', 'origine', 'via', 'ammessa')
  try { t.carta.releasePointerCapture(t.pid) } catch { /* già lasciato */ }
  return t
}
function annullaTrascino() {
  const t = finisciTrascino()
  if (t && t.attivo) disegna()
}
document.addEventListener('pointerdown', (evento) => {
  if (trascino) annullaTrascino()
  if (evento.button !== 0 || !evento.isPrimary || vista !== 'coda' || scelte.modo !== 'board' || !puo('regia.priorita')) return
  const carta = cartaDi(evento.target)
  if (!carta || evento.target.closest('.fp-menu')) return
  const presa = evento.target.closest('[data-board-presa]')
  if (!presa && (evento.pointerType !== 'mouse' || evento.target.closest('button:not(.kc-riga-apre), a, select, input, textarea, label, .kc-q, .kc-conferma'))) return
  const colonna = colonnaDi(carta), board = carta.closest('[data-board]')
  if (!colonna || !board) return
  trascino = { carta, colonna, board, uid: carta.dataset.riga, anche: String(carta.dataset.anche || '').split(' ').filter(Boolean), fascia: Number(carta.dataset.fascia), pid: evento.pointerId, x0: evento.clientX, y0: evento.clientY, attivo: false, esito: null, daRifare: false }
})
document.addEventListener('pointermove', (evento) => {
  const t = trascino
  if (!t || evento.pointerId !== t.pid) return
  if (!t.attivo) {
    if (Math.hypot(evento.clientX - t.x0, evento.clientY - t.y0) < SOGLIA_TRASCINO) return
    // Un giro arrivato tra la pressione e il primo movimento può aver cambiato la colonna: si parte solo con l'item premuto.
    if (!avviaTrascino()) return void (trascino = null)
  }
  evento.preventDefault()
  muoviTrascino(evento.clientX, evento.clientY)
})
document.addEventListener('pointerup', (evento) => {
  const t = trascino
  if (!t || evento.pointerId !== t.pid) return
  if (!t.attivo) return void (trascino = null)
  muoviTrascino(evento.clientX, evento.clientY)
  finisciTrascino()
  // Il clic che il browser manda dopo il rilascio non è un clic sulla carta.
  appenaTrascinato = true
  setTimeout(() => { appenaTrascinato = false }, 0)
  // Mentre la carta era in mano il quadro può essere cambiato: se l'item non è più una carta di quella colonna non parte niente.
  const vivo = BOARD.ancoraInMano(quadro, { uid: t.uid, colonna: t.colonna.dataset.col })
  // Una mossa da chiedere al bot vale solo se adesso l'item è ancora un item senza una richiesta aperta.
  const esito = vivo && t.esito && t.esito.fa === 'sposta' && (!vivo.item || vivo.aperta) ? null : t.esito
  esitoBoard(t.uid, vivo ? vivo.anche : [], vivo ? esito : null)
})
document.addEventListener('pointercancel', (evento) => { if (trascino && evento.pointerId === trascino.pid) annullaTrascino() })
addEventListener('blur', () => trascino && annullaTrascino())
// Dalla tastiera lo stesso gesto: Alt+↑ e Alt+↓ con il fuoco dentro una carta (sul suo segno P, per esempio).
document.addEventListener('keydown', (evento) => {
  if (!evento.altKey || evento.ctrlKey || evento.metaKey || (evento.key !== 'ArrowUp' && evento.key !== 'ArrowDown')) return
  if (vista !== 'coda' || scelte.modo !== 'board' || !puo('regia.priorita') || trascino) return
  const carta = cartaDi(evento.target)
  if (!carta || evento.target.closest('input, textarea, select')) return
  const esito = BOARD.colTasto(Number(carta.dataset.fascia), evento.key)
  if (!esito) return
  evento.preventDefault()
  esitoBoard(carta.dataset.riga, String(carta.dataset.anche || '').split(' ').filter(Boolean), esito)
})

// Trascinare: un bot su un livello lo mette lì; un livello su un altro ne prende il posto. Da tastiera le stesse
// cose si fanno col menu del bot e coi tasti ↑ ↓ del livello.
let trascinato = null
const bersaglioLivello = (evento) => (evento.target instanceof Element ? evento.target.closest('[data-livello]') : null)
const pulisciSopra = () => { for (const x of document.querySelectorAll('.livello.sopra')) x.classList.remove('sopra') }
document.addEventListener('dragstart', (evento) => {
  const t = evento.target instanceof Element ? evento.target : null
  // Dentro un campo di testo si seleziona, non si trascina.
  if (!t) return
  if (t.closest('input, select')) return void evento.preventDefault()
  const bot = t.closest('[data-ger-bot]'), livello = t.closest('[data-livello][draggable="true"]')
  trascinato = bot ? { bot: bot.dataset.gerBot } : livello ? { livello: Number(livello.dataset.livello) } : null
  if (!trascinato) return
  evento.dataTransfer?.setData('text/plain', bot ? bot.dataset.gerBot : `level ${trascinato.livello}`)
  if (evento.dataTransfer) evento.dataTransfer.effectAllowed = 'move'
  ;(bot || livello).classList.add('in-mano')
})
document.addEventListener('dragover', (evento) => {
  const su = trascinato ? bersaglioLivello(evento) : null
  if (!su) return
  const n = Number(su.dataset.livello)
  // Sul primo livello (chi usa il pannello) non si posa niente; un livello non va tra i bot senza livello.
  if (n === 0 || (trascinato.livello !== undefined && n < 1)) return
  evento.preventDefault()
  if (!su.classList.contains('sopra')) {
    pulisciSopra()
    su.classList.add('sopra')
  }
})
document.addEventListener('drop', (evento) => {
  const su = trascinato ? bersaglioLivello(evento) : null
  const preso = trascinato
  trascinato = null
  pulisciSopra()
  if (!su || !preso || !quadro) return
  evento.preventDefault()
  const n = Number(su.dataset.livello)
  if (preso.bot) void salvaGerarchia(oNiente(GER.botNelLivello(quadro, preso.bot, n)))
  else void salvaGerarchia(oNiente(GER.livelloSpostato(quadro, preso.livello, n)))
})
document.addEventListener('dragend', () => {
  trascinato = null
  pulisciSopra()
  for (const x of document.querySelectorAll('.in-mano')) x.classList.remove('in-mano')
})

document.addEventListener('click', async (evento) => {
  // Il clic che il browser manda dopo aver posato una carta della board non è un clic: non apre e non preme niente.
  if (appenaTrascinato) return void (appenaTrascinato = false)
  // Il lucchetto, la stanza Sandbox, «N in sandbox» e «N blocked» aprono la scheda di quella prova; un altro
  // clic sullo stesso, o la ✕, la chiude. Viene prima di tutto: un lucchetto può stare dentro un altro tasto.
  const sbx = evento.target instanceof Element ? evento.target.closest('[data-prova]') : null
  if (sbx) {
    // Il clic è del lucchetto: il tasto che gli sta attorno non c'entra.
    mira.dimentica()
    nascondiFumetto()
    chiudiTab()
    const id = sbx.dataset.prova
    scelte.prova = scelte.prova === id ? '' : id
    if (scelte.prova) {
      scelte.scelto = ''
      tentativi.delete(scelte.prova)
      chiestoIl.delete(scelte.prova)
    }
    disegna()
    if (scelte.prova) inVista($('scheda-prova'))
    return
  }
  const el = evento.target instanceof Element ? premuto(evento.target) : null
  // La pagina si è mossa tra la mira e il clic: non parte niente, e accanto al tasto si legge «click again».
  if (el && mira.ferma(el, evento)) return
  // Un clic fuori dal tabellone richiude il suo elenco; uno dentro (una riga, «show in Office») pure, dopo aver fatto il suo.
  const fuori = !(evento.target instanceof Element && evento.target.closest('#tabellone'))
  if ((tab.fisso || tab.sopra) && (fuori || (el && !('tab' in el.dataset)))) {
    chiudiTab()
    if (!el) disegna()
  }
  if (!el) return
  const d = el.dataset
  nascondiFumetto()
  if ('scelta' in d) {
    await scegli(d, evento)
  } else if ('boardSposta' in d) {
    // Il tasto della mossa sulla carta: lo stesso gesto del trascinamento, senza trascinare.
    await chiediMossa(d.uid, d.boardSposta)
  } else if ('boardConferma' in d) {
    await confermaMossa(d, evento.detail)
  } else if ('codaModo' in d) {
    // La fila unica, la board o le corsie di prima: la scelta si ricorda. Se lo storage non risponde, vale finché il pannello resta aperto.
    scelte.modo = V.modoCoda(d.codaModo)
    // Una conferma di «ask the bot» rimasta aperta sulla board non resta in sospeso quando si passa a un altro modo.
    if (scelte.modo !== 'board' && scelte.sposta && !scelte.sposta.invio) scelte.sposta = null
    // La scheda «Done» c'è solo nella board: tornando alla lista si riparte dalla prima.
    if (scelte.modo !== 'board' && scelte.scheda === 'fatti') {
      scelte.scheda = 'tu'
      ricorda('coda.filtri', 'scheda')
    }
    scelte.menuP = ''
    disegna()
    void api.storage?.set(CHIAVE_MODO, scelte.modo).catch(() => {})
  } else if ('filaScheda' in d) {
    scelte.scheda = d.filaScheda
    scelte.menuP = ''
    disegna()
    ricorda('coda.filtri', 'scheda')
  } else if ('filaBot' in d) {
    // Un clic su una foto restringe la fila a quel bot; un altro sulla stessa, o su «everyone», la riapre.
    scelte.botFila = scelte.botFila === d.filaBot ? '' : d.filaBot
    scelte.menuP = ''
    disegna()
    ricorda('coda.filtri', 'botFila')
  } else if ('filaRiga' in d) {
    // Le prime due righe partono aperte: aprire e chiudere a mano si ricorda per riga, finché il pannello resta aperto.
    const aperta = el.getAttribute('aria-expanded') === 'true'
    scelte.aperte = aperta ? scelte.aperte.filter((u) => u !== d.filaRiga) : [...scelte.aperte.filter((u) => u !== d.filaRiga), d.filaRiga]
    scelte.richiuse = aperta ? [...scelte.richiuse.filter((u) => u !== d.filaRiga), d.filaRiga] : scelte.richiuse.filter((u) => u !== d.filaRiga)
    disegna()
  } else if ('filaInviate' in d) {
    scelte.inviateAperte = !scelte.inviateAperte
    disegna()
  } else if (gestoBoard(d)) {
    // La colonna «Done», il gruppo dei rinviati, «clear filters»: filtri e gruppi aperti, niente parte.
  } else if ('filaPSet' in d) {
    await cambiaPriorita(d.filaPSet, d.p === '' ? null : Number(d.p), String(d.anche || '').split(' ').filter(Boolean))
  } else if ('filaP' in d) {
    scelte.menuP = scelte.menuP === d.filaP ? '' : d.filaP
    disegna()
  } else if ('filaVai' in d) {
    vaiARiga(d.filaVai)
  } else if ('filaChiedi' in d) {
    await gestoChiedi(d)
  } else if ('ger' in d) {
    await gestoGerarchia(d)
  } else if ('scavalco' in d) {
    // Il cartellino di chi ha scavalcato: un clic tiene accesa la sua linea nell'albero, un altro la spegne.
    scelte.scavalco = scelte.scavalco === d.scavalco ? '' : d.scavalco
    disegna()
  } else if ('tab' in d) {
    // Un numero del tabellone: il clic (o il tocco) apre e fissa l'elenco dei suoi agenti, un altro lo chiude.
    tab.fisso = tab.fisso === d.tab ? '' : d.tab
    tab.sopra = ''
    disegna()
  } else if (el.id === 'aggiorna') {
    el.disabled = true
    await carica('regia.aggiorna')
    el.disabled = false
  } else if (d.vista) {
    apriVista(d.vista)
    // Dal diagramma si arriva all'Ufficio anche già filtrato su chi aspetta.
    if ('stato' in d) {
      scelte.stato = d.stato
      // Dal tabellone anche per fornitore; da ogni altro punto il filtro del fornitore si toglie.
      scelte.fornitore = d.fornitore || ''
      ricorda('ufficio.filtro', 'stato', 'fornitore')
    }
    disegna()
    vaiA(0)
  } else if (d.vai) {
    vai(d.vai)
  } else if ('scegli' in d) {
    // Un clic su un avatar apre la sua scheda sotto la mappa; un altro clic, o la ✕, la chiude.
    scelte.scelto = scelte.scelto === d.scegli ? '' : d.scegli
    if (scelte.scelto) scelte.prova = ''
    disegna()
    if (scelte.scelto) inVista($('scheda-agente'))
  } else if ('ufficioLista' in d) {
    // La mappa o l'elenco: si ricorda, come il modo della Queue.
    scelte.lista = Boolean(d.ufficioLista)
    disegna()
    void api.storage?.set(CHIAVE_UFFICIO, scelte.lista ? 'lista' : 'mappa').catch(() => {})
  } else if ('filtroCoda' in d) {
    // «all» toglie anche il progetto; gli altri filtri si sommano alla corsia scelta.
    scelte.filtro = d.filtroCoda
    if (!d.filtroCoda) scelte.progetto = undefined
    disegna()
    ricorda('coda.filtri', 'filtro', ...(d.filtroCoda ? [] : ['progetto']))
  } else if ('corsia' in d) {
    scelte.chiuse = scelte.chiuse.includes(d.corsia) ? scelte.chiuse.filter((p) => p !== d.corsia) : [...scelte.chiuse, d.corsia]
    disegna()
    // Le corsie richiuse si ricordano. Se lo storage non risponde, valgono fino alla chiusura del pannello.
    void api.storage?.set(CHIAVE_CHIUSE, scelte.chiuse).catch(() => {})
  } else if (d.voce) {
    scelte.aperte = scelte.aperte.includes(d.voce) ? scelte.aperte.filter((u) => u !== d.voce) : [...scelte.aperte, d.voce]
    disegna()
  } else if ('filtroTipo' in d) {
    scelte.tipo = d.filtroTipo
    disegna()
    ricorda('flussi.tipo', 'tipo')
  } else if ('tutti' in d) {
    scelte.tutti = Boolean(d.tutti)
    disegna()
  } else if ('filtroStato' in d) {
    scelte.stato = d.filtroStato
    disegna()
    ricorda('ufficio.filtro', 'stato')
  } else if (d.apri) {
    disegna()
    await apriInOrca(d)
  }
  // «show all», «show everyone», «clear filters» se ne vanno insieme al filtro: chi li ha premuti da tastiera si ritrova sul
  // tasto che dice «tutti», non in cima alla pagina.
  if (d.fuoco && (!document.activeElement || document.activeElement === document.body)) conChiave(d.fuoco)?.focus({ preventScroll: true })
})

// Col mouse basta passare sopra un numero del tabellone; l'elenco resta finché il mouse è sul tabellone.
document.addEventListener('pointerover', (evento) => {
  if (evento.pointerType === 'touch') return
  const el = evento.target instanceof Element ? evento.target.closest('[data-tab]') : null
  if (!el || el.disabled || tab.sopra === el.dataset.tab) return
  tab.sopra = el.dataset.tab
  disegna()
})
$('tabellone').addEventListener('mouseleave', () => {
  if (!tab.sopra) return
  tab.sopra = ''
  disegna()
})

// Il filtro per progetto è un menu: una corsia sola, oppure tutte.
// Il menu «Send choices to» della Queue: il bot che riceve le scelte, salvato dal worker nello storage del
// plugin. Cambiarlo non manda niente; se il worker lo rifiuta, il menu torna com'era e lo si dice.
// I due menu della board: il progetto e il computer. Filtrano e basta: niente parte, e la scelta si ricorda.
document.addEventListener('change', (evento) => {
  const el = evento.target instanceof HTMLSelectElement && 'boardFiltro' in evento.target.dataset ? evento.target : null
  if (el) gestoBoard(el.dataset, el.value)
})

document.addEventListener('change', async (evento) => {
  const el = evento.target instanceof HTMLSelectElement && 'botScelte' in evento.target.dataset ? evento.target : null
  if (!el || !quadro) return
  el.disabled = true
  let r
  try {
    r = await api.plugin.request('regia.botScelte', { bot: el.value })
  } catch (errore) {
    r = { errore: errore?.code || errore?.message || T.pannello.errorWord }
  }
  if (r && 'invioScelte' in r) quadro = { ...quadro, invioScelte: r.invioScelte }
  else avviso(T.coda.menuFailed(r?.errore || T.pannello.errorWord))
  // Il menu si ridisegna sempre: col bot nuovo, o con quello di prima se non è cambiato.
  ultimo.vista = ''
  disegna()
})

document.addEventListener('change', (evento) => {
  const el = evento.target instanceof HTMLSelectElement && 'filtroProgetto' in evento.target.dataset ? evento.target : null
  if (!el) return
  scelte.progetto = el.value === '·tutti' ? undefined : el.value
  disegna()
  ricorda('coda.filtri', 'progetto')
})

// Il menu «Paired servers» in fondo alla Overview: quali server abbinati leggere, salvato dal worker nello storage
// del plugin. Cambiarlo non manda niente a nessun bot; il giro che il worker fa subito dopo porta i dati nuovi.
document.addEventListener('change', async (evento) => {
  const el = evento.target instanceof HTMLSelectElement && 'serverScelto' in evento.target.dataset ? evento.target : null
  if (!el || !quadro) return
  el.disabled = true
  let r
  try {
    r = await api.plugin.request('regia.server', { server: el.value })
  } catch (errore) {
    r = { errore: errore?.code || errore?.message || T.pannello.errorWord }
  }
  if (r && 'serverScelto' in r) {
    const { serverScelto: _, ...senza } = quadro
    quadro = r.serverScelto ? { ...senza, serverScelto: r.serverScelto } : senza
  } else avviso(T.server.failed(r?.errore || T.pannello.errorWord))
  // Il menu si ridisegna sempre: con la scelta nuova, o con quella di prima se non è cambiata.
  ultimo.vista = ''
  disegna()
})

// Da tastiera: i nodi del diagramma non sono <button>, quindi Invio e Spazio li premono qui.
document.addEventListener('keydown', (evento) => {
  if (evento.key === 'Escape') {
    if (trascino) annullaTrascino()
    else if (tab.fisso || tab.sopra) { chiudiTab(); disegna() }
    else if (scelte.prova) { scelte.prova = ''; disegna() }
    else if (scelte.scavalco) { scelte.scavalco = ''; disegna() }
    else if (BOARD.confermaInVista(scelte, vista)) {
      // La conferma di «ask the bot» si chiude senza mandare niente, e il fuoco torna sul tasto della mossa. Solo nella
      // board, dove si vede: nella lista Esc è del menu della priorità.
      const uid = scelte.sposta.uid
      scelte.sposta = null
      disegna()
      conChiave('kcs:' + uid)?.focus({ preventScroll: true })
    } else if (scelte.menuP) {
      // Il menu della priorità si richiude, e il fuoco torna sul segno P che l'ha aperto.
      const uid = scelte.menuP
      scelte.menuP = ''
      disegna()
      conChiave('fp:' + uid)?.focus({ preventScroll: true })
    }
    return nascondiFumetto()
  }
  if (evento.key !== 'Enter' && evento.key !== ' ') return
  const el = evento.target instanceof Element && evento.target.matches('[role="button"]:not(button)') ? evento.target : null
  if (!el) return
  evento.preventDefault()
  el.dispatchEvent(new MouseEvent('click', { bubbles: true }))
})

// ---------- chi ha scavalcato: la sua linea nell'albero, al passaggio del mouse e col fuoco da tastiera ----------
// Nell'albero dei team chi è fuori regola ha un cartellino sulla carta, e le sue linee stanno spente nello strato
// (viste.js: albero). Si accendono mentre il mouse è sulla sua carta o sul cartellino, e mentre uno dei due ha il
// fuoco della tastiera; il clic sul cartellino le tiene accese (`scelte.scavalco`, che disegna viste.js).
const scavalcoSotto = { mouse: '', fuoco: '' }
const scavalcoDi = (bersaglio) => {
  const el = bersaglio instanceof Element ? bersaglio.closest('[data-scavalca], [data-scavalco]') : null
  return el ? el.dataset.scavalca || el.dataset.scavalco || '' : ''
}
function mostraScavalchi() {
  for (const el of document.querySelectorAll('.fuori-di')) el.classList.toggle('sopra', el.dataset.fuori === scavalcoSotto.mouse || el.dataset.fuori === scavalcoSotto.fuoco)
}
function scavalcoCambia(da, bot) {
  if (scavalcoSotto[da] === bot) return
  scavalcoSotto[da] = bot
  mostraScavalchi()
}
document.addEventListener('pointerover', (evento) => { if (evento.pointerType !== 'touch') scavalcoCambia('mouse', scavalcoDi(evento.target)) })
document.addEventListener('pointerleave', () => scavalcoCambia('mouse', ''))
document.addEventListener('focusin', (evento) => scavalcoCambia('fuoco', evento.target instanceof Element && evento.target.matches(':focus-visible') ? scavalcoDi(evento.target) : ''))
document.addEventListener('focusout', () => scavalcoCambia('fuoco', ''))

// ---------- il riquadro al passaggio del mouse (e col fuoco da tastiera) ----------
// Il testo è in data-info, una riga per riga: la prima fa da titolo. Si scrive con textContent.
const fumetto = document.createElement('div')
fumetto.className = 'fumetto'
fumetto.setAttribute('role', 'tooltip')
fumetto.hidden = true
document.body.append(fumetto)
let sotto = null

function nascondiFumetto() {
  sotto = null
  fumetto.hidden = true
}
function mettiFumetto(x, y, sopraDi = y) {
  const l = fumetto.offsetWidth, a = fumetto.offsetHeight
  const giu = y + 16 + a <= innerHeight - 4
  fumetto.style.left = Math.max(4, Math.min(x + 12, innerWidth - l - 4)) + 'px'
  fumetto.style.top = Math.max(4, giu ? y + 16 : sopraDi - a - 10) + 'px'
}
function mostraFumetto(el) {
  if (sotto === el) return
  sotto = el
  fumetto.replaceChildren(...el.dataset.info.split('\n').map((riga, i) => {
    const r = document.createElement(i ? 'span' : 'b')
    r.textContent = riga
    if (riga.startsWith(T.click)) r.className = 'fa'
    return r
  }))
  fumetto.hidden = false
}
const conInfo = (bersaglio) => (bersaglio instanceof Element ? bersaglio.closest('[data-info]') : null)
document.addEventListener('pointermove', (evento) => {
  if (evento.pointerType === 'touch') return
  const el = conInfo(evento.target)
  if (!el) return void (sotto && !sotto.matches(':focus-visible') && nascondiFumetto())
  mostraFumetto(el)
  mettiFumetto(evento.clientX, evento.clientY)
})
document.addEventListener('pointerleave', nascondiFumetto)
document.addEventListener('focusin', (evento) => {
  const el = conInfo(evento.target)
  if (!el || !el.matches(':focus-visible')) return
  mostraFumetto(el)
  const r = el.getBoundingClientRect()
  mettiFumetto(r.left + r.width / 2 - fumetto.offsetWidth / 2 - 12, r.bottom - 8, r.top)
})
document.addEventListener('focusout', nascondiFumetto)
addEventListener('scroll', nascondiFumetto, { passive: true })

// A pagina nascosta (un'altra scheda, la finestra ridotta a icona, lo schermo spento) non si legge e non si
// disegna: un avviso di dati nuovi resta segnato, e al ritorno si richiede il quadro una volta.
let nascosta = document.visibilityState === 'hidden'
let arretrato = false
api.plugin.on('regia.cambiato', () => {
  if (nascosta) arretrato = true
  else void carica()
})

// Come nella prova 2: l'orologio in fondo. Il segno di chi lavora che gira (/ - \ |) lo fa il CSS (`.gira`), e
// con prefers-reduced-motion resta fermo.
// Il conto alla rovescia della cache scende ogni secondo; a zero la riga si ridisegna («fredda»).
// Con prefers-reduced-motion i numeri non scorrono: si aggiornano quando si ridisegna la vista.
const orologio = () => {
  $('orol').textContent = new Date().toTimeString().slice(0, 8)
  // «aggiornato 3 s fa»: l'età dei dati scorre ogni secondo, anche tra un quadro e l'altro.
  if (quadro) metti($('fonti'), V.fonti(quadro, Date.now()), 'fonti')
  if (fermo) return
  const ora = Date.now()
  let scaduta = false
  for (const el of document.querySelectorAll('[data-scade]')) {
    const resta = (Number(el.dataset.scade) - ora) / 1000
    if (resta <= 0) scaduta = true
    else el.textContent = V.conto(resta)
  }
  if (scaduta) disegna()
}
// I due timer della pagina: l'orologio, e ogni mezzo minuto un ridisegno («da 4 min», «tra 15 h» si aggiornano
// da soli, senza nuove letture). Girano solo a pagina visibile.
let timer = []
function avviaTimer() {
  fermaTimer()
  timer = [setInterval(orologio, 1000), setInterval(disegna, 30_000)]
}
function fermaTimer() {
  for (const t of timer) clearInterval(t)
  timer = []
}
function cambiaVisibilita() {
  nascosta = document.visibilityState === 'hidden'
  document.documentElement.classList.toggle('nascosta', nascosta)
  if (nascosta) return fermaTimer()
  avviaTimer()
  orologio()
  if (arretrato) {
    arretrato = false
    void carica()
  } else disegna()
}
document.addEventListener('visibilitychange', cambiaVisibilita)
orologio()
if (!nascosta) avviaTimer()
document.documentElement.classList.toggle('nascosta', nascosta)

// ---------- la lingua: si sceglie nel riquadro «preferences» ----------
// Le parole fisse della pagina (index.html le ha in inglese) si riscrivono a ogni cambio di lingua; il resto lo ridisegna `disegna`, che prende tutto da `T`.
function vestiPagina() {
  const scrivi = (id, testo) => { const el = $(id); if (el && el.textContent !== testo) el.textContent = testo }
  const titolo = document.querySelector('.barra h1')
  if (titolo && titolo.textContent !== T.pannello.heading) titolo.textContent = T.pannello.heading
  scrivi('aggiorna', T.pannello.refresh)
  if ($('aggiorna')) $('aggiorna').title = T.pannello.refreshTitle
  $('schede')?.setAttribute('aria-label', T.pannello.views)
  $('tabellone')?.setAttribute('aria-label', T.pannello.glance)
  for (const el of document.querySelectorAll('.scheletro')) el.textContent = T.pannello.reading
  if (!quadro) scrivi('scr', T.pannello.loading)
}
/** La lingua è cambiata: la pagina, il riquadro «preferences» e la vista si riscrivono, senza ricaricare. */
function linguaCambiata() {
  nascondiFumetto()
  vestiPagina()
  prefs?.lingua()
  disegna()
}
let lingue = null
lingue = avviaLingua(api, { cambiata: linguaCambiata })
vestiPagina()
async function cambiaLingua(scelta) {
  if (!lingue || scelta === lingue.attuale()) return
  const salva = lingue.scegli(scelta)
  linguaCambiata()
  const r = await salva
  if (r.ok) return
  // Non salvata: è tornata quella di prima, e lo si dice con le sue parole.
  linguaCambiata()
  avviso(T.lingua.failed(r.errore || T.pannello.errorWord))
}

// Il template di colore: si legge prima del primo disegno, così il pannello parte coi colori giusti. Una scelta fatta
// altrove (un'altra finestra del pannello) arriva da sola: il CSS cambia subito e, se il riquadro «preferences» è aperto,
// la sezione «colors» si ridisegna col radio giusto. Uno storage lento non tiene fermo il primo disegno più di 400 ms.
const colori = avviaColori(api, { cambiato: () => prefs?.ridisegna() })
// Lo stesso per la lingua scelta: se il worker tarda, si parte da quella del browser o del sistema, e la sua arriva dopo.
await Promise.race([Promise.all([colori.pronto, lingue.pronto]), new Promise((fatto) => setTimeout(fatto, 400))])

// Quello che il pannello ricorda, prima del primo disegno: così la Overview non lampeggia. Si legge tutto insieme, perché con
// uno storage lento le attese non si sommino. Una lettura che non riesce non toglie le altre: per la
// vista e i modi vale come una chiave che manca; per i filtri si rilegge prima di scriverci sopra.
const ricordato = async (chiave) => {
  try {
    return await api.storage?.get(chiave)
  } catch {
    return NON_LETTO
  }
}
const [salvata, ufficio, chiuse, modo, board, ...filtri] = await Promise.all([CHIAVE_VISTA, CHIAVE_UFFICIO, CHIAVE_CHIUSE, CHIAVE_MODO, CHIAVE_BOARD, ...Object.keys(RICORDATI)].map(ricordato))
// L'ultima vista guardata. Una scelta fatta intanto vince; una che non è una vista di questo pannello non conta.
if (vistaSalvata === undefined && typeof salvata === 'string' && Object.hasOwn(VISTE, salvata)) vista = vistaSalvata = daRimettere = salvata
// L'Office come lo si è lasciato: la mappa (il default) o l'elenco.
scelte.lista = ufficio === 'lista'
// Le corsie richiuse l'ultima volta.
if (Array.isArray(chiuse)) scelte.chiuse = chiuse.filter((p) => typeof p === 'string').slice(0, 60)
// La Queue come la si è lasciata: la fila unica (il default), la board o le corsie.
scelte.modo = V.modoCoda(modo)
// I filtri della board e la colonna «Done», come li si è lasciati. Quello che non è un testo corto si scarta.
Object.assign(scelte, BOARD.ricordate(board))
// I filtri delle viste e la scheda aperta della Queue. Un valore che il pannello non conosce vale «all». Quello che si è
// scelto intanto vince, e si unisce al resto: il bot e il progetto salvati non si perdono perché si è premuta una scheda.
Object.keys(RICORDATI).forEach((chiave, i) => {
  if (filtri[i] === NON_LETTO) return
  const lette = RICORDATI[chiave].lette(filtri[i])
  salvati.set(chiave, lette)
  for (const campo of Object.keys(lette)) if (!daSalvare.get(chiave)?.has(campo)) scelte[campo] = lette[campo]
  scriviFiltri(chiave)
})
filtriLetti = true
// Un altro pannello con lo stesso storage ha scelto una vista: questo resta dov'è, ma sa che quella ricordata è cambiata, e
// ripremere qui la scheda aperta la salva di nuovo. Lo stesso per i filtri: quelli a schermo non si muovono. Orca avvisa
// anche chi ha scritto: per questo si rilegge.
api.storage?.onDidChange?.((cambio) => {
  if (cambio?.key === CHIAVE_VISTA) void ricordato(CHIAVE_VISTA).then((v) => { vistaSalvata = v === NON_LETTO ? undefined : v ?? undefined })
  else if (Object.hasOwn(RICORDATI, cambio?.key)) void rileggi(cambio.key)
})

// Il tasto «preferences» della barra: una sezione per argomento (prefs.js), ognuna con le sue preferenze salvate.
const sezModelli = await sezioneModelli({ storage: api.storage, cambiate: (p, daFuori) => { prefModelli = p; disegna(); if (daFuori) prefs?.ridisegna() }, fallita: (perche) => avviso(T.prefs.failed(perche || T.pannello.errorWord)) })
prefModelli = sezModelli.pref
// La lingua, la prima: `cambiaLingua` riscrive tutto, riquadro compreso.
const linguaPref = {
  id: 'lingua',
  disegna: () => sezioneLingua(lingue.attuale(), T.lingua),
  cambia: (el) => {
    if (el.dataset.pref === 'lingua') void cambiaLingua(el.value)
    return false
  }
}
// La sezione «colors»: il template si vede subito (scegli lo mette su <html> prima di salvarlo), quindi il riquadro si
// ridisegna col radio nuovo; se il salvataggio non riesce torna quello di prima, il riquadro si rimette a posto e lo
// si dice.
const coloriPref = {
  id: 'colori',
  disegna: () => sezioneColori(colori.attuale(), T.colori),
  cambia: (el) => {
    if (el.dataset.pref !== 'colori') return false
    void colori.scegli(el.value).then((r) => {
      if (r.ok) return
      avviso(T.colori.failed(r.errore || T.pannello.errorWord))
      prefs?.ridisegna()
    })
    return true
  }
}
// La sezione «Orca groups»: l'interruttore che fa leggere i gruppi, i pin e l'ordine della barra di Orca. Lo salva il
// worker nello storage del plugin; il giro che fa subito dopo porta i gruppi (o toglie quelli di prima).
const gruppiPref = {
  id: 'gruppi',
  disegna: () => sezioneGruppi(quadro?.seguiOrca),
  cambia: (el) => {
    if (el.dataset.pref !== 'gruppi') return false
    const segui = el.checked
    void (async () => {
      let r
      try {
        r = await api.plugin.request('regia.gruppi', { segui })
      } catch (errore) {
        r = { errore: errore?.code || errore?.message || T.pannello.errorWord }
      }
      if (r && typeof r.seguiOrca === 'boolean') {
        if (quadro) quadro = { ...quadro, seguiOrca: r.seguiOrca }
      } else avviso(T.prefs.failed(r?.errore || T.pannello.errorWord))
      prefs?.ridisegna()
    })()
    return false
  }
}
// La sezione «Board»: l'interruttore «Ask the bot to move an item», solo dove il quadro lo porta. Lo salva il worker
// nello storage del plugin; acceso, la board mostra i tasti delle mosse. Non manda niente a nessun bot.
const spostaPref = {
  id: 'sposta',
  disegna: () => sezioneSposta(quadro?.chiediAlBot),
  cambia: (el) => {
    if (el.dataset.pref !== 'sposta') return false
    const acceso = el.checked
    void (async () => {
      let r
      try {
        r = await api.plugin.request('regia.sposta.acceso', { acceso })
      } catch (errore) {
        r = { errore: errore?.code || errore?.message || T.pannello.errorWord }
      }
      if (r && typeof r.chiediAlBot === 'boolean') {
        if (quadro) quadro = { ...quadro, chiediAlBot: r.chiediAlBot }
        if (!r.chiediAlBot) scelte.sposta = null
        disegna()
      } else avviso(T.prefs.failed(r?.errore || T.pannello.errorWord))
      prefs?.ridisegna()
    })()
    return false
  }
}
// La sezione «Setup»: la lista dell'avvio guidato si riapre o si nasconde da qui, e le righe d'aiuto tornano. Dove
// l'avvio non c'è la sezione non compare.
const avvioPref = {
  id: 'avvio',
  disegna: () => AV.sezioneAvvio(quadro),
  cambia: (el) => {
    if (el.dataset.pref === 'avvio') void AV.gesto({ avvio: el.checked ? 'mostra' : 'nascondi:pref' }, dipAvvio)
    return false
  }
}
prefs = montaPrefs({ tasto: $('prefs'), riquadro: $('pref-riquadro'), sezioni: [linguaPref, sezModelli.sezione, coloriPref, gruppiPref, spostaPref, avvioPref] })

// ---------- l'avvio guidato (avvio.js): i suoi clic, tutti qui ----------
// Ogni tasto dell'avvio porta `data-avvio`: il gesto sta in avvio.js, e qui ha solo i mezzi per chiedere al worker,
// ridisegnare e dire com'è andata. Niente parte verso un bot da qui: cambiano lo storage del plugin e, solo coi tasti
// che lo dicono, il bot che tiene la coda, il bot delle scelte, i server letti e i gruppi di Orca.
const dipAvvio = {
  chiedi: (nome, dati) => api.plugin.request(nome, dati),
  quadro: () => quadro,
  avvio: (a) => { if (quadro) quadro.avvio = a },
  ricarica: (nome) => carica(nome),
  dice: (testo) => avviso(testo),
  disegna: () => { disegna(); prefs?.ridisegna() },
  fuoco: (k) => (k === 'prefs' ? $('prefs') : conChiave(k))?.focus({ preventScroll: true })
}
/**
 * Riporta l'elemento con quella chiave all'altezza che aveva prima di un ridisegno (`alto`, dal bordo della finestra):
 * scorre il riquadro che lo contiene e che scorre (una colonna della board), o la pagina. Vero se alla fine è dov'era;
 * falso se non c'era abbastanza da scorrere (la pagina in cima, un pannello alto) ed è rimasto spostato.
 */
function tieniFermo(chiave, alto) {
  const el = conChiave(chiave)
  if (!el) return true
  const sposta = el.getBoundingClientRect().top - alto
  if (Math.abs(sposta) < 1) return true
  let fatto = false
  for (let p = el.parentElement; p && p !== document.body && !fatto; p = p.parentElement) {
    const scorre = getComputedStyle(p).overflowY
    if ((scorre === 'auto' || scorre === 'scroll') && p.scrollHeight > p.clientHeight) {
      p.scrollTop += sposta
      fatto = true
    }
  }
  if (!fatto) mira.scorre(() => scrollBy(0, sposta))
  return Math.abs(el.getBoundingClientRect().top - alto) < 2
}
/**
 * Una spiegazione col «Send» bloccato (l'opzione premuta si è spostata) si sblocca quando il puntatore si muove dal
 * punto del clic, o arriva un tasto: da lì vale solo l'attimo di sempre.
 */
function sbloccaSend(evento, tasto) {
  const bloccate = Object.entries(scelte.esiti).filter(([, es]) => es.stato === 'conferma' && es.blocco)
  if (!bloccate.length) return
  const mosso = ([, es]) => tasto || es.x === null || es.y === null || Math.hypot((evento.clientX ?? 0) - es.x, (evento.clientY ?? 0) - es.y) > 4
  const libere = bloccate.filter(mosso)
  if (!libere.length) return
  scelte.esiti = { ...scelte.esiti, ...Object.fromEntries(libere.map(([k, es]) => [k, { ...es, blocco: false }])) }
  disegna()
}
document.addEventListener('pointermove', (evento) => sbloccaSend(evento, false))
document.addEventListener('pointerdown', (evento) => sbloccaSend(evento, false))
document.addEventListener('keydown', (evento) => sbloccaSend(evento, true))
/** Gli esiti senza le spiegazioni del primo invio aperte. */
function senzaSpiegazioni(esiti) {
  return Object.fromEntries(Object.entries(esiti).filter(([, es]) => es.stato !== 'conferma'))
}
/**
 * Dopo un quadro nuovo: una spiegazione del primo invio resta aperta solo se la sua domanda è ancora quella su cui è
 * nata (stesso item, stessa impronta). Se è cambiata, o la voce non aspetta più, si chiude e lo si dice: si ricomincia
 * dal tasto dell'opzione, e nessun «Send» manda la domanda nuova. `prima`: gli esiti di prima; `vivi`: quelli rimasti.
 */
function spiegazioniVive(prima, vivi) {
  const aperte = Object.entries(prima).filter(([, es]) => es.stato === 'conferma')
  if (!aperte.length) return vivi
  const voci = quadro ? V.vociPerUid(quadro.coda) : new Map()
  const cambiate = aperte.filter(([k, es]) => !vivi[k] || (voci.get(es.uid)?.domanda?.impronta || '') !== es.impronta)
  if (!cambiate.length) return vivi
  avviso(T.avvio.first.changed)
  return Object.fromEntries(Object.entries(vivi).filter(([k]) => !cambiate.some(([c]) => c === k)))
}
async function clicAvvio(evento) {
  const el = evento.target instanceof Element ? evento.target.closest('[data-avvio]') : null
  if (!el || el.disabled) return
  const d = el.dataset
  if (d.avvio === 'non-mandare') {
    // La spiegazione del primo invio si chiude: niente è partito, e al prossimo clic su un'opzione torna.
    const voce = quadro ? V.vociPerUid(quadro.coda).get(d.uid) : undefined
    const multi = voce?.domanda?.domande?.[Number(d.q)]?.multi
    const { [V.chiaveScelta(d.uid, d.evento, Number(d.q), multi ? Number(d.o) : undefined)]: _, ...resto } = scelte.esiti
    scelte.esiti = resto
    avviso(T.avvio.first.notSent)
    disegna()
    return
  }
  await AV.gesto(d, dipAvvio)
}
document.addEventListener('click', clicAvvio)
// Il riquadro «preferences» ferma i suoi clic: la sezione «Setup» li sente qui.
$('pref-riquadro')?.addEventListener('click', clicAvvio)
document.addEventListener('change', (evento) => {
  const el = evento.target
  if (!(el instanceof Element)) return
  if ('avvioScelte' in el.dataset) AV.bozzaScelte(el.value, dipAvvio)
  // Il menu «another bot…» sceglie soltanto: l'impostazione la scrive il tasto che compare accanto.
  else if ('avvioAltro' in el.dataset) AV.bozzaAltro(el.value, dipAvvio)
})

// Il pannello si apre sull'ultima vista guardata; la prima volta sulla Panoramica, il diagramma dei flussi.
await carica()
