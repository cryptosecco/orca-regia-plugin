// La lingua del pannello: la prima sezione del riquadro «preferences», e dove resta la scelta. Le parole stanno in
// testi.js (inglese, la lingua di base), testi.zh.js (cinese semplificato) e testi.ko.js (coreano); qui si decide quale mostrare.
//
// Da dove si parte: dall'ultima scelta, se qualcuno ha scelto; se no dalla lingua del sistema, cinese se è cinese,
// coreano se è coreano e inglese in ogni altro caso (`linguaDiSistema`).
//
// Dove resta la scelta: la tiene il worker (`regia.lingua`), nello storage del plugin, come `{ lingua, quando }`.
// Così vale dopo un riavvio, e per ogni pannello aperto: il worker la rimette in ogni quadro (`q.linguaScelta`), e un
// pannello che ne vede una più recente della sua la segue. Dove lo stesso pannello si mostra anche fuori da Orca, il
// worker la tiene anche in un file condiviso, e le due parti restano sulla stessa lingua. Una copia sta anche nel
// browser (localStorage, dove c'è), solo per partire subito nella lingua giusta senza aspettare il worker.
//
// Il cambio è immediato e senza ricaricare: `impostaLingua` cambia le parole di `T` sul posto, e regia.js ridisegna.
//
// Pura all'import, come viste.js: niente DOM e niente `orca` finché non si chiama `avviaLingua`.
import { LINGUE, impostaLingua, lingua, linguaDiSistema, linguaValida } from './testi.js'

/** La chiave della copia nel browser. */
export const CHIAVE_LINGUA = 'regia.lingua'

const e = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

/** Una scelta com'è nel quadro, nella risposta del worker o nella copia del browser, controllata. Null: non è una scelta. */
export function sceltaValida(x) {
  if (!x || typeof x !== 'object') return null
  const { lingua: l, quando } = x
  return linguaValida(l) && typeof quando === 'number' && Number.isFinite(quando) && quando > 0 ? { lingua: l, quando } : null
}

/**
 * La sezione della lingua nel riquadro «preferences» (prefs.js): una riga per lingua, accesa quella in uso. `t` è il blocco
 * `lingua` di testi.js: il titolo è nelle due lingue, e ogni lingua porta il suo nome, così la ritrova anche chi non
 * legge quella a schermo.
 */
export function sezioneLingua(attuale, t) {
  const voce = (l) => `<label class="pref-r" lang="${e(l)}"><input type="radio" name="pref-lingua" value="${e(l)}"${l === attuale ? ' checked' : ''} data-pref="lingua"><span>${e(t.names[l])}</span></label>`
  return `<fieldset class="pref"><legend class="pref-t">${e(t.head)}</legend><div class="pref-gruppo" role="radiogroup" aria-label="${e(t.head)}">${LINGUE.map(voce).join('')}</div></fieldset>`
}

/** La copia nel browser: può non esserci (un pannello senza localStorage), e allora non si legge e non si scrive. */
function copiaDelBrowser(deposito) {
  return {
    leggi() {
      try {
        return sceltaValida(JSON.parse(deposito.getItem(CHIAVE_LINGUA) ?? 'null'))
      } catch {
        return null
      }
    },
    scrivi(scelta) {
      try {
        deposito.setItem(CHIAVE_LINGUA, JSON.stringify(scelta))
      } catch {
        // Senza copia: la lingua giusta arriva dal worker, un attimo dopo.
      }
    },
    togli() {
      try {
        deposito.removeItem(CHIAVE_LINGUA)
      } catch {
        // Non c'era, o non si può: vale quella del worker.
      }
    }
  }
}
const depositoDelBrowser = () => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/**
 * Mette la lingua di partenza (su `T` e su <html lang>), chiede al worker quella scelta, e dà `scegli` e `segui`.
 * `cambiata(lingua)` si chiama ogni volta che la lingua a schermo cambia senza `scegli`: la risposta del worker
 * all'avvio, o una scelta fatta in un altro pannello.
 * Restituisce `{ pronto, attuale, scegli, segui }`: `pronto` si risolve quando il worker ha risposto (o non risponde).
 */
export function avviaLingua(api, { radice = globalThis.document?.documentElement, cambiata = () => {}, sistema = linguaDiSistema(), deposito = depositoDelBrowser(), adesso = Date.now } = {}) {
  const copia = copiaDelBrowser(deposito ?? { getItem: () => null, setItem: () => {} })
  // L'istante della scelta che si sta seguendo: 0 finché non se ne conosce una.
  let quando = 0
  const metti = (l) => {
    const cambia = impostaLingua(l)
    if (radice) radice.lang = lingua()
    return cambia
  }
  const salvata = copia.leggi()
  if (salvata) quando = salvata.quando
  metti(salvata ? salvata.lingua : linguaValida(sistema) ? sistema : LINGUE[0])
  // L'ultima lingua che si sa salvata (o quella di partenza, con `quando` a 0): è lì che si torna se una scelta non si salva.
  let buona = { lingua: lingua(), quando }

  /**
   * Una scelta arrivata dal worker (in un quadro, o in una sua risposta): si segue solo se è più recente di quella
   * che si ha, così un quadro letto prima dell'ultimo clic non riporta indietro la lingua. True se la lingua è cambiata.
   */
  function segui(scelta, avvisa = true) {
    const s = sceltaValida(scelta)
    if (!s || s.quando <= quando) return false
    quando = s.quando
    buona = s
    copia.scrivi(s)
    if (!metti(s.lingua)) return false
    if (avvisa) cambiata(lingua())
    return true
  }

  const pronto = (async () => {
    try {
      const r = await api?.plugin?.request?.('regia.lingua', {})
      segui(r?.linguaScelta)
    } catch {
      // Il worker non risponde: resta la lingua di partenza, e quella scelta arriva col primo quadro.
    }
  })()

  /**
   * Mette subito la lingua scelta e la fa salvare al worker. Se il salvataggio non riesce torna quella di prima, a schermo
   * e nella copia del browser: `ok` è falso e `errore` dice perché, così lo si può dire. Se il worker l'aveva salvata lo
   * stesso (una risposta persa), arriva col prossimo quadro.
   */
  async function scegli(l) {
    if (!linguaValida(l)) return { ok: false, errore: String(l) }
    const prima = buona
    // Da adesso un quadro più vecchio di questo clic non conta.
    const mio = (quando = Math.max(adesso(), quando + 1))
    const torna = () => {
      // Intanto si è scelto altro, qui o in un altro pannello: vale quello.
      if (quando !== mio) return
      quando = prima.quando
      metti(prima.lingua)
      if (prima.quando) copia.scrivi(prima)
      else copia.togli()
    }
    metti(l)
    copia.scrivi({ lingua: l, quando })
    try {
      const r = await api.plugin.request('regia.lingua', { lingua: l })
      const s = sceltaValida(r?.linguaScelta)
      if (!s) {
        torna()
        return { ok: false, errore: typeof r?.errore === 'string' ? r.errore : '' }
      }
      // L'ora del worker è quella che vedono anche gli altri pannelli: si tiene quella, se è la stessa scelta.
      if (s.lingua === lingua() && s.quando > quando) {
        quando = s.quando
        copia.scrivi(s)
      }
      if (s.lingua === lingua()) buona = { lingua: s.lingua, quando }
      return { ok: true }
    } catch (errore) {
      torna()
      return { ok: false, errore: errore?.code || errore?.message || String(errore) }
    }
  }
  return { pronto, attuale: lingua, scegli, segui }
}
