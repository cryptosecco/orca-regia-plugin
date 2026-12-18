// Le scelte già mandate dalla coda, applicate al quadro locale. Orca non permette a un plugin di rispondere
// a un item per conto della persona: la scelta parte come messaggio di stato al bot, e resta al bot registrarla
// sull'item. Finché non lo fa, Orca continua a dire `needs_you`. Qui la scelta già partita (per item, evento
// della domanda e domanda) viene trattata come risolta solo nella coda, nelle attese e nei conteggi: Overview,
// Office e Flows restano quelli veri di Orca.
import type { Coda, Domanda, Quadro, SceltaInviata, VoceCoda } from './protocol'

type Risposta = { opzioni: number[]; quando: number; etichetta: string }

export type RisoluzioneVoce = {
  risposte: Record<number, Risposta> | null
  tutte: boolean
  primaNonRisposta: number
  recenti: NonNullable<Coda['scelteRecenti']>
}

/** La chiave di una scelta, come in `norma.ts` e nel pannello. */
const baseDi = (uid: string, evento: string): string => `${uid}:${evento}`

/** Le scelte già mandate per questa voce: quali domande hanno una risposta, con l'opzione e l'ora. */
export function risolviVoce(voce: VoceCoda, scelte: Record<string, SceltaInviata> | null | undefined): RisoluzioneVoce | null {
  const domanda = voce.domanda
  const evento = domanda?.evento
  if (!domanda || !evento || !Array.isArray(domanda.domande) || !domanda.domande.length) return null
  const mappa = scelte && typeof scelte === 'object' ? scelte : {}
  const chiavi = Object.keys(mappa)
  if (!chiavi.length) return null
  const base = baseDi(voce.uid, evento)
  const risposte: Record<number, Risposta> = {}
  const recenti: NonNullable<Coda['scelteRecenti']> = []
  domanda.domande.forEach((quesito, q) => {
    const opzioni: number[] = []
    let quando = 0
    const esatta = mappa[`${base}:${q}`]
    const esatte = esatta && Array.isArray(esatta.os) && esatta.os.length
      ? esatta.os.filter((o) => Number.isInteger(o) && o >= 0 && o < quesito.opzioni.length)
      : esatta && Number.isInteger(esatta.o) && esatta.o >= 0 && esatta.o < quesito.opzioni.length
        ? [esatta.o]
        : []
    if (esatte.length) {
      for (const o of esatte) if (!opzioni.includes(o)) opzioni.push(o)
      quando = Math.max(quando, Number.isFinite(esatta.quando) ? esatta.quando : 0)
    }
    if (!(esatta && Array.isArray(esatta.os))) {
      const prefisso = `${base}:${q}:`
      for (const chiave of chiavi) {
        if (!chiave.startsWith(prefisso)) continue
        const s = mappa[chiave]
        const daChiave = Number(chiave.slice(prefisso.length))
        const o = Number.isInteger(daChiave) ? daChiave : s?.o
        if (!Number.isInteger(o) || o < 0 || o >= quesito.opzioni.length) continue
        if (!opzioni.includes(o)) opzioni.push(o)
        if (s && Number.isFinite(s.quando)) quando = Math.max(quando, s.quando)
      }
    }
    if (!opzioni.length) return
    opzioni.sort((a, b) => a - b)
    const etichetta = opzioni.map((o) => quesito.opzioni[o]?.etichetta || '').filter(Boolean).join(', ') || 'choice sent'
    risposte[q] = { opzioni, quando, etichetta }
    recenti.push({
      uid: voce.uid,
      numero: voce.numero,
      titolo: voce.titolo,
      etichetta,
      quando,
      bot: voce.bot,
      q,
      evento,
      ...(voce.server?.nome ? { server: voce.server.nome } : {})
    })
  })
  const indici = Object.keys(risposte).map(Number)
  if (!indici.length) return null
  const primaNonRisposta = domanda.domande.findIndex((_, q) => !(q in risposte))
  return { risposte, tutte: domanda.domande.every((_, q) => q in risposte), primaNonRisposta, recenti }
}

/** Una scelta già partita per questa voce/evento/domanda, anche se la voce non è più nella coda filtrata. */
export function sceltaGia(scelte: Record<string, SceltaInviata> | null | undefined, uid: string, evento: string, q: number): SceltaInviata | null {
  if (!scelte || typeof scelte !== 'object') return null
  const base = baseDi(uid, evento)
  const esatta = scelte[`${base}:${q}`]
  if (esatta && (Number.isInteger(esatta.o) || (Array.isArray(esatta.os) && esatta.os.length)) && Number.isFinite(esatta.quando)) return esatta
  const prefisso = `${base}:${q}:`
  for (const [chiave, s] of Object.entries(scelte)) {
    if (chiave.startsWith(prefisso) && s && Number.isInteger(s.o) && Number.isFinite(s.quando)) return s
  }
  return null
}

const senzaFine = (x: number | null | undefined): number => (typeof x === 'number' && Number.isFinite(x) ? x : Number.POSITIVE_INFINITY)

/**
 * Applica le scelte già partite alla coda e alle attese del quadro. Le voci con tutte le domande risposte
 * escono dalla coda; quelle con solo alcune domande risposte restano, con `domanda.risposte` e `chiede` della
 * prima domanda ancora aperta. `bot[].item` e `progetti` non si toccano: Overview, Office e Flows restano veri.
 */
export function applyScelteLocali(q: Quadro, scelte: Record<string, SceltaInviata> | null | undefined): Quadro {
  if (!q || !q.coda || !Array.isArray(q.coda.voci) || !q.coda.voci.length) return q
  const mappa = scelte && typeof scelte === 'object' ? scelte : {}
  if (!Object.keys(mappa).length) return q
  const recenti: NonNullable<Coda['scelteRecenti']> = []
  const risolte = new Set<string>()
  const aggiornate = new Map<string, Domanda>()
  const voci: VoceCoda[] = []
  for (const voce of q.coda.voci) {
    const ris = risolviVoce(voce, mappa)
    if (!ris) {
      voci.push(voce)
      continue
    }
    recenti.push(...ris.recenti)
    if (ris.tutte) {
      risolte.add(voce.uid)
      continue
    }
    const prima = voce.domanda!.domande[ris.primaNonRisposta]
    const domanda: Domanda = {
      ...voce.domanda!,
      chiede: prima?.chiede ?? voce.domanda!.chiede,
      risposte: ris.risposte ?? {}
    }
    aggiornate.set(voce.uid, domanda)
    voci.push({ ...voce, domanda })
  }
  const c = q.coda
  const daDecidere = voci.filter((v) => v.stato === 'needs_you')
  const decidi = [...daDecidere]
    .sort((x, y) => x.priorita - y.priorita || senzaFine(x.scadenza) - senzaFine(y.scadenza) || senzaFine(x.nato) - senzaFine(y.nato) || x.numero - y.numero)
    .slice(0, 5)
    .map((v) => v.uid)
  const coda: Coda = {
    ...c,
    voci,
    decidi,
    aspettano: daDecidere.length,
    oggi: voci.filter((v) => v.oggi).length,
    inCorso: voci.filter((v) => v.stato === 'in_progress').length,
    progetti: c.progetti.filter((p) => voci.some((v) => v.progetto === p))
  }
  if (recenti.length) coda.scelteRecenti = recenti.sort((a, b) => b.quando - a.quando).slice(0, 12)
  else delete coda.scelteRecenti

  const attese = q.attese.filter((a) => {
    if (a.origine !== 'item' || !a.domanda?.evento) return true
    for (const uid of risolte) if (a.chiave.endsWith(`:${uid}:${a.domanda.evento}`)) return false
    return true
  }).map((a) => {
    if (a.origine !== 'item' || !a.domanda?.evento) return a
    for (const [uid, domanda] of aggiornate) {
      if (a.chiave.endsWith(`:${uid}:${a.domanda.evento}`)) return { ...a, domanda }
    }
    return a
  })
  return { ...q, coda, attese }
}
