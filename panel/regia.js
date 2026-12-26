// La colla del pannello: chiede il quadro al worker, lo ridisegna quando cambia e inoltra i clic.
// Tutto l'HTML viene da viste.js. Il pannello non chiama mai la rete né la CLI: parla solo col worker.
import * as V from './viste.js'
import * as GER from './gerarchia.js'
import * as CHAT from './chat.js'
import { T } from './testi.js'
import { avviaColori, sezioneColori } from './colors.js'
import { conDatiScelti, sezioneAgenti } from './contesto.js'
import { sezioneModelli, PREF_MODELLI } from './models.js'
import { montaPrefs } from './prefs.js'
import { avviaLingua, interruttore } from './lingua.js'

const api = globalThis.orca
const $ = (id) => document.getElementById(id)
const VISTE = { panoramica: V.panoramica, chat: CHAT.chat, coda: V.coda, flussi: V.flussi, ufficio: V.ufficio, gerarchia: GER.gerarchia, contesto: V.contesto, incroci: V.incroci }

// Fermo: lo chiede il sistema («riduci movimento») oppure l'impostazione «Animations: off» del plugin, che
// arriva col quadro e mette la classe `fermo` sulla pagina (il CSS ferma tutto anche lì).
const diSistema = matchMedia('(prefers-reduced-motion: reduce)').matches
let fermo = diSistema
function animazioni(q) {
  fermo = diSistema || Boolean(q && q.fermo)
  document.documentElement.classList.toggle('fermo', fermo)
}

let quadro = null
// Il riquadro «[ prefs ]» (montato in fondo): un cambio di preferenza può arrivare prima che sia montato.
let prefs = null
let vista = 'panoramica'
// `aperte`: le voci della coda con la domanda aperta (per uid), così un ridisegno non le richiude.
// Della coda: `filtro` («oggi», «decidere», «corso»), `progetto` (una corsia sola; undefined: tutte) e
// `chiuse`, le corsie richiuse, che restano nello storage del plugin (storage:own) tra una volta e l'altra.
// Dell'Office: `lista` (l'elenco di schede al posto della mappa) e `scelto` (l'avatar con la scheda aperta).
// Della sandbox: `prova`, l'id della prova di cui è aperta la scheda (da qualsiasi vista).
// Della coda anche `esiti`: le scelte premute in questo pannello (copiate, in invio, non riuscite, cambiate), per
// V.chiaveScelta; quelle già inviate le sa il worker (`quadro.scelte`). Spariscono quando la domanda cambia
// o la voce esce dalla coda.
// Della vista Hierarchy: `ger`, cioè l'anteprima di «Apply to bots» (le regole come le manderebbe il worker), gli
// esiti dell'ultimo invio, e se una richiesta è in corso.
const scelte = { scavalco: '', lista: false, scelto: '', tipo: '', tutti: false, stato: '', fornitore: '', aperte: [], filtro: '', progetto: undefined, chiuse: [], prova: '', esiti: {}, ger: {}, chatStati: [], chatPiegate: [], chatChiuse: [], chatDaChiudere: '', chatGettone: '', chatLavora: false, chatInChiusura: false }
// Le righe della vista «Chats» (`regia.chat`): si chiedono solo mentre la si guarda, e a ogni quadro nuovo.
const chatTenute = CHAT.tieniRighe({ chiedi: () => api.plugin.request('regia.chat'), vedi: campiVisti })
// Le due sezioni di «[ prefs ]» che accendono dati di chi guarda: finché non sono lette, quei dati non si mostrano.
let sezChat = null, sezAgenti = null
/** I campi in più che si possono mostrare adesso. */
function campiVisti() {
  return { ...sezChat?.visti(), ...sezAgenti?.visti() }
}
const CHIAVE_CHIUSE = 'coda.corsieChiuse'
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
  // Le poche frasi fisse che il worker scrive nei dati vanno nella lingua scelta; i clic lavorano sul quadro com'è.
  disegnaQuadro(V.nellaLingua(conDatiScelti(quadro, campiVisti())), Date.now())
}
function disegnaQuadro(quadro, ora) {
  // Se il file di stato è stato tolto, una vista che non ha più la sua scheda torna alla Overview. Se per un giro non si
  // legge, o non porta più il dato di nessuno, no: la vista resta e dice perché, e torna com'era quando torna lui.
  const schede = V.schede(quadro)
  if (quadro.fonti.motore.spento && !schede.some(([id]) => id === vista)) vista = 'panoramica'
  // Intanto la sua scheda resta, al suo posto: se no nessuna è selezionata, e Overlaps scivola dove stava Context.
  if (vista === 'contesto' && !schede.some(([id]) => id === vista)) schede.splice(5, 0, ['contesto', T.contesto.tab, 0, ''])
  metti($('fonti'), V.fonti(quadro, ora), 'fonti')
  metti(
    $('schede'),
    schede
      .map(([id, nome, n, tono]) => `<button role="tab" type="button" data-vista="${id}" class="${tono ? 'amb' : ''}" aria-selected="${id === vista}">${nome}<span class="conta">${n}</span></button>`)
      .join('<span class="p" aria-hidden="true">·</span>'),
    'schede'
  )
  metti($('scr'), V.piede(quadro), 'piede')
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
  metti($('vista'), VISTE[vista](q, ora, { ...scelte, elenco: chatTenute.righe(), nati: [...mosse.nati.keys()], spenti: [...mosse.spenti.keys()], usciti: mosse.usciti, entrati: [...mosse.entrati.keys()], partiti: mosse.partiti, passati: [...mosse.passati.keys()] }), 'vista')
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
  if (registri.get(id).stato === 'pronto') $('scheda-prova')?.scrollIntoView({ block: 'nearest', behavior: fermo ? 'auto' : 'smooth' })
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
    scelte.esiti = esitiVivi(scelte.esiti, quadro)
    disegna()
    lampeggia(quadro)
    void caricaChat()
  } catch (errore) {
    // Resta scritto nei log del plugin (`orca plugin logs`): un errore qui non deve passare in silenzio.
    console.error('[panel]', errore)
    if (!quadro) $('vista').innerHTML = `<p class="niente">${T.pannello.workerDown(V.e(errore?.code || errore?.message || T.pannello.errorWord))}</p>`
    else avviso(T.pannello.workerDownStale)
  }
}


/** Il fuoco su un elemento della vista, per la sua chiave. */
const fuocoSu = (k) => [...$('vista').querySelectorAll('[data-k]')].find((x) => x.dataset.k === k)?.focus({ preventScroll: true })

/** Quanto si aspetta il worker: tre comandi di Orca, dieci secondi al massimo ciascuno, e un margine. */
const ATTESA_CHIUDI_MS = 45_000
/** La riga che chiede «chiudo questo terminale?»; vuoto: nessuna. La conferma di quella di prima non vale più. */
let domandaChiusura = 0
function domandaPer(chiave) {
  domandaChiusura++
  Object.assign(scelte, { chatDaChiudere: chiave, chatGettone: '', chatLavora: false })
}
/** Il primo clic: la domanda compare subito, e la si può confermare quando il worker ha dato la sua conferma. Non chiude niente. */
async function chiediChiusura(chiave) {
  domandaPer(chiave)
  disegna()
  fuocoSu('annulla-chiusura')
  const questa = domandaChiusura
  const r = await api.plugin.request('regia.chiudi', { chiave }).catch((errore) => void console.error('[panel]', errore))
  // Intanto si è annullato, o si è chiesto di un altro.
  if (questa !== domandaChiusura) return
  if (typeof r?.conferma === 'string') Object.assign(scelte, { chatGettone: r.conferma, chatLavora: r.lavora === true })
  else {
    domandaPer('')
    avviso(T.chat.notClosed(r?.motivo || T.chat.askFailed))
  }
  disegna()
  if (!scelte.chatDaChiudere) fuocoSu(`chiudi:${chiave}`)
}
/** Chiude il terminale di un agente: solo dal clic sulla conferma, una volta sola. */
async function chiudiAgente(chiave) {
  if (scelte.chatInChiusura || !scelte.chatGettone || chiave !== scelte.chatDaChiudere) return
  scelte.chatInChiusura = true
  disegna()
  try {
    avviso(CHAT.esitoChiusura(await api.plugin.request('regia.chiudi', { chiave, conferma: scelte.chatGettone }, { timeoutMs: ATTESA_CHIUDI_MS })))
  } catch (errore) {
    console.error('[panel]', errore)
    avviso(CHAT.esitoChiusura(null))
  }
  scelte.chatInChiusura = false
  domandaPer('')
  disegna()
  await caricaChat()
}

/** Le righe della vista «Chats», se è quella aperta. Una richiesta andata storta lascia le righe di prima. */
async function caricaChat() {
  if (vista !== 'chat') return
  try {
    if ((await chatTenute.carica()) && vista === 'chat') disegna()
  } catch (errore) {
    console.error('[panel]', errore)
  }
}

/** Mette `x` in un elenco di scelte, o lo toglie se c'è già. */
const alterna = (elenco, x) => (elenco.includes(x) ? elenco.filter((y) => y !== x) : [...elenco, x])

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
    vista = 'coda'
    scelte.filtro = ''
    scelte.progetto = undefined
    disegna()
    scrollTo({ top: 0, behavior: fermo ? 'auto' : 'smooth' })
    const cima = $('decidi')
    if (!cima) return true
    lampo(cima)
    cima.focus({ preventScroll: true })
    return true
  }
  if (vista !== 'panoramica') {
    vista = 'panoramica'
    disegna()
  }
  const nome = dove.startsWith('bot:') ? dove.slice(4) : ''
  const scheda = [...document.querySelectorAll('[data-bot]')].find((x) => x.dataset.bot === nome)
  if (!scheda) return false
  // Sotto la testata che resta ferma in alto.
  const testa = document.querySelector('.testa')
  const sopra = (getComputedStyle(testa).position === 'sticky' ? testa.offsetHeight : 0) + 12
  scrollTo({ top: Math.max(0, scheda.getBoundingClientRect().top + scrollY - sopra), behavior: fermo ? 'auto' : 'smooth' })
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
  const vive = (q?.coda?.voci ?? []).filter((v) => v.stato === 'needs_you' && v.domanda?.evento).map((v) => `${v.uid}:${v.domanda.evento}:`)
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
async function scegli(d) {
  const voce = (quadro?.coda?.voci ?? []).find((v) => v.uid === d.scelta)
  const q = Number(d.q), o = Number(d.o)
  const quesito = voce && voce.domanda?.evento === d.evento ? voce.domanda.domande?.[q] : undefined
  if (!quesito || !quesito.opzioni?.[o]) {
    // La domanda è cambiata tra il disegno e il clic: si ridisegna e non parte niente.
    avviso(T.pannello.questionChanged)
    disegna()
    return
  }
  const chiave = V.chiaveScelta(voce.uid, voce.domanda.evento, q, quesito.multi ? o : undefined)
  if (!V.botScelte(quadro)) return copiaEApri(d, voce, q, o, chiave)
  const prima = V.esitiDi(quadro, scelte.esiti)[chiave]
  // Un secondo clic (o un doppio clic) mentre parte, o dopo che è partita, non fa niente.
  if (prima && (prima.stato === 'invio' || prima.stato === 'inviata')) return
  scelte.esiti = { ...scelte.esiti, [chiave]: { o, stato: 'invio' } }
  disegna()
  let esito
  try {
    esito = await api.plugin.request('regia.scelta', { item: voce.uid, evento: voce.domanda.evento, q, o }, { timeoutMs: ATTESA_SCELTA_MS })
  } catch (errore) {
    esito = { stato: 'errore', motivo: errore?.code === 'timeout' ? T.pannello.workerSlow : T.pannello.workerNoAnswer(errore?.code || errore?.message || T.pannello.errorWord) }
  }
  // L'impostazione è stata svuotata intanto: niente è partito, si fa come senza.
  if (esito?.stato === 'spento') {
    const { [chiave]: _, ...resto } = scelte.esiti
    scelte.esiti = resto
    return copiaEApri(d, voce, q, o, chiave)
  }
  const stato = ['inviata', 'cambiata', 'errore'].includes(esito?.stato) ? esito.stato : 'errore'
  scelte.esiti = { ...scelte.esiti, [chiave]: { o: stato === 'inviata' && Number.isInteger(esito.o) ? esito.o : o, stato, quando: esito?.quando, motivo: typeof esito?.motivo === 'string' ? esito.motivo : undefined } }
  disegna()
  // Una domanda cambiata: si rilegge subito la coda, così la carta mostra quella nuova.
  if (stato === 'cambiata') void carica('regia.aggiorna')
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
    $('ger-anteprima')?.scrollIntoView({ block: 'nearest', behavior: fermo ? 'auto' : 'smooth' })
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
  else if (d.gerCampo === 'livello-nome') void salvaGerarchia(oNiente(GER.livelloRinominato(quadro, Number(d.i), el.value)))
  else if (d.gerCampo === 'livello-di') void salvaGerarchia(oNiente(GER.botNelLivello(quadro, d.id, Number(el.value))))
  else if (d.gerCampo === 'regola') void salvaGerarchia(oNiente(GER.regolaCambiata(quadro, d.id, el.type === 'checkbox' ? el.checked : el.value)))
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
  // Il lucchetto, la stanza Sandbox, «N in sandbox» e «N blocked» aprono la scheda di quella prova; un altro
  // clic sullo stesso, o la ✕, la chiude. Viene prima di tutto: un lucchetto può stare dentro un altro tasto.
  const sbx = evento.target instanceof Element ? evento.target.closest('[data-prova]') : null
  if (sbx) {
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
    if (scelte.prova) $('scheda-prova')?.scrollIntoView({ block: 'nearest', behavior: fermo ? 'auto' : 'smooth' })
    return
  }
  const el = evento.target instanceof Element ? evento.target.closest('button, [data-apri], [data-vai], [data-vista], [data-scegli], [data-scavalco]') : null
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
    await scegli(d)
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
  } else if ('lingua' in d) {
    await cambiaLingua(d.lingua)
  } else if (el.id === 'aggiorna') {
    el.disabled = true
    await carica('regia.aggiorna')
    el.disabled = false
  } else if (d.vista) {
    vista = d.vista in VISTE ? d.vista : 'panoramica'
    if (!scelte.chatInChiusura) domandaPer('')
    // Dal diagramma si arriva all'Ufficio anche già filtrato su chi aspetta.
    if ('stato' in d) {
      scelte.stato = d.stato
      // Dal tabellone anche per fornitore; da ogni altro punto il filtro del fornitore si toglie.
      scelte.fornitore = d.fornitore || ''
    }
    disegna()
    scrollTo(0, 0)
    void caricaChat()
  } else if (d.vai) {
    vai(d.vai)
  } else if ('scegli' in d) {
    // Un clic su un avatar apre la sua scheda sotto la mappa; un altro clic, o la ✕, la chiude.
    scelte.scelto = scelte.scelto === d.scegli ? '' : d.scegli
    if (scelte.scelto) scelte.prova = ''
    disegna()
    if (scelte.scelto) $('scheda-agente')?.scrollIntoView({ block: 'nearest', behavior: fermo ? 'auto' : 'smooth' })
  } else if ('chatStato' in d) {
    scelte.chatStati = d.chatStato ? alterna(scelte.chatStati, d.chatStato) : []
    disegna()
  } else if (d.chatPiega) {
    scelte.chatPiegate = alterna(scelte.chatPiegate, d.chatPiega)
    disegna()
  } else if (d.chatChiuse) {
    scelte.chatChiuse = alterna(scelte.chatChiuse, d.chatChiuse)
    disegna()
  } else if ('chatChiudi' in d) {
    // «close» chiede conferma nella riga, col fuoco su «cancel»; vuoto: ci si è ripensato.
    if (scelte.chatInChiusura) return
    if (d.chatChiudi) return void (await chiediChiusura(d.chatChiudi))
    const prima = scelte.chatDaChiudere
    domandaPer('')
    disegna()
    fuocoSu(`chiudi:${prima}`)
  } else if (d.chatConferma) {
    await chiudiAgente(d.chatConferma)
  } else if ('ufficioLista' in d) {
    scelte.lista = Boolean(d.ufficioLista)
    disegna()
  } else if ('filtroCoda' in d) {
    // «all» toglie anche il progetto; gli altri filtri si sommano alla corsia scelta.
    scelte.filtro = d.filtroCoda
    if (!d.filtroCoda) scelte.progetto = undefined
    disegna()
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
  } else if ('tutti' in d) {
    scelte.tutti = Boolean(d.tutti)
    disegna()
  } else if ('filtroStato' in d) {
    scelte.stato = d.filtroStato
    disegna()
  } else if (d.apri) {
    disegna()
    await apriInOrca(d)
  }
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

/**
 * I tasti della vista «Chats» (chat.js: `tasto`): N, J, K, le frecce e 1–5. Valgono solo in quella vista, e mai mentre si
 * scrive in un campo, si usa un menu o il riquadro «[ prefs ]» è aperto. Invio non serve: ogni riga è un tasto col fuoco.
 */
function tastiChat(evento) {
  const da = evento.target instanceof Element ? evento.target : null
  if (vista !== 'chat' || !chatTenute.righe() || evento.defaultPrevented || !$('pref-riquadro').hidden || da?.closest('input, select, textarea, [contenteditable]')) return
  const t = CHAT.tasto(evento)
  if (!t) return
  evento.preventDefault()
  if (t.stato) {
    scelte.chatStati = alterna(scelte.chatStati, t.stato)
    return disegna()
  }
  if (t.attesa) {
    Object.assign(scelte, CHAT.mostraAttese(chatTenute.righe(), scelte))
    disegna()
  }
  const voci = [...$('vista').querySelectorAll('[data-chat-r], [data-chat-piega], [data-chat-chiuse]')]
  const k = CHAT.prossima(voci.map((x) => ({ k: x.dataset.k, stato: x.dataset.chatR || '' })), CHAT.voceDi(document.activeElement?.dataset?.k || '', scelte.chatDaChiudere), t.vai, t.attesa)
  const dove = voci.find((x) => x.dataset.k === k)
  dove?.focus({ preventScroll: true })
  dove?.scrollIntoView({ block: 'nearest', behavior: fermo ? 'auto' : 'smooth' })
}
document.addEventListener('keydown', tastiChat)

// Da tastiera: i nodi del diagramma non sono <button>, quindi Invio e Spazio li premono qui.
document.addEventListener('keydown', (evento) => {
  if (evento.key === 'Escape') {
    if (tab.fisso || tab.sopra) { chiudiTab(); disegna() }
    else if (scelte.prova) { scelte.prova = ''; disegna() }
    else if (scelte.scavalco) { scelte.scavalco = ''; disegna() }
    // Prima si toglie la domanda «chiudo questo terminale?», poi i filtri.
    else if (vista === 'chat' && scelte.chatDaChiudere && !scelte.chatInChiusura && $('pref-riquadro').hidden) { const k = scelte.chatDaChiudere; domandaPer(''); disegna(); fuocoSu(`chiudi:${k}`) }
    // Un Esc che chiude il riquadro «[ prefs ]» (lo fa prefs.js) non toglie anche i filtri.
    else if (vista === 'chat' && scelte.chatStati.length && $('pref-riquadro').hidden) { scelte.chatStati = []; disegna() }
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

// ---------- la lingua: l'interruttore «EN / 中文» della barra ----------
// Le parole fisse della pagina (index.html le ha in inglese) e l'interruttore si riscrivono a ogni cambio di lingua; il
// resto lo ridisegna `disegna`, che prende tutto da `T`.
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
  const sede = $('lingue')
  if (sede) {
    sede.setAttribute('aria-label', T.lingua.label)
    const html = interruttore(lingue ? lingue.attuale() : document.documentElement.lang, T.lingua)
    if (sede.innerHTML !== html) {
      // Il fuoco resta sul tasto appena premuto, che viene ridisegnato.
      const fuoco = sede.contains(document.activeElement) ? document.activeElement.dataset.lingua : ''
      sede.innerHTML = html
      if (fuoco) [...sede.querySelectorAll('[data-lingua]')].find((x) => x.dataset.lingua === fuoco)?.focus({ preventScroll: true })
    }
  }
}
/** La lingua è cambiata: la pagina, il riquadro «[ prefs ]» e la vista si riscrivono, senza ricaricare. */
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
  if (!r.ok) avviso(T.lingua.failed(r.errore || T.pannello.errorWord))
}

// Il template di colore: si legge prima del primo disegno, così il pannello parte coi colori giusti. Una scelta fatta
// altrove (un'altra finestra del pannello) arriva da sola: il CSS cambia subito e, se il riquadro «[ prefs ]» è aperto,
// la sezione «colors» si ridisegna col radio giusto. Uno storage lento non tiene fermo il primo disegno più di 400 ms.
const colori = avviaColori(api, { cambiato: () => prefs?.ridisegna() })
// Lo stesso per la lingua scelta: se il worker tarda, si parte da quella del browser o del sistema, e la sua arriva dopo.
await Promise.race([Promise.all([colori.pronto, lingue.pronto]), new Promise((fatto) => setTimeout(fatto, 400))])

// Le corsie richiuse l'ultima volta.
try {
  const salvate = await api.storage?.get(CHIAVE_CHIUSE)
  if (Array.isArray(salvate)) scelte.chiuse = salvate.filter((p) => typeof p === 'string').slice(0, 60)
} catch {
  // Lo storage non risponde: le corsie partono tutte aperte.
}

// Il tasto «[ prefs ]» della barra: una sezione per argomento (prefs.js), ognuna con le sue preferenze salvate.
const sezModelli = await sezioneModelli({ storage: api.storage, cambiate: (p, daFuori) => { prefModelli = p; disegna(); if (daFuori) prefs?.ridisegna() } })
prefModelli = sezModelli.pref
/** Una casella è cambiata, o il suo salvataggio è finito: quello che è spento sparisce adesso, il resto si richiede. */
function campiCambiati(daFuori) {
  chatTenute.scelta()
  disegna()
  void caricaChat()
  if (daFuori) prefs?.ridisegna()
}
function nonSalvata(motivo) {
  avviso(T.prefs.failed(motivo || T.pannello.errorWord))
  prefs?.ridisegna()
}
// La sezione «chats view»: i campi in più delle righe li legge il worker, quindi a scelta salvata si richiedono le righe.
sezChat = await CHAT.sezioneChat({ storage: api.storage, cambiate: campiCambiati, fallita: nonSalvata })
// La sezione «agents»: anche questi li legge il worker, che appena la scelta è salvata rifà il quadro; l'account sta anche sulle righe delle chat.
sezAgenti = await sezioneAgenti({ storage: api.storage, cambiate: campiCambiati, fallita: nonSalvata })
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
prefs = montaPrefs({ tasto: $('prefs'), riquadro: $('pref-riquadro'), sezioni: [sezModelli.sezione, coloriPref, sezAgenti.sezione, sezChat.sezione] })

// Il pannello si apre sempre sulla Panoramica: il diagramma dei flussi è la prima cosa che si vede.
await carica()
