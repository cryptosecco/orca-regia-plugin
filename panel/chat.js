// La vista «Chats»: una riga per chat, raggruppate per bot (richiudibili quando un bot ne ha più d'una aperta), e sotto gli
// agenti fuori dalle case dei bot, per progetto. Qui c'è solo HTML: dalle righe che dà il worker (`regia.chat`, src/chat.ts)
// alla pagina. Un clic su una riga apre quella chat in Orca. «close», solo per un agente in un terminale, chiede conferma
// nella riga stessa: il comando parte dal secondo clic, con la conferma che il worker ha dato al primo (regia.js).
import { etichettaModello } from './models.js'
import { contoHtml } from './conti.js'
import { sezioneSpunte } from './prefs.js'
import { T } from './testi.js'
import { azApri, chiave, chiaveIcona, comeSiLegge, e, fa, nomeConServer, plurale, ritratto, segno, suaDi, suServer } from './viste.js'

// ---------- i campi in più, spenti in partenza (la sezione «chats view» del riquadro «[ prefs ]») ----------
/** La chiave nello storage del plugin: la scrive il pannello, e il worker legge modelli e token, e manda il testo delle anteprime, solo se è accesa (src/campi.ts). */
export const CHIAVE_CAMPI = 'chat.campi'
export const campiDa = (x) => ({ modello: x?.modello === true, token: x?.token === true, anteprima: x?.anteprima === true })
/** Quanti token, in breve: 950, 12k, 3.4M. Mille migliaia si scrivono 1M, mai 1000k. */
export function tokenCorti(n) {
  if (n < 1000) return String(Math.round(n))
  if (n < 999_500) return `${Math.round(n / 1000)}k`
  const m = n / 1e6
  return `${m < 99.95 ? m.toFixed(1).replace(/\.0$/, '') : Math.round(m)}M`
}
/** La sezione «chats view» dei prefs. */
export const sezioneChat = ({ storage, cambiate, fallita, pazienza }) =>
  sezioneSpunte({
    storage,
    cambiate,
    fallita,
    pazienza,
    id: 'chat',
    chiave: CHIAVE_CAMPI,
    da: campiDa,
    titolo: () => T.chat.prefsHead,
    voci: () => ({ modello: T.chat.prefModel, token: T.chat.prefTokens, anteprima: T.chat.prefPreview }),
    note: () => [T.chat.prefWhere, T.chat.prefPreviewWhat]
  })

/** Le righe con i soli campi in più che si vogliono vedere (`vedi`: `modello`, `token`, `anteprima`, `conto`), qualunque cosa abbia mandato il worker. */
export function conCampi(elenco, vedi) {
  const via = ['modello', 'token', 'anteprima', 'conto'].filter((k) => !vedi[k])
  if (!elenco || !via.length) return elenco
  const pulite = (righe) => righe.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !via.includes(k))))
  return { ...elenco, bot: elenco.bot.map((b) => ({ ...b, aperte: pulite(b.aperte), chiuse: pulite(b.chiuse) })), progetti: elenco.progetti.map((p) => ({ ...p, aperte: pulite(p.aperte) })) }
}
/**
 * Le righe che il pannello tiene. `chiedi`: la richiesta al worker; `vedi`: i campi che si possono mostrare adesso. Un campo
 * spento sparisce subito anche da quello che si tiene (`scelta`, da chiamare a ogni cambio di preferenza), e non torna con una
 * risposta partita prima del cambio, né con una arrivata dopo una più nuova. `carica` dice se c'è qualcosa di nuovo.
 */
export function tieniRighe({ chiedi, vedi }) {
  let righe = null, scelte = 0, partite = 0, arrivata = 0
  return {
    righe: () => conCampi(righe, vedi()),
    scelta: () => {
      scelte++
      righe = conCampi(righe, vedi())
    },
    carica: async () => {
      const mia = ++partite, prima = scelte, r = await chiedi()
      if (!r || !Array.isArray(r.bot) || prima !== scelte || mia < arrivata) return false
      arrivata = mia
      righe = conCampi(r, vedi())
      return true
    }
  }
}

/** Gli stati, dal più urgente: è l'ordine delle righe, dei filtri e dei tasti 1–5. */
export const STATI_CHAT = ['aspetta te', 'al lavoro', 'errore', 'finito', 'fermo']

const gruppiDi = (x) => [...x.bot.map((b) => ({ ...b, id: 'b:' + b.id, bot: b.id })), ...x.progetti.map((p) => ({ ...p, id: 'p:' + p.nome, bot: '', chiuse: [] }))]
const titoloDi = (r) => (r.home ? T.chat.home : r.titolo || T.chat.newChat)
const perche = (r) => (typeof T.chat.perche[r.perche] === 'function' ? T.chat.perche[r.perche](r.n) : T.chat.perche[r.perche] || '')

/** Il tasto che chiude il terminale di un agente e, premuto, la domanda al suo posto. Mai per una chat. */
function chiusura(r, vista) {
  if (!r.chiudibile || r.genere !== 'agente') return ['', '']
  if (vista.chatDaChiudere !== r.chiave) return [`<button type="button" class="ch-x" data-chat-chiudi="${e(r.chiave)}" data-k="chiudi:${e(r.chiave)}" title="${e(T.chat.closeTitle)}" aria-label="${e(T.chat.closeOf(titoloDi(r)))}">${T.chat.close}</button>`, '']
  const via = vista.chatInChiusura ? ' disabled' : ''
  // Senza la conferma del worker non c'è ancora niente da premere. Che sta lavorando lo dice la riga, o il worker, che può saperne di più.
  const lavora = r.stato === 'al lavoro' || vista.chatLavora
  return ['', `<div class="ch-conferma" role="group" aria-label="${e(T.chat.closeTitle)}"><span>${e(lavora ? T.chat.closeAskWorking : T.chat.closeAsk)}</span><button type="button" class="tasto conferma" data-chat-conferma="${e(r.chiave)}" data-k="conferma:${e(r.chiave)}"${via || (vista.chatGettone ? '' : ' disabled')}>${via ? T.chat.closing : T.chat.closeYes}</button><button type="button" class="collega" data-chat-chiudi="" data-k="annulla-chiusura"${via}>${T.chat.closeNo}</button></div>`]
}

function riga(r, ora, vista) {
  const [tastoChiudi, conferma] = chiusura(r, vista)
  const k = chiave(r.stato)
  const sotto = [perche(r), r.modello ? etichettaModello(r) : r.agente, r.token ? T.chat.tokens(tokenCorti(r.token)) : '', r.via ? T.chat.via(r.via) : '', r.genere === 'agente' && r.scheda !== r.titolo ? r.scheda : ''].filter(Boolean)
  return `<li class="ch-r c-${k}"><button type="button" class="ch-apri" data-chat-r="${e(r.stato)}" data-k="chat:${e(r.chiave)}"${azApri(r.apri)} title="${e(r.genere === 'chat' ? T.chat.openChat : T.openInOrca)}">
    <span class="ch-t">${segno(k)}${r.genere === 'agente' ? suServer(r) : ''}<b class="taglia">${e(titoloDi(r))}</b><span class="ch-q">${r.quando ? fa(r.quando, ora) : ''}</span></span>
    <span class="ch-p"><span class="ch-s">${T.chat.stati[r.stato]}</span>${sotto.map((t) => ` · ${e(t)}`).join('')}${r.conto && r.conto.manca !== 'programma' ? ` · ${e(T.conto.label)}: ${contoHtml(r.conto)}` : ''}</span>
    ${r.anteprima ? `<span class="ch-a">${e(r.anteprima)}</span>` : ''}</button>${tastoChiudi}${conferma}</li>`
}

/** Cosa dire dopo una chiusura. Senza risposta (la richiesta è scaduta, il worker si è fermato) non si sa com'è finita, e si dice quello. */
export const esitoChiusura = (r) => (r?.chiuso ? T.chat.closed : !r || r.incerto ? T.chat.closeUnknown : T.chat.notClosed(r.motivo || ''))

/** Un gruppo: la testata (un tasto che lo richiude, se ha più di una riga), le sue righe e, per un bot, le chat chiuse. */
function gruppo(g, q, ora, vista) {
  const stati = vista.chatStati || []
  const righe = stati.length ? g.aperte.filter((r) => stati.includes(r.stato)) : g.aperte
  if (stati.length && !righe.length) return ''
  const b = g.bot ? q.bot.find((x) => x.id === g.bot) : null
  const faccia = b ? ritratto({ nome: b.nome, ico: chiaveIcona(b), bot: true, foto: b.foto, sua: suaDi(b), emoji: b.emoji ?? null }) : ''
  const molte = g.aperte.length > 1
  // Con un filtro si vede sempre quello che ha trovato.
  const piegato = molte && !stati.length && (vista.chatPiegate || []).includes(g.id)
  const conti = STATI_CHAT.map((s) => [s, g.aperte.filter((r) => r.stato === s).length]).filter(([, n]) => n)
  const nome = `${faccia}${nomeConServer(b?.server ? b : { nome: g.nome || T.chat.elsewhere }, '', 'b')}${g.inPausa ? `<span class="muto">${T.stato.paused}</span>` : ''}<span class="ch-conti">${conti.map(([s, n]) => `<span class="c-${chiave(s)}" title="${e(T.chat.stati[s])}">${segno(chiave(s))}<span class="num">${n}</span></span>`).join('')}</span>`
  const testa = molte
    ? `<button type="button" class="ch-testa" data-chat-piega="${e(g.id)}" data-k="piega:${e(g.id)}" aria-expanded="${!piegato}" title="${piegato ? T.chat.unfold : T.chat.fold}"><span class="ch-f" aria-hidden="true">${piegato ? '▸' : '▾'}</span>${nome}</button>`
    : `<div class="ch-testa">${nome}</div>`
  const viste = (vista.chatChiuse || []).includes(g.id)
  const chiuse = g.chiuse.length && !stati.length && !piegato
    ? `<button type="button" class="collega ch-chiuse" data-chat-chiuse="${e(g.id)}" data-k="chiuse:${e(g.id)}" aria-expanded="${viste}">${viste ? T.chat.hideClosed : T.chat.showClosed(g.chiuse.length)}</button>${viste ? `<ul class="ch-l ch-vecchie">${g.chiuse.map((r) => riga(r, ora, vista)).join('')}</ul>` : ''}`
    : ''
  return `<section class="ch-g c-${chiave(g.stato)}">${testa}${piegato ? '' : righe.length ? `<ul class="ch-l">${righe.map((r) => riga(r, ora, vista)).join('')}</ul>` : `<p class="muto ch-vuoto">${T.chat.noneOpen}</p>`}${chiuse}</section>`
}

/** La vista. `vista.elenco`: le righe del worker (null finché non arrivano); `chatStati`, `chatPiegate`, `chatChiuse`: le scelte del pannello; `chatDaChiudere`: la riga che chiede conferma, `chatGettone`: quella che il worker ha dato per lei, `chatLavora`: lavorava, `chatInChiusura`: già confermata. */
export function chat(q, ora, vista = {}) {
  const x = vista.elenco
  if (!x) return `<p class="scheletro">${T.pannello.reading}</p>`
  const stati = vista.chatStati || [], gruppi = gruppiDi(x), tutte = gruppi.flatMap((g) => g.aperte)
  if (!gruppi.length) return `<p class="niente">${T.chat.none}</p>`
  const filtri = `<div class="filtri-coda ch-filtri" role="group" aria-label="${T.chat.filterBy}">${STATI_CHAT.map((s, i) => `<button type="button" class="c-${chiave(s)}" data-chat-stato="${s}" data-k="stato:${i}" aria-pressed="${stati.includes(s)}" title="${e(T.chat.filterKey(i + 1))}">${segno(chiave(s))} ${T.chat.stati[s]} <b class="num">${tutte.filter((r) => r.stato === s).length}</b></button>`).join('')}${stati.length ? `<button type="button" data-chat-stato="" data-k="stato:tutti">${T.coda.all}</button>` : ''}</div>`
  const dei = gruppi.filter((g) => g.bot).map((g) => gruppo(g, q, ora, vista)).join('')
  const altri = gruppi.filter((g) => !g.bot).map((g) => gruppo(g, q, ora, vista)).join('')
  const n = (y) => y.reduce((s, g) => s + g.aperte.length, 0)
  return `${filtri}
    <p class="ch-tasti muto">${T.chat.keys}</p>
    ${dei ? `<h2>${T.chat.ofBots} <small class="num">${plurale(n(x.bot), ...T.chat.nOpen)}</small></h2><div class="ch-gruppi">${dei}</div>` : ''}
    ${altri ? `<h2>${T.chat.agents} <small class="num">${n(x.progetti)}</small></h2><div class="ch-gruppi">${altri}</div>` : ''}
    ${dei || altri ? '' : `<p class="niente">${T.chat.noneMatch}</p>`}
    ${comeSiLegge(T.chat.help)}`
}

// ---------- la tastiera (regia.js la ascolta solo mentre questa vista è aperta) ----------
/**
 * Dove va il fuoco: `voci` sono gli elementi della vista in ordine, `{ k, stato }` (`stato` vuoto: non è una riga); `fuoco`
 * la chiave di quello che ce l'ha. J e K vanno avanti e indietro e si fermano in fondo; `attesa` (N) salta alla prossima
 * riga che aspetta chi usa il pannello, e dopo l'ultima ricomincia. Vuoto: non c'è dove andare.
 */
export function prossima(voci, fuoco, verso, attesa = false) {
  const n = voci.length, da = voci.findIndex((v) => v.k === fuoco)
  if (!n) return ''
  if (!attesa) return da < 0 ? voci[verso > 0 ? 0 : n - 1].k : voci[Math.max(0, Math.min(n - 1, da + verso))].k
  for (let i = 1; i <= n; i++) {
    const v = voci[((da < 0 ? (verso > 0 ? -1 : n) : da) + verso * i + n * 2) % n]
    if (v.stato === STATI_CHAT[0]) return v.k
  }
  return ''
}

/** La voce da cui parte un tasto: con il fuoco su un tasto dentro una riga (chiudi, conferma, annulla) è quella riga. `daChiudere`: la riga che chiede conferma. */
export const voceDi = (fuoco, daChiudere = '') => (fuoco === 'annulla-chiusura' ? daChiudere && `chat:${daChiudere}` : fuoco.replace(/^(chiudi|conferma):/, 'chat:'))

/** Cosa chiede un tasto: `{ vai: 1 | -1, attesa? }`, `{ stato }` (accende o spegne un filtro). Null: non è un tasto di questa vista. */
export function tasto(evento) {
  if (evento.ctrlKey || evento.metaKey || evento.altKey || evento.isComposing) return null
  const t = evento.key
  if (t === 'n' || t === 'N') return { vai: evento.shiftKey ? -1 : 1, attesa: true }
  if (evento.shiftKey) return null
  if (t === 'j' || t === 'ArrowDown') return { vai: 1 }
  if (t === 'k' || t === 'ArrowUp') return { vai: -1 }
  return /^[1-5]$/.test(t) ? { stato: STATI_CHAT[Number(t) - 1] } : null
}

/** Le scelte che lasciano vedere ogni riga che aspetta: i suoi gruppi aperti, e nessun filtro che la nasconda. */
export function mostraAttese(elenco, scelte) {
  const suoi = gruppiDi(elenco).filter((g) => g.aperte.some((r) => r.stato === STATI_CHAT[0])).map((g) => g.id)
  return {
    chatPiegate: scelte.chatPiegate.filter((id) => !suoi.includes(id)),
    chatStati: scelte.chatStati.length && !scelte.chatStati.includes(STATI_CHAT[0]) && suoi.length ? [] : scelte.chatStati
  }
}
