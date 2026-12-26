// L'ultimo account di Claude registrato per una chat, a parole: a schermo l'organizzazione, che è quello che si sa; nel
// fumetto l'email intera, e che la persona non è confermata. Quello che dice il quadro (`conto`, da src/conti.ts), che c'è
// solo con «show last recorded account» acceso nei prefs. Dove non si sa, una lineetta e
// il perché. Di un programma che non è Claude Code non si scrive niente. Funzioni pure.
import { T } from './testi.js'

const e = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const perche = (c) => T.conto.why[c.manca] || T.conto.why.sessione

/** La riga del fumetto. `diBot`: è di un bot, quindi della sua Home Chat. Vuota: non c'è niente da dire. */
export function contoInfo(c, diBot = false) {
  if (!c || c.manca === 'programma') return ''
  const chi = c.manca ? `— ${perche(c)}` : T.conto.who(c.email, c.org)
  return diBot ? T.conto.ofHome(chi) : T.conto.is(chi)
}
/** L'organizzazione, o la lineetta col perché; il resto nel `title`. */
export function contoHtml(c, diBot = false) {
  const info = contoInfo(c, diBot)
  return info && `<span class="chi-conto${c.manca ? ' manca' : ''}" title="${e(info)}">${e(c.manca ? `— ${perche(c)}` : c.sigla ? T.conto.org(c.sigla) : T.conto.orgOf(c.nome))}</span>`
}
/** La stessa cosa come riga delle statistiche di una scheda (`.stat .r`). */
export function rigaConto(c, diBot = false) {
  const html = contoHtml(c, diBot)
  return html && `<span class="r di-conto"><span class="k">${e(T.conto.label)}</span><span class="v">${html}</span></span>`
}
