// La colla del pannello: chiede il quadro al worker, lo ridisegna quando cambia e inoltra i clic.
// Tutto l'HTML viene da viste.js. Il pannello non chiama mai la rete né la CLI: parla solo col worker.
import * as V from './viste.js'
import { T } from './testi.js'
import { avviaColori, sezioneColori } from './colors.js'
import { sezioneModelli, PREF_MODELLI } from './models.js'
import { montaPrefs } from './prefs.js'
import { parseImportFiles, IMPORT_LIMITS } from './usoImport.js'
import { serieTrend } from './uso.js'

const api = globalThis.orca
const $ = (id) => document.getElementById(id)
const VISTE = { panoramica: V.panoramica, coda: V.coda, flussi: V.flussi, ufficio: V.ufficio, contesto: V.contesto, incroci: V.incroci, revisione: V.revisione, runs: V.runs, uso: V.uso }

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
const scelte = { lista: false, scelto: '', tipo: '', tutti: false, stato: '', fornitore: '', aperte: [], filtro: '', progetto: undefined, chiuse: [], prova: '', esiti: {}, selezioni: {} }
// Revisione delle conversazioni e Run / 工单: l'ultimo quadro coerente dal worker e lo stato del pannello.
const rev = {
  dati: null,
  filtro: { host: '__all__', workspace: '__all__' },
  sezione: '',
  mostraCompletati: false,
  espansi: [],
  dettagli: {},
  rispondi: '',
  esiti: {},
  runsFiltro: { status: '', gruppo: 'run', storico: false, query: '', project: '__all__', agent: '__all__' },
  espansiRuns: [],
  dettagliRuns: {},
  rispondiRuns: '',
  feedbackRuns: {},
  spawnedConfirm: null,
  spawnedFeedback: {},
  unboundConfirm: null,
  caricano: false,
  inAttesa: null,
  chiesto: false
}
const CHIAVE_CHIUSE = 'coda.corsieChiuse'
// Usage / Context Insights: snapshot del host, import manuali (solo in questo pannello), lettura locale
// esplicita (scartata tornando alla lista) e stato dei filtri/trend.
const uso = {
  dati: null,
  importi: [],
  importFiles: 0,
  importEvents: 0,
  importErrors: [],
  importInfo: null,
  letto: null,
  selected: '',
  range: '',
  filtro: { workspace: '__all__', agent: '__all__', day: '', search: '', sort: 'usage' },
  detail: { stato: 'idle' },
  trend: { granularity: '', mode: '', index: null, step: null, compare: null, view: 'browser', cumulative: false, category: 'all' },
  quick: false,
  matchOpen: false,
  matches: {},
  matchWarnings: [],
  settingsOpen: false,
  feedback: '',
  caricano: false,
  inAttesa: false,
  chiesto: false
}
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
let sceltaChat = null
let menuChat = null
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
  const ora = Date.now()
  // Se il file di stato è stato tolto, una vista che non ha più la sua scheda torna alla Overview. Se per un giro non si
  // legge, o non porta più il dato di nessuno, no: la vista resta e dice perché, e torna com'era quando torna lui.
  const schede = V.schede(quadro, { revisione: rev.dati?.revisione || null, rows: rev.dati?.rows || [], filtro: rev.filtro, uso: uso.dati })
  if (quadro.fonti.motore.spento && !schede.some(([id]) => id === vista)) vista = 'panoramica'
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
  const statoRev = {
    revisione: rev.dati?.revisione || null,
    runs: rev.dati?.runs || null,
    rows: rev.dati?.rows || [],
    hosts: rev.dati?.hosts || [],
    scan: rev.dati?.scan || null,
    doctor: rev.dati?.doctor || null,
    impostazioni: rev.dati?.impostazioni || null,
    filtro: rev.filtro,
    sezione: rev.sezione,
    mostraCompletati: rev.mostraCompletati,
    mostraUltimaRisposta: rev.dati?.impostazioni?.showLastReply !== false,
    espansi: rev.espansi,
    dettagli: rev.dettagli,
    rispondi: rev.rispondi,
    esiti: rev.esiti,
    runsFiltro: rev.runsFiltro,
    espansiRuns: rev.espansiRuns,
    dettagliRuns: rev.dettagliRuns,
    rispondiRuns: rev.rispondiRuns,
    feedbackRuns: rev.feedbackRuns,
    spawnedConfirm: rev.spawnedConfirm,
    spawnedFeedback: rev.spawnedFeedback,
    unboundConfirm: rev.unboundConfirm
  }
  const statoUso = {
    dati: uso.dati,
    importi: uso.importi,
    letto: uso.letto,
    selected: uso.selected,
    range: uso.range,
    filtro: uso.filtro,
    detail: uso.detail,
    trend: uso.trend,
    quick: uso.quick,
    importErrors: uso.importErrors,
    importInfo: uso.importInfo,
    matchOpen: uso.matchOpen,
    matches: uso.matches,
    matchWarnings: uso.matchWarnings,
    settingsOpen: uso.settingsOpen,
    feedback: uso.feedback
  }
  metti($('vista'), VISTE[vista](q, ora, { ...scelte, ...statoRev, uso: statoUso, ...statoUso, nati: [...mosse.nati.keys()], spenti: [...mosse.spenti.keys()], usciti: mosse.usciti, entrati: [...mosse.entrati.keys()], partiti: mosse.partiti, passati: [...mosse.passati.keys()] }), 'vista')
  // La scheda della prova scelta sta sotto ogni vista: dal vivo finché gira, col registro quando è finita.
  const prova = scelte.prova ? (quadro.sandbox?.prove ?? []).find((p) => p.id === scelte.prova) : null
  if (prova) copiaProva = prova
  if ($('prova')) metti($('prova'), scelte.prova ? V.schedaProva(quadro, ora, { prova: scelte.prova, registro: registri.get(scelte.prova), copia: copiaProva }) : '', 'prova')
  if (scelte.prova && (!prova || prova.stato === 'finita')) void chiediRegistro(scelte.prova)
  aggiornaSceltaChat()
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

async function carica(nome = 'regia.quadro') {
  try {
    const prima = quadro
    quadro = await api.plugin.request(nome)
    animazioni(quadro)
    muovi(prima, quadro)
    scelte.esiti = esitiVivi(scelte.esiti, quadro)
    scelte.selezioni = selezioniVive(scelte.selezioni, quadro)
    disegna()
    lampeggia(quadro)
    if (vista === 'revisione' || vista === 'runs') void caricaRevisione(false)
    if (vista === 'uso' && !uso.dati) void caricaUso(false)
  } catch (errore) {
    // Resta scritto nei log del plugin (`orca plugin logs`): un errore qui non deve passare in silenzio.
    console.error('[panel]', errore)
    if (!quadro) $('vista').innerHTML = `<p class="niente">${T.pannello.workerDown(V.e(errore?.code || errore?.message || T.pannello.errorWord))}</p>`
    else avviso(T.pannello.workerDownStale)
  }
}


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

async function apriBersaglio(bersaglio, ripiego = '') {
  let esito
  try {
    esito = await api.plugin.request('regia.apri', bersaglio)
  } catch {
    esito = { aperto: false }
  }
  if (esito.aperto) {
    if (esito.motivo) avviso(esito.motivo)
    return
  }
  // Orca non lo trova: se l'elemento ha un ripiego (la scheda del bot qui nel pannello) si va lì.
  if (ripiego && vai(ripiego)) avviso(T.pannello.openChatFallback)
  else avviso(esito.motivo || T.pannello.cannotOpen)
}

async function apriInOrca(d) {
  let bersaglio
  try {
    bersaglio = JSON.parse(d.apri)
  } catch {
    avviso(T.pannello.cannotOpen)
    return
  }
  await apriBersaglio(bersaglio, d.ripiego || '')
}

// ---------- Revisione e Run / 工单 ----------

const rigaRunsDi = (id) => (rev.dati?.rows ?? []).find((r) => r.id === id) || null

/** Chiede il quadro della revisione e dei Run al worker (con filtro host/workspace salvato). */
async function caricaRevisione(forza = false, filtro) {
  let inviato = null
  if (filtro) {
    rev.filtro = { host: filtro.host || '__all__', workspace: filtro.workspace || '__all__' }
    inviato = rev.filtro
  }
  if (rev.caricando) {
    rev.inAttesa = { forza: forza || Boolean(rev.inAttesa?.forza), filtro: inviato || rev.inAttesa?.filtro || null }
    return
  }
  rev.caricando = true
  try {
    const r = await api.plugin.request(forza ? 'regia.runs' : 'regia.revisione', {
      ...(forza ? { forza: true } : {}),
      ...(inviato ? { filtro: inviato } : {})
    })
    if (r && typeof r === 'object') {
      rev.dati = r
      if (r.filtro) rev.filtro = r.filtro
      if (!rev.chiesto) {
        rev.mostraCompletati = r.impostazioni?.showCompleted === true
        rev.chiesto = true
      }
      disegna()
    }
  } catch (errore) {
    console.error('[panel] revisione', errore)
  } finally {
    rev.caricando = false
    const attesa = rev.inAttesa
    rev.inAttesa = null
    if (attesa) void caricaRevisione(attesa.forza, attesa.filtro || undefined)
  }
}

async function azioneRevisione(id, tipo, testo) {
  const row = rigaRunsDi(id)
  const attesa = tipo === 'rispondi' ? T.runs.sending : tipo === 'apri' ? T.runs.opening : T.revisione.confirm
  if (row) rev.feedbackRuns = { ...rev.feedbackRuns, [id]: { stato: 'attesa', testo: attesa } }
  else rev.esiti = { ...rev.esiti, [id]: { stato: 'attesa', testo: attesa } }
  disegna()
  try {
    const esito = await api.plugin.request('regia.revisione.azione', { id, tipo, ...(testo ? { testo } : {}) })
    if (esito?.quadro) rev.dati = esito.quadro
    const ok = Boolean(esito?.ok)
    const msg = esito?.message || (ok ? T.revisione.confirmed : T.pannello.errorWord)
    if (row) rev.feedbackRuns = { ...rev.feedbackRuns, [id]: { stato: ok ? 'ok' : 'errore', testo: msg } }
    else rev.esiti = { ...rev.esiti, [id]: { stato: ok ? 'ok' : 'errore', testo: msg } }
  } catch (errore) {
    const msg = T.revisione.failed(errore?.message || T.pannello.errorWord)
    if (row) rev.feedbackRuns = { ...rev.feedbackRuns, [id]: { stato: 'errore', testo: msg } }
    else rev.esiti = { ...rev.esiti, [id]: { stato: 'errore', testo: msg } }
  }
  if (tipo === 'rispondi') rev.rispondi = ''
  disegna()
}

async function azioneRuns(row, kind, testo) {
  if (!row) return
  const attesa = kind === 'open' ? T.runs.opening : kind === 'reassess' ? T.runs.reassessing : T.runs.sending
  rev.feedbackRuns = { ...rev.feedbackRuns, [row.id]: { stato: 'attesa', testo: attesa } }
  disegna()
  try {
    const esito = await api.plugin.request('regia.runs.azione', {
      host: row.host,
      runId: row.runId,
      ...(row.taskId ? { taskId: row.taskId } : {}),
      ...(row.dispatchId ? { dispatchId: row.dispatchId } : {}),
      ...(row.messageId ? { messageId: row.messageId } : {}),
      kind,
      ...(testo ? { text: testo } : {})
    })
    if (esito?.quadro) rev.dati = esito.quadro
    const ok = Boolean(esito?.ok)
    const buono = kind === 'reply' ? T.runs.replySent : kind === 'reassess' ? T.runs.reassessSent : esito?.message || T.runs.confirmSent
    rev.feedbackRuns = { ...rev.feedbackRuns, [row.id]: { stato: ok ? 'ok' : 'errore', testo: ok ? buono : esito?.message || T.pannello.errorWord } }
  } catch (errore) {
    rev.feedbackRuns = { ...rev.feedbackRuns, [row.id]: { stato: 'errore', testo: T.runs.resultFailed(errore?.message || T.pannello.errorWord) } }
  }
  if (kind === 'reply') rev.rispondiRuns = ''
  disegna()
}

async function caricaDettaglioRuns(row, history = false, cursor = '') {
  if (!row) return
  const prima = rev.dettagliRuns[row.id]
  if (!history) rev.dettagliRuns = { ...rev.dettagliRuns, [row.id]: { stato: 'carico' } }
  disegna()
  try {
    const d = await api.plugin.request('regia.runs.dettaglio', {
      host: row.host,
      runId: row.runId,
      ...(row.taskId ? { taskId: row.taskId } : {}),
      ...(row.dispatchId ? { dispatchId: row.dispatchId } : {}),
      ...(row.messageId ? { messageId: row.messageId } : {}),
      history,
      ...(cursor ? { cursor } : {})
    })
    if (history && prima?.stato === 'pronto' && prima.dati) {
      const vecchio = prima.dati
      rev.dettagliRuns = {
        ...rev.dettagliRuns,
        [row.id]: {
          stato: 'pronto',
          dati: {
            ...d,
            text: `${vecchio.text || ''}\n\n${d.text || ''}`.trim(),
            messages: [...(vecchio.messages || []), ...(d.messages || [])]
          }
        }
      }
    } else {
      rev.dettagliRuns = { ...rev.dettagliRuns, [row.id]: { stato: 'pronto', dati: d } }
    }
  } catch (errore) {
    rev.dettagliRuns = { ...rev.dettagliRuns, [row.id]: { stato: 'errore', errore: errore?.message || T.pannello.errorWord } }
  }
  disegna()
}

// ---------- Usage / Context Insights ----------

function sessioneUso(key) {
  if (!key) return null
  const host = (uso.dati?.sessions || []).find((s) => s.key === key || s.sessionId === key)
  if (host) return host
  const imp = (uso.importi || []).find((p) => `local::${p.sessionId}` === key || p.sessionId === key)
  if (imp) return { key: `local::${imp.sessionId}`, sessionId: imp.sessionId, agent: imp.agent, title: imp.title, workspaceName: imp.folder || '', hostId: 'local', createdAt: imp.createdAt, updatedAt: imp.updatedAt, totalTokens: imp.totals?.total || 0, messageCount: imp.messageCount || 0, source: 'local', parsed: imp }
  return null
}

function parsedUsoSelezionato() {
  if (!uso.selected) return null
  const sel = sessioneUso(uso.selected)
  if (uso.letto && (!sel || sel.sessionId === uso.letto.sessionId)) return uso.letto
  return sel?.parsed || (uso.importi || []).find((p) => p.sessionId === sel?.sessionId) || null
}

function puntiTrendUso() {
  const parsed = parsedUsoSelezionato()
  if (!parsed) return []
  const s = uso.dati?.settings || {}
  const gran = uso.trend.granularity || s.granularitaTrend || 'step'
  const mode = uso.trend.mode || s.modalitaTrend || 'total'
  return serieTrend(parsed, gran, mode)
}

async function caricaUso(forza = false) {
  if (uso.caricano) {
    uso.inAttesa = uso.inAttesa || forza
    return
  }
  uso.caricano = true
  try {
    const r = await api.plugin.request('regia.uso', forza ? { forza: true } : undefined)
    if (r && typeof r === 'object') {
      uso.dati = r
      if (!uso.chiesto) {
        uso.range = r.settings?.fasciaPredefinita || '7d'
        uso.trend = { ...uso.trend, granularity: r.settings?.granularitaTrend || 'step', mode: r.settings?.modalitaTrend || 'total' }
        uso.chiesto = true
      }
      disegna()
    }
  } catch (errore) {
    console.error('[panel] uso', errore)
  } finally {
    uso.caricano = false
    if (uso.inAttesa) {
      const f = uso.inAttesa
      uso.inAttesa = false
      void caricaUso(f)
    }
  }
}

async function leggiSessioneUso() {
  const sel = sessioneUso(uso.selected)
  if (!sel) return
  uso.detail = { stato: 'carico' }
  uso.feedback = ''
  disegna()
  try {
    const r = await api.plugin.request('regia.uso.sessione', {
      sessionId: sel.sessionId,
      agent: sel.agent,
      createdAt: sel.createdAt ?? null,
      updatedAt: sel.updatedAt ?? null,
      hostId: sel.hostId || 'local'
    })
    if (uso.selected !== sel.key) return
    if (r?.ok && r.session) {
      uso.letto = r.session
      uso.detail = { stato: 'pronto', source: r.source, fileLabel: r.fileLabel }
      uso.trend = { ...uso.trend, index: null, step: null, compare: null }
    } else {
      uso.detail = { stato: 'errore', errore: r?.error || T.pannello.errorWord }
    }
  } catch (errore) {
    if (uso.selected === sel.key) uso.detail = { stato: 'errore', errore: errore?.message || T.pannello.errorWord }
  }
  disegna()
}

async function importaUsoFiles(files) {
  const list = [...(files || [])]
  if (!list.length) return
  uso.importErrors = []
  if (nascosta) {
    uso.importErrors = ['Imports are processed only while the panel is visible.']
    disegna()
    return
  }
  if (uso.importFiles + list.length > IMPORT_LIMITS.files) {
    uso.importErrors = [`Too many files: at most ${IMPORT_LIMITS.files} files in total.`]
    disegna()
    return
  }
  const rows = []
  for (const f of list) {
    if (f.size > IMPORT_LIMITS.bytes) {
      rows.push({ name: f.name, size: f.size, text: '' })
      continue
    }
    try {
      rows.push({ name: f.name, size: f.size, text: await f.text() })
    } catch (e) {
      rows.push({ name: f.name, size: f.size, text: '' })
      uso.importErrors = [...uso.importErrors, `${f.name}: ${e?.message || e}`]
    }
  }
  const parsed = parseImportFiles(rows)
  if (!parsed.ok) {
    uso.importErrors = [...uso.importErrors, ...(parsed.errors || [])]
    disegna()
    return
  }
  if (uso.importEvents + parsed.events > IMPORT_LIMITS.events) {
    uso.importErrors = [`Too many events across imports: limit ${IMPORT_LIMITS.events}.`]
    disegna()
    return
  }
  uso.importi = [...uso.importi, ...parsed.sessions]
  uso.importFiles += parsed.files
  uso.importEvents += parsed.events
  uso.importErrors = [...uso.importErrors, ...(parsed.errors || [])]
  uso.importInfo = { files: uso.importFiles, events: uso.importEvents }
  uso.feedback = T.uso.imported(parsed.files, parsed.events)
  disegna()
}

async function matchUso() {
  const sessions = []
  for (const s of uso.dati?.sessions || []) {
    if (!s.workspaceId && !s.workspaceName) sessions.push({ sessionId: s.sessionId, agent: s.agent, createdAt: s.createdAt, updatedAt: s.updatedAt })
  }
  for (const p of uso.importi || []) sessions.push({ sessionId: p.sessionId, agent: p.agent, createdAt: p.createdAt, updatedAt: p.updatedAt })
  if (!sessions.length) {
    uso.matchWarnings = [T.uso.matchNoLocalCodex]
    disegna()
    return
  }
  try {
    const r = await api.plugin.request('regia.uso.match', { sessions })
    uso.matches = r?.matches || {}
    uso.matchWarnings = r?.warnings || []
    uso.feedback = `Matched ${Object.keys(uso.matches).length} folder(s).`
  } catch (errore) {
    uso.matchWarnings = [errore?.message || T.pannello.errorWord]
  }
  disegna()
}

async function aggiornaImpostazioneUso(el) {
  const key = el.dataset.usoSetting
  if (!key) return
  const value = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el instanceof HTMLInputElement && el.type === 'number' ? Number(el.value) : el.value
  try {
    await api.settings?.set?.(key, value)
  } catch (errore) {
    uso.feedback = `Could not save setting: ${errore?.message || errore}`
    disegna()
    return
  }
  if (key === 'usageDefaultRange' && typeof value === 'string') uso.range = value
  if (key === 'usageTrendGranularity' && typeof value === 'string') uso.trend = { ...uso.trend, granularity: value, index: null, step: null, compare: null }
  if (key === 'usageTrendMode' && typeof value === 'string') uso.trend = { ...uso.trend, mode: value }
  await caricaUso(true)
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

/** Le opzioni accese nelle domande a più scelte: restano solo finché la domanda è la stessa e non è già risolta. */
function selezioniVive(selezioni, q) {
  const vive = new Set()
  for (const v of q?.coda?.voci ?? []) {
    if (v.stato !== 'needs_you' || !v.domanda?.evento) continue
    ;(v.domanda.domande || []).forEach((_, i) => vive.add(V.chiaveScelta(v.uid, v.domanda.evento, i)))
  }
  return Object.fromEntries(Object.entries(selezioni || {}).filter(([k]) => vive.has(k) && !q?.scelte?.[k]))
}

/** Quanto aspetta il pannello il worker: rilegge l'item e manda il messaggio, due comandi della CLI. */
const ATTESA_SCELTA_MS = 45_000

/**
 * Niente parte: si segna la scelta, si prova a copiare la risposta pronta (V.testoRisposta) e si apre la
 * chat del bot che ha l'item, dove la si incolla o la si scrive.
 */
async function copiaEApri(d, voce, q, o, chiave, el = null, os = undefined) {
  // Prima si segna la scelta, così si vede subito; la copia può non riuscire, o non rispondere mai (un
  // pannello senza gli appunti): le si dà al massimo un attimo.
  scelte.esiti = { ...scelte.esiti, [chiave]: { o, ...(os ? { os } : {}), stato: 'aperta', copiata: false } }
  disegna()
  let copiata = false
  try {
    await Promise.race([navigator.clipboard.writeText(V.testoRisposta(voce, q, o, os)), new Promise((_, no) => setTimeout(() => no(new Error('clipboard timeout')), 800))])
    copiata = true
  } catch {
    // Il pannello può non avere gli appunti: la scelta resta scritta sotto la domanda.
  }
  if (copiata) {
    scelte.esiti = { ...scelte.esiti, [chiave]: { o, ...(os ? { os } : {}), stato: 'aperta', copiata } }
    disegna()
  }
  if (d.chatScelta && apriSceltaChat(el, d.ripiego || '')) return
  if (d.apri) await apriInOrca(d)
  else if (d.vai) vai(d.vai)
}

/**
 * Una scelta combinata di una domanda della coda. Con un bot nel menu «Send choices to» la scelta va a lui:
 * il pannello manda al worker solo la voce, l'evento della domanda e i numeri delle opzioni, e il worker
 * rilegge l'item da Orca e manda il messaggio. Mentre parte, e dopo, i tasti di quella domanda sono spenti;
 * se non parte si dice perché e si può riprovare. Senza un bot non parte niente: copia e apre la chat.
 */
async function mandaScelta(d, voce, q, indici, el = null) {
  const quesito = voce.domanda.domande?.[q]
  const os = Array.isArray(indici) ? [...new Set(indici)].sort((a, b) => a - b) : []
  if (!quesito || !os.length || os.some((i) => !quesito.opzioni?.[i])) {
    // La domanda è cambiata tra il disegno e il clic: si ridisegna e non parte niente.
    avviso(T.pannello.questionChanged)
    disegna()
    return
  }
  const multi = Boolean(quesito.multi)
  const o = os[0]
  const selezione = multi ? os : undefined
  const chiave = V.chiaveScelta(voce.uid, voce.domanda.evento, q)
  if (!V.botScelte(quadro)) return copiaEApri(d, voce, q, o, chiave, el, selezione)
  const prima = V.esitiDi(quadro, scelte.esiti)[chiave]
  // Un secondo clic (o un doppio clic) mentre parte, o dopo che è partita, non fa niente.
  if (prima && (prima.stato === 'invio' || prima.stato === 'inviata')) return
  scelte.esiti = { ...scelte.esiti, [chiave]: { o, ...(selezione ? { os: selezione } : {}), stato: 'invio' } }
  disegna()
  let esito
  try {
    esito = await api.plugin.request('regia.scelta', { item: voce.uid, evento: voce.domanda.evento, q, o, ...(selezione ? { os: selezione } : {}) }, { timeoutMs: ATTESA_SCELTA_MS })
  } catch (errore) {
    esito = { stato: 'errore', motivo: errore?.code === 'timeout' ? T.pannello.workerSlow : T.pannello.workerNoAnswer(errore?.code || errore?.message || T.pannello.errorWord) }
  }
  // L'impostazione è stata svuotata intanto: niente è partito, si fa come senza.
  if (esito?.stato === 'spento') {
    const { [chiave]: _, ...resto } = scelte.esiti
    scelte.esiti = resto
    return copiaEApri(d, voce, q, o, chiave, el, selezione)
  }
  const stato = ['inviata', 'cambiata', 'errore'].includes(esito?.stato) ? esito.stato : 'errore'
  const esitoOs = Array.isArray(esito?.os) && esito.os.length ? esito.os : selezione
  scelte.esiti = { ...scelte.esiti, [chiave]: { o: stato === 'inviata' && Number.isInteger(esito.o) ? esito.o : o, ...(esitoOs ? { os: esitoOs } : {}), stato, quando: esito?.quando, motivo: typeof esito?.motivo === 'string' ? esito.motivo : undefined } }
  if (stato === 'inviata') {
    const { [chiave]: _, ...resto } = scelte.selezioni
    scelte.selezioni = resto
  }
  disegna()
  // Una domanda cambiata: si rilegge subito la coda, così la carta mostra quella nuova. Una scelta inviata:
  // il worker l'ha già tolta dalla coda locale, e si ridisegna subito senza aspettare il giro successivo.
  if (stato === 'cambiata') void carica('regia.aggiorna')
  else if (stato === 'inviata') void carica()
}

async function scegli(d, el = null) {
  const voce = (quadro?.coda?.voci ?? []).find((v) => v.uid === d.scelta)
  const q = Number(d.q), o = Number(d.o)
  if (!voce || voce.domanda?.evento !== d.evento) {
    avviso(T.pannello.questionChanged)
    disegna()
    return
  }
  return mandaScelta(d, voce, q, [o], el)
}

function cambiaMulti(el) {
  const d = el?.dataset
  if (!d) return
  const voce = (quadro?.coda?.voci ?? []).find((v) => v.uid === d.scelta)
  const q = Number(d.q), i = Number(d.o)
  const quesito = voce && voce.domanda?.evento === d.evento ? voce.domanda.domande?.[q] : undefined
  if (!quesito?.multi || !quesito.opzioni?.[i]) {
    avviso(T.pannello.questionChanged)
    disegna()
    return
  }
  const chiave = V.chiaveScelta(voce.uid, voce.domanda.evento, q)
  const prima = V.esitiDi(quadro, scelte.esiti)[chiave]
  if (prima && (prima.stato === 'invio' || prima.stato === 'inviata')) return
  const attuali = (scelte.selezioni[chiave] || []).filter((n) => quesito.opzioni?.[n])
  const dopo = attuali.includes(i) ? attuali.filter((n) => n !== i) : [...attuali, i].sort((a, b) => a - b)
  const resto = { ...scelte.selezioni }
  if (dopo.length) resto[chiave] = dopo
  else delete resto[chiave]
  scelte.selezioni = resto
  disegna()
}

async function inviaMulti(el) {
  const d = el?.dataset
  if (!d) return
  const voce = (quadro?.coda?.voci ?? []).find((v) => v.uid === d.scelta)
  const q = Number(d.q)
  const quesito = voce && voce.domanda?.evento === d.evento ? voce.domanda.domande?.[q] : undefined
  if (!voce || !quesito?.multi) {
    avviso(T.pannello.questionChanged)
    disegna()
    return
  }
  const chiave = V.chiaveScelta(voce.uid, voce.domanda.evento, q)
  const indici = (scelte.selezioni[chiave] || []).filter((i) => quesito.opzioni?.[i])
  if (!indici.length) return
  return mandaScelta(d, voce, q, indici, el)
}

// ---------- Pulizia esplicita: agenti finiti di un bot (SPAWNED) e mail di run_unbound ----------

function botSpawnedDi(botId, server) {
  return (quadro?.bot ?? []).find((b) => b.id === botId && (b.server?.via || '') === (server || '')) || null
}

function apriSpawnedConferma(d) {
  const botId = d.spawnedBot
  const server = d.spawnedServer || ''
  const bot = botSpawnedDi(botId, server)
  if (!bot) return
  const chiavi = d.spawnedChiave ? [d.spawnedChiave] : (bot.figli || []).filter(V.figlioPulibile).map((f) => f.chiave)
  const key = V.chiaveBotSpawned(bot)
  if (!chiavi.length) {
    rev.spawnedConfirm = null
    rev.spawnedFeedback = { ...rev.spawnedFeedback, [key]: { stato: 'ok', testo: T.runs.cleaned(0) } }
  } else {
    rev.spawnedConfirm = { bot: botId, server, chiavi }
  }
  disegna()
}

async function eseguiSpawned() {
  const c = rev.spawnedConfirm
  if (!c) return
  const key = `${c.server || ''}:${c.bot}`
  rev.spawnedConfirm = null
  rev.spawnedFeedback = { ...rev.spawnedFeedback, [key]: { stato: 'attesa', testo: T.bot.cleaning } }
  disegna()
  try {
    const esito = await api.plugin.request('regia.spawned.pulisci', { botId: c.bot, server: c.server, chiavi: c.chiavi, conferma: true })
    if (esito?.quadro) {
      const prima = quadro
      quadro = esito.quadro
      animazioni(quadro)
      muovi(prima, quadro)
    }
    const ok = Boolean(esito?.ok)
    rev.spawnedFeedback = { ...rev.spawnedFeedback, [key]: { stato: ok ? 'ok' : 'errore', testo: esito?.message || (ok ? T.runs.cleaned(0) : T.pannello.errorWord) } }
    if (!esito?.quadro) void carica()
    void caricaRevisione(false)
  } catch (errore) {
    rev.spawnedFeedback = { ...rev.spawnedFeedback, [key]: { stato: 'errore', testo: T.bot.cleanFailed(errore?.message || T.pannello.errorWord) } }
  }
  disegna()
}

async function eseguiRipristinaSpawned(botId, server) {
  const key = `${server || ''}:${botId}`
  rev.spawnedFeedback = { ...rev.spawnedFeedback, [key]: { stato: 'attesa', testo: T.bot.restoring } }
  disegna()
  try {
    const esito = await api.plugin.request('regia.spawned.ripristina', { botId, server: server || '' })
    if (esito?.quadro) {
      const prima = quadro
      quadro = esito.quadro
      animazioni(quadro)
      muovi(prima, quadro)
    }
    rev.spawnedFeedback = { ...rev.spawnedFeedback, [key]: { stato: esito?.ok ? 'ok' : 'errore', testo: esito?.message || (esito?.ok ? T.bot.restored(esito?.restored || 0) : T.pannello.errorWord) } }
  } catch (errore) {
    rev.spawnedFeedback = { ...rev.spawnedFeedback, [key]: { stato: 'errore', testo: T.bot.cleanFailed(errore?.message || T.pannello.errorWord) } }
  }
  disegna()
}

async function apriUnbound(host, rowId) {
  const runs = rev.dati?.runs?.runs ?? []
  const run = runs.find((r) => r.host === host && r.runId === 'run_unbound')
  const row = rigaRunsDi(rowId)
  const groupMessages = run?.messages?.length ?? row?.messages?.length ?? 0
  const totalMessages = runs.filter((r) => r.host === host).reduce((n, r) => n + (r.messages?.length || 0), 0)
  rev.unboundConfirm = { host, runId: 'run_unbound', rowId: rowId || row?.id || '', groupMessages, totalMessages, loading: true }
  rev.feedbackRuns = { ...rev.feedbackRuns, __unbound: { stato: 'attesa', testo: T.runs.unboundCounting } }
  disegna()
  try {
    const esito = await api.plugin.request('regia.runs.messaggi', { azione: 'conta', host, runId: 'run_unbound' })
    const attuale = rev.unboundConfirm
    if (!attuale || attuale.host !== host) return
    if (esito?.ok) {
      rev.unboundConfirm = {
        ...attuale,
        groupMessages: typeof esito.groupMessages === 'number' ? esito.groupMessages : attuale.groupMessages,
        totalMessages: typeof esito.totalMessages === 'number' ? esito.totalMessages : attuale.totalMessages,
        truncated: Boolean(esito.truncated),
        loading: false
      }
      const { __unbound: _, ...resto } = rev.feedbackRuns
      rev.feedbackRuns = resto
    } else {
      rev.unboundConfirm = { ...attuale, loading: false }
      rev.feedbackRuns = { ...rev.feedbackRuns, __unbound: { stato: 'errore', testo: esito?.message || T.pannello.errorWord } }
    }
  } catch (errore) {
    if (rev.unboundConfirm && rev.unboundConfirm.host === host) rev.unboundConfirm = { ...rev.unboundConfirm, loading: false }
    rev.feedbackRuns = { ...rev.feedbackRuns, __unbound: { stato: 'errore', testo: T.runs.unboundFailed(errore?.message || T.pannello.errorWord) } }
  }
  disegna()
}

async function eseguiUnbound(azione) {
  const c = rev.unboundConfirm
  if (!c || (azione !== 'nascondi' && azione !== 'azzera')) return
  rev.unboundConfirm = null
  rev.feedbackRuns = { ...rev.feedbackRuns, __unbound: { stato: 'attesa', testo: azione === 'azzera' ? T.runs.unboundCleaning : T.runs.unboundHiding } }
  disegna()
  try {
    const esito = await api.plugin.request('regia.runs.messaggi', {
      azione,
      host: c.host,
      runId: 'run_unbound',
      ...(azione === 'azzera' ? { conferma: true } : {})
    })
    if (esito?.quadro) rev.dati = esito.quadro
    const ok = Boolean(esito?.ok)
    rev.feedbackRuns = { ...rev.feedbackRuns, __unbound: { stato: ok ? 'ok' : 'errore', testo: esito?.message || (ok ? '' : T.pannello.errorWord) } }
  } catch (errore) {
    rev.feedbackRuns = { ...rev.feedbackRuns, __unbound: { stato: 'errore', testo: T.runs.unboundFailed(errore?.message || T.pannello.errorWord) } }
  }
  disegna()
}

document.addEventListener('click', async (evento) => {
  const dentroMenuChat = evento.target instanceof Element ? evento.target.closest('.chat-scelta') : null
  const triggerChat = evento.target instanceof Element ? evento.target.closest('[data-chat-scelta]') : null
  if (sceltaChat && !dentroMenuChat && (!triggerChat || triggerChat !== sceltaChat.trigger)) chiudiSceltaChat()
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
  const el = evento.target instanceof Element ? evento.target.closest('button, [data-apri], [data-vai], [data-vista], [data-scegli], [data-chat-scelta]') : null
  // Un clic fuori dal tabellone richiude il suo elenco; uno dentro (una riga, «show in Office») pure, dopo aver fatto il suo.
  const fuori = !(evento.target instanceof Element && evento.target.closest('#tabellone'))
  if ((tab.fisso || tab.sopra) && (fuori || (el && !('tab' in el.dataset)))) {
    chiudiTab()
    if (!el) disegna()
  }
  if (!el) return
  const d = el.dataset
  nascondiFumetto()
  if ('chatTab' in d) {
    const bot = sceltaChat ? botDiScelta(sceltaChat.botId) : null
    const tab = bot?.chatTabs?.find((t) => t.id === d.chatTab)
    const ripiego = sceltaChat?.ripiego || (bot ? 'bot:' + bot.nome : '')
    chiudiSceltaChat()
    if (bot && tab) await apriBersaglio(V.bersaglioChat(bot, tab.id), ripiego)
    return
  } else if ('spawnedPulisci' in d) {
    apriSpawnedConferma(d)
  } else if ('spawnedConferma' in d) {
    await eseguiSpawned()
  } else if ('spawnedAnnulla' in d) {
    rev.spawnedConfirm = null
    disegna()
  } else if ('spawnedRipristina' in d) {
    await eseguiRipristinaSpawned(d.spawnedBot, d.spawnedServer || '')
  } else if ('runsUnbound' in d) {
    const row = d.runsId ? rigaRunsDi(d.runsId) : null
    const host = d.runsHost || row?.host || rev.filtro?.host || 'local'
    await apriUnbound(host, d.runsId || row?.id || '')
  } else if ('runsUnboundAzione' in d) {
    await eseguiUnbound(d.runsUnboundAzione)
  } else if ('runsUnboundAnnulla' in d) {
    rev.unboundConfirm = null
    disegna()
  } else if ('multiOpzione' in d) {
    cambiaMulti(el)
  } else if ('inviaMulti' in d) {
    await inviaMulti(el)
  } else if ('scelta' in d) {
    await scegli(d, el)
  } else if ('tab' in d) {
    // Un numero del tabellone: il clic (o il tocco) apre e fissa l'elenco dei suoi agenti, un altro lo chiude.
    tab.fisso = tab.fisso === d.tab ? '' : d.tab
    tab.sopra = ''
    disegna()
  } else if (el.id === 'aggiorna') {
    el.disabled = true
    await carica('regia.aggiorna')
    await caricaRevisione(true)
    await caricaUso(true)
    el.disabled = false
  } else if (d.vista) {
    vista = d.vista in VISTE ? d.vista : 'panoramica'
    if (vista === 'revisione') {
      rev.sezione = 'revSezione' in d ? d.revSezione : ''
      if (!rev.dati) void caricaRevisione()
    } else if (vista === 'runs') {
      if ('runsFiltroStato' in d) {
        rev.runsFiltro = { ...rev.runsFiltro, status: d.runsFiltroStato, ...(d.runsFiltroStato === 'completed' ? { storico: true } : {}) }
      } else rev.runsFiltro = { ...rev.runsFiltro, status: '' }
      if (!rev.dati) void caricaRevisione()
    } else if (vista === 'uso') {
      if (!uso.dati) void caricaUso(false)
    }
    if ('revTutto' in d) {
      rev.filtro = { host: '__all__', workspace: '__all__' }
      void caricaRevisione(false, rev.filtro)
    }
    // Dal diagramma si arriva all'Ufficio anche già filtrato su chi aspetta.
    if ('stato' in d) {
      scelte.stato = d.stato
      // Dal tabellone anche per fornitore; da ogni altro punto il filtro del fornitore si toglie.
      scelte.fornitore = d.fornitore || ''
    }
    disegna()
    scrollTo(0, 0)
  } else if ('revEspandi' in d) {
    const id = d.revEspandi
    const aperto = rev.espansi.includes(id)
    rev.espansi = aperto ? rev.espansi.filter((x) => x !== id) : [...rev.espansi, id]
    if (!aperto && !rev.dettagli[id]) {
      rev.dettagli = { ...rev.dettagli, [id]: { stato: 'carico' } }
      disegna()
      try {
        const r = await api.plugin.request('regia.revisione.dettaglio', { id })
        rev.dettagli = { ...rev.dettagli, [id]: r?.ok ? { stato: 'pronto', testo: r.testo } : { stato: 'errore', errore: r?.errore || T.pannello.errorWord } }
      } catch (errore) {
        rev.dettagli = { ...rev.dettagli, [id]: { stato: 'errore', errore: errore?.message || T.pannello.errorWord } }
      }
    }
    disegna()
  } else if ('revAzione' in d) {
    await azioneRevisione(d.revId, d.revAzione)
  } else if ('revApriRispondi' in d) {
    rev.rispondi = rev.rispondi === d.revApriRispondi ? '' : d.revApriRispondi
    disegna()
  } else if ('revInvia' in d) {
    const id = d.revInvia
    const box = [...document.querySelectorAll('[data-rev-testo]')].find((x) => x.dataset.revTesto === id)
    const testo = box instanceof HTMLTextAreaElement ? box.value.trim() : ''
    if (!testo) {
      rev.esiti = { ...rev.esiti, [id]: { stato: 'errore', testo: T.revisione.replyHint } }
      disegna()
    } else await azioneRevisione(id, 'rispondi', testo)
  } else if ('revAnnulla' in d) {
    rev.rispondi = ''
    disegna()
  } else if ('revSezione' in d) {
    rev.sezione = d.revSezione
    disegna()
  } else if ('revCorpoDone' in d) {
    rev.mostraCompletati = !rev.mostraCompletati
    disegna()
  } else if ('revTutto' in d) {
    rev.filtro = { host: '__all__', workspace: '__all__' }
    void caricaRevisione(false, rev.filtro)
  } else if ('runsEspandi' in d) {
    const id = d.runsEspandi
    const aperto = rev.espansiRuns.includes(id)
    rev.espansiRuns = aperto ? rev.espansiRuns.filter((x) => x !== id) : [...rev.espansiRuns, id]
    disegna()
    if (!aperto && !rev.dettagliRuns[id]) await caricaDettaglioRuns(rigaRunsDi(id))
  } else if ('runsAzione' in d) {
    await azioneRuns(rigaRunsDi(d.runsId), d.runsAzione)
  } else if ('runsApriRispondi' in d) {
    rev.rispondiRuns = rev.rispondiRuns === d.runsApriRispondi ? '' : d.runsApriRispondi
    disegna()
  } else if ('runsInvia' in d) {
    const id = d.runsInvia
    const box = [...document.querySelectorAll('[data-runs-testo]')].find((x) => x.dataset.runsTesto === id)
    const testo = box instanceof HTMLTextAreaElement ? box.value.trim() : ''
    if (!testo) {
      rev.feedbackRuns = { ...rev.feedbackRuns, [id]: { stato: 'errore', testo: T.runs.resultFailed(T.runs.replyPlaceholder) } }
      disegna()
    } else await azioneRuns(rigaRunsDi(id), 'reply', testo)
  } else if ('runsAnnulla' in d) {
    rev.rispondiRuns = ''
    disegna()
  } else if ('runsFiltroStato' in d) {
    const stato = d.runsFiltroStato
    const uguale = rev.runsFiltro.status === stato
    rev.runsFiltro = { ...rev.runsFiltro, status: uguale ? '' : stato, ...(!uguale && stato === 'completed' ? { storico: true } : {}) }
    disegna()
  } else if ('runsStorico' in d) {
    rev.runsFiltro = { ...rev.runsFiltro, storico: !rev.runsFiltro.storico }
    disegna()
  } else if ('runsPiu' in d) {
    const row = rigaRunsDi(d.runsPiu)
    const dett = rev.dettagliRuns[d.runsPiu]?.dati
    if (row && dett?.cursor) await caricaDettaglioRuns(row, true, dett.cursor)
  } else if ('runsPulisci' in d) {
    rev.feedbackRuns = { ...rev.feedbackRuns, __globale: { stato: 'attesa', testo: T.runs.cleaning } }
    disegna()
    try {
      const esito = await api.plugin.request('regia.runs.pulisci')
      if (esito?.quadro) rev.dati = esito.quadro
      rev.feedbackRuns = { ...rev.feedbackRuns, __globale: { stato: esito?.ok === false ? 'errore' : 'ok', testo: esito?.message || T.runs.cleaned(esito?.cleaned || 0) } }
    } catch (errore) {
      rev.feedbackRuns = { ...rev.feedbackRuns, __globale: { stato: 'errore', testo: T.runs.resultFailed(errore?.message || T.pannello.errorWord) } }
    }
    disegna()
  } else if ('runsScan' in d) {
    rev.feedbackRuns = { ...rev.feedbackRuns, __globale: { stato: 'attesa', testo: T.runs.scanning } }
    disegna()
    try {
      const esito = await api.plugin.request('regia.runs.scansione', { motivo: 'manual', forza: true })
      if (esito?.quadro) rev.dati = esito.quadro
      rev.feedbackRuns = { ...rev.feedbackRuns, __globale: { stato: esito?.ok === false ? 'errore' : 'ok', testo: esito?.message || T.runs.scanDone(esito?.scan?.summary?.total || 0) } }
    } catch (errore) {
      rev.feedbackRuns = { ...rev.feedbackRuns, __globale: { stato: 'errore', testo: T.runs.resultFailed(errore?.message || T.pannello.errorWord) } }
    }
    disegna()
  } else if ('runsDoctor' in d) {
    rev.feedbackRuns = { ...rev.feedbackRuns, __globale: { stato: 'attesa', testo: T.runs.doctoring } }
    disegna()
    try {
      const esito = await api.plugin.request('regia.runs.doctor', { forza: true })
      if (esito?.quadro) rev.dati = esito.quadro
      rev.feedbackRuns = { ...rev.feedbackRuns, __globale: { stato: esito?.ok === false ? 'errore' : 'ok', testo: esito?.message || T.runs.doctorDone(Boolean(esito?.report?.ok)) } }
    } catch (errore) {
      rev.feedbackRuns = { ...rev.feedbackRuns, __globale: { stato: 'errore', testo: T.runs.resultFailed(errore?.message || T.pannello.errorWord) } }
    }
    disegna()
  } else if ('usoRange' in d) {
    uso.range = d.usoRange
    disegna()
  } else if ('usoGiorno' in d) {
    uso.filtro = { ...uso.filtro, day: uso.filtro.day === d.usoGiorno ? '' : d.usoGiorno }
    disegna()
  } else if ('usoPulisciGiorno' in d) {
    uso.filtro = { ...uso.filtro, day: '' }
    disegna()
  } else if ('usoSessione' in d) {
    uso.selected = d.usoSessione
    uso.letto = null
    uso.detail = { stato: 'idle' }
    uso.quick = false
    uso.trend = { ...uso.trend, index: null, step: null, compare: null }
    disegna()
    $('vista')?.querySelector('.uso-dettaglio')?.scrollIntoView({ block: 'start', behavior: fermo ? 'auto' : 'smooth' })
  } else if ('usoIndietro' in d) {
    uso.selected = ''
    uso.letto = null
    uso.detail = { stato: 'idle' }
    uso.quick = false
    uso.trend = { ...uso.trend, index: null, step: null, compare: null }
    disegna()
  } else if ('usoLeggi' in d) {
    await leggiSessioneUso()
  } else if ('usoApriFile' in d) {
    $('vista')?.querySelector('[data-uso-file]')?.click()
  } else if ('usoPulisciImport' in d) {
    uso.importi = []
    uso.importFiles = 0
    uso.importEvents = 0
    uso.importErrors = []
    uso.importInfo = null
    uso.letto = null
    uso.detail = { stato: 'idle' }
    uso.matches = {}
    uso.matchWarnings = []
    disegna()
  } else if ('usoMatchApri' in d) {
    uso.matchOpen = !uso.matchOpen
    disegna()
  } else if ('usoMatch' in d) {
    await matchUso()
  } else if ('usoMatchPulisci' in d) {
    uso.matches = {}
    uso.matchWarnings = []
    disegna()
  } else if ('usoQuick' in d) {
    uso.quick = !uso.quick
    disegna()
  } else if ('usoTrendGran' in d) {
    uso.trend = { ...uso.trend, granularity: d.usoTrendGran, index: null, step: null, compare: null }
    disegna()
  } else if ('usoTrendMode' in d) {
    uso.trend = { ...uso.trend, mode: d.usoTrendMode }
    disegna()
  } else if ('usoView' in d) {
    uso.trend = { ...uso.trend, view: d.usoView }
    disegna()
  } else if ('usoNav' in d) {
    const points = puntiTrendUso()
    if (points.length) {
      const current = Number.isInteger(uso.trend.index) ? uso.trend.index : points.length - 1
      const next = d.usoNav === 'prev' ? current - 1 : current + 1
      uso.trend = { ...uso.trend, index: Math.max(0, Math.min(points.length - 1, next)), step: null }
      disegna()
    }
  } else if ('usoCumulative' in d) {
    uso.trend = { ...uso.trend, cumulative: !uso.trend.cumulative }
    disegna()
  } else if ('usoCat' in d) {
    uso.trend = { ...uso.trend, category: d.usoCat }
    disegna()
  } else if ('usoStep' in d) {
    const stepIndex = Number(d.usoStep)
    if (Number.isInteger(stepIndex)) {
      uso.trend = { ...uso.trend, step: stepIndex }
      disegna()
    }
  } else if ('usoFleet' in d) {
    const sid = d.usoFleet || ''
    const found = (uso.dati?.sessions || []).find((s) => s.sessionId === sid) || (uso.importi || []).find((p) => p.sessionId === sid)
    if (found) {
      uso.selected = found.key || `local::${found.sessionId}`
      uso.letto = null
      uso.detail = { stato: 'idle' }
      uso.quick = false
      uso.trend = { ...uso.trend, index: null, step: null, compare: null }
      disegna()
      $('vista')?.querySelector('.uso-dettaglio')?.scrollIntoView({ block: 'start', behavior: fermo ? 'auto' : 'smooth' })
    } else {
      uso.feedback = T.uso.noSessionForFleet(d.usoFleetName || sid)
      disegna()
    }
  } else if ('chatScelta' in d) {
    if (!apriSceltaChat(el)) {
      if (d.apri) {
        disegna()
        await apriInOrca(d)
      } else if (d.vai) {
        vai(d.vai)
      }
    }
  } else if (d.vai) {
    vai(d.vai)
  } else if ('scegli' in d) {
    // Un clic su un avatar apre la sua scheda sotto la mappa; un altro clic, o la ✕, la chiude.
    scelte.scelto = scelte.scelto === d.scegli ? '' : d.scegli
    if (scelte.scelto) scelte.prova = ''
    disegna()
    if (scelte.scelto) $('scheda-agente')?.scrollIntoView({ block: 'nearest', behavior: fermo ? 'auto' : 'smooth' })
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

// Filtri e ricerca di Review e Runs.
document.addEventListener('change', (evento) => {
  const el = evento.target
  if (!(el instanceof HTMLSelectElement) && !(el instanceof HTMLInputElement)) return
  const d = el.dataset
  if ('revFiltroHost' in d || 'revFiltroWorkspace' in d) {
    const host = document.querySelector('[data-rev-filtro-host]')
    const ws = document.querySelector('[data-rev-filtro-workspace]')
    rev.filtro = { host: host instanceof HTMLSelectElement ? host.value : rev.filtro.host, workspace: ws instanceof HTMLSelectElement ? ws.value : rev.filtro.workspace }
    void caricaRevisione(false, rev.filtro)
    return
  }
  if ('runsFiltroProgetto' in d) {
    rev.runsFiltro = { ...rev.runsFiltro, project: el.value }
    disegna()
    return
  }
  if ('runsFiltroAgente' in d) {
    rev.runsFiltro = { ...rev.runsFiltro, agent: el.value }
    disegna()
    return
  }
  if ('runsGruppo' in d) {
    rev.runsFiltro = { ...rev.runsFiltro, gruppo: el.value }
    disegna()
    return
  }
  if ('runsQuery' in d) {
    rev.runsFiltro = { ...rev.runsFiltro, query: el.value }
    disegna()
  }
})

// Filtri, ricerca, puntatori del trend, impostazioni Usage e import manuali (solo qui nel pannello).
document.addEventListener('change', async (evento) => {
  const el = evento.target
  if (!(el instanceof HTMLElement)) return
  const d = el.dataset || {}
  if ('usoFile' in d && el instanceof HTMLInputElement) {
    await importaUsoFiles(el.files ? [...el.files] : [])
    el.value = ''
    return
  }
  if ('usoWorkspace' in d && el instanceof HTMLSelectElement) {
    uso.filtro = { ...uso.filtro, workspace: el.value }
    disegna()
    return
  }
  if ('usoAgent' in d && el instanceof HTMLSelectElement) {
    uso.filtro = { ...uso.filtro, agent: el.value }
    disegna()
    return
  }
  if ('usoSort' in d && el instanceof HTMLSelectElement) {
    uso.filtro = { ...uso.filtro, sort: el.value }
    disegna()
    return
  }
  if ('usoSearch' in d && el instanceof HTMLInputElement) {
    uso.filtro = { ...uso.filtro, search: el.value }
    disegna()
    return
  }
  if ('usoPoint' in d && el instanceof HTMLSelectElement) {
    const idx = Number(el.value)
    if (Number.isInteger(idx)) uso.trend = { ...uso.trend, index: idx, step: null }
    disegna()
    return
  }
  if ('usoCompare' in d && el instanceof HTMLSelectElement) {
    uso.trend = { ...uso.trend, compare: el.value === '' ? null : Number(el.value) }
    disegna()
    return
  }
  if ('usoSetting' in d) {
    await aggiornaImpostazioneUso(el)
  }
})

// Da tastiera: i nodi del diagramma non sono <button>, quindi Invio e Spazio li premono qui.
document.addEventListener('keydown', (evento) => {
  const campo = evento.target instanceof HTMLInputElement && 'runsQuery' in evento.target.dataset ? evento.target : null
  if (campo && evento.key === 'Enter') {
    evento.preventDefault()
    rev.runsFiltro = { ...rev.runsFiltro, query: campo.value }
    disegna()
    return
  }
  const campoUso = evento.target instanceof HTMLInputElement && 'usoSearch' in evento.target.dataset ? evento.target : null
  if (campoUso && evento.key === 'Enter') {
    evento.preventDefault()
    uso.filtro = { ...uso.filtro, search: campoUso.value }
    disegna()
    return
  }
  if (evento.key === 'Escape') {
    if (sceltaChat) {
      evento.preventDefault()
      chiudiSceltaChat({ focusTrigger: true })
      return nascondiFumetto()
    }
    if (tab.fisso || tab.sopra) { chiudiTab(); disegna() }
    else if (scelte.prova) { scelte.prova = ''; disegna() }
    return nascondiFumetto()
  }
  if (sceltaChat && menuChat?.contains(document.activeElement)) {
    const voci = [...menuChat.querySelectorAll('[role="menuitem"]')]
    if (voci.length && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(evento.key)) {
      evento.preventDefault()
      const i = voci.indexOf(document.activeElement)
      const prossimo = evento.key === 'Home'
        ? 0
        : evento.key === 'End'
          ? voci.length - 1
          : (Math.max(i, 0) + (evento.key === 'ArrowDown' ? 1 : -1) + voci.length) % voci.length
      voci[prossimo].focus({ preventScroll: true })
      return
    }
  }
  if (!sceltaChat && (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') && evento.target instanceof Element) {
    const trigger = evento.target.closest('[data-chat-scelta]')
    if (trigger) {
      evento.preventDefault()
      apriSceltaChat(trigger)
      return
    }
  }
  if (evento.key !== 'Enter' && evento.key !== ' ') return
  const el = evento.target instanceof Element && evento.target.matches('[role="button"]:not(button)') ? evento.target : null
  if (!el) return
  evento.preventDefault()
  el.dispatchEvent(new MouseEvent('click', { bubbles: true }))
})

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
addEventListener('scroll', () => {
  chiudiSceltaChat()
  nascondiFumetto()
}, { passive: true })
addEventListener('resize', () => chiudiSceltaChat())

// ---------- la scelta della scheda chat di un bot ----------
menuChat = document.createElement('div')
menuChat.className = 'chat-scelta'
menuChat.setAttribute('role', 'menu')
menuChat.hidden = true
document.body.append(menuChat)

function botDiScelta(id) {
  return (quadro?.bot ?? []).find((b) => String(b.id) === id) || null
}

function triggerChatPer(id, preferito = null, chiave = '') {
  if (preferito instanceof Element && preferito.isConnected && preferito.dataset.chatScelta === id) return preferito
  const tutti = [...document.querySelectorAll('[data-chat-scelta]')].filter((el) => el.dataset.chatScelta === id)
  return (chiave && tutti.find((el) => el.dataset.k === chiave)) || (preferito instanceof Element && preferito.isConnected ? preferito : null) || tutti[0] || null
}

function riempiSceltaChat(bot) {
  const tabs = Array.isArray(bot.chatTabs) ? bot.chatTabs : []
  const firma = `${bot.id}\n` + tabs.map((t) => [t.id, t.titolo, t.home ? '1' : '0', t.stato || ''].join('\t')).join('\n')
  if (menuChat.dataset.firma === firma) return false
  menuChat.dataset.firma = firma
  menuChat.setAttribute('aria-label', T.chatTabs.choose(bot.nome))
  menuChat.replaceChildren(...tabs.map((tab) => {
    const voce = document.createElement('button')
    voce.type = 'button'
    voce.className = 'chat-voce'
    voce.setAttribute('role', 'menuitem')
    voce.dataset.chatTab = tab.id
    voce.dataset.k = `chat-tab:${bot.id}:${tab.id}`
    const stato = tab.stato ? V.dici(tab.stato) : ''
    const nome = tab.home ? T.chatTabs.home : (tab.titolo || T.chatTabs.untitled)
    const etichetta = T.chatTabs.tab(nome, stato)
    voce.setAttribute('aria-label', etichetta)
    voce.title = etichetta
    if (tab.stato) {
      const pallino = document.createElement('span')
      pallino.className = 'pallino c-' + V.chiave(tab.stato)
      pallino.setAttribute('aria-hidden', 'true')
      voce.append(pallino)
    }
    const testo = document.createElement('span')
    testo.className = 'chat-nome taglia'
    testo.textContent = nome
    voce.append(testo)
    return voce
  }))
  return true
}

function posizionaSceltaChat(trigger) {
  if (!trigger || !trigger.isConnected) return
  const r = trigger.getBoundingClientRect()
  const l = menuChat.offsetWidth
  const a = menuChat.offsetHeight
  const sinistra = Math.max(4, Math.min(r.left, innerWidth - l - 4))
  const sotto = r.bottom + 6 + a <= innerHeight - 4
  const sopra = r.top - 6 - a >= 4
  const alto = sotto || !sopra ? Math.max(4, Math.min(r.bottom + 6, innerHeight - a - 4)) : r.top - a - 6
  menuChat.style.left = sinistra + 'px'
  menuChat.style.top = alto + 'px'
}

function apriSceltaChat(trigger, ripiegoForzato = '') {
  if (!(trigger instanceof Element) || !menuChat) return false
  const id = trigger.dataset.chatScelta || ''
  if (!id) return false
  const trovato = triggerChatPer(id, trigger, trigger.dataset.k || '')
  if (!trovato) return false
  if (sceltaChat && !menuChat.hidden && sceltaChat.trigger === trovato) {
    chiudiSceltaChat({ focusTrigger: true })
    return true
  }
  const bot = botDiScelta(id)
  if (!bot || !V.haSceltaChat(bot)) return false
  if (sceltaChat) chiudiSceltaChat()
  sceltaChat = { botId: id, trigger: trovato, ripiego: ripiegoForzato || trovato.dataset.ripiego || '', vista }
  trovato.setAttribute('aria-expanded', 'true')
  menuChat.dataset.firma = ''
  riempiSceltaChat(bot)
  menuChat.hidden = false
  posizionaSceltaChat(trovato)
  const voci = [...menuChat.querySelectorAll('[role="menuitem"]')]
  if (voci.length) voci[0].focus({ preventScroll: true })
  return true
}

function chiudiSceltaChat({ focusTrigger = false } = {}) {
  if (!sceltaChat && (!menuChat || menuChat.hidden)) return
  const trigger = sceltaChat?.trigger
  if (trigger instanceof Element) trigger.setAttribute('aria-expanded', 'false')
  if (menuChat) {
    menuChat.hidden = true
    menuChat.replaceChildren()
    menuChat.dataset.firma = ''
  }
  sceltaChat = null
  if (focusTrigger && trigger instanceof Element && trigger.isConnected) trigger.focus({ preventScroll: true })
}

function aggiornaSceltaChat() {
  if (!sceltaChat || !menuChat) return
  const bot = botDiScelta(sceltaChat.botId)
  const dentro = menuChat.contains(document.activeElement)
  if (!bot || !V.haSceltaChat(bot) || sceltaChat.vista !== vista) {
    chiudiSceltaChat({ focusTrigger: dentro && sceltaChat.vista === vista })
    return
  }
  const trovato = triggerChatPer(sceltaChat.botId, null, sceltaChat.trigger?.dataset?.k || '')
  if (!trovato) {
    chiudiSceltaChat({ focusTrigger: dentro })
    return
  }
  sceltaChat.trigger = trovato
  trovato.setAttribute('aria-expanded', 'true')
  const attivo = dentro ? document.activeElement?.dataset?.chatTab || '' : ''
  const cambiato = riempiSceltaChat(bot)
  posizionaSceltaChat(trovato)
  if (cambiato && dentro) {
    const voci = [...menuChat.querySelectorAll('[role="menuitem"]')]
    const scelta = (attivo && voci.find((v) => v.dataset.chatTab === attivo)) || voci[0]
    scelta?.focus({ preventScroll: true })
  }
}

document.addEventListener('focusin', (evento) => {
  if (!sceltaChat) return
  const t = evento.target
  if (t instanceof Node && (menuChat.contains(t) || (t instanceof Element && t.closest('[data-chat-scelta]') === sceltaChat.trigger))) return
  chiudiSceltaChat()
})

// A pagina nascosta (un'altra scheda, la finestra ridotta a icona, lo schermo spento) non si legge e non si
// disegna: un avviso di dati nuovi resta segnato, e al ritorno si richiede il quadro una volta.
let nascosta = document.visibilityState === 'hidden'
let arretrato = false
api.plugin.on('regia.cambiato', () => {
  if (nascosta) arretrato = true
  else void carica()
})
api.plugin.on('regia.revisione.cambiato', () => {
  if (nascosta) arretrato = true
  else void caricaRevisione(false)
})
api.plugin.on('regia.uso.cambiato', () => {
  if (nascosta) arretrato = true
  else if (vista === 'uso' || uso.dati) void caricaUso(false)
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
  timer = [
    setInterval(orologio, 1000),
    setInterval(() => {
      if (!nascosta && quadro) void caricaRevisione(false)
    }, 15_000),
    setInterval(() => {
      if (!nascosta && (vista === 'uso' || uso.dati)) void caricaUso(false)
    }, 6_500),
    setInterval(disegna, 30_000)
  ]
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
    void caricaRevisione(false)
    if (uso.dati) void caricaUso(false)
  } else disegna()
}
document.addEventListener('visibilitychange', cambiaVisibilita)
orologio()
if (!nascosta) avviaTimer()
document.documentElement.classList.toggle('nascosta', nascosta)

// Il template di colore: si legge prima del primo disegno, così il pannello parte coi colori giusti. Una scelta fatta
// altrove (un'altra finestra del pannello) arriva da sola: il CSS cambia subito e, se il riquadro «[ prefs ]» è aperto,
// la sezione «colors» si ridisegna col radio giusto. Uno storage lento non tiene fermo il primo disegno più di 400 ms.
const colori = avviaColori(api, { cambiato: () => prefs?.ridisegna() })
await Promise.race([colori.pronto, new Promise((fatto) => setTimeout(fatto, 400))])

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
prefs = montaPrefs({ tasto: $('prefs'), riquadro: $('pref-riquadro'), sezioni: [sezModelli.sezione, coloriPref] })

// Il pannello si apre sempre sulla Panoramica: il diagramma dei flussi è la prima cosa che si vede.
await carica()
await caricaRevisione()
