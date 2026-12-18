// Le viste del pannello (con le foto profilo e le icone dei bot) come funzioni pure: dal quadro
// del worker a stringhe HTML. Niente DOM e niente `orca` qui dentro: così si provano con `orca plugin test`.
import { EDIZIONE } from './edizione.js'
import * as CTX from './contesto.js'
import { T } from './testi.js'
import { MARCHI as MARCHI_DI_TUTTI, NOMI_CLI } from './marchi/elenco.js'
import { suCosa, suCosaInfo } from './models.js'
import * as USO from './uso.js'
export { parseImportFiles as parseUsageImportFiles } from './usoImport.js'

/**
 * Le mascotte che il plugin porta con sé: nessuna, di suo. Quella di un bot arriva dal worker, che la legge
 * dall'Orca di chi usa il plugin, e si mostra come un'immagine sua (vedi `ritratto`).
 */
export const MASCOTTE = EDIZIONE.mascotte || []
export const MARCHI = { ...MARCHI_DI_TUTTI, ...EDIZIONE.marchi }
const { ctxDi, numeroCtx } = CTX
/** La vista Context: i bot e gli agenti dal contesto più pieno. C'è se il file di stato porta il dato (contesto.js). */
export const { contesto } = CTX
/** Usage / Context Insights: riepiloghi del host, dettagli locali su richiesta e impostazioni. */
export const uso = USO.uso

export const e = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// ---------- tempo ----------
export const durata = (s) => {
  s = Math.max(0, Math.round(s))
  if (s < 90) return s + T.tempo.unit.s
  if (s < 5400) return Math.round(s / 60) + T.tempo.unit.min
  if (s < 129600) return Math.round(s / 3600) + T.tempo.unit.h
  return Math.round(s / 86400) + T.tempo.unit.d
}
export const fa = (ms, ora) => (ms ? T.tempo.ago(durata((ora - ms) / 1000)) : '')
/** L'ora di un istante, «10:53», nel fuso della macchina. */
export const oraDi = (ms) => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
/** Il segno di un dato dell'ultimo file di stato, che ora è fermo: c'è ancora, ma non è aggiornato. */
/** Di un server abbinato che non risponde restano a schermo gli ultimi dati letti: il bot e le sue voci lo dicono. */
const vecchioSu = (x) => (x?.server?.vecchio ? `<span class="non-agg" title="${e(T.server.lastRead(x.server.nome))}">${T.server.old}</span>` : '')
/**
 * Il segno di chi vive su un server Orca abbinato, accanto al nome: due ripiani con la loro spia, la stessa icona
 * («server») che Orca mette accanto ai bot di un altro computer. `x.server` è il server di un bot, o il nome di quello di un agente.
 */
const RIPIANI = '<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><path d="M6 6h.01M6 18h.01"/>'
const nomeServer = (x) => (typeof x?.server === 'string' ? x.server : x?.server?.nome) || ''
export const suServer = (x) => (nomeServer(x) ? `<span class="su-server" role="img" aria-label="${e(T.server.livesOn(nomeServer(x)))}" title="${e(T.server.livesOn(nomeServer(x)))}"><svg viewBox="0 0 24 24" aria-hidden="true">${RIPIANI}</svg></span>` : '')
/** Il nome accanto al segno: due bot con lo stesso nome su due computer si chiamano «Nome (server)», e col segno la parentesi non serve. */
export const nomeBreve = (x) => {
  const nome = String(x?.nome ?? ''), coda = nomeServer(x) ? ` (${nomeServer(x)})` : ''
  return coda && nome.endsWith(coda) && nome.length > coda.length ? nome.slice(0, -coda.length) : nome
}
/** Lo stesso segno dentro un disegno SVG, in un quadrato di lato `s`. */
const suServerSvg = (nome, x, y, s = 11) => (nome ? `<svg class="su-server" x="${x}" y="${y}" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">${RIPIANI}</svg>` : '')
const nonAggiornato = (quando) => `<span class="non-agg" title="${T.fermo.lastValue}">${quando ? T.fermo.notUpdatedSince(oraDi(quando)) : T.fermo.notUpdated}</span>`
const tra = (ms, ora) => (ms ? (ms >= ora ? T.tempo.in(durata((ms - ora) / 1000)) : T.tempo.late) : '')
const due = (n) => String(n).padStart(2, '0')
const MESI = T.tempo.months
export const giornoOra = (ms, ora) => {
  if (!ms) return ''
  const d = new Date(ms), oggi = new Date(ora)
  const hm = `${due(d.getHours())}:${due(d.getMinutes())}`
  return d.toDateString() === oggi.toDateString() ? hm : `${d.getDate()} ${MESI[d.getMonth()]} ${hm}`
}
export const regola = (r) => {
  const m = /FREQ=DAILY;BYHOUR=(\d+);BYMINUTE=(\d+)/.exec(r || '')
  return m ? T.tempo.everyDayAt(`${due(m[1])}:${due(m[2])}`) : r || T.tempo.onDemand
}

// ---------- stati: sempre un segno e una parola, mai solo il colore ----------
const CHIAVE = { 'al lavoro': 'lavoro', 'aspetta te': 'aspetta', finito: 'finito', errore: 'errore', fermo: 'fermo', previsto: 'previsto' }
// Glifi da terminale: il lavoro gira (/ - \\ |), il resto è un carattere fermo.
const SEGNI = { lavoro: '/', aspetta: '⚠\uFE0E', finito: '✓', errore: '✗', fermo: '·', previsto: '◌' }
export const chiave = (s) => CHIAVE[s] || 'fermo'
const segno = (k) => `<span class="segno c-${k}${k === 'lavoro' ? ' gira' : ''}" aria-hidden="true">${SEGNI[k]}</span>`
/** La barra del design system: piena fin dove serve, tratteggiata nel resto. Senza stili in linea. */
const barra = (pct, classe = '') => `<svg class="barra-v ${classe}" viewBox="0 0 100 9" preserveAspectRatio="none" aria-hidden="true"><rect width="${Math.max(0, Math.min(100, pct))}" height="9"/></svg>`
const nn = (i) => String(i + 1).padStart(2, '0')
/** Gli stati viaggiano in italiano nel quadro (sono chiavi); a schermo vanno in inglese. */
const PAROLE = { 'al lavoro': T.stato.working, 'aspetta te': T.stato.waitingOnYou, finito: T.stato.done, errore: T.stato.error, fermo: T.stato.idle, previsto: T.stato.planned }
export const dici = (s) => PAROLE[s] || s
const stato = (nome, testo) => `<span class="stato ${chiave(nome)}">${segno(chiave(nome))}${e(testo || dici(nome))}</span>`
const STATO_ITEM = { needs_you: ['aspetta te', T.stato.waitingOnYou], in_progress: ['al lavoro', T.stato.inProgress], done: ['finito', T.stato.closed], closed: ['finito', T.stato.closed], blocked: ['errore', T.stato.blocked], snoozed: ['fermo', T.stato.snoozed], planned: ['previsto', T.stato.planned] }
export const plurale = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`

/** Una spiegazione lunga: resta a un clic, chiusa, invece di occupare la pagina con un paragrafo grigio. */
export const comeSiLegge = (testo) => `<details class="nota"><summary>${T.howToRead}</summary><p>${testo}</p></details>`

/** Il bersaglio di un clic: la cartella, il terminale e, se la cosa sta su un server abbinato, quel server. */
const doveVa = (b) => ({ percorso: b.percorso || null, terminale: b.terminale || null, ...(b.server ? { server: b.server } : {}), ...((b.server || b.chat) && b.bot ? { bot: b.bot } : {}), ...(b.chat ? { chat: b.chat } : {}) })
/** C'è dove andare: una cartella, un terminale, o un bot di un server abbinato (la sua casa la trova il worker). */
const siApre = (b) => Boolean(b && (b.percorso || b.terminale || ((b.server || b.chat) && b.bot)))
/** Attributi di un elemento che, cliccato, porta Orca su una scheda o un terminale. */
const apri = (bersaglio) =>
  siApre(bersaglio)
    ? ` data-apri="${e(JSON.stringify(doveVa(bersaglio)))}" title="${T.openInOrca}"`
    : ''

// ---------- interattività: in sola lettura, tranne le scelte della coda (data-scelta) ----------
// Un elemento dice cosa fa al clic con un attributo, e regia.js lo esegue:
// data-apri (porta Orca su una scheda, un terminale o la chat di un bot; con data-ripiego, dove andare
// se Orca non lo trova), data-vai («coda»: la vista Coda; «bot:Nome»: scorre fin lì e la evidenzia), data-vista
// (cambia vista), data-voce (apre e chiude la domanda di una voce della coda), data-corsia (richiude una
// corsia), data-filtro-coda e data-filtro-progetto (i filtri della coda), data-scelta (un'opzione di una
// domanda della coda: la manda al bot del menu «Send choices to», o copia e apre la chat), data-bot-scelte
// (quel menu: sceglie il bot, non manda niente), data-server-scelto (il menu «Paired servers»: quali server
// abbinati leggere). data-info è il riquadro che compare
// al passaggio del mouse e col fuoco da tastiera: la prima riga è il titolo.
const bersaglio = (b) => e(JSON.stringify(doveVa(b)))
export const azApri = (b, ripiego = '') => (siApre(b) ? ` data-apri="${bersaglio(b)}"${ripiego ? ` data-ripiego="${e(ripiego)}"` : ''}` : ripiego ? ` data-vai="${e(ripiego)}"` : '')
const azVai = (dove) => ` data-vai="${e(dove)}"`
const azVista = (vista, stato) => ` data-vista="${vista}"${stato === undefined ? '' : ` data-stato="${e(stato)}"`}`
export const info = (...righe) => ` data-info="${e(righe.flat().filter(Boolean).join('\n'))}"`
/** Un elemento del diagramma che si preme: col mouse, oppure con Tab e Invio. */
const premibile = (chiaveFuoco, etichetta) => ` role="button" tabindex="0" data-k="${e(chiaveFuoco)}" aria-label="${e(etichetta)}"`
/** La chat di un bot è la sua casa (~/.orca/bots/<nome>) come spazio di lavoro di Orca. */
export const chatDi = (b) => {
  const percorso = b && ((b.sessione && b.sessione.percorso) || b.casaPercorso)
  // Di un bot di un server abbinato va anche l'id: chi apre da fuori di Orca lo trova con quello, e se le schede del server
  // non si sono lette (nessun percorso) la casa la cerca il worker.
  const suo = b?.server?.via ? { server: b.server.via, ...(b.id ? { bot: b.id } : {}) } : {}
  if (percorso) return { percorso, terminale: null, ...suo }
  return suo.bot ? { percorso: null, terminale: null, ...suo } : null
}
/** Dove porta un clic su un agente: la chat del suo bot `b`. La casa di un bot senza una sessione aperta vale solo per un agente che non ha un terminale suo. */
export const versoAgente = (a, b) => (b && (b.sessione || !a.terminale) && chatDi(b)) || { percorso: a.cartella, terminale: a.terminale, ...(a.server ? { server: a.server } : {}) }
/** Le schede chat aperte di un bot, quando c'è davvero da scegliere. */
export const haSceltaChat = (b) => Boolean(b && b.id && (Array.isArray(b.chat) ? chatDi(b) : b.chat || chatDi(b)) && Array.isArray(b.chatTabs) && b.chatTabs.length > 1)
/** Il bersaglio per aprire una precisa scheda chat di un bot. */
export const bersaglioChat = (b, chat) => ({ percorso: null, terminale: null, ...(b?.server?.via ? { server: b.server.via } : {}), ...(b?.id ? { bot: b.id } : {}), chat })
/** L'attributo che apre il chooser delle schede chat sul bottone/azione che già apre la chat del bot. */
export const azScegliChat = (b) => (haSceltaChat(b) ? ` data-chat-scelta="${e(b.id)}" aria-haspopup="menu" aria-expanded="false"` : '')
/** Vero quando un clic su un agente finisce davvero sulla chat del suo bot (e quel bot ha più schede aperte). */
export const vaAllaChat = (a, b) => Boolean(b && (b.sessione || !a.terminale) && chatDi(b) && haSceltaChat(b))

// ---------- intestazione: un avviso solo quando una fonte è ferma ----------
/**
 * Finché tutto arriva, qui non c'è niente. Compare una riga
 * solo per un problema: la CLI non risponde, il Motore è fermo, o il quadro è più vecchio di 30 secondi.
 */
/**
 * Il file di stato è stato chiesto nelle impostazioni e non viene più aggiornato: una fascia rossa in testa
 * al pannello, in tutte le viste, che dice da quanto è fermo e cosa a schermo non è più aggiornato. Chi non
 * ha impostato un file di stato (`spento`) non la vede mai: per lui quella fonte non esiste, non è ferma.
 */
export function motoreFermo(q, ora) {
  const f = q.fonti
  if (f.motore.ok || f.motore.spento) return ''
  const quando = f.motore.aggiornato
  const da = quando ? T.fermo.since(durata((ora - quando) / 1000), oraDi(quando)) : T.fermo.noData
  const cosa = f.motore.ultimi ? (f.ufficioDa === 'cli' ? T.fermo.lastWithCli : T.fermo.lastOnly) : T.fermo.without[f.ufficioDa]
  return `<div class="motore-fermo"><span class="mf-t">${segno('errore')}<b>${T.fermo.title}</b><span class="mf-da">${e(da)}</span></span><span class="mf-c">${e(cosa)}</span><span class="mf-r">${T.fermo.restart}</span></div>`
}

export function fonti(q, ora) {
  const f = q.fonti
  const righe = []
  const eta = Math.max(0, Math.round((ora - q.quando) / 1000))
  if (eta > 30) righe.push(T.fonti.notUpdating(fa(q.quando, ora)))
  if (!f.cli.ok) righe.push(f.cli.quando ? T.fonti.botsCliStale(fa(f.cli.quando, ora)) : f.motore.spento ? T.fonti.botsCliDown : T.fonti.botsCliOnlyState)
  // Un server abbinato acceso nel menu che non risponde si segnala: quello che ha resta com'era.
  // Con «tutti» accesi, uno che non risponde e di cui a schermo non c'è niente (spento, o mai raggiunto) non è un allarme.
  const haQualcosa = (via) => q.bot.some((b) => b.server && b.server.via === via)
  if (f.cli.ok) for (const s of f.cli.server ?? []) if (s.letto && !s.ok && (haQualcosa(s.via) || (q.serverScelto && q.serverScelto.via) !== '*')) righe.push(T.fonti.serverSilent(s.nome))
  const avvisi = f.cli.ok && f.cli.parziale ? [T.fonti.botsPartial(fa(f.cli.parziale.da, ora), f.cli.parziale.secondi)] : []
  return motoreFermo(q, ora) + righe.map((t) => `<span class="fonte guasto">${segno('errore')}<span>${e(t)}</span></span>`).join('') + avvisi.map((t) => `<span class="fonte avviso">${segno('aspetta')}<span>${e(t)}</span></span>`).join('')
}

/** Di chi è la coda, a parole e già protetta per l'HTML: «Atlas's queue», oppure «the queue» quando è di tutti i bot. */
const laCoda = (c) => (c.diTutti || !c.bot ? T.coda.theQueue : T.coda.botQueue(e(c.bot)))
// ---------- la sandbox degli audit: chi sta eseguendo codice di terzi ----------
// Il dato è locale (i file di stato di ~/orca/sandbox, letti dal worker). Dove la sandbox non c'è il quadro
// non ha `sandbox`, e qui non si disegna niente: nessuna stanza, nessun lucchetto, nessun conteggio.
const lisciaNome = (t) => String(t ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
/** Il lucchetto, disegnato a mano sulla griglia 24×24 delle icone: l'arco a tratto, il corpo pieno. */
const lucchetto = (attributi = '') => `<svg class="lucch-i" viewBox="0 0 24 24" aria-hidden="true"${attributi}><path d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3"/><rect class="p" x="5" y="11" width="14" height="10"/></svg>`
const NOME_PROGRAMMA = { claude: 'Claude Code', codex: 'Codex', gemini: 'Gemini CLI', opencode: 'OpenCode', 'cursor-agent': 'Cursor', pi: 'Pi' }
/**
 * Chi è nella sandbox, adesso. Una prova si lega a un agente dell'Office dal suo terminale e, se non
 * basta, dal bot che l'ha lanciata (per casa o per nome, senza badare a maiuscole ed emoji). `perAgente`:
 * le prove di ogni agente, per la sua chiave; `perBot`: per id del bot; `deiBot`: quelle di un bot che
 * nell'Office non ha un avatar (lanciate dalla sua chat, senza terminale: nella stanza ci va il bot, con la
 * sua foto); `sciolte`: quelle che non si legano a nessuno (ospiti). `finite`: appena concluse, prima l'ultima.
 * L'avatar di un bot si trova dal nome o dalla sua casa (`~/.orca/bots/<casa>`); con più sessioni, quella sveglia.
 */
export function inSandbox(q) {
  const prove = q && q.sandbox && Array.isArray(q.sandbox.prove) ? q.sandbox.prove : []
  const vive = prove.filter((p) => p.stato !== 'finita'), finite = prove.filter((p) => p.stato === 'finita')
  const perAgente = new Map(), perBot = new Map(), sciolte = [], deiBot = []
  if (vive.length) {
    const tutti = q.progetti.flatMap((p) => p.agenti.map((a) => ({ a, chiave: chiaveAgente(a, p.nome) })))
    const botDa = (nome) => (lisciaNome(nome) ? q.bot.find((b) => !b.server && (lisciaNome(b.casa) === lisciaNome(nome) || lisciaNome(b.nome) === lisciaNome(nome))) : null) || null
    const metti = (mappa, k, p) => mappa.set(k, [...(mappa.get(k) || []), p])
    const avatarDi = (bot) => {
      const suoi = tutti.filter((x) => x.a.bot && (x.a.nome.toLowerCase() === bot.nome.toLowerCase() || (bot.casa && String(x.a.cartella || '').replace(/\/$/, '').endsWith('/.orca/bots/' + bot.casa))))
      return suoi.find((x) => SVEGLIO(x.a)) || suoi[0] || null
    }
    for (const p of vive) {
      let suo = (p.terminale && tutti.find((x) => x.a.terminale === p.terminale)) || null
      const bot = suo ? (suo.a.bot ? botDa(suo.a.nome) : null) : botDa(p.bot)
      if (!suo && bot) suo = avatarDi(bot)
      if (suo) metti(perAgente, suo.chiave, p)
      else if (bot) deiBot.push({ prova: p, bot })
      else sciolte.push(p)
      if (bot) metti(perBot, bot.id, p)
    }
  }
  return { presente: Boolean(q && q.sandbox), vive, finite, perAgente, perBot, deiBot, sciolte, bloccati: vive.reduce((n, p) => n + p.bloccati, 0) }
}
/** La prova che un clic generico apre: quella con più tentativi bloccati, poi la prima. */
const provaInVista = (prove) => [...prove].sort((x, y) => y.bloccati - x.bloccati)[0] || null
const statoProva = (p, ora) =>
  p.stato === 'finita' ? T.sandbox.ended(p.finita ? fa(p.finita, ora) : '') : p.stato === 'avvio' ? T.sandbox.starting : p.stato === 'chiusura' ? T.sandbox.closing : T.sandbox.running(p.secondi === null ? '' : durata(p.secondi))
const diceProva = (p) => T.sandbox.say(p.comando || p.nome, p.bloccati)
/**
 * Il lucchetto sulla foto di chi è nella sandbox: si preme (apre la prova) anche quando la foto sta dentro
 * un altro tasto. Col numero dei tentativi bloccati, se ce ne sono. `data-blocchi`: lì arriva il lampo rosso.
 */
const lucchettoPfp = (prove) => {
  const p = prove && provaInVista(prove)
  if (!p) return ''
  const n = prove.reduce((x, y) => x + y.bloccati, 0)
  return `<span class="lucch${n ? ' blk' : ''}" data-prova="${e(p.id)}" data-blocchi="${e(p.id)}" title="${e(diceProva(p))}">${lucchetto()}${n ? `<b class="num">${n}</b>` : ''}</span>`
}
/** Lo stesso, scritto: «in sandbox · 3 blocked», un tasto per prova. Sta nella scheda dell'agente o del bot. */
const tastiSandbox = (prove, dove) =>
  (prove || []).map((p) => `<button type="button" class="in-sbx" data-prova="${e(p.id)}" data-blocchi="${e(p.id)}" data-k="sbx:${e(dove)}:${e(p.id)}" aria-label="${e(diceProva(p))}">${lucchetto()}<span>${T.sandbox.inSandbox}</span>${p.bloccati ? `<b class="blk num">${T.sandbox.blockedN(p.bloccati)}</b>` : ''}<span class="muto taglia">${e(p.nome)} ›</span></button>`).join('')
/** Una prova in una riga: nell'elenco dell'Office e nella scheda, per passare da una all'altra. */
const rigaProva = (p, ora, scelta = '') =>
  `<li><button type="button" class="prova-r${p.stato === 'finita' ? ' finita' : ''}" data-prova="${e(p.id)}" data-blocchi="${e(p.id)}" data-k="prova:${e(p.id)}" aria-pressed="${scelta === p.id}">${lucchetto()}<span class="nome taglia">${e(p.nome)}</span><span class="s">${e(statoProva(p, ora))}</span>${p.bloccati ? `<b class="blk num">${T.sandbox.blockedN(p.bloccati)}</b>` : ''}<span class="fa taglia">${e(p.comando)}</span></button></li>`
/** Il registro, riga per riga: i titoli delle sezioni in chiaro, i divieti in rosso. Tutto scritto protetto: dentro c'è l'output del codice provato. */
const RIGHE_REGISTRO = 800
const righeRegistro = (testo) => {
  const righe = String(testo).split('\n')
  const mostrate = righe.slice(0, RIGHE_REGISTRO).map((r) => `<span${/^#+ /.test(r) ? ' class="sez"' : /\bdeny\(|BLOCCATO|BLOCKED|UCCISO|KILLED|FALLA/.test(r) ? ' class="no"' : ''}>${e(r)}</span>`).join('\n')
  return mostrate + (righe.length > RIGHE_REGISTRO ? `\n<span class="sez">${T.sandbox.moreLines(righe.length - RIGHE_REGISTRO)}</span>` : '')
}
/**
 * La scheda di una prova. Mentre gira è lo stato dal vivo (comando, cartella, rete, limiti, memoria,
 * processi, tentativi bloccati): il registro la sandbox lo scrive solo alla fine. A prova finita c'è il
 * registro. `vista.prova`: l'id; `vista.registro`: quello che il worker ha risposto (`pronto` col testo,
 * `manca`), o niente se non l'ha ancora detto; `vista.copia`: la prova com'era, se dal quadro è già uscita.
 */
export function schedaProva(q, ora, vista = {}) {
  const sbx = inSandbox(q)
  if (!sbx.presente || !vista.prova) return ''
  const tutte = [...sbx.vive, ...sbx.finite]
  const p = tutte.find((x) => x.id === vista.prova) || (vista.copia && vista.copia.id === vista.prova ? { ...vista.copia, stato: 'finita' } : null)
  if (!p) return ''
  const viva = p.stato !== 'finita'
  const agente = q.progetti.flatMap((pr) => pr.agenti.map((a) => ({ a, chiave: chiaveAgente(a, pr.nome) }))).find((x) => (sbx.perAgente.get(x.chiave) || []).includes(p))
  const delBot = q.bot.find((b) => (sbx.perBot.get(b.id) || []).includes(p))
  const chi = [agente ? agente.a.nome : delBot ? delBot.nome : p.bot, NOME_PROGRAMMA[p.agente] || p.agente].filter(Boolean).filter((t, i, v) => v.indexOf(t) === i).join(' · ')
  const limiti = [p.tempoMax === null ? '' : `${p.tempoMax} s`, p.cpuMax === null ? '' : `CPU ${p.cpuMax} s`, p.memMaxMb === null ? '' : `${p.memMaxMb} MB`].filter(Boolean).join(' · ')
  const rete = p.rete ? T.sandbox.netOnly(e(p.dominio || T.sandbox.oneDomain)) : T.sandbox.netClosed
  const dalVivo = viva
    ? rigaStat('', T.sandbox.k.elapsed, p.secondi === null ? (p.stato === 'avvio' ? T.sandbox.startingDots : '') : durata(p.secondi)) + rigaStat('', T.sandbox.k.memory, p.memoriaMb === null ? '' : `${p.memoriaMb} MB${p.memMaxMb === null ? '' : ` <span class="muto">${T.sandbox.of(p.memMaxMb)}</span>`}`) + rigaStat('', T.sandbox.k.processes, p.processi === null ? '' : String(p.processi))
    : ''
  const r = vista.registro
  const registro = viva
    ? `<p class="reg-n muto">${T.sandbox.logLater}</p>`
    : r && r.stato === 'pronto'
      ? `<p class="reg-t"><span>${T.sandbox.log}</span><span class="muto taglia">${e(r.nome)}</span></p><pre class="reg" data-scorre="reg:${e(p.id)}" tabindex="0" aria-label="${T.sandbox.logAria}">${righeRegistro(r.testo)}</pre>`
      : r && r.stato === 'manca'
        ? `<p class="reg-n muto">${T.sandbox.noLog(p.registro ? e(p.registro) : '')}</p>`
        : `<p class="reg-n muto">${T.sandbox.readingLog}</p>`
  return `<aside class="scheda-prova box c-menta${viva ? ' acceso' : ''}" id="scheda-prova" aria-label="${e(T.sandbox.runAria(p.nome))}"><span class="tag">${viva ? T.sandbox.tagLive : T.sandbox.tagEnded}</span><button type="button" class="chiudi" data-prova="" data-k="prova:chiudi" aria-label="${T.sandbox.closeRun}" title="${T.ufficio.close}">✕</button><div class="prova-corpo" data-scorre="prova:${e(p.id)}">
    <div class="prova-t">${lucchetto()}<span class="nome taglia">${e(p.nome)}</span><span class="s">${e(statoProva(p, ora))}</span><b class="blk num${p.bloccati ? '' : ' zero'}" data-blocchi="${e(p.id)}">${T.sandbox.blockedN(p.bloccati)}</b></div>
    ${chi ? `<p class="prova-chi muto">${T.sandbox.runBy(e(chi))}</p>` : ''}
    <span class="stat prova-dati">${rigaStat('lunga', T.sandbox.k.command, p.comando ? `<span class="mono">${e(p.comando)}</span>` : '')}${rigaStat('lunga', T.sandbox.k.folder, e(p.cartella))}${rigaStat('lunga', T.sandbox.k.network, rete)}${rigaStat('', T.sandbox.k.limits, limiti)}${dalVivo}</span>
    ${registro}
    ${tutte.length > 1 ? `<ul class="prove-altre" aria-label="${T.sandbox.runsAria}">${tutte.map((x) => rigaProva(x, ora, p.id)).join('')}</ul>` : ''}</div></aside>`
}

// ---------- il tabellone: quanti agenti lavorano adesso, e di chi sono ----------
/** I fornitori, nell'ordine in cui si leggono. `altri` raccoglie chi non si riconosce. */
export const FORNITORI = [['claude', 'Claude'], ['openai', 'OpenAI'], ['grok', 'Grok'], ['gemini', 'Gemini'], ['altri', T.tabellone.other]]
/**
 * Di chi è un agente: prima dal modello (`opus-5-5`, `gpt-5`, `grok-4`, `gemini-2.5`), poi dal tipo di
 * agente («Claude Code», «Codex», «Grok», «Gemini»). Un bot o un worker è un agente come gli altri.
 */
export function fornitoreDi(a) {
  const riconosci = (t) => {
    t = String(t ?? '').toLowerCase()
    if (/claude|opus|sonnet|haiku|fable|mythos|anthropic/.test(t)) return 'claude'
    if (/gpt|codex|openai|chatgpt|\bo[1-9]\b|\bo[1-9]-/.test(t)) return 'openai'
    if (/grok|xai/.test(t)) return 'grok'
    if (/gemini|google/.test(t)) return 'gemini'
    return ''
  }
  return riconosci(a.modello) || riconosci(a.agente) || 'altri'
}
// ---------- i simboli dei fornitori ----------
const NOME_FORNITORE = Object.fromEntries(FORNITORI)
// I segni neutri: forme semplici, non marchi. Restano per chi non ha un segno suo in `marchi/elenco.js`.
const NEUTRI = { claude: '<circle cx="6" cy="6" r="4.4"/>', openai: '<rect x="1.8" y="1.8" width="8.4" height="8.4"/>', grok: '<path d="M6 1 11 6 6 11 1 6z"/>', gemini: '<path d="M6 1.4 11 10.4H1z"/>', altri: '<circle class="vuoto" cx="6" cy="6" r="3.9"/>' }
/** I segni delle CLI si vedono, se il quadro non dice di no (`loghiFornitori`). */
export const conLoghi = (q) => !q || q.loghiFornitori !== false
/** La CLI di un agente: quella del fornitore, se il suo tipo è quello; un'altra, se ne usa il modello; vuoto, se non si sa. */
const cliDi = (a, id) => (!a.agente ? '' : fornitoreDi({ agente: a.agente }) === id ? (MARCHI[id] || {}).nome || NOMI_CLI[id] || '' : a.agente)
/**
 * Come si chiamano a parole gli agenti di un fornitore: col nome della CLI che usano, se è una sola e si sa di tutti, che
 * abbia un segno o no. Se no resta il fornitore: non si inventa.
 */
const nomeCli = (id, agenti, loghi) => {
  if (EDIZIONE.nomiCli && loghi && MARCHI[id]) return MARCHI[id].nome
  const nomi = [...new Set(agenti.map((a) => cliDi(a, id)))]
  return loghi && nomi.length === 1 && nomi[0] ? nomi[0] : NOME_FORNITORE[id] || NOME_FORNITORE.altri
}
/** Il nome della CLI di un agente che non ha un segno suo: nelle schede si scrive in testa. Vuoto: il segno è il suo, o non si sa. */
const cliScritta = (a, q) => {
  const id = fornitoreDi(a), cli = id === 'altri' || !conLoghi(q) ? '' : cliDi(a, id)
  return MARCHI[id] && (EDIZIONE.nomiCli || cli === MARCHI[id].nome) ? '' : cli
}
/** Che cos'è, in testa alla sua scheda: un bot o un agente, o la CLI che usa. */
const cheCosa = (a, q) => {
  const cli = cliScritta(a, q)
  return a.bot ? [T.bot.tag, cli].filter(Boolean).join(' · ') : cli || (fornitoreDi(a) === 'altri' ? a.agente : '') || T.ufficio.agent
}
/**
 * Al posto del nome di un fornitore scritto e basta: il segno della CLI che l'agente usa, dove le regole del
 * marchio lo permettono (`MARCHI`: il «>_» di Codex, il segno di Grok CLI), altrimenti un segno neutro col
 * nome del fornitore accanto, che è corto. Il nome della CLI (`nomeCli`) sta nel tooltip e nell'`aria-label`, in testa
 * alla scheda di un agente, e torna a schermo se l'immagine non si carica. `vivo`: quel fornitore ha agenti al lavoro, e
 * il segno respira (solo scala e opacità, nel CSS). `dice`: l'etichetta, di solito il nome della CLI. `solo`: la forma
 * neutra senza il nome, che è già scritto lì vicino. `loghi`: falso, solo segni neutri (le prove li confrontano).
 */
export function marchio(id, { vivo = false, dice = '', loghi = true, solo = false } = {}) {
  const m = loghi ? MARCHI[id] : null
  const nome = NOME_FORNITORE[id] || NOME_FORNITORE.altri, etichetta = e(dice || (m ? m.nome : nome))
  if (m && m.file) return `<span class="marchio m-${id}${vivo ? ' vivo' : ''}" data-foto role="img" aria-label="${etichetta}" title="${etichetta}"><img src="./marchi/${m.file}" alt="" decoding="async"><span class="nome-m">${etichetta}</span></span>`
  if (m) return `<span class="marchio m-${id} scritto${vivo ? ' vivo' : ''}" role="img" aria-label="${etichetta}" title="${etichetta}"><span class="segno-m" aria-hidden="true">${e(m.testo)}</span></span>`
  return `<span class="marchio neutro${solo ? ' solo' : ''}${vivo ? ' vivo' : ''}" role="img" aria-label="${etichetta}" title="${etichetta}"><svg viewBox="0 0 12 12" aria-hidden="true">${NEUTRI[id] || NEUTRI.altri}</svg><span class="nome-m">${e(nome)}</span></span>`
}

/**
 * L'unico posto in cui si contano gli agenti: gli stessi dell'Office, ognuno una volta, divisi per stato e
 * (chi lavora) per fornitore. Il numero grande, i numeri dei fornitori, le parole dette accanto, l'elenco
 * che si apre, la riga in fondo e la scheda «Office» vengono tutti da qui, quindi non possono dire cose diverse.
 */
export function gruppiTabellone(q) {
  const tutti = q.progetti.flatMap((p) => p.agenti.map((a) => ({ ...a, progetto: p.nome, chiave: chiaveAgente(a, p.nome) })))
  const di = (s) => tutti.filter((a) => a.stato === s)
  const lavoro = di('al lavoro')
  return { tutti, lavoro, aspettano: di('aspetta te'), errori: di('errore'), ...CTX.gruppi(q, tutti), fornitori: FORNITORI.map(([id, nome]) => {
    const suoi = tutti.filter((a) => fornitoreDi(a) === id)
    return { id, nome, cli: id === 'altri' ? nome : nomeCli(id, suoi, conLoghi(q)), lavoro: suoi.filter((a) => a.stato === 'al lavoro'), agenti: suoi.length }
  }) }
}
/** Gli stessi gruppi, in numeri. */
export function contiTabellone(q) {
  const g = gruppiTabellone(q)
  return { agenti: g.tutti.length, lavoro: g.lavoro.length, aspettano: g.aspettano.length, errori: g.errori.length, ...CTX.conti(g), fornitori: g.fornitori.map((f) => ({ id: f.id, nome: f.nome, lavoro: f.lavoro.length, agenti: f.agenti })) }
}
const QUANTI_IN_ELENCO = 8
/**
 * Il tabellone in testa a ogni vista, dal totale al dettaglio: quanti agenti lavorano adesso (grande); poi,
 * per ogni fornitore che ne ha almeno uno al lavoro, il suo simbolo col numero (chi è a zero non c'è); a
 * destra chi aspetta una risposta e chi è in errore. Un numero, al passaggio del mouse o premuto (su touch, al
 * tocco), apre sotto l'elenco di quegli agenti: un piccolo avatar, il nome e cosa stanno facendo; da lì un
 * clic porta dall'agente, e «show in Office» apre l'Office filtrato. `vista.aperto` dice quale elenco è
 * aperto; `vista.vista`, `stato` e `fornitore` servono a segnare il filtro in uso nell'Office.
 */
export function tabellone(q, vista = {}) {
  const g = gruppiTabellone(q), loghi = conLoghi(q)
  const inOffice = vista.vista === 'ufficio'
  const voci = [
    { chiave: 'lavoro', lista: g.lavoro, classe: 'c-lavoro primo', stato: 'al lavoro', fornitore: '', dice: T.tabellone.ofWorking(g.lavoro.length, plurale(g.tutti.length, ...T.n.agent)), dentro: `<span>${T.tabellone.working}</span>` },
    ...g.fornitori.filter((f) => f.lavoro.length).map((f) => ({ chiave: f.id, lista: f.lavoro, classe: 'c-lavoro forn', stato: 'al lavoro', fornitore: f.id, dice: T.tabellone.ofWorking(f.lavoro.length, plurale(f.agenti, ...T.n.providerAgent(f.cli))), prima: marchio(f.id, { vivo: true, loghi, dice: f.cli }) })),
    { chiave: 'aspettano', lista: g.aspettano, classe: 'c-aspetta', stato: 'aspetta te', fornitore: '', dice: T.tabellone.areWaiting(plurale(g.aspettano.length, ...T.n.agentIs)), dentro: `<span>${T.tabellone.waiting}</span>` },
    { chiave: 'errori', lista: g.errori, classe: 'c-errore', stato: 'errore', fornitore: '', dice: T.tabellone.inError(plurale(g.errori.length, ...T.n.agent)), dentro: `<span>${T.tabellone.errors}</span>` }
  ]
  const pieni = CTX.voci(g)
  voci.push(...pieni)
  const aperta = voci.find((v) => v.chiave === vista.aperto && v.lista.length) || null
  const filtrato = (v) => inOffice && (vista.stato || '') === v.stato && (vista.fornitore || '') === v.fornitore
  const tasto = (v) => {
    const n = v.lista.length
    return `<button type="button" class="tab-n ${v.classe}${n ? '' : ' zero'}${filtrato(v) ? ' filtra' : ''}" data-tab="${v.chiave}" data-k="tab:${v.chiave}" aria-label="${e(v.dice)}" aria-expanded="${aperta === v}"${n ? ' aria-controls="tab-chi"' : ' disabled'}>${v.prima || ''}<b class="num" data-conta="${v.chiave}">${n}</b>${v.dentro || ''}</button>`
  }
  const [totale, ...altre] = voci
  const fornitori = altre.filter((v) => v.fornitore), stati = altre.filter((v) => !v.fornitore && !v.ctx)
  // «N in sandbox», accanto agli altri conteggi, solo quando qualcuno c'è; e «N blocked» quando la sandbox
  // ha fermato qualcosa. Tutti e due aprono la prova.
  const sbx = inSandbox(q), n = sbx.vive.length, pv = provaInVista(sbx.vive)
  const aperto = Boolean(vista.prova) && sbx.vive.some((p) => p.id === vista.prova)
  const sandbox = n
    ? `<span class="tab-sbx"><button type="button" class="tab-n c-menta sbx" data-prova="${e(pv.id)}" data-k="tab:sandbox" aria-pressed="${aperto}" aria-label="${e(T.sandbox.tabAria(plurale(n, ...T.n.agentIs)))}">${lucchetto()}<b class="num">${n}</b><span>${T.sandbox.inSandbox}</span></button>${sbx.bloccati ? `<button type="button" class="tab-n c-errore blk" data-prova="${e(pv.id)}" data-blocchi="*" data-k="tab:blocked" aria-label="${e(T.sandbox.blockedAria(plurale(sbx.bloccati, ...T.sandbox.attempt)))}"><b class="num">${sbx.bloccati}</b><span>${T.sandbox.blocked}</span></button>` : ''}</span>`
    : ''
  return `<div class="tab-riga${n ? ' con-sbx' : ''}">${tasto(totale)}<span class="tab-forn">${fornitori.map(tasto).join('')}</span><span class="tab-altri">${stati.map(tasto).join('')}</span>${sandbox}</div>${pieni.length ? CTX.riga(pieni.map(tasto)) : ''}${aperta ? (aperta.ctx ? CTX.elenco(q, aperta, QUANTI_IN_ELENCO) : elencoTabellone(q, aperta, filtrato(aperta))) : ''}`
}
/** L'elenco che si apre sotto un numero del tabellone: proprio gli agenti contati lì, uno per riga. */
function elencoTabellone(q, v, filtrato) {
  const sbx = inSandbox(q)
  const fotoBot = new Map(q.bot.map((b) => [b.nome.toLowerCase(), { ico: chiaveIcona(b), foto: b.foto, sua: suaDi(b), emoji: b.emoji ?? null, diBot: b }]))
  const riga = (a) => {
    const f = a.bot ? fotoBot.get(a.nome.toLowerCase()) : null
    const bersaglio = versoAgente(a, f && f.diBot)
    const fa = (a.stato === 'aspetta te' && a.domanda ? a.domanda : a.dettaglio) || ''
    const secondi = a.daSecondi ?? (a.da ? (q.quando - a.da) / 1000 : null)
    return `<li><button type="button" class="chi-r c-${chiave(a.stato)}" data-k="chi:${e(a.chiave)}"${azApri(bersaglio)}${vaAllaChat(a, f && f.diBot) ? azScegliChat(f.diBot) : ''} title="${a.bot ? T.tabellone.openChat : T.tabellone.openTerminal}">${ritratto({ nome: a.nome, bot: a.bot, ico: f ? f.ico : a.nome, foto: f ? f.foto : null, sua: f ? f.sua : null, emoji: f ? f.emoji : null, sbx: sbx.perAgente.get(a.chiave) })}<span class="chi-nome taglia">${suServer(a)}${e(nomeBreve(a))}</span><span class="chi-dove taglia">${e(a.bot ? T.bot.tag : a.progetto)}${secondi === null ? '' : ` · ${durata(secondi)}`}</span><span class="chi-fa taglia">${fa ? e(fa) : `<span class="muto">${T.tabellone.noDetail}</span>`}</span></button></li>`
  }
  const resto = v.lista.length - QUANTI_IN_ELENCO
  const office = `<button type="button" class="collega" data-vista="ufficio" data-stato="${filtrato ? '' : e(v.stato)}" data-fornitore="${filtrato ? '' : v.fornitore}" data-k="chi:office">${filtrato ? T.tabellone.clearOffice : T.tabellone.showInOffice}</button>`
  return `<div class="tab-chi ${v.classe.split(' ')[0]}" id="tab-chi" role="group" aria-label="${e(v.dice)}"><p class="tab-chi-t"><span>${e(v.dice)}</span>${office}</p><ul>${v.lista.slice(0, QUANTI_IN_ELENCO).map(riga).join('')}</ul>${resto > 0 ? `<p class="muto">${T.tabellone.moreInOffice(resto)}</p>` : ''}</div>`
}

/** La riga in fondo, come la barra di stato della prova 2: il riassunto in una frase. Il primo pezzo porta alla coda. */
export function piede(q) {
  const c = contiTabellone(q), n = q.coda.decidi.length, oggi = q.coda.oggi
  const coda = n || oggi ? [n ? T.piede.toDecide(n) : '', oggi ? T.piede.today(oggi) : ''].filter(Boolean).join(' · ') : T.piede.nothing
  return `<button type="button" class="vai-coda"${azVai('coda')} title="${T.piede.goTo(laCoda(q.coda))}">${coda}</button> · ${plurale(c.agenti, ...T.n.agent)} · ${T.piede.working(c.lavoro)}${q.fonti.motore.spento ? '' : ` · ${plurale(q.incroci.length, ...T.n.overlap)}`}`
}

/** Il numero sulla scheda «Coda» conta le cose di «Decidi adesso», come la barra di stato: in ambra se ce ne sono. */
export function schede(q, stato = null) {
  const conti = stato?.revisione || stato?.runs ? contiRevisioneElenco(stato.revisione, stato.rows, stato.filtro) : { review: 0, runs: 0, urgent: 0 }
  return [
    ['panoramica', T.schede.overview, q.bot.length, ''],
    ['coda', T.schede.queue, q.coda.decidi.length, q.coda.decidi.length ? 'aspetta' : ''],
    ['flussi', T.schede.flows, q.messaggi.length, ''],
    ['ufficio', T.schede.office, contiTabellone(q).agenti, ''],
    ...CTX.schede(q),
    // Gli incroci li sa solo il file di stato facoltativo: senza, la scheda non c'è.
    ...(q.fonti.motore.spento ? [] : [['incroci', T.schede.overlaps, q.incroci.length, q.incroci.length ? 'aspetta' : '']]),
    ['revisione', T.schede.review, conti.review, conti.review ? 'aspetta' : ''],
    ['runs', T.schede.runs, conti.runs, conti.urgent ? 'aspetta' : ''],
    ['uso', T.schede.usage, stato?.uso?.sessions?.length || 0, '']
  ]
}

// ---------- icone: una per bot, disegnate qui, uguali nel diagramma e nelle tabelle ----------
// Griglia 24×24, tratto a 1.6 con gli angoli vivi come il resto del pannello; le parti piene hanno
// la classe «p». Nessuna immagine e nessun marchio: sono segni generici del mestiere del bot.
const DISEGNI = {
  // Non sono bot: i nodi fissi del diagramma.
  '·tu': '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c0-4.6 3-7 7.5-7s7.5 2.4 7.5 7"/>',
  '·coda': '<path d="M3.5 5.5h17M3.5 12h17M3.5 18.5h11"/><path class="p" d="M17 16.5h4v4h-4z"/>',
  '·worker': '<path d="M3 4.5h18v15H3zM7 9.5l3 2.5-3 2.5M12.5 15h4.5"/>',
  '·ufficio': '<path d="M3.5 3.5h7v7h-7zM13.5 3.5h7v7h-7zM3.5 13.5h7v7h-7z"/><path class="p" d="M13.5 13.5h7v7h-7z"/>',
  '·pr': '<circle cx="6.5" cy="5.5" r="2.3"/><circle cx="6.5" cy="18.5" r="2.3"/><circle cx="17.5" cy="18.5" r="2.3"/><path d="M6.5 7.8v8.4M17.5 16.2V10c0-2-1-3-3-3h-3M13.5 4.5 11 7l2.5 2.5"/>'
}

/** Per ogni bot: un disegno a quadretti ricavato dal nome, sempre lo stesso per lo stesso nome. */
export function disegnoDalNome(nome) {
  let h = 2166136261
  for (const c of String(nome).toLowerCase()) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0
  // Cinque righe per tre colonne, specchiate: quindici bit del nome. La colonna di mezzo non resta mai vuota.
  const celle = []
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 3; c++) {
      const acceso = (h >>> (r * 3 + c)) & 1 || (c === 2 && (r === 1 || r === 3) && !((h >>> 20) & 1))
      if (!acceso) continue
      celle.push(`M${2 + c * 4} ${2 + r * 4}h4v4h-4z`)
      if (c < 2) celle.push(`M${2 + (4 - c) * 4} ${2 + r * 4}h4v4h-4z`)
    }
  }
  return `<path class="p" d="${celle.join('')}"/>`
}

// Solo i nodi fissi (col nome che comincia per «·») hanno un disegno loro: un bot non può prenderne il posto.
/** Le iniziali di un bot: le prime lettere di due parole, o le prime due di una sola. Quello tra parentesi (il server) non conta. */
export const inizialiDi = (nome) => {
  const parole = String(nome ?? '').replace(/\s*\(.*$/, '').match(/[\p{L}\p{N}]+/gu) || []
  const sigla = parole.length > 1 ? [...parole[0]][0] + [...parole[1]][0] : [...(parole[0] || '')].slice(0, 2).join('')
  return sigla.toUpperCase()
}
/** L'icona di un bot la cui immagine non si può leggere: le sue iniziali. La chiave comincia per «·», come i nodi fissi. */
const SIGLA = '·sigla:'
const disegnoDi = (nome) => (String(nome).startsWith(SIGLA) && `<text class="sigla" x="12" y="12.5" text-anchor="middle" dominant-baseline="central">${e(String(nome).slice(SIGLA.length))}</text>`) || (String(nome).startsWith('·') && DISEGNI[nome]) || (EDIZIONE.disegni && EDIZIONE.disegni[String(nome).toLowerCase()]) || disegnoDalNome(nome)
/**
 * Con che chiave si sceglie l'icona di un bot: la cartella della sua casa, che non cambia quando il bot
 * cambia nome o prende un'emoji. Senza casa nota, il nome. Un bot con un'immagine che da qui non si legge (sta su un
 * server abbinato) porta le sue iniziali.
 */
export const chiaveIcona = (b) => (b.fotoManca && inizialiDi(b.nome) ? SIGLA + inizialiDi(b.nome) : b.casa || b.nome)
/** L'immagine caricata di un bot, con l'id a cui chiederla al worker. Null: non ne ha. */
export const suaDi = (b) => (b.fotoSua ? { ...b.fotoSua, bot: b.id } : null)
/** L'icona di un bot (dalla sua chiave: la casa, o il nome) o di un nodo fisso (col nome che comincia per «·») come SVG. */
export const icona = (nome, attributi = '') => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"${attributi}>${disegnoDi(nome)}</svg>`

// ---------- foto profilo: quella che il bot ha in Orca, o un volto ricavato dal nome ----------
// La foto di un bot è quella scritta nel suo bot.json, la stessa della barra laterale di Orca: una
// mascotte (letta dal worker dentro l'Orca di questa macchina), l'immagine caricata o un'emoji.
// Chi non ne ha una (un bot senza avatar, un agente in un terminale) non resta senza faccia.
const haFoto = (id) => Boolean(id) && MASCOTTE.includes(id)

function impronta(testo, seme) {
  let h = seme >>> 0
  for (const c of String(testo).toLowerCase()) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b) >>> 0
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * Il volto di un agente: una creatura a quadretti su una griglia 7×7 specchiata, ricavata dal nome.
 * Stesso nome, stesso volto. Dal nome vengono l'altezza e la distanza degli occhi, la bocca, quanto è
 * pieno il corpo e quali antenne, braccia e zampe spuntano (in un menta più scuro). Non è il logo di nessuno.
 */
export function voltoDalNome(nome) {
  const a = impronta(nome, 2166136261), b = impronta(nome, 0x9e3779b9)
  const rigaOcchi = 2 + (a & 1), colOcchi = 1 + ((a >>> 1) & 1)
  const bocca = (a >>> 2) & 1 ? rigaOcchi + 2 : -1
  const corpo = [], fuori = []
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 4; c++) {
      const i = r * 4 + c
      const dentro = r >= 1 && r <= 5 && c >= 1
      const occhio = r === rigaOcchi && c === colOcchi
      // Attorno agli occhi il volto è sempre pieno, così si leggono.
      const viso = dentro && Math.abs(r - rigaOcchi) <= 1
      // Il corpo è pieno tre volte su quattro, quello che spunta una su tre.
      const acceso = viso || (dentro ? ((a >>> (i + 3)) & 1) | ((b >>> i) & 1) | (c === 3 ? 1 : 0) : ((b >>> i) & 1) & ((a >>> (i + 3)) & 1) | (((b >>> (i + 7)) % 7 === 0) ? 1 : 0))
      if (occhio || (r === bocca && c === 3) || !acceso) continue
      ;(dentro ? corpo : fuori).push(`M${c * 4} ${r * 4}h4v4h-4z${c < 3 ? `M${(6 - c) * 4} ${r * 4}h4v4h-4z` : ''}`)
    }
  }
  return `<path class="p" d="${corpo.join('')}"/>${fuori.length ? `<path class="p o" d="${fuori.join('')}"/>` : ''}`
}

/**
 * La foto profilo in cornice, col cartellino sotto. La cornice prende il colore di stato di chi la porta.
 * Un bot porta la foto che ha in Orca; il worker ne manda una sola di queste, da bot.json:
 *   - l'immagine caricata (`sua`, l'avatar.png nella sua casa) o la sua mascotte di Orca: a colori su
 *     fondo scuro. Qui c'è solo il posto: l'immagine la mette regia.js quando arriva dal worker (data-sua è
 *     l'id del bot, data-impronta dice quale file). Finché non c'è, si vede l'icona disegnata;
 *   - un'emoji (`emoji`), com'è, su fondo scuro;
 *   - niente: l'icona disegnata, quella della sua casa (`ico`) o una ricavata dal nome.
 * Un agente porta il volto ricavato dal nome.
 */
/** Il cartellino di un agente: il simbolo del suo fornitore (che respira se lavora), o la parola se non si riconosce. */
const cartDi = (a, q) => {
  const id = fornitoreDi(a)
  if (id === 'altri') return { cart: a.bot ? T.bot.tag : (a.agente || '').split(' ')[0].toLowerCase() }
  return { marca: marchio(id, { vivo: a.stato === 'al lavoro', loghi: conLoghi(q), dice: nomeCli(id, [a], conLoghi(q)), solo: Boolean(cliScritta(a, q)) }) }
}
export function ritratto({ nome, ico = nome, bot = false, foto = null, sua = null, emoji = null, cart = '', marca = '', sbx = null, ctx = null }) {
  // `marca`: il simbolo del fornitore (HTML di `marchio`) al posto della parola nel cartellino.
  // `sbx`: le prove della sandbox che sta eseguendo: sulla foto compare il lucchetto.
  const k = ctx ? ' con-ctx' : ''
  const cartellino = (ctx ? CTX.bordo(ctx) : '') + (marca ? `<span class="cart marca">${marca}</span>` : cart ? `<span class="cart">${e(cart)}</span>` : '') + lucchettoPfp(sbx)
  if (bot && !sua && emoji && !haFoto(foto)) return `<span class="pfp faccina${k}" aria-hidden="true"><span class="vetro"><span class="emoji">${e(emoji)}</span></span>${cartellino}</span>`
  if (bot && sua) return `<span class="pfp sua${sua.intera ? ' intera' : ''} rotta${k}"${datiSua(sua)} aria-hidden="true"><span class="vetro"><img alt="" decoding="async">${icona(ico)}</span>${cartellino}</span>`
  const mascotte = bot && haFoto(foto)
  const dentro = bot ? `${mascotte ? `<img src="./pfp/${foto}.svg" alt="" decoding="async">` : ''}${icona(ico)}` : `<svg class="volto" viewBox="-3 -3 34 34" aria-hidden="true">${voltoDalNome(nome)}</svg>`
  return `<span class="pfp${mascotte ? ' foto' : ''}${k}"${mascotte ? ' data-foto' : ''} aria-hidden="true"><span class="vetro">${dentro}</span>${cartellino}</span>`
}
const datiSua = (sua) => ` data-sua="${e(sua.bot)}" data-impronta="${e(sua.impronta)}"`

/**
 * La stessa foto dentro il diagramma: piccola, col bordo del colore di stato. Senza foto resta l'icona.
 * La foto sua sta su un fondo scuro: una figura (`intera`) si vede tutta, con un filo di margine; una foto
 * piena riempie il riquadro e si ritaglia ai lati. In nessun caso viene deformata.
 */
const ritrattoSvg = (nome, foto, x, y, s, sua = null, emoji = null) => {
  const ico = icona(nome, ` x="${x + 3}" y="${y + 3}" width="${s - 6}" height="${s - 6}"`), cornice = `<rect class="cornice" x="${x}" y="${y}" width="${s}" height="${s}"/>`
  if (!sua && emoji && !haFoto(foto)) return `<g class="ritratto faccina"><rect class="fondo" x="${x}" y="${y}" width="${s}" height="${s}"/><text class="emoji" x="${x + s / 2}" y="${y + s / 2}" text-anchor="middle" dominant-baseline="central">${e(emoji)}</text>${cornice}</g>`
  if (sua) {
    const m = sua.intera ? 2 : 0
    return `<g class="ritratto sua rotta"${datiSua(sua)}><rect class="fondo" x="${x}" y="${y}" width="${s}" height="${s}"/><image x="${x + m}" y="${y + m}" width="${s - 2 * m}" height="${s - 2 * m}" preserveAspectRatio="xMidYMid ${sua.intera ? 'meet' : 'slice'}"/>${ico}${cornice}</g>`
  }
  return haFoto(foto) ? `<g class="ritratto" data-foto><image href="./pfp/${foto}.svg" x="${x}" y="${y}" width="${s}" height="${s}"/>${ico}${cornice}</g>` : icona(nome, ` x="${x}" y="${y}" width="${s}" height="${s}"`)
}
const fotoUmano = (x, y, s, px) => `<g class="ritratto umano" data-foto><image href="${EDIZIONE.tu.foto(px)}" x="${x}" y="${y}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid slice"/>${icona('·tu', ` x="${x + 4}" y="${y + 4}" width="${s - 8}" height="${s - 8}"`)}<rect class="cornice" x="${x}" y="${y}" width="${s}" height="${s}"/></g>`

// ---------- le statistiche di un agente: righe da terminale, col valore a destra ----------
const SFORZI = { low: 1, medium: 2, high: 3, xhigh: 4, max: 5 }
/** Token in breve: 120k, 1M, 1,2M. */
export const gettoni = (n) => (n >= 1e6 ? String(+(n / 1e6).toFixed(1)).replace('.', ',') + 'M' : n >= 1000 ? Math.round(n / 1000) + 'k' : String(Math.round(n)))
/** Il conto alla rovescia della cache: 59:56, oppure 1:02:03. */
export const conto = (s) => {
  s = Math.max(0, Math.floor(s))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return `${h ? `${h}:${due(m)}` : m}:${due(s % 60)}`
}
const MANCA = `<span class="manca" title="${T.stat.noData}">${T.stat.missing}</span>`
const rigaStat = (classe, nome, valore) => `<span class="r ${classe}${valore ? '' : ' vuota'}"><span class="k">${nome}</span><span class="v">${valore || MANCA}</span></span>`
/** Un agente di cui non si sa niente: tutte le righe risultano mancanti. */
const SCONOSCIUTO = { modello: '', sforzo: '', contesto: null, finestra: null, contestoPct: null, cacheScade: null, subAttivi: 0, subConclusi: null }

/**
 * Modello, sforzo, contesto, cache e sub-agenti. Lo sforzo a segmenti (▮▮▮▯▯), il contesto come barra
 * col vuoto tratteggiato e «37% di 1M» (ambra dal 60%, rosso dall'80%), la cache come conto alla
 * rovescia. Un dato che manca si vede come mancante. `prima` sono righe in più, da mettere in testa.
 */
export function statistiche(a, ora, prima = '') {
  a = a || SCONOSCIUTO
  const pieni = SFORZI[a.sforzo]
  const sforzo = a.sforzo ? `${pieni ? `<span class="seg" aria-hidden="true"><b>${'▮'.repeat(pieni)}</b>${'▯'.repeat(5 - pieni)}</span> ` : ''}${e(a.sforzo)}` : ''
  const pct = a.contestoPct
  const tono = pct >= 80 ? 'c-errore' : pct >= 60 ? 'c-aspetta' : 'c-menta'
  const finestra = a.finestra ? gettoni(a.finestra) : ''
  const contesto =
    pct === null
      ? `<span class="r ctx vuota"><span class="k">${T.stat.context}</span><span class="v">${MANCA}${finestra ? ` <span class="muto">${T.stat.of(finestra)}</span>` : ''}</span></span>`
      : `<span class="r ctx" title="${T.stat.contextUsed(e(gettoni(a.contesto)), e(finestra))}"><span class="k">${T.stat.context}</span>${barra(pct, tono)}<span class="v${pct >= 60 ? ` ${tono} vivo` : ''}"><b class="num">${pct}%</b> ${T.stat.of(e(finestra))}</span></span>`
  const resta = a.cacheScade === null ? null : (a.cacheScade - ora) / 1000
  const cache = resta === null ? '' : resta > 0 ? `<span class="muto lungo">${T.stat.expiresIn}</span><span class="conto num" data-scade="${a.cacheScade}">${conto(resta)}</span>` : `<span class="fredda">${T.stat.cold}</span><span class="muto lungo">${T.tempo.forDur(durata(-resta))}</span>`
  const sub = a.subConclusi === null && !a.subAttivi ? '' : `${a.subAttivi ? `<span class="c-lavoro vivo">${a.subAttivi} ${T.stato.working}</span>` : `0 ${T.stato.working}`}${a.subConclusi === null ? '' : ` · ${a.subConclusi} ${T.stato.done}`}`
  const mancano = [[T.stat.model, a.modello], [T.stat.effort, sforzo], [T.stat.context, pct !== null], [T.stat.cache, cache], [T.stat.subAgents, sub]].filter(([, c]) => !c).map(([n]) => n)
  // File di stato fermo: i valori sono gli ultimi che portava. Restano, spenti, con «not updated since 10:53».
  const vecchia = a.vecchio !== undefined
  return `<span class="stat${vecchia ? ' vecchia' : ''}">${vecchia ? nonAggiornato(a.vecchio) : ''}${prima}${rigaStat('modello', T.stat.model, e(a.modello))}${rigaStat('sforzo', T.stat.effort, sforzo)}${contesto}${rigaStat('cache', T.stat.cache, cache)}${rigaStat(`sub${a.subAttivi || a.subConclusi ? '' : ' zero'}`, T.stat.subAgents, sub)}${mancano.length ? `<span class="mancanti">${T.stat.missingList(mancano.join(', '))}</span>` : ''}</span>`
}

// ---------- lo stato di un bot, uguale nel diagramma e nelle tabelle ----------
/**
 * Lavora adesso, e come si dice: la sua chat ha un turno in corso («working»); oppure un agente lavora in un suo
 * spazio, o una sua consegna è in corso («workers busy»: il worker può stare in una cartella che non è tra i suoi
 * spazi, e allora di lui si vede solo la consegna). Vuoto: no.
 */
const lavoroBot = (b) =>
  b.sessione && b.sessione.stato === 'al lavoro'
    ? T.stato.working
    : b.worker.some((w) => w.agenti.some((g) => g.stato === 'al lavoro')) || b.item.some((i) => i.consegne.some((x) => x.stato === 'working'))
      ? T.stato.workersBusy
      : ''
/**
 * Lo stato (dà il colore) e come si dice. Chi ha item che aspettano una risposta e intanto lavora porta un
 * terzo pezzo, come lavora («working»): i due stati si vedono insieme, e nessuno copre l'altro.
 */
function statoBot(b) {
  const aspetta = b.item.filter((i) => i.stato === 'needs_you').length
  if (b.inPausa) return ['fermo', T.stato.paused]
  const lavora = lavoroBot(b)
  if (aspetta) return ['aspetta', `${aspetta} ${T.stato.waitingOnYou}`, ...(lavora ? [lavora] : [])]
  return lavora ? ['lavoro', lavora] : ['fermo', T.stato.listening]
}
/** Lo stato in una riga: «working · 1 waiting on you» per chi fa le due cose insieme. */
const dueStati = (st) => (st[2] ? T.stato.both(st[2], st[1]) : st[1])
/** I due stati di chi lavora e aspetta, ognuno col suo segno e il suo colore. */
const dueSegni = (ins) => `<span class="due-stati"><span class="c-lavoro vivo">${segno('lavoro')} ${e(ins.lavora)}</span><span class="c-aspetta vivo">${segno('aspetta')} ${e(ins.aspetta)}</span></span>`
/**
 * Un avatar dell'Office che fa le due cose insieme. Un bot con item che aspettano e che intanto lavora,
 * qualunque sua chat porti l'avatar; oppure chi aspetta una risposta nel suo terminale e intanto ha sub-agenti
 * al lavoro o (un bot) un'altra chat o un suo agente che lavora. Null: ha uno stato solo, e resta com'è.
 */
function insiemeDi(a, b) {
  if (a.statoVecchio || a.esce) return null
  const st = b ? statoBot(b) : null
  if (st && st[2] && a.stato !== 'errore') return { lavora: st[2], aspetta: st[1] }
  if (a.stato !== 'aspetta te') return null
  const lavora = (b && !b.inPausa && lavoroBot(b)) || (a.subAttivi && a.vecchio === undefined ? T.stato.subAgentsBusy : '')
  return lavora ? { lavora, aspetta: T.stato.waitingOnYou } : null
}
/** Gli agenti dell'Office con `insieme` su chi lavora e aspetta: lo leggono la mappa, la lista e la scheda. */
const conInsieme = (q) => {
  const bot = new Map(q.bot.map((b) => [b.nome.toLowerCase(), b]))
  return (a) => {
    const ins = insiemeDi(a, a.bot ? bot.get(a.nome.toLowerCase()) : null)
    return ins ? { ...a, insieme: ins } : a
  }
}

// ---------- il diagramma dei flussi ----------
const RECENTE_MS = 15 * 60_000
const controlli = (pr) => (!pr ? '' : /fail|error|red/i.test(pr.controlli) ? 'errore' : /pass|success|green/i.test(pr.controlli) ? 'finito' : pr.controlli ? 'lavoro' : 'fermo')

/** I numeri del diagramma, ricavati dal quadro: chi passa lavoro a chi, e quanti messaggi oggi. */
export function flusso(q, ora) {
  const oggi = new Date(ora).toDateString()
  const diOggi = q.messaggi.filter((m) => m.quando && new Date(m.quando).toDateString() === oggi)
  const tra = (x, y) => diOggi.filter((m) => (m.da.nome === x && m.a.nome === y) || (m.da.nome === y && m.a.nome === x))
  const recente = (lista) => lista.some((m) => ora - m.quando < RECENTE_MS)
  // Chi sta al centro: il bot che tiene la coda, se ne è stato scelto uno e c'è.
  const lead = (!q.coda.diTutti && q.bot.find((b) => b.nome === q.coda.bot)) || null
  // Senza un bot scelto al centro c'è la coda di tutti: un nodo che porta alla vista Queue.
  const snodo = q.coda.diTutti ? { nome: T.diagramma.queue, ico: '·coda', figli: [], foto: null, sua: null, emoji: null, chat: null, previsto: false, snodo: true, stato: [q.coda.aspettano ? 'aspetta' : 'fermo', q.coda.aspettano ? `${q.coda.aspettano} ${T.stato.waitingOnYou}` : `${q.coda.voci.length} ${T.stato.open}`], msg: 0, vivo: false, consegne: 0, inCorso: 0, msgWorker: 0, worker: [], fermi: 0, aspettano: q.coda.aspettano, inCoda: q.coda.voci.length } : null
  const diBot = (b) => {
    const consegne = b.item.flatMap((i) => i.consegne)
    const conWorker = diOggi.filter((m) => (m.da.nome === b.nome && m.a.ruolo === 'worker') || (m.a.nome === b.nome && m.da.ruolo === 'worker'))
    const vivi = b.worker.filter((w) => w.agenti.length)
    const conLead = lead && b !== lead ? tra(b.nome, lead.nome) : []
    return {
      id: b.id,
      nome: b.nome,
      aperti: b.item.length,
      ico: chiaveIcona(b),
      foto: b.foto,
      sua: suaDi(b),
      emoji: b.emoji ?? null,
      chat: chatDi(b),
      chatTabs: b.chatTabs,
      server: b.server ? b.server.nome : '',
      ctx: CTX.diBot(q, b),
      previsto: false,
      stato: statoBot(b),
      msg: conLead.length,
      vivo: recente(conLead),
      figli: b.figli || [],
      consegne: consegne.length,
      inCorso: consegne.filter((x) => x.stato === 'working').length,
      msgWorker: conWorker.length,
      worker: vivi.map((w) => ({ nome: w.nome, stato: w.agenti[0].stato, da: w.agenti[0].da, su: suCosaInfo({ agente: NOME_PROGRAMMA[w.agenti[0].tipo] || w.agenti[0].tipo || '', modello: w.agenti[0].modello || '', sforzo: w.agenti[0].sforzo || '' }, q), pr: w.pr ? { numero: w.pr.numero, controlli: controlli(w.pr) } : null, apri: { percorso: w.percorso, terminale: w.agenti[0].terminale, ...(w.server ? { server: w.server } : {}) } })),
      fermi: b.worker.length - vivi.length
    }
  }
  const pr = q.schede.filter((s) => s.pr)
  return {
    lead: snodo ? snodo.nome : q.coda.bot,
    diTutti: Boolean(snodo),
    orchestratore: lead ? { ...diBot(lead), aspettano: q.coda.aspettano, inCoda: q.coda.voci.length } : snodo,
    bot: [
      ...q.bot.filter((b) => b !== lead).map(diBot),
      ...q.botInArrivo.map((nome) => ({ nome, aperti: 0, ico: nome, foto: null, chat: null, previsto: true, stato: ['previsto', T.stato.comingSoon], figli: [], msg: 0, vivo: false, consegne: 0, inCorso: 0, msgWorker: 0, worker: [], fermi: 0 }))
    ],
    ufficio: contiTabellone(q),
    pr: { aperte: pr.length, rosse: pr.filter((s) => controlli(s.pr) === 'errore').length },
    messaggiOggi: diOggi.length
  }
}

const tronca = (t, n) => (String(t).length <= n ? String(t) : String(t).slice(0, Math.max(1, n - 1)) + '…')
/** Una riga di un nodo: se «N waiting on you» non ci sta, si dice in meno lettere («N for you») prima di troncare. */
const stringi = (t, n) => tronca(String(t).length > n ? String(t).replace(T.stato.waitingOnYou, T.stato.forYou) : t, n)
/** Dove passa un filo (solo M, L, H, V): il riquadro che lo contiene, quanto è lungo e il punto d'arrivo, tirato indietro di 3. */
function tracciato(d) {
  const punti = []
  let x = 0, y = 0
  for (const [, c, a] of d.matchAll(/([MLHV])\s*([\d.\s-]+)/g)) {
    const n = a.trim().split(/\s+/).map(Number)
    if (c === 'H') x = n[0]
    else if (c === 'V') y = n[0]
    else [x, y] = n
    punti.push([x, y])
  }
  const xs = punti.map((p) => p[0]), ys = punti.map((p) => p[1])
  const [fx, fy] = punti[punti.length - 1], [px, py] = punti[punti.length - 2] || [fx, fy - 1]
  const l = Math.hypot(fx - px, fy - py) || 1
  const r = (v) => Math.round(v * 10) / 10
  const lungo = punti.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - punti[i][0], p[1] - punti[i][1]), 0)
  return { punti, lungo, capo: [r(fx - ((fx - px) / l) * 3), r(fy - ((fy - py) / l) * 3)] }
}
// Un trattino ogni 12 (7 pieno, 5 vuoto); la luce è lunga 26 e ripassa ogni 118 (in unità del disegno) su ogni
// filo, corto o lungo: così va alla stessa velocità dappertutto.
const TRATTINO = 12, LUCE = 26, GIRO = 118
/**
 * Un filo acceso, fuori dall'SVG: una striscia HTML per ogni tratto dritto, girata lungo il tratto. Dentro, i
 * trattini e la luce sono due strati che scorrono con `transform` e basta, così li muove il compositore e la
 * pagina non si ridisegna a ogni fotogramma (una maschera SVG animata costava più di un core intero).
 * La misura di ogni striscia sta in `data-g` (x, y, lunghezza, angolo in gradi, e da dove riprendono trattini
 * e luce dopo i tratti prima): regia.js la passa al CSS come variabili, perché la pagina non ammette `style=`.
 */
function filoAcceso(t, classe) {
  const r = (v) => Math.round(v * 10) / 10
  let fatto = 0
  const pezzi = t.punti.slice(1).map(([x, y], i) => {
    const [x0, y0] = t.punti[i], l = Math.hypot(x - x0, y - y0), da = fatto
    fatto += l
    if (!l) return ''
    const g = `x:${r(x0)} y:${r(y0)} l:${r(l)} a:${r((Math.atan2(y - y0, x - x0) * 180) / Math.PI)} o:${r(da % TRATTINO)} p:${r((da + LUCE) % GIRO)}`
    return `<i class="pezzo" data-g="${g}"><i class="trattini"></i><i class="luce"></i></i>`
  })
  return `<span class="flusso mosso ${classe}">${pezzi.join('')}<i class="capo" data-g="x:${t.capo[0]} y:${t.capo[1]}"></i></span>`
}
// Quanto corre e quanto brilla un filo acceso: cresce coi messaggi (o le attese) di oggi su quel filo.
export const passoDi = (n) => (n >= 10 ? 3 : n >= 3 ? 2 : 1)
const ACCESI = ['vivo', 'aspetta', 'finito', 'errore']
// Una scritta accanto a un filo: con `extra` (azione e riquadro) si preme e risponde al mouse come il filo.
const scritta = (x, y, t, classe = '', ancora = 'middle', extra = '') => `<text class="arco-testo ${classe}${/data-(apri|vai|vista)=/.test(extra) ? ' clic' : ''}${extra ? ' sensibile' : ''}" x="${Math.round(x)}" y="${Math.round(y)}" text-anchor="${ancora}"${extra}${extra ? ' aria-hidden="true"' : ''}>${e(t)}</text>`
const STATO_WORKER = { 'al lavoro': 'lavoro', 'aspetta te': 'aspetta', finito: 'finito', errore: 'errore' }
const CONTROLLI = T.pr.state

/**
 * Un nodo: riquadro, icona e fino a tre righe. `k` è lo stato (dà il colore), `forma` è «riga»
 * (icona a sinistra) o «carta» (icona sopra). L'ultima riga, se `k` è acceso, prende il colore dello stato.
 * Con `foto` (la mascotte di un bot) o `sua` (la foto che il bot tiene nella sua casa) al posto dell'icona
 * c'è la foto profilo, un po' più grande. `azione` è cosa fa al clic, `dice` le righe del riquadro
 * al passaggio del mouse (l'ultima dice cosa fa il clic). `pillola` stacca l'ultima riga in un tasto a sé.
 */
/** Quante lettere del nome stanno in una carta larga `w` (col carattere grande, o piccolo sotto i 62 di altezza). */
const lettereNome = (w, grande = true) => Math.floor((w - 8) / (grande ? 7.6 : 6.1))
/**
 * Un nome su una riga o, se non ci sta, su due: si va a capo a uno spazio quando c'è, altrimenti dove
 * finisce la riga. Solo se non basta nemmeno la seconda riga si tronca, e lì.
 */
export function spezza(nome, n) {
  const t = String(nome)
  if (t.length <= n) return [t]
  const spazio = t.lastIndexOf(' ', n)
  const taglio = spazio >= Math.min(3, n) ? spazio : n
  return [t.slice(0, taglio).trimEnd(), tronca(t.slice(taglio).trimStart(), n)]
}

// ---------- gli agenti avviati da un bot: il bollino sul nodo e i nodini appesi sotto ----------
const STATO_FIGLIO = { lavoro: T.stato.working, aspetta: T.stato.waitingOnYou, finito: T.stato.done, errore: T.stato.failed, fermo: T.stato.idle }
const TIPO_FIGLIO = T.figlio.type
const ATTIVO = (f) => f.stato === 'lavoro' || f.stato === 'aspetta' || f.stato === 'errore'
/** Quanti figli per stato, in parole: «2 working, 1 waiting on you, 3 done». */
export function contaFigli(figli) {
  // Un sub-agente visto nell'ultimo file di stato, ora fermo, non si conta tra chi lavora: c'era allora.
  const freschi = figli.filter((f) => !f.vecchio), vecchi = figli.length - freschi.length
  const n = (s) => freschi.filter((f) => f.stato === s).length
  const fatti = n('finito') + n('fermo')
  return { attivi: freschi.filter(ATTIVO).length, fatti, vecchi, peggiore: n('aspetta') ? 'aspetta' : n('errore') ? 'errore' : n('lavoro') ? 'lavoro' : 'finito', parole: [[n('lavoro'), T.stato.working], [n('aspetta'), T.stato.waitingOnYou], [n('errore'), T.stato.failed], [fatti, T.stato.done], [vecchi, T.fermo.notUpdated]].filter(([x]) => x).map(([x, t]) => `${x} ${t}`).join(', ') }
}

/** Un figlio finito che Orca può pulire: ha un handle (`term_...` o `orca_session_id:...`) e non è un sub-agente. */
export const figlioPulibile = (f) => Boolean(f && f.tipo !== 'sub' && f.terminale && (f.stato === 'finito' || f.stato === 'errore' || f.stato === 'fermo'))
/** La chiave con cui il pannello riconosce un bot della sezione SPAWNED (server + id). */
export const chiaveBotSpawned = (b) => `${b?.server?.via || ''}:${b?.id || ''}`
/**
 * I figli di un nodo: un bollino col numero di quelli attivi, a cavallo dell'angolo in alto a sinistra, e
 * una fila di nodini appesi sotto, ognuno col suo filo. Un quadretto è un worker o un agente in un
 * terminale, un tondo un sub-agente. Chi lavora pulsa e ha i trattini che scorrono sul filo; chi aspetta è
 * ambra, chi è in errore rosso, chi ha finito resta spento. `nati` compaiono con un'animazione, `usciti`
 * (quelli che non ci sono più) si dissolvono, `spenti` hanno appena finito. Oltre `max` il resto è «+N».
 */
function figliSvg({ lista = [], usciti = [], nati = [], spenti = [], max = 5 }, sinistra, sotto, sopra, padre) {
  const tutti = [...lista.map((f) => ({ ...f, classe: nati.includes(f.chiave) ? ' nasce' : spenti.includes(f.chiave) ? ' spegne' : '' })), ...usciti.map((f) => ({ ...f, classe: ' esce' }))]
  if (!tutti.length) return { html: '', vivi: '', cassa: null }
  const c = contaFigli(lista)
  const mostrati = tutti.slice(0, tutti.length > max ? max - 1 : max), resto = tutti.length - mostrati.length
  const pip = (f, i) => {
    const px = sinistra + 9 + i * 15, py = sotto + 7
    const da = f.da ? T.tempo.forDur(durata((padre.ora - f.da) / 1000)) : ''
    const azione = f.classe === ' esce' ? '' : azApri(f.apri)
    const forma = f.tipo === 'sub' ? `<circle class="pip" cx="${px + 5}" cy="${py + 5}" r="5"/>` : `<rect class="pip" x="${px}" y="${py}" width="10" height="10"/>`
    return `<g class="figlio c-${f.vecchio ? 'fermo vecchio' : f.stato}${f.classe}${azione ? ' clic' : ''}"${azione}${info(T.figlio.kindOf(f.nome, TIPO_FIGLIO[f.tipo] || TIPO_FIGLIO.agente, padre.nome), f.classe === ' esce' ? T.figlio.gone : f.vecchio ? T.fermo.wasWorking : `${STATO_FIGLIO[f.stato] || f.stato}${da}`, f.agente, azione ? T.hover.itsTerminal : '')} aria-hidden="true"><path class="stelo" d="M${px + 5} ${sotto} V${py}"/>${forma}<rect class="presa" x="${px - 2.5}" y="${sotto}" width="15" height="19"/></g>`
  }
  const piu = resto ? `<text class="figli-piu" x="${sinistra + 9 + mostrati.length * 15}" y="${sotto + 16}"${info(T.figlio.moreStartedBy(plurale(resto, ...T.n.moreAgent), padre.nome), T.figlio.listedBelow)}>+${resto}</text>` : ''
  const lb = String(c.attivi).length * 5.6 + 8
  const bollo = c.attivi ? `<g class="figli-n c-${c.peggiore}"${info(T.figlio.startedBy(plurale(c.attivi, ...T.n.agent), padre.nome), c.parole)} aria-hidden="true"><rect x="${sinistra - 3}" y="${sopra - 6}" width="${lb}" height="12"/><text x="${sinistra - 3 + lb / 2}" y="${sopra + 3.2}" text-anchor="middle">${c.attivi}</text></g>` : ''
  // Chi lavora pulsa, e sul suo filo scorrono i trattini: quel movimento sta nello strato dei fili (HTML, mosso
  // dal compositore), non nell'SVG, che così resta fermo. Qui il nodino al lavoro lascia solo il contorno.
  const vivi = mostrati.map((f, i) => {
    if (f.stato !== 'lavoro' || f.vecchio || f.classe) return ''
    const px = sinistra + 9 + i * 15, py = sotto + 7, tondo = f.tipo === 'sub' ? ' tondo' : ''
    return `<span class="figlio-v"><i class="pezzo" data-g="x:${px + 5} y:${sotto} l:7 a:90 o:0 p:0"><i class="trattini"></i></i><i class="lume${tondo}" data-g="x:${px} y:${py}"></i><i class="pip-v${tondo}" data-g="x:${px} y:${py}"></i></span>`
  }).join('')
  return { html: `${bollo}<g class="figli">${mostrati.map(pip).join('')}${piu}</g>`, vivi, cassa: [sinistra + 4, sotto, sinistra + 14 + (mostrati.length + (resto ? 1.4 : 0)) * 15, sotto + 19] }
}

function nodo({ x, y, w, h, figli = null, ora = 0, k = 'fermo', forma = 'carta', ico, foto = null, sua = null, emoji = null, umano = 0, id = '', nome, righe = [], classe = '', azione = '', dice = [], pillola = null, aCapo = false, bollino = null, ctx = null, server = '' }) {
  // Quello che si legge sulla carta; `nome` resta la chiave del nodo.
  const scritto0 = nomeBreve({ nome, server })
  const conFoto = Boolean(sua) || haFoto(foto) || Boolean(emoji)
  const acceso = k === 'lavoro' || k === 'aspetta' || k === 'errore'
  // Una riga può portare un colore suo (`{ t, k }`): è «working» su chi intanto aspetta, in blu sulla carta ambra,
  // che prende anche un bordo blu a sinistra. Così i due stati si leggono insieme.
  const testoDi = (r) => (typeof r === 'string' ? r : r.t), suaDiRiga = (r) => (typeof r === 'string' ? '' : ` anche c-${r.k}`)
  const ancheLavora = righe.some((r) => typeof r !== 'string')
  const riquadro = `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}"/>${ancheLavora ? `<rect class="anche-l" x="${x - w / 2 + 1}" y="${y - h / 2 + 1}" width="3" height="${h - 2}"/>` : ''}`
  let dentro, tasto = ''
  if (forma === 'riga') {
    const s = umano ? h - 10 : conFoto ? 30 : h >= 50 ? 24 : 20, ix = x - w / 2 + (umano ? 5 : conFoto ? 8 : 10), tx = ix + s + 9, larghi = Math.floor((w - (tx - (x - w / 2)) - 5) / 5.75)
    const y0 = y - (righe.length * 12) / 2 + 3, ultima = righe.length - 1
    const faccia = (umano ? fotoUmano(ix, y - s / 2, s, umano) : ritrattoSvg(ico, foto, ix, y - s / 2, s, sua, emoji)) + (ctx ? CTX.metro(ctx, ix, y - s / 2, s, `x="${ix + s / 2}" y="${y + s / 2 + 9}" text-anchor="middle"`) : '')
    dentro = `${faccia}${suServerSvg(server, x + w / 2 - 15, y - h / 2 + 4)}<text class="nome" x="${tx}" y="${y0}">${e(tronca(scritto0, Math.floor(larghi * 0.76)))}</text>${righe.map((r, i) => (pillola && i === ultima ? '' : `<text class="ruolo${i === ultima && righe.length > 1 ? ' st' : ''}${suaDiRiga(r)}" x="${tx}" y="${y0 + 12.5 * (i + 1)}">${e(stringi(testoDi(r), larghi))}</text>`)).join('')}`
    if (pillola) {
      const t = stringi(testoDi(righe[ultima]), larghi - 3) + ' ›', yp = y0 + 12.5 * righe.length
      tasto = `<g class="pillola clic c-${k}"${pillola.azione}${info(pillola.dice)}${premibile(pillola.chiave, pillola.dice.join('. '))}><rect x="${tx - 4.5}" y="${yp - 10}" width="${Math.round(t.length * (id === 'l' ? 6.35 : 5.75) + 9)}" height="14"/><text class="ruolo" x="${tx}" y="${yp}">${e(t)}</text></g>`
    }
  } else {
    const s = conFoto ? 32 : h >= 62 ? 28 : 16, alto = y - h / 2, larghi = Math.floor((w - 8) / 5.75)
    const yn = alto + s + (conFoto ? 21 : h >= 62 ? 23 : 19)
    // Con `aCapo` il nome resta intero: se non sta su una riga va su due, e la carta è più alta di 13.
    const nomi = aCapo ? spezza(scritto0, lettereNome(w, h >= 62)) : [tronca(scritto0, lettereNome(w, h >= 62))]
    const giu = (nomi.length - 1) * 13
    // Il bollino: un conteggio in alto a destra, dentro la carta, quando la scritta sul filo non ci starebbe.
    // Dice «3 msg», non solo «3»: accanto al bollino dei figli (in alto a sinistra) un numero nudo si
    // leggerebbe come «tre agenti al lavoro».
    const scritto = bollino ? T.diagramma.msgBadge(bollino.n) : ''
    const lb = bollino ? scritto.length * 4.9 + 6 : 0
    const segno = bollino ? `<g class="bollino${bollino.vivo ? ' vivo' : ''}"><rect x="${x + w / 2 - lb - 4}" y="${alto + 4}" width="${lb}" height="12"/><text x="${x + w / 2 - 4 - lb / 2}" y="${alto + 13}" text-anchor="middle">${e(scritto)}</text></g>` : ''
    dentro = `${ritrattoSvg(ico, foto, x - s / 2, alto + 7, s, sua, emoji)}${suServerSvg(server, x - s / 2 - 16, alto + 8)}${ctx ? CTX.metro(ctx, x - s / 2, alto + 7, s, `x="${x + s / 2 + 4}" y="${alto + 7 + s}"`) : ''}${nomi.map((t, i) => `<text class="nome${h >= 62 ? '' : ' piccolo'}" x="${x}" y="${yn + i * 13}" text-anchor="middle">${e(t)}</text>`).join('')}${righe.map((r, i) => `<text class="ruolo${i === righe.length - 1 ? ' st' : ''}${suaDiRiga(r)}" x="${x}" y="${yn + giu + 12.5 * (i + 1)}" text-anchor="middle">${e(tronca(testoDi(r), larghi))}</text>`).join('')}${segno}`
  }
  const preme = azione ? premibile('nodo:' + nome, [nome, ...righe.map(testoDi), bollino ? bollino.dice : '', dice[dice.length - 1] || ''].filter(Boolean).join(', ')) : ''
  const appesi = figli ? figliSvg(figli, x - w / 2, y + h / 2, y - h / 2, { nome, ora }).html : ''
  return `<g class="nodo c-${k}${acceso ? ' acceso' : ''}${ancheLavora ? ' anche-lavoro' : ''}${azione ? ' clic' : ''} ${classe}"${azione}${dice.length ? info(dice) : ''}${preme}>${riquadro}${dentro}</g>${tasto}${appesi}`
}

function disegno(f, largo, vista = {}) {
  const id = largo ? 'l' : 's'
  const W = largo ? 900 : 340
  // Le misure dei due tagli: stretto (pannello laterale) e largo.
  const m = largo
    ? { tu: [450, 150], lead: [318, 210], uff: [600, 190], bot: 150, passoBot: 190, perRiga: 6, wk: 138, quanti: 6, pr: 210 }
    : { tu: [170, 128], lead: [88, 160], uff: [261, 146], bot: 104, passoBot: 999, perRiga: 3, wk: 104, quanti: 3, pr: 176 }
  // Le ordinate di worker e pull request scendono quando i bot stanno su più righe (vedi il punto 2).
  const Y = { tu: 29, lead: 116, bot: 242, wk: 362, pr: 444 }
  const A = { tu: 46, lead: 58, bot: 74, wk: 58, pr: 40 }
  const archi = [], scritte = [], nodi = []
  // I figli di un bot: quelli che ha adesso, più quelli appena spariti, che si dissolvono.
  const figliDi = (b) => {
    const usciti = (vista.usciti || []).filter((u) => u.bot === b.nome)
    return b.figli.length || usciti.length ? { lista: b.figli, usciti, nati: vista.nati || [], spenti: vista.spenti || [], max: largo ? 7 : 5 } : null
  }
  const dicePerFigli = (b) => (b.figli.length ? T.hover.startedAgents(plurale(b.figli.length, ...T.n.agent), contaFigli(b.figli).parole) : '')
  // I fili non hanno frecce: sono trattini che scorrono da chi passa il lavoro a chi lo riceve (il verso
  // in cui è scritto `d`), e su un filo acceso una luce li percorre, come il punto della prova 2; `n`
  // (messaggi o attese di oggi) dà il passo. Un filo fermo è tratteggiato e immobile, con un quadratino su
  // chi riceve: lo stesso quadratino compare sui fili accesi quando il CSS ferma tutto (prefers-reduced-motion).
  // I fili stanno in uno strato a sé sotto il disegno (`sotto` quelli fermi, in SVG; `accesi` gli altri, in
  // HTML: `filoAcceso`), così quelli accesi passano sopra quelli fermi che fanno la stessa strada e sotto
  // carte e scritte. Nel disegno resta, per ogni filo, il gemello invisibile e più largo che prende il mouse:
  // `extra` porta il riquadro e, se c'è, l'azione. I fili si premono solo col mouse: da tastiera la stessa
  // azione è sul nodo. `arco` mette il filo nel suo strato e restituisce il gemello.
  const sotto = [], accesi = []
  const arco = (d, classe, n = 0, extra = '') => {
    const k = classe.split(' ')[0], t = tracciato(d)
    const tocco = extra ? `<path class="tocco${/data-(apri|vai|vista)=/.test(extra) ? ' clic' : ''}" d="${d}"${extra} aria-hidden="true"/>` : ''
    if (ACCESI.includes(k)) accesi.push(filoAcceso(t, `${classe} v${k === 'vivo' || k === 'aspetta' ? passoDi(n) : 0}`))
    else sotto.push(`<g class="flusso ${classe}"><path class="arco" d="${d}"/><rect class="capo" x="${t.capo[0] - 2.5}" y="${t.capo[1] - 2.5}" width="5" height="5"/></g>`)
    return tocco
  }
  /** Mette in fila dei nodi larghi `w` attorno alle ascisse volute, senza sovrapporli e senza uscire. */
  const inFila = (volute, w) => {
    const xs = [...volute]
    // Il primo sta dentro il bordo sinistro prima di spingere gli altri: se lo si rimette dentro solo alla
    // fine (il worker del primo bot vuole stare a x = 0), finisce sopra il secondo.
    if (xs.length) xs[0] = Math.max(xs[0], 6 + w / 2)
    for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + w + 8)
    if (xs.length) xs[xs.length - 1] = Math.min(xs[xs.length - 1], W - 6 - w / 2)
    for (let i = xs.length - 2; i >= 0; i--) xs[i] = Math.min(xs[i], xs[i + 1] - w - 8)
    return xs.map((x) => Math.max(x, 6 + w / 2))
  }
  const messaggi = (n) => plurale(n, ...T.n.message)

  // 1. Tu in cima; sotto, il bot che tiene la coda (o la coda di tutti) e l'ufficio.
  const o = f.orchestratore
  const [xt, wt] = m.tu, [xh, wh] = m.lead, [xu, wu] = m.uff
  const yTu = Y.tu + A.tu / 2, yLead = Y.lead - A.lead / 2, yLeadGiu = Y.lead + A.lead / 2
  const chatLead = o ? (o.snodo ? azVai('coda') : azApri(o.chat, 'bot:' + o.nome) + azScegliChat(o)) : ''
  const clicChat = (b) => (b.snodo ? T.hover.queueView : T.hover.botChat(b.nome, b.chat))
  const codaDice = o ? [T.hover.toYou(o.nome), T.hover.tasksWaitingAnswer(plurale(o.aspettano, ...T.n.taskIs)), T.hover.inQueueOverall(o.inCoda), T.hover.queueView] : []
  if (o && o.aspettano) {
    const vaiCoda = azVai('coda') + info(codaDice)
    archi.push(arco(`M${xh + 22} ${yLead} L${xt - 22} ${yTu + 2}`, 'aspetta', o.aspettano, vaiCoda))
    scritte.push({ gruppo: 'alto', x: (xh + xt) / 2 - 8, y: (yLead + yTu) / 2 + 3, t: T.diagramma.nForYou(o.aspettano), classe: 'aspetta', ancora: 'end', extra: vaiCoda })
  } else archi.push(arco(`M${xt - 22} ${yTu} L${xh + 22} ${yLead - 2}`, o ? (o.stato[0] === 'lavoro' ? 'vivo' : 'fermo') : 'previsto tratto', 0, chatLead + info(T.hover.youTo(f.lead), o ? (o.snodo ? T.hover.nothingWaitingQueue : T.hover.nothingWaitingItsQueue) : T.hover.notOrcaBot, o ? clicChat(o) : '')))
  const u = f.ufficio
  if (u.aspettano) {
    const vaiUfficio = azVista('ufficio', 'aspetta te') + info(T.hover.officeToYou, T.hover.agentsWaitingTerminals(plurale(u.aspettano, ...T.n.agentIs)), T.hover.officeViewWaiting)
    archi.push(arco(`M${xu - 22} ${yLead} L${xt + 22} ${yTu + 2}`, 'aspetta', u.aspettano, vaiUfficio))
    scritte.push({ gruppo: 'alto', x: (xu + xt) / 2 + 8, y: (yLead + yTu) / 2 + 3, t: T.diagramma.nInTerminals(u.aspettano), classe: 'aspetta', ancora: 'start', extra: vaiUfficio })
  } else archi.push(arco(`M${xt + 22} ${yTu} L${xu - 22} ${yLead - 2}`, 'fermo', 0, azVista('ufficio', '') + info(T.hover.youToOffice, T.hover.agentsWorking(plurale(u.agenti, ...T.n.agent), u.lavoro), T.hover.noOneWaitingTerminals, T.hover.officeView)))
  // Un bot che tiene la coda tiene anche d'occhio l'ufficio; la coda di tutti no.
  if (!f.diTutti) archi.push(arco(`M${xh + wh / 2} ${Y.lead} L${xu - wu / 2 - 2} ${Y.lead}`, 'fermo tratto', 0, azVista('ufficio', '') + info(T.hover.leadOffice(f.lead), T.hover.leadWatches(f.lead), T.hover.officeView)))
  if (largo && !f.diTutti) scritte.push({ gruppo: 'alto', x: (xh + wh / 2 + xu - wu / 2) / 2, y: Y.lead - 6, t: T.diagramma.watches, classe: 'muto', ancora: 'middle', extra: '' })
  nodi.push({ x: xt, y: Y.tu, w: wt, h: A.tu, forma: 'riga', ico: '·tu', ...(EDIZIONE.tu ? { umano: largo ? 256 : 128, nome: EDIZIONE.tu.nome, righe: EDIZIONE.tu.righe } : { nome: T.diagramma.you, righe: [] }), classe: 'tu', dice: [EDIZIONE.tu ? EDIZIONE.tu.dice : T.diagramma.you, o ? (o.aspettano ? T.hover.tasksWaitingIn(plurale(o.aspettano, ...T.n.taskIs), o.snodo ? T.coda.theQueue : T.coda.botQueue(o.nome)) : T.hover.nothingWaitingIn(o.snodo ? T.coda.theQueue : T.coda.botQueue(o.nome))) : '', u.aspettano ? T.hover.agentsWaitingTerminals(plurale(u.aspettano, ...T.n.agentIs)) : T.hover.noAgentWaitingTerminals] })
  nodi.push(
    o
      ? { x: xh, y: Y.lead, w: wh, h: A.lead, k: o.stato[0], forma: 'riga', ico: o.ico, foto: o.foto, sua: o.sua, emoji: o.emoji, ctx: o.ctx || null, id, nome: o.nome, righe: [o.snodo ? T.diagramma.allBots : T.diagramma.orchestrator, ...(o.stato[2] ? [{ t: o.stato[2], k: 'lavoro' }] : []), o.stato[1]], azione: chatLead, figli: figliDi(o), ora: f.ora, dice: [o.snodo ? T.hover.queueNode : T.hover.orchestrator(o.nome), dueStati(o.stato), o.ctx ? CTX.riga1(o.ctx) : '', dicePerFigli(o), T.hover.queueLine(o.aspettano, o.inCoda), o.consegne ? T.hover.handoffs(plurale(o.consegne, ...T.n.handoff), o.inCorso) : '', o.msgWorker ? T.hover.todayWithWorkers(messaggi(o.msgWorker)) : '', clicChat(o)], pillola: o.aspettano && o.stato[0] === 'aspetta' ? { azione: azVai('coda'), chiave: 'coda:' + o.nome, dice: [T.hover.tasksWaiting(plurale(o.aspettano, ...T.n.taskIs)), T.hover.queueView] } : null }
      : { x: xh, y: Y.lead, w: wh, h: A.lead, k: 'previsto', forma: 'riga', ico: f.lead, nome: f.lead, righe: [T.diagramma.orchestrator, T.diagramma.notBotYet], classe: 'previsto', dice: [T.hover.orchestrator(f.lead), T.hover.notOrcaBot, T.hover.checkSetting] }
  )
  const statoUfficio = u.aspettano ? `${u.aspettano} ${T.stato.waitingOnYou}` : u.errori ? `${u.errori} ${T.stato.failing}` : T.diagramma.noOneWaiting
  nodi.push({ x: xu, y: Y.lead, w: wu, h: A.lead, k: u.aspettano ? 'aspetta' : u.errori ? 'errore' : u.lavoro ? 'lavoro' : 'fermo', forma: 'riga', ico: '·ufficio', nome: T.diagramma.office, righe: [T.diagramma.ofWorking(u.lavoro, u.agenti), statoUfficio], azione: azVista('ufficio', ''), dice: [T.hover.officeNode, T.hover.agentsWorking(plurale(u.agenti, ...T.n.agent), u.lavoro), statoUfficio, u.incroci ? plurale(u.incroci, ...T.n.overlap) : '', T.hover.officeView] })

  // 2. I bot a cui passa il lavoro: quelli veri e quelli in arrivo, tratteggiati.
  // Fino a `perRiga` stanno su una riga, come sempre. Di più, vanno su più righe in una griglia, e il
  // diagramma si allunga: così le carte non si stringono e i nomi restano interi (al massimo su due righe).
  const n = f.bot.length, per = m.perRiga
  const piu = n > per
  const colonne = Math.max(1, Math.min(n, per)), spazio = piu ? 14 : 8
  // Tra una riga di bot e l'altra serve più posto quando qualcuno ha dei figli appesi sotto.
  const tra = [f.orchestratore, ...f.bot].some((b) => b && figliDi(b)) ? 34 : 24
  const wb = Math.min(m.bot, (W - 12 - (colonne - 1) * spazio) / colonne)
  const passo = piu ? wb + spazio : Math.min(m.passoBot, (W - 12) / Math.max(n, 1))
  const posto = (i) => ({ r: piu ? Math.floor(i / per) : 0, c: piu ? i % per : i })
  const xb = f.bot.map((_, i) => W / 2 + (posto(i).c - (colonne - 1) / 2) * passo)
  // Ogni riga è alta quanto serve al suo nome più lungo: 13 in più se uno va a capo, e 12 se uno lavora e
  // aspetta insieme, perché i due stati stanno su due righe.
  const maxNome = lettereNome(wb)
  const righeBot = Math.max(1, Math.ceil(n / per))
  const altaRiga = Array.from({ length: piu ? righeBot : 1 }, (_, r) => A.bot + (f.bot.some((b, i) => posto(i).r === r && spezza(nomeBreve(b), maxNome).length > 1) ? 13 : 0) + (f.bot.some((b, i) => posto(i).r === r && b.stato[2]) ? 12 : 0))
  const cima = [Y.bot - A.bot / 2]
  for (let r = 1; r < altaRiga.length; r++) cima.push(cima[r - 1] + altaRiga[r - 1] + tra)
  const ultima = altaRiga.length - 1
  const scende = cima[ultima] + altaRiga[ultima] - (Y.bot + A.bot / 2)
  Y.wk += scende
  Y.pr += scende
  // I canali: gli spazi tra una colonna e l'altra. Ci scendono i fili verso le righe sotto la prima (a
  // sinistra nel canale quelli che arrivano dal centro, a destra quelli che vanno ai worker), invece di passare
  // dietro le carte. I fili che fanno la stessa strada si sovrappongono e fanno da dorsale.
  const canale = (c) => W / 2 + (Math.min(c, colonne - 2) - (colonne - 1) / 2) * passo + passo / 2
  const arrivo = f.bot.map((_, i) => (posto(i).r ? canale(posto(i).c) - 3 : xb[i]))
  const mete = [...new Set(arrivo)].sort((x, y) => x - y)
  const lavoroDi = (b) => [b.consegne ? T.hover.handoffs(plurale(b.consegne, ...T.n.handoff), b.inCorso) : '', b.msgWorker ? T.hover.todayWithWorkers(messaggi(b.msgWorker)) : '']
  const filiBot = [], carteBot = []
  f.bot.forEach((b, i) => {
    const { r } = posto(i), x = xb[i], su = cima[r]
    // Dal centro parte un filo per ogni bot della prima riga e uno per ogni canale.
    const xa = xh + (mete.indexOf(arrivo[i]) - (mete.length - 1) / 2) * Math.min(26, (wh - 30) / Math.max(mete.length, 1))
    const chat = azApri(b.chat, 'bot:' + b.nome) + azScegliChat(b)
    const filo = chat + info(`${f.lead} ↔ ${b.nome}`, b.previsto ? T.hover.comingSoonNotBot : f.diTutti ? T.hover.openInQueue(plurale(b.aperti, ...T.n.openItem)) : T.hover.today(messaggi(b.msg)), b.vivo ? T.hover.active15 : '', clicChat(b))
    const via = r ? `M${xa} ${yLeadGiu} L${arrivo[i]} ${cima[0] - 12} V${su - 9} H${x} V${su - 2}` : `M${xa} ${yLeadGiu} L${x} ${su - 2}`
    // I fili accesi si disegnano dopo, sopra quelli fermi che fanno la stessa strada.
    filiBot.push([b.vivo && !b.previsto ? 1 : 0, arco(via, b.previsto ? 'previsto tratto' : b.vivo ? 'vivo' : 'fermo', b.msg, filo)])
    if (b.msg) scritte.push({ gruppo: 'bot', x: xa + (x - xa) * 0.6, y: yLeadGiu + (su - yLeadGiu) * 0.6 + 3, t: T.diagramma.msgToday(b.msg), classe: b.vivo ? 'vivo' : '', ancora: 'middle', extra: filo })
    // Con le carte strette lo stato si dice in meno lettere.
    const breve = wb < 96 ? b.stato[1].replace(T.stato.workersBusy, wb < 80 ? T.stato.working : T.stato.workersBusy).replace(T.stato.waitingOnYou, T.stato.forYou) : b.stato[1]
    carteBot.push({ x, y: su + altaRiga[r] / 2, w: wb, h: altaRiga[r], k: b.stato[0], ico: b.ico, foto: b.foto, sua: b.sua, emoji: b.emoji, ctx: b.ctx || null, server: b.server || '', id, nome: b.nome, aCapo: true, righe: [...(b.stato[2] ? [{ t: wb < 80 ? T.stato.working : b.stato[2], k: 'lavoro' }] : []), breve], classe: b.previsto ? 'previsto' : '', azione: chat, figli: figliDi(b), ora: f.ora, msg: b.msg ? { n: b.msg, vivo: b.vivo, dice: T.hover.todayWithLead(messaggi(b.msg), f.lead) } : null, dice: [T.hover.botKind(b.nome, b.previsto), b.server ? T.server.livesOn(b.server) : '', b.previsto ? T.hover.notOrcaBotYet : dueStati(b.stato), b.ctx ? CTX.riga1(b.ctx) : '', b.previsto ? '' : f.diTutti ? T.hover.openInQueue(plurale(b.aperti, ...T.n.openItem)) : T.hover.todayWithLead(messaggi(b.msg), f.lead), dicePerFigli(b), ...lavoroDi(b), clicChat(b)] })
  })
  archi.push(...filiBot.sort((x, y) => x[0] - y[0]).map((x) => x[1]))
  nodi.push(...carteBot)

  // 3. I worker con un agente dentro, sotto il bot che li ha mandati.
  const padroni = [...(o ? [{ b: o, x: xh, y: yLeadGiu, r: -1, c: 0 }] : []), ...f.bot.map((b, i) => ({ b, x: xb[i], y: cima[posto(i).r] + altaRiga[posto(i).r], ...posto(i) }))]
  const tutti = padroni.flatMap((p) => p.b.worker.map((w, j) => ({ ...w, padrone: p, voluta: p.b === o ? 0 : p.x + (j - (p.b.worker.length - 1) / 2) * (m.wk + 8) })))
  const mostrati = tutti.slice(0, tutti.length > m.quanti ? m.quanti - 1 : m.quanti)
  const resto = tutti.length - mostrati.length
  const ww = Math.min(m.wk, (W - 12 - (mostrati.length + (resto ? 1 : 0) - 1) * 8) / Math.max(mostrati.length + (resto ? 1 : 0), 1))
  const xw = inFila([...mostrati.map((w) => w.voluta), ...(resto ? [W] : [])], ww)
  const yWk = Y.wk - A.wk / 2, yWkGiu = Y.wk + A.wk / 2, yPr = Y.pr - A.pr / 2
  for (const p of padroni) {
    const b = p.b
    // Due righe accanto al filo che scende dal bot: le consegne, e i messaggi di oggi coi worker. Con i bot
    // su più righe non c'è posto: quei numeri restano nel riquadro che appare passando sopra il bot.
    const et = piu || b === o ? [] : [b.consegne ? T.hover.handoffs(plurale(b.consegne, ...T.n.handoff), b.inCorso) : '', b.msgWorker ? T.diagramma.msgToday(b.msgWorker) : ''].filter(Boolean)
    const aDestra = p.x + 12 + Math.max(0, ...et.map((t) => t.length)) * 5.8 < W - 4
    et.forEach((t, i) => scritte.push({ gruppo: 'lavoro', x: p.x + (aDestra ? 12 : -12), y: p.y + 15 + i * 12.5, t, classe: b.inCorso ? 'vivo' : '', ancora: aDestra ? 'start' : 'end', extra: info(`${b.nome} → ${T.diagramma.itsWorkers}`, ...lavoroDi(b)) }))
  }
  mostrati.forEach((w, i) => {
    const k = STATO_WORKER[w.stato] || 'fermo'
    const da = w.da ? ' ' + durata((f.ora - w.da) / 1000) : '', per = w.da ? T.tempo.forDur(durata((f.ora - w.da) / 1000)) : ''
    const p = w.padrone, capo = p.b
    const terminale = azApri(w.apri)
    const dice = [T.hover.workerOf(w.nome, capo.nome), w.su, `${dici(w.stato)}${per}`, w.pr ? T.hover.prChecks(w.pr.numero, CONTROLLI[w.pr.controlli] || T.pr.none) : T.hover.noPr, terminale ? T.hover.itsTerminal : '']
    // I worker del bot al centro stanno a sinistra: il loro filo gira attorno ai bot lungo il margine, invece di passarci dietro.
    // Quelli di un bot che ha altre righe di bot sotto scendono per il canale accanto alla sua colonna.
    const via = o && capo === o ? `M${xh - wh / 2} ${Y.lead} H3 V${yWk - 10} H${xw[i]} V${yWk - 2}` : p.r < ultima ? `M${p.x} ${p.y} V${p.y + 8} H${canale(p.c) + 3} V${yWk - 16} H${xw[i]} V${yWk - 2}` : `M${p.x} ${p.y} L${xw[i]} ${yWk - 2}`
    archi.push(arco(via, k === 'lavoro' ? 'vivo' : k === 'aspetta' ? 'aspetta' : k === 'finito' ? 'finito' : 'fermo', capo.msgWorker, terminale + info(`${capo.nome} → ${w.nome}`, `${dici(w.stato)}${per}`, ...lavoroDi(capo), terminale ? T.hover.workerTerminal : '')))
    if (w.pr) {
      const versoPr = info(T.hover.workerPrLine(w.nome, w.pr.numero), T.pr.checks(CONTROLLI[w.pr.controlli] || T.pr.none))
      archi.push(arco(`M${xw[i]} ${yWkGiu} L${m.tu[0] + (xw[i] - m.tu[0]) * 0.2} ${yPr - 2}`, w.pr.controlli === 'lavoro' ? 'vivo' : w.pr.controlli || 'fermo', 0, versoPr))
      scritte.push({ gruppo: 'pr', x: xw[i] + (m.tu[0] - xw[i]) * 0.4 + (xw[i] < m.tu[0] ? -8 : 8), y: yWkGiu + (yPr - yWkGiu) * 0.5 + 4, t: T.pr.num(w.pr.numero), classe: '', ancora: xw[i] < m.tu[0] ? 'end' : 'start', extra: versoPr })
    }
    nodi.push({ x: xw[i], y: Y.wk, w: ww, h: A.wk, k, ico: '·worker', nome: w.nome, righe: [dici(w.stato) + da], azione: terminale, dice })
  })
  if (resto) nodi.push({ x: xw[mostrati.length], y: Y.wk, w: ww, h: A.wk, k: 'previsto', ico: '·worker', nome: `+${resto}`, righe: [T.n.moreWorker[resto === 1 ? 0 : 1]], classe: 'previsto', azione: azVista('ufficio', ''), dice: [`${plurale(resto, ...T.n.moreWorker)}`, T.hover.noRoom, T.hover.officeView] })
  if (!tutti.length) {
    const fermi = padroni.reduce((s, p) => s + p.b.fermi, 0)
    nodi.push({ x: W / 2, y: Y.wk, w: Math.max(m.wk, 168), h: A.wk, k: 'previsto', ico: '·worker', nome: T.diagramma.workers, righe: [fermi ? T.diagramma.noneWorkingIdle(plurale(fermi, ...T.n.idleTab)) : T.diagramma.noneWorking], classe: 'previsto', dice: [T.diagramma.workers, T.hover.noWorkerAgent, fermi ? plurale(fermi, ...T.n.idleTab) : ''] })
  }
  // 4. Le pull request: ci arriva il lavoro dei worker.
  if (!mostrati.some((w) => w.pr)) archi.push(arco(`M${m.tu[0]} ${yWkGiu} L${m.tu[0]} ${yPr - 2}`, 'fermo tratto', 0, info(T.hover.workersToPr, T.hover.noWorkerPr)))
  const statoPr = f.pr.aperte ? `${f.pr.aperte} ${T.stato.open}${f.pr.rosse ? ` · ${f.pr.rosse} ${T.stato.failing}` : ''}` : T.diagramma.noneOpen
  nodi.push({ x: m.tu[0], y: Y.pr, w: m.pr, h: A.pr, k: f.pr.rosse ? 'errore' : 'fermo', forma: 'riga', ico: '·pr', nome: T.diagramma.pullRequests, righe: [statoPr], dice: [T.diagramma.pullRequests, statoPr, T.hover.prLands] })

  // 5. Le scritte accanto ai fili restano solo dove non toccano niente: né una carta né un'altra scritta.
  // Quelle in alto («2 per te») hanno sempre il loro posto. I messaggi di oggi tra il centro e i bot stanno sui
  // fili tutti insieme oppure, se anche una sola non ci sta (o i bot sono su più righe), diventano tutti
  // bollini sulle carte: mai metà e metà. Lo stesso per le consegne sotto i bot, che se non ci stanno si
  // leggono nel riquadro al passaggio del mouse; le PR una per una.
  const lc = largo ? 6.8 : 5.9
  const cassa = (l) => {
    const lungo = l.t.length * lc + 4, x0 = l.ancora === 'middle' ? l.x - lungo / 2 : l.ancora === 'end' ? l.x - lungo : l.x
    return [x0, l.y - 9, x0 + lungo, l.y + 2.5]
  }
  const tocca = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
  const pieno = nodi.map((d) => [d.x - d.w / 2 - 2, d.y - d.h / 2 - 2, d.x + d.w / 2 + 2, d.y + d.h / 2 + 2])
  // Anche i nodini appesi sotto un bot occupano posto: una scritta non ci passa sopra.
  for (const d of nodi) {
    const suoi = d.figli ? figliSvg(d.figli, d.x - d.w / 2, d.y + d.h / 2, d.y - d.h / 2, { nome: d.nome, ora: f.ora }) : null
    if (suoi && suoi.cassa) pieno.push(suoi.cassa)
    if (suoi && suoi.vivi) accesi.push(suoi.vivi)
  }
  const libera = (l) => !(cassa(l)[0] < 2 || cassa(l)[2] > W - 2) && !pieno.some((r) => tocca(cassa(l), r))
  const tenute = scritte.filter((l) => l.gruppo === 'alto')
  for (const l of tenute) pieno.push(cassa(l))
  const provaTutte = (gruppo, vietate = false) => {
    const sue = scritte.filter((l) => l.gruppo === gruppo)
    const messe = []
    const stanno = !vietate && sue.every((l) => libera(l) && !messe.some((c) => tocca(cassa(l), c)) && messe.push(cassa(l)))
    if (stanno) {
      tenute.push(...sue)
      pieno.push(...messe)
    }
    return stanno
  }
  if (!provaTutte('bot', piu)) for (const d of carteBot) d.bollino = d.msg
  provaTutte('lavoro')
  for (const l of scritte.filter((x) => x.gruppo === 'pr')) {
    if (!libera(l)) continue
    tenute.push(l)
    pieno.push(cassa(l))
  }


  const etichetta = T.diagramma.ariaLabel(f.diTutti ? T.diagramma.ariaLabelQueueAll : T.diagramma.ariaLabelLead(f.lead), plurale(f.bot.length, ...T.n.otherBot), plurale(tutti.length, ...T.n.worker))
  const taglio = largo ? 'largo' : 'stretto', H = Y.pr + A.pr / 2 + 8
  // Lo strato dei fili viene dopo nel testo ma sta sotto (z-index): è grande quanto il disegno, e `w` dice al
  // CSS quante unità del disegno ci stanno nella sua larghezza.
  return `<svg class="${taglio}" viewBox="0 0 ${W} ${H}" role="group" aria-label="${e(etichetta)}">${archi.join('')}${tenute.map((l) => scritta(l.x, l.y, l.t, l.classe, l.ancora, l.extra)).join('')}${nodi.map(nodo).join('')}</svg><div class="strato ${taglio}" data-g="w:${W}" aria-hidden="true"><svg viewBox="0 0 ${W} ${H}">${sotto.join('')}</svg>${accesi.join('')}</div>`
}

/** Il diagramma nei due tagli (il CSS mostra quello adatto alla larghezza) con la sua legenda. */
export function diagramma(q, ora, vista = {}) {
  const f = { ...flusso(q, ora), ora }
  return `<figure class="diagramma">${disegno(f, false, vista)}${disegno(f, true, vista)}</figure>
    <div class="legenda fili">
      <span class="c-aspetta"><i class="filo spesso"></i>${T.diagramma.legend.waiting}</span>
      <span class="c-lavoro"><i class="filo spesso"></i>${T.diagramma.legend.active}</span>
      <span class="c-finito"><i class="filo medio"></i>${T.diagramma.legend.done}</span>
      <span class="c-filo"><i class="filo"></i>${T.diagramma.legend.quiet}</span>
      <span class="c-filo"><i class="filo tratto"></i>${T.diagramma.legend.soon}</span>
      <span class="c-lavoro"><i class="pip-l"></i>${T.diagramma.legend.agentStarted}</span>
      <span class="c-lavoro"><i class="pip-l tondo"></i>${T.diagramma.legend.subAgent}</span>
      <span class="muto">${plurale(f.messaggiOggi, ...T.n.messageToday)}</span>
    </div>
    ${comeSiLegge(T.diagramma.help(f.diTutti ? '' : T.diagramma.helpMsg(e(f.lead))))}`
}

// ---------- la coda: «Decidi adesso», i contatori, le corsie (per progetto, o per bot) ----------
// Pallino, progetto, testo e scadenza di ogni voce li ha già letti il worker dal titolo (src/norma.ts).
// Qui si disegna. Le opzioni di una domanda sono tasti: un clic manda la scelta al bot scelto nel menu
// «Send choices to», mai da solo; senza un bot copia la risposta e apre la chat del bot che ha chiesto.
const LETTERE = 'ABCDEFGH'
const PRIORITA = T.coda.priority
const STATO_BREVE = { needs_you: ['aspetta', T.stato.waitingOnYou], in_progress: ['lavoro', T.stato.inProgress], planned: ['previsto', T.stato.planned] }
const SENZA_PROGETTO = T.coda.noProject
const nomeCorsia = (p) => p || SENZA_PROGETTO

/** Il pallino della priorità: il colore, e una forma diversa per i due estremi (P0 con l'anello, P3 vuoto). */
const pallino = (v) => {
  const dice = v.conPallino ? T.coda.priorityLine(v.priorita, PRIORITA[v.priorita]) : T.coda.noPriority
  return `<span class="pal p${v.priorita}${v.conPallino || v.priorita < 3 ? '' : ' senza'}" role="img" aria-label="${dice}" title="${dice}"></span>`
}

const giorniTra = (a, b) => Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate()) - new Date(b.getFullYear(), b.getMonth(), b.getDate())) / 86_400_000)
/**
 * La scadenza a parole, in inglese come tutto il pannello: «today 17:00», «tomorrow», «in 2 days»,
 * «1 Dec», e «overdue…» quando è passata.
 * `tono`: scaduto, oggi, presto (entro la settimana) o poi. Null: la voce non ha scadenza.
 */
export function scadenzaUmana(v, ora) {
  if (!v.scadenza) return null
  const d = new Date(v.scadenza), adesso = new Date(ora), g = giorniTra(d, adesso)
  const hm = v.conOra ? `${d.getHours()}:${due(d.getMinutes())}` : ''
  if (v.scadenza < ora) return { tono: 'scaduto', testo: g === 0 ? (hm ? T.scad.overdueSince(hm) : T.scad.overdueToday) : g === -1 ? T.scad.overdueYesterday : T.scad.overdueBy(-g) }
  if (g === 0) return { tono: 'oggi', testo: hm ? T.scad.todayAt(hm) : T.scad.today }
  if (g === 1) return { tono: 'presto', testo: hm ? T.scad.tomorrowAt(hm) : T.scad.tomorrow }
  if (g <= 6) return { tono: 'presto', testo: T.scad.inDays(g) }
  return { tono: 'poi', testo: `${d.getDate()} ${MESI[d.getMonth()]}${d.getFullYear() === adesso.getFullYear() || g < 300 ? '' : ' ' + d.getFullYear()}` }
}
const scadenza = (v, ora) => {
  const s = scadenzaUmana(v, ora)
  return s ? `<span class="scad ${s.tono}" title="${T.scad.due(e(giornoOra(v.scadenza, ora).replace(/ ?23:59$/, '') || T.scad.today))}">${e(s.testo)}</span>` : ''
}
/** L'età di una voce: da quando è nata (o, se non si sa, dall'ultima attività). */
const eta = (v, ora) => (v.nato || v.da ? durata((ora - (v.nato || v.da)) / 1000) : '')

/** Le domande di una voce: `domande` dal worker. */
const quesitiDi = (v) => (v.domanda && Array.isArray(v.domanda.domande) ? v.domanda.domande : [])

/**
 * Dove si ricorda una scelta: la voce, l'evento della domanda (una domanda nuova è un evento nuovo) e quale
 * domanda; per una domanda a più scelte anche l'opzione. La stessa chiave del worker (`chiaveScelta` in norma.ts).
 */
export const chiaveScelta = (uid, evento, q, o) => `${uid}:${evento}:${q}${o === undefined ? '' : ':' + o}`

/**
 * Gli esiti delle scelte per il disegno: quelle che il worker sa già inviate (`q.scelte`) e quelle di questo
 * pannello (in invio, non riuscite, cambiate, copiate). Un'inviata del worker vince su tutto: è partita davvero.
 */
export function esitiDi(q, locali = {}) {
  const fuori = { ...locali }
  for (const [chiave, s] of Object.entries(q.scelte || {})) fuori[chiave] = { o: s.o, ...(Array.isArray(s.os) && s.os.length ? { os: s.os } : {}), quando: s.quando, stato: 'inviata' }
  return fuori
}

/**
 * Il bot che riceve le scelte, quando nel menu «Send choices to» ce n'è uno che c'è; altrimenti null (il clic
 * copia e apre la chat). Con «the bot that asked» e una voce `v`: il bot che ha quella voce; senza voce, la
 * scritta «the bot that asked».
 */
export const botScelte = (q, v) =>
  EDIZIONE.scelteAllaCoda ? q.coda.bot : q.invioScelte && q.invioScelte.suo ? (v ? v.bot || q.coda.bot || T.coda.theBotThatAsked : T.coda.theBotThatAsked) : q.invioScelte && q.invioScelte.bot ? q.invioScelte.bot : null

/**
 * Il testo della risposta copiato quando niente parte: come lo scriverebbe la risposta rapida di Orca
 * («domanda → scelta» quando le domande sono più d'una), col numero dell'item davanti, perché nella chat
 * le domande aperte possono essere tante. Null: quella scelta non c'è.
 */
export function testoRisposta(v, q, o, os) {
  const quesiti = quesitiDi(v)
  const indici = Array.isArray(os) && os.length ? os : [o]
  const opzioni = indici.map((i) => quesiti[q] && quesiti[q].opzioni[i])
  if (!opzioni.length || opzioni.some((x) => !x)) return null
  return T.coda.answerText(v.numero, quesiti.length > 1 ? quesiti[q].chiede : '', opzioni.map((x) => x.etichetta).join(', '))
}

/** Le scelte di una domanda che hanno un esito: una sola risposta combinata anche quando se ne possono scegliere più d'una. */
const esitiDomanda = (v, q, x, esiti) => {
  const base = chiaveScelta(v.uid, v.domanda.evento, q)
  if (!x.multi) {
    const es = esiti[base]
    return es && x.opzioni[es.o] ? [es] : []
  }
  if (esiti[base]) {
    const es = esiti[base]
    const indici = Array.isArray(es.os) && es.os.length ? es.os : [es.o]
    return indici.some((i) => x.opzioni[i]) ? [es] : []
  }
  const vecchi = x.opzioni.map((_, i) => esiti[chiaveScelta(v.uid, v.domanda.evento, q, i)]).filter((es) => es && x.opzioni[es.o])
  if (!vecchi.length) return []
  const os = [...new Set(vecchi.map((es) => es.o))].sort((a, b) => a - b)
  return [{ ...vecchi[0], o: os[0], os }]
}

const etichetteScelta = (esito, opzioni) => {
  const indici = Array.isArray(esito?.os) && esito.os.length ? esito.os : [esito?.o]
  return indici.map((i) => opzioni[i]?.etichetta).filter(Boolean).map((x) => `«${e(x)}»`).join(', ')
}

/** Cosa dice una domanda dopo il clic su una sua opzione. `bot` riceve le scelte; `chi` è il bot della voce, la cui chat si apre. */
function esitoScelta(esito, scelta, bot, chi) {
  if (esito.stato === 'aperta') return `<p class="dopo-scelta c-aspetta" role="status">${T.coda.answerThere(scelta, e(chi))}${esito.copiata ? T.coda.copied : ''}</p>`
  if (esito.stato === 'invio') return `<p class="dopo-scelta c-lavoro" role="status">${T.coda.sending(scelta, e(bot))}</p>`
  if (esito.stato === 'inviata') return `<p class="dopo-scelta c-finito" role="status">${T.coda.sent(e(bot), esito.quando ? oraDi(esito.quando) : '', scelta)}</p>`
  if (esito.stato === 'cambiata') return `<p class="dopo-scelta c-aspetta" role="status">${e(esito.motivo || T.coda.changed)}</p>`
  // «Forse è partita» (il comando è stato fermato a metà, o l'attesa è scaduta): niente «riprova», prima si guarda la chat.
  const motivo = esito.motivo || T.coda.unknownError
  return `<p class="dopo-scelta c-errore" role="alert">${/may have reached/i.test(motivo) ? T.coda.notConfirmed(e(motivo)) : T.coda.notSent(e(motivo), e(chi))}</p>`
}

/**
 * L'avviso di una voce che parla di una carta «Create bot»: Orca mostra quella carta solo nella chat del bot, non
 * nella coda. Il titolo della chat è solo un indizio; il tasto fa quello che fa ogni altra voce (apre il bot in Orca,
 * o la sua scheda) e dice proprio quello.
 */
function avvisoCreaBot(v, dove, verso) {
  const o = v && v.creaBot
  if (!o) return ''
  const bot = v.bot || T.coda.theBot
  const tasto = verso.inOrca ? T.coda.openBotInOrca(bot) : T.coda.goCard(bot)
  return `<div class="crea-bot" role="note" aria-label="${e(T.coda.createBotBadge)}"><div class="cb-testa"><span class="cb-badge">${e(T.coda.createBotBadge)}</span>${o.nome ? `<b class="cb-nome">${e(o.nome)}</b>` : ''}${v.server?.nome ? `<span class="cb-dove">${e(v.server.nome)}</span>` : ''}</div><p class="cb-testo">${e(T.coda.createBotBody(o.nome, bot, v.server?.nome || '', v.chatTitolo || ''))}</p><button type="button" class="cb-apri"${verso.azione} data-k="crea-bot:${dove}:${e(v.uid)}">${e(tasto)} ›</button></div>`
}

/**
 * Le domande aperte di una voce: per ogni domanda (`--ask`) il suo testo e un tasto per opzione, con la
 * consigliata in evidenza; più domande, un gruppo per domanda. Con un bot nel menu «Send choices to» (`bot`)
 * un clic gli manda la scelta (regia.js, `regia.scelta` nel worker); senza, il clic non manda niente:
 * copia la risposta e apre la chat del bot della voce (`verso`). Il tasto porta solo i numeri della scelta
 * (voce, evento, domanda, opzione): nessun testo del bot finisce negli attributi. Una domanda a più scelte
 * accende e spegne le opzioni e manda una sola risposta combinata; mentre una scelta parte e dopo che è
 * partita, i tasti di quella domanda sono spenti: niente doppio invio. Una domanda senza opzioni resta testo. Il contesto (l'ultimo commento) si
 * mostra solo quando una domanda non c'è. `dove` distingue i tasti della stessa voce in «Decide now» e
 * nella sua corsia; `esiti` sono le scelte con un esito, per `chiaveScelta`.
 */
function domanda(v, dove, esiti, bot, verso, selezioni = {}) {
  const d = v.domanda
  const quesiti = quesitiDi(v)
  const cb = avvisoCreaBot(v, dove, verso)
  if (!d || !(quesiti.length || d.contesto)) return cb || `<p class="chiede muto">${T.coda.noQuestion}</p>`
  if (!quesiti.length) return `${cb}<p class="contesto">${e(d.contesto)}</p>`
  const molti = quesiti.length > 1
  const chi = v.bot || bot || ''
  return `${cb}<div class="quesiti">${quesiti
    .map((x, q) => {
      const risposta = d.risposte && d.risposte[q]
      if (risposta) {
        return `<div class="quesito risposto" role="group" aria-label="${e(x.chiede)}"><p class="chiede">${molti ? `<b class="num">${q + 1}.</b> ` : ''}${e(x.chiede)}</p><p class="dopo-scelta c-finito" role="status">${e(T.coda.choiceRecorded(risposta.etichetta, risposta.quando ? oraDi(risposta.quando) : ''))}</p></div>`
      }
      const fatti = esitiDomanda(v, q, x, esiti || {})
      const ferma = (es) => es && (es.stato === 'invio' || es.stato === 'inviata')
      if (x.multi) {
        const bloccata = fatti.some(ferma)
        const esito = fatti[0]
        const scelti = esito ? (Array.isArray(esito.os) && esito.os.length ? esito.os : [esito.o]).filter((i) => x.opzioni[i]) : []
        const inCorso = bloccata ? scelti : null
        const selezionati = (selezioni[chiaveScelta(v.uid, d.evento, q)] || []).filter((i) => x.opzioni[i])
        const accesi = inCorso || selezionati
        const tasti = x.opzioni.map((o, i) => {
          const si = x.consigliata === i
          const acceso = accesi.includes(i)
          const spento = bloccata
          const fa = bloccata && esito?.stato === 'inviata' ? T.coda.sentTo(bot) : bot ? T.coda.pickOneTo(bot) : T.coda.pickOne
          const dice = `${LETTERE[i] || '·'}: ${o.etichetta}${si ? ` (${T.coda.recommended})` : ''}. ${fa}`
          return `<button type="button" class="scelta multi${si ? ' si' : ''}${acceso ? ' premuta' : ''}" data-scelta="${e(v.uid)}" data-evento="${e(d.evento)}" data-q="${q}" data-o="${i}" data-multi-opzione="1" data-k="multi:${dove}:${e(v.uid)}:${q}:${i}" title="${e(dice)}" aria-pressed="${acceso}"${spento ? ' disabled' : ''}><b class="lettera" aria-hidden="true">${LETTERE[i] || '·'}</b><span class="op-testo">${e(o.etichetta)}${o.dettaglio ? `<span class="spiega">${e(o.dettaglio)}</span>` : ''}</span>${acceso ? '<span class="spunta" aria-hidden="true">✓</span>' : si ? `<span class="consigliata">${T.coda.recommended}</span>` : ''}</button>`
        })
        const nota = `<p class="muto nota-multi">${bot ? T.coda.pickManyTo(e(bot)) : T.coda.pickMany}</p>`
        const invia = `<button type="button" class="invia-multi" data-invia-multi="1" data-scelta="${e(v.uid)}" data-evento="${e(d.evento)}" data-q="${q}"${bot ? '' : verso.azione} data-k="invia:${dove}:${e(v.uid)}:${q}"${selezionati.length && !bloccata ? '' : ' disabled'}>${e(T.coda.sendChoice)}${selezionati.length ? ` <b class="num">${selezionati.length}</b>` : ''}</button>`
        const dopo = fatti.map((es) => esitoScelta(es, etichetteScelta(es, x.opzioni), bot || '', chi)).join('')
        return `<div class="quesito" role="group" aria-label="${e(x.chiede)}"><p class="chiede">${molti ? `<b class="num">${q + 1}.</b> ` : ''}${e(x.chiede)}</p>${tasti.length ? `<div class="scelte">${tasti.join('')}</div>${nota}${invia}` : ''}${dopo}</div>`
      }
      const tasti = x.opzioni.map((o, i) => {
        const si = x.consigliata === i
        const suo = fatti.find((es) => es.o === i)
        const spento = x.multi ? ferma(suo) : fatti.some(ferma)
        const premuta = suo && suo.stato !== 'cambiata'
        const fa = suo && suo.stato === 'inviata' ? T.coda.sentTo(bot) : bot ? T.coda.sendsTo(bot) : T.coda.copiesAndOpens(chi)
        const dice = `${LETTERE[i] || '·'}: ${o.etichetta}${si ? ` (${T.coda.recommended})` : ''}. ${fa}`
        return `<button type="button" class="scelta${si ? ' si' : ''}${premuta ? ` premuta ${suo.stato}` : ''}" data-scelta="${e(v.uid)}" data-evento="${e(d.evento)}" data-q="${q}" data-o="${i}"${bot ? '' : verso.azione} data-k="scelta:${dove}:${e(v.uid)}:${q}:${i}" title="${e(dice)}"${spento ? ' disabled' : ''}${premuta ? ' aria-current="true"' : ''}><b class="lettera" aria-hidden="true">${LETTERE[i] || '·'}</b><span class="op-testo">${e(o.etichetta)}${o.dettaglio ? `<span class="spiega">${e(o.dettaglio)}</span>` : ''}</span>${suo && suo.stato === 'inviata' ? '<span class="spunta" aria-hidden="true">✓</span>' : si ? `<span class="consigliata">${T.coda.recommended}</span>` : ''}</button>`
      })
      return `<div class="quesito" role="group" aria-label="${e(x.chiede)}"><p class="chiede">${molti ? `<b class="num">${q + 1}.</b> ` : ''}${e(x.chiede)}</p>${tasti.length ? `<div class="scelte">${tasti.join('')}</div>` : ''}${fatti.map((es) => esitoScelta(es, etichetteScelta(es, x.opzioni), bot || '', chi)).join('')}</div>`
    })
    .join('')}</div>`
}

/**
 * Il menu «Send choices to», sotto «Decide now»: nessuno (il default: il clic copia e apre la chat), il bot
 * che ha la voce («the bot that asked»), o uno dei bot di Orca, per id. Sceglierne uno non manda niente: dice solo a chi va il prossimo clic su
 * un'opzione. Si salva nello storage del plugin (regia.js → `regia.botScelte` nel worker).
 */
/** La voce «the bot that asked» del menu, come la salva il worker (`DI_CHI_CHIEDE` in src/norma.ts). */
const DI_CHI_CHIEDE = 'owner'

function menuScelte(q) {
  if (EDIZIONE.scelteAllaCoda) return ''
  const bots = (q.bot || []).filter((b) => !b.soloMotore && /^[0-9a-f-]{36}$/i.test(b.id))
  if (!bots.length) return ''
  const scelto = q.invioScelte && q.invioScelte.suo ? DI_CHI_CHIEDE : q.invioScelte && q.invioScelte.id ? q.invioScelte.id.toLowerCase() : ''
  return `<div class="invio-scelte"><label class="scegli" title="${e(T.coda.menuHint)}"><span class="suono">${T.coda.sendChoicesTo}</span><select data-bot-scelte data-k="bot-scelte"${scelto ? ' class="scelto"' : ''}><option value=""${scelto ? '' : ' selected'}>${T.coda.sendChoicesTo}: ${T.coda.nobody}</option><option value="${DI_CHI_CHIEDE}"${scelto === DI_CHI_CHIEDE ? ' selected' : ''}>${T.coda.sendChoicesTo}: ${T.coda.theBotThatAsked}</option>${bots.map((b) => `<option value="${e(b.id)}"${b.id.toLowerCase() === scelto ? ' selected' : ''}>${T.coda.sendChoicesTo}: ${e(b.nome)}${b.server && !b.nome.endsWith(`(${b.server.nome})`) ? ` (${e(b.server.nome)})` : ''}</option>`).join('')}</select></label></div>`
}

/** Dove si risponde a una voce: la chat del bot che ce l'ha. Se Orca non la trova (o non si sa dov'è), la sua scheda nella Panoramica. */
const versoChat = (q, v) => {
  const nome = (v && v.bot) || q.coda.bot
  const bot = q.bot.find((b) => b.nome === nome && (!v || (b.server?.via ?? '') === (v.server?.via ?? '')))
  const chat = chatDi(bot)
  return { azione: azApri(chat, 'bot:' + nome) + (chat ? azScegliChat(bot) : ''), dice: chat ? T.coda.answerIn(nome) : T.coda.goCard(nome), inOrca: Boolean(chat) }
}

/**
 * Una decisione in cima: la testa (progetto, scadenza, titolo) è un tasto che apre la chat del bot, sotto
 * ci sono le domande coi loro tasti, in fondo il link alla chat. Una carta senza opzioni lo mostra sempre.
 */
function decisione(v, ora, verso, esiti, bot, lavora = '', selezioni = {}) {
  const da = eta(v, ora)
  const conTasti = quesitiDi(v).some((x) => x.opzioni.length)
  return `<li class="dec p${v.priorita}${conTasti ? ' con-tasti' : ''}"><button type="button" class="dec-tasto"${verso.azione} data-k="dec:${e(v.uid)}" title="${e(verso.dice)}">
    <span class="dec-testa">${pallino(v)}<span class="prog taglia">${e(nomeCorsia(v.progetto))}</span>${scadenza(v, ora)}${vecchioSu(v)}</span>
    <span class="dec-cosa">${e(v.testo)}</span>
  </button>
  <div class="dec-domande">${domanda(v, 'dec', esiti, bot, verso, selezioni)}</div>
  <div class="dec-piede">${da ? `<span class="muto num">${T.coda.open(da)}</span>` : ''}${lavora}<button type="button" class="va collega"${verso.azione} data-k="va:${e(v.uid)}">${e(verso.dice)} ›</button></div></li>`
}

/** Una voce in corsia: pallino, testo senza il progetto, stato breve, età, scadenza. Un clic apre la domanda. */
function voceCorsia(v, ora, aperta, verso, esiti, bot, lavora = '', selezioni = {}) {
  const [k, testo] = STATO_BREVE[v.stato] || [chiave((STATO_ITEM[v.stato] || ['fermo'])[0]), (STATO_ITEM[v.stato] || [0, v.stato])[1]]
  const da = eta(v, ora), id = `task-${v.numero}`
  return `<li class="voce p${v.priorita}${v.conPallino || v.priorita < 3 ? '' : ' grigia'}${aperta ? ' aperta' : ''}"><button type="button" class="voce-testa" data-voce="${e(v.uid)}" data-k="voce:${e(v.uid)}" aria-expanded="${aperta ? 'true' : 'false'}" aria-controls="${id}">${pallino(v)}<span class="cosa">${e(v.testo)}</span><span class="sotto"><span class="st c-${k}">${e(testo)}</span>${da ? `<span class="num">${T.coda.open(da)}</span>` : ''}${scadenza(v, ora)}${vecchioSu(v)}${lavora}</span></button>
    <div class="dettaglio" id="${id}"${aperta ? '' : ' hidden'}>${domanda(v, 'voce', esiti, bot, verso, selezioni)}${v.chi ? `<div class="muto">${e(v.chi)}</div>` : ''}<button type="button" class="collega"${verso.azione}>${e(verso.dice)} ›</button></div></li>`
}

const FILTRI = { oggi: (v) => v.oggi, decidere: (v) => v.stato === 'needs_you', corso: (v) => v.stato === 'in_progress' }
const NIENTE = T.coda.nothing

/**
 * Le corsie: le voci raggruppate per progetto, nell'ordine deciso dal worker, già in ordine di priorità.
 * `filtro` è «oggi», «decidere», «corso» o niente; `progetto` tiene una corsia sola (undefined: tutte).
 */
export function corsie(c, filtro = '', progetto = undefined) {
  const passa = FILTRI[filtro] || (() => true)
  return (c.progetti || [])
    .filter((p) => progetto === undefined || p === progetto)
    .map((p) => {
      const tutte = c.voci.filter((v) => v.progetto === p)
      return { progetto: p, nome: nomeCorsia(p), aperti: tutte.length, voci: tutte.filter(passa) }
    })
    .filter((x) => x.voci.length)
}

/** I tre contatori: oggi, da decidere, in corso. Si premono: filtrano le corsie. */
function contatori(c, filtro) {
  const uno = (id, n, nome, k) => `<button type="button" class="conto-coda c-${k}${n ? '' : ' zero'}" data-filtro-coda="${filtro === id ? '' : id}" data-k="conto:${id}" aria-pressed="${filtro === id}" title="${filtro === id ? T.coda.clearFilter : T.coda.showOnly}"><b class="num">${n}</b><span>${nome}</span></button>`
  return `<div class="conti" role="group" aria-label="${T.coda.threeNumbers}">${uno('oggi', c.oggi, T.coda.today, 'p0')}${uno('decidere', c.aspettano, T.coda.toDecide, 'aspetta')}${uno('corso', c.inCorso, T.stato.inProgress, 'lavoro')}</div>`
}

/**
 * La vista «Coda». Dall'alto: «Decidi adesso» (al massimo cinque), i tre contatori, i filtri, le corsie.
 * `vista`: filtro («oggi», «decidere», «corso»), progetto (una corsia sola), chiuse (le corsie richiuse,
 * ricordate nello storage del plugin), aperte (le voci con la domanda aperta).
 */
export function coda(q, ora, vista = {}) {
  const c = q.coda
  if (!c.presente) return `<p class="niente">${senzaCoda(q)}</p>`
  if (!c.voci.length) return `<div class="quieto"><b>${T.coda.empty}</b><span>${c.diTutti ? T.coda.noBotItem : T.coda.botNothingPending(e(c.bot))}</span></div>${scelteRecenti(c, ora)}${fuoriCoda(q)}`
  const verso = (v) => versoChat(q, v)
  // Su cosa gira il worker della consegna in corso, se ce n'è una (models.js).
  const lavora = (v) => (v.lavora ? suCosa(v.lavora, q) : '')
  // Le corsie sono i progetti letti dai titoli, oppure i bot quando la coda è di tutti.
  const cosa = c.diTutti ? T.coda.bot : T.coda.project
  const perUid = new Map(c.voci.map((v) => [v.uid, v]))
  const prime = c.decidi.map((uid) => perUid.get(uid)).filter(Boolean)
  const filtro = vista.filtro in FILTRI ? vista.filtro : ''
  const progetto = typeof vista.progetto === 'string' && c.progetti.includes(vista.progetto) ? vista.progetto : undefined
  const chiuse = new Set(vista.chiuse || []), aperte = new Set(vista.aperte || [])
  const esiti = esitiDi(q, vista.esiti || {})
  const selezioni = vista.selezioni && typeof vista.selezioni === 'object' ? vista.selezioni : {}
  const bot = botScelte(q)
  // Il bot che riceve la scelta su una voce: quello del menu, o con «the bot that asked» quello della voce.
  const botDi = (v) => botScelte(q, v)
  const fila = corsie(c, filtro, progetto)
  const quante = fila.reduce((n, x) => n + x.voci.length, 0)

  const decidi = prime.length
    ? `<ol class="decidi">${prime.map((v) => decisione(v, ora, verso(v), esiti, botDi(v), lavora(v), selezioni)).join('')}</ol>
      <p class="sola-lettura muto">${q.invioScelte && q.invioScelte.suo && !EDIZIONE.scelteAllaCoda ? T.coda.choicesGoOwner : bot ? T.coda.choicesGo(e(bot)) : q.invioScelte && q.invioScelte.manca ? T.coda.choicesBotMissing(e(q.invioScelte.manca)) : T.coda.readOnly(c.diTutti ? T.coda.theBot : e(c.bot))}${c.aspettano > prime.length ? T.coda.otherWait(c.aspettano - prime.length) : ''}</p>`
    : `<div class="quieto"><b>${T.coda.nothingToDecideToday}</b><span>${T.coda.whenChoice(c.diTutti ? T.coda.itShowsUp : T.coda.botPutsIt(e(c.bot)))}</span></div>`

  const tasto = (id, nome, n) => `<button type="button" data-filtro-coda="${id}" data-k="filtro:${id || 'tutto'}" aria-pressed="${filtro === id && (id || progetto === undefined)}">${nome} <b class="num">${n}</b></button>`
  const scelta = `<label class="scegli"><span class="suono">${c.diTutti ? T.coda.labelBot : T.coda.labelProject}</span><select data-filtro-progetto data-k="filtro:progetto"${progetto === undefined ? '' : ' class="scelto"'}><option value="·tutti"${progetto === undefined ? ' selected' : ''}>${T.coda.allOf(cosa)}</option>${c.progetti.map((p) => `<option value="${e(p)}"${p === progetto ? ' selected' : ''}>${e(nomeCorsia(p))} (${c.voci.filter((v) => v.progetto === p).length})</option>`).join('')}</select></label>`
  const filtri = `<div class="filtri-coda" role="group" aria-label="${T.coda.filtersLabel}">${tasto('', T.coda.all, c.voci.length)}${tasto('decidere', T.coda.toDecide, c.aspettano)}${scelta}</div>`

  const corsia = (x) => {
    const chiusa = chiuse.has(x.progetto) && progetto === undefined
    const urgenti = [0, 1].map((p) => [p, x.voci.filter((v) => v.priorita === p).length]).filter(([, n]) => n)
    const id = 'corsia-' + (c.progetti.indexOf(x.progetto) + 1)
    return `<section class="corsia${chiusa ? ' chiusa' : ''}"><h3><button type="button" class="corsia-testa" data-corsia="${e(x.progetto)}" data-k="corsia:${e(x.progetto)}" aria-expanded="${chiusa ? 'false' : 'true'}" aria-controls="${id}"><span class="apre" aria-hidden="true">${chiusa ? '▸' : '▾'}</span><span class="nome taglia">${e(x.nome)}</span>${urgenti.length ? `<span class="urgenti">${urgenti.map(([p, n]) => `<span class="u" title="${n} ${PRIORITA[p]}"><span class="pal p${p}" aria-hidden="true"></span><span class="num">${n}</span><span class="suono"> ${PRIORITA[p]}</span></span>`).join('')}</span>` : ''}<span class="quanti num" title="${plurale(x.aperti, ...T.n.openItem)}">${x.voci.length === x.aperti ? x.aperti : T.coda.nOf(x.voci.length, x.aperti)}</span></button></h3>
      <ol class="voci" id="${id}"${chiusa ? ' hidden' : ''}>${x.voci.map((v) => voceCorsia(v, ora, aperte.has(v.uid), verso(v), esiti, botDi(v), lavora(v), selezioni)).join('')}</ol></section>`
  }
  const vuoto = `<div class="quieto"><b>${NIENTE[filtro]}${progetto === undefined ? '' : T.coda.inLane(e(nomeCorsia(progetto)))}</b><span><button type="button" class="collega" data-filtro-coda="">${T.coda.showWhole}</button></span></div>`

  return `<div class="vcoda">
    <section class="vc-decidi" id="decidi" tabindex="-1" aria-label="${T.coda.decideNow}">
      <h2>${T.coda.decideNow}${prime.length ? ` <small class="num">${c.aspettano > prime.length ? T.coda.nOf(prime.length, c.aspettano) : prime.length}</small>` : ''}</h2>
      ${decidi}
      ${menuScelte(q)}
    </section>
    <section class="vc-tutto" aria-label="${T.coda.wholeBy(cosa)}">
      ${contatori(c, filtro)}
      <h2>${T.coda.by(cosa)} <small class="num">${filtro || progetto !== undefined ? T.coda.nOf(quante, c.voci.length) : `${c.voci.length} ${T.stato.open}`}</small></h2>
      ${filtri}
      <div class="corsie">${fila.map(corsia).join('') || vuoto}</div>
      <p class="legenda-p muto" aria-hidden="true">${PRIORITA.map((t, p) => `<span><span class="pal p${p}"></span>${t}</span>`).join('')}</p>
      ${scelteRecenti(c, ora)}
      ${fuoriCoda(q)}
    </section>
  </div>`
}

/** Perché la coda non si vede: il bot scelto non è tra i bot, non ci sono bot, oppure la CLI non risponde. */
const senzaCoda = (q) => (!q.fonti.cli.ok ? T.coda.noCli(laCoda(q.coda)) : q.coda.diTutti ? T.coda.noBots : T.coda.botNotFound(e(q.coda.bot)))

/** Le scelte già partite, tenute in una riga leggera sotto la coda: non contano come attese né come decisioni. */
function scelteRecenti(c, ora) {
  const lista = (c && c.scelteRecenti) || []
  if (!lista.length) return ''
  return `<section class="scelte-recenti box" aria-label="${e(T.coda.recentChoices)}"><h3>${e(T.coda.recentChoices)}</h3><ul>${lista
    .map((s) => {
      const tardo = ora - s.quando >= 5 * 60_000
      return `<li><span class="segno c-finito" aria-hidden="true">✓</span><span class="cosa"><b>${e(T.coda.recentChoice(s.numero, s.titolo, s.etichetta))}</b> <span class="muto">${e(T.coda.choiceSentAt(oraDi(s.quando)))}</span>${s.server ? ` <span class="muto">· ${e(s.server)}</span>` : ''}${tardo ? ` <span class="c-aspetta">${e(T.coda.botNotRecordedYet)}</span>` : ''}</span></li>`
    })
    .join('')}</ul></section>`
}

/** Quello che aspetta una risposta ma non sta in coda: si dice in una riga, senza metterlo in coda. */
function fuoriCoda(q) {
  const fuori = q.attese.filter((a) => !(a.origine === 'item' && (q.coda.diTutti || a.chi === q.coda.bot)))
  return fuori.length ? `<ul class="fuori">${fuori.map((a) => `<li class="c-aspetta">${segno('aspetta')}<span>${T.coda.outside(e(a.chi), e(a.dove))} ${e(a.domanda ? a.domanda.chiede || a.titolo : a.titolo)}${a.apri ? ` <button type="button" class="tasto"${apri(a.apri)}>${T.openInOrca}</button>` : ''}</span></li>`).join('')}</ul>` : ''
}

/**
 * La coda in breve, dentro la scheda del bot che la tiene (o in fondo alla Panoramica, se è di tutti): i tre numeri e i titoli di «Decidi adesso».
 * Tutto il resto è nella vista «Coda», a un clic.
 */
export function codaInBreve(q, ora) {
  const c = q.coda
  const apre = `<section class="coda c-${c.decidi.length ? 'aspetta' : 'quieto'}" id="coda" aria-label="${T.coda.inShort(laCoda(c))}"><h3 class="coda-testa"><span class="t">${laCoda(c).replace(/^t/, 'T')}</span></h3>`
  if (!c.presente) return `${apre}<p class="niente">${senzaCoda(q)}</p></section>`
  if (!c.voci.length) return `${apre}<p class="niente">${c.diTutti ? T.coda.noBotItemYet : T.coda.botNoTasks(e(c.bot))}</p></section>`
  const perUid = new Map(c.voci.map((v) => [v.uid, v]))
  const prime = c.decidi.map((uid) => perUid.get(uid)).filter(Boolean)
  const numero = (n, nome, k) => `<span class="c-${k}${n ? ' vivo' : ''}"><b class="num">${n}</b> ${nome}</span>`
  return `${apre}<p class="breve-numeri">${numero(c.oggi, T.coda.today, 'p0')}<span class="muto" aria-hidden="true">·</span>${numero(c.aspettano, T.coda.toDecide, 'aspetta')}<span class="muto" aria-hidden="true">·</span>${numero(c.inCorso, T.stato.inProgress, 'lavoro')}</p>
    ${prime.length ? `<ol class="breve">${prime.map((v) => `<li>${pallino(v)}<span class="cosa taglia">${v.progetto ? `<span class="prog">${e(v.progetto)}</span> ` : ''}${e(v.testo)}</span>${scadenza(v, ora)}</li>`).join('')}</ol>` : `<p class="muto breve-niente">${T.coda.briefNothing}</p>`}
    <button type="button" class="tasto apri-coda"${azVista('coda')}>${T.coda.openQueue}</button></section>`
}

/** Il titolo di un item senza pallino né sveglia, se è una voce della coda: «Progetto · cosa». */
const titoloPulito = (q, b, item) => {
  const v = q.coda.voci.find((x) => x.bot === b.nome && x.numero === item.numero)
  // Con la coda di tutti la corsia è il bot, e il progetto sta già nel testo.
  return v ? (q.coda.diTutti ? v.testo : `${v.progetto ? v.progetto + ' · ' : ''}${v.testo}`) : item.titolo
}

/** Su cosa gira un bot: il tipo di agente lo dice Orca; modello e sforzo solo la sua sessione nel file di stato. */
const suCosaBot = (b, s, q) => suCosa({ agente: b.agente || (s ? s.agente : ''), modello: s ? s.modello : '', sforzo: s ? s.sforzo : '' }, q)

function tabellaBot(b, ora, n, q, vista) {
  const [k, testo, lavora] = statoBot(b)
  const prove = inSandbox(q).perBot.get(b.id)
  const testa = `<div class="bot-testa">${ritratto({ nome: b.nome, ico: chiaveIcona(b), bot: true, foto: b.foto, sua: suaDi(b), emoji: b.emoji ?? null, sbx: prove })}<div class="bot-chi"><div class="bot-riga"><span class="bot-nome taglia">${suServer(b)}${e(nomeBreve(b))}</span>${lavora ? `<span class="stati"><span class="stato lavoro">${segno('lavoro')}${e(lavora)}</span><span class="stato ${k}">${segno(k)}${e(testo)}</span></span>` : `<span class="stato ${k}">${segno(k)}${e(testo)}</span>`}${vecchioSu(b)}</div><p class="bot-cosa">${e(b.specialita)}</p>${suCosaBot(b, sessioneDi(q, b.nome), q)}${tastiSandbox(prove, 'bot:' + b.id)}${chatDi(b) ? `<button type="button" class="collega chat"${azApri(chatDi(b))}${azScegliChat(b)}>${T.bot.openChat}</button>` : ''}</div></div>`
  // La scheda personaggio: la sessione del bot come la vede il Motore (la sua casa è ~/.orca/bots/<nome>).
  const s = sessioneDi(q, b.nome)
  // Lo stato della sessione: quello del file di stato, se è fresco; altrimenti quello che dice Orca del bot.
  const ss = s && s.statoVecchio && b.sessione ? null : s
  const secondi = ss ? (ss.daSecondi ?? (ss.da ? (ora - ss.da) / 1000 : null)) : b.sessione && b.sessione.da ? (ora - b.sessione.da) / 1000 : null
  const statoSessione = ss ? ss.stato : b.sessione ? b.sessione.stato : ''
  const sessione = statoSessione ? `<span class="c-${chiave(statoSessione)} vivo">${e(dici(statoSessione))}</span>${secondi === null ? '' : T.tempo.forDur(durata(secondi))}${ss && ss.statoVecchio ? ` · ${T.fermo.notUpdated}` : ''}` : ''
  // Col file di stato fermo i suoi ultimi dati restano (segnati «not updated»): la riga serve solo se non ce ne sono.
  const perche = s && s.vecchio !== undefined ? '' : q.fonti.ufficioDa !== 'motore' ? T.bot.stateNotUpdated : s ? '' : T.bot.stateNoSession
  // Senza il file di stato facoltativo modello, sforzo, contesto e cache non esistono: si mostra solo la sessione.
  const conSegno = EDIZIONE.segniNelleSchede && s && fornitoreDi(s) !== 'altri'
  const prime = rigaStat('agente', T.stat.agent, conSegno ? marchio(fornitoreDi(s), { vivo: s.stato === 'al lavoro', loghi: conLoghi(q) }) : e(s ? s.agente : EDIZIONE.segniNelleSchede ? '' : b.agente || '')) + rigaStat('sessione', T.stat.session, sessione)
  const scheda = q.fonti.motore.spento ? `<span class="stat">${prime}</span>` : `${statistiche(s, ora, prime)}${perche ? `<p class="senza muto">${T.bot.cannotRead(perche)}</p>` : ''}`
  // La scheda del bot che tiene la coda la porta dentro: sotto la scheda nel pannello stretto, accanto in quello largo.
  const eLaCoda = !q.coda.diTutti && b.nome === q.coda.bot
  const chiude = (resto) => `<article class="bot box c-${k}${k === 'fermo' ? '' : ' acceso'}${lavora ? ' anche-lavoro' : ''}${eLaCoda ? ' con-coda' : ''}" data-bot="${e(b.nome)}" tabindex="-1"><span class="tag">${nn(n)} ${T.bot.tag}</span>${eLaCoda ? `<div class="bot-sx">${testa}${scheda}${resto}</div>${codaInBreve(q, ora)}` : `${testa}${scheda}${resto}`}</article>`
  if (b.soloMotore) return chiude(`<div class="blocco muto">${T.bot.cliDown}</div>`)
  // Una riga che direbbe solo «niente» (nessun agente avviato, nessuna automazione, niente di recente) non si scrive.
  const riga = (nome, valore, vuota = false) => (vuota ? '' : `<tr><th scope="row">${nome}</th><td>${valore}</td></tr>`)
  const chat = b.chat[0]

  // Adesso: il task attivo (una consegna in corso o un item in corso), poi l'ultima richiesta ricevuta.
  const consegna = b.item.flatMap((i) => i.consegne).find((x) => x.stato === 'working')
  const inCorso = b.item.find((i) => i.stato === 'in_progress')
  const attivo = consegna ? T.bot.followingWorker(e(consegna.titolo), consegna.inizio ? durata((ora - consegna.inizio) / 1000) : '') : inCorso ? T.bot.inProgressTitle(e(titoloPulito(q, b, inCorso))) : ''
  const richiesta = chat && chat.ultimaRichiesta ? `${T.bot.lastRequest(chat.ultimaAttivita ? fa(chat.ultimaAttivita, ora) : '')} ${e(chat.ultimaRichiesta)}` : ''
  const adesso = [b.sessione && b.sessione.stato === 'al lavoro' ? `<span class="c-lavoro vivo">${T.bot.answering(b.sessione.da ? durata((ora - b.sessione.da) / 1000) : '')}</span>` : '', attivo, richiesta].filter(Boolean).map((t) => `<span class="pezzo">${t}</span>`).join('') || `<span class="muto">${T.bot.listeningNoRequest}</span>`

  // Item aperti: i numeri; i titoli solo per chi non è l'orchestratore (i suoi sono la coda, nella stessa scheda).
  const conta = (s) => b.item.filter((i) => i.stato === s).length
  const numeri = [[conta('needs_you'), T.stato.waitingOnYou, T.stato.waitingOnYou, 'aspetta'], [conta('in_progress'), T.stato.inProgress, T.stato.inProgress, 'lavoro'], [conta('planned'), T.stato.planned, T.stato.planned, 'previsto']].filter(([x]) => x).map(([x, uno, molti, kk]) => `<span class="c-${kk} vivo">${x} ${x === 1 ? uno : molti}</span>`).join(', ')
  const titoli = eLaCoda ? '' : [...b.item].sort((x, y) => (y.stato === 'needs_you') - (x.stato === 'needs_you') || x.numero - y.numero).slice(0, 4).map((i) => {
    const [nome, t] = STATO_ITEM[i.stato] || ['fermo', i.stato]
    const fatte = i.consegne.filter((x) => x.stato === 'completed').length
    return `<li class="c-${chiave(nome)}"><span class="m" aria-hidden="true">${i.stato === 'needs_you' ? '◆' : '◇'}</span><span>${e(titoloPulito(q, b, i))} <span class="vivo">${e(t)}</span>${i.consegne.length ? ` <span class="muto">· ${T.bot.handoffsClosed(fatte, plurale(i.consegne.length, ...T.n.handoff))}</span>` : ''}</span></li>`
  }).join('')
  const item = b.item.length ? `<b class="num">${b.item.length}</b> ${T.stato.open}${numeri ? `: ${numeri}` : ''}${eLaCoda ? ` · <button type="button" class="collega"${azVai('coda')}>${T.bot.goQueue}</button>` : ''}${titoli ? `<ul class="righe">${titoli}${b.item.length > 4 ? `<li class="muto"><span></span><span>${T.bot.andMore(b.item.length - 4)}</span></li>` : ''}</ul>` : ''}` : `<span class="muto">${T.bot.noOpenItems}</span>`

  // Gli agenti che il bot ha avviato: worker, agenti nei suoi spazi di lavoro, sub-agenti. Quanti e in che
  // stato, poi uno per riga (i worker con la PR e i controlli); le schede ferme in un numero.
  const figli = b.figli || [], totali = contaFigli(figli)
  const fermi = b.worker.filter((w) => !w.agenti.length).length
  const SEGNO_FIGLIO = { lavoro: 'lavoro', aspetta: 'aspetta', finito: 'finito', errore: 'errore', fermo: 'fermo' }
  const botSpawned = chiaveBotSpawned(b)
  const pulibili = figli.filter(figlioPulibile)
  const attrsSpawned = `data-spawned-bot="${e(b.id)}" data-spawned-server="${e(b.server?.via || '')}"`
  const confermaSpawned = vista.spawnedConfirm && vista.spawnedConfirm.bot === b.id && (vista.spawnedConfirm.server || '') === (b.server?.via || '')
  const feedbackSpawned = (vista.spawnedFeedback || {})[botSpawned]
  const righeFigli = figli.slice(0, 6).map((f) => {
    const kk = SEGNO_FIGLIO[f.stato] || 'fermo'
    const w = f.apri ? b.worker.find((x) => x.percorso === f.apri.percorso && x.server === f.apri.server) : null
    const ctl = w ? controlli(w.pr) : ''
    const nome = f.apri ? `<button type="button" class="collega nome"${apri(f.apri)}>${e(f.nome)}</button>` : `<span class="nome-figlio">${e(f.nome)}</span>`
    if (f.vecchio) return `<li class="c-fermo vecchio">${segno('fermo')}<span>${nome} ${nonAggiornato(0)}<span class="etichette"><span class="etichetta">${TIPO_FIGLIO[f.tipo] || TIPO_FIGLIO.agente}</span></span></span></li>`
    const pulisci = figlioPulibile(f)
      ? ` <button type="button" class="tasto mini pulisci-figlio" data-spawned-pulisci="1" ${attrsSpawned} data-spawned-chiave="${e(f.chiave)}" title="${e(T.bot.cleanOne)}" aria-label="${e(T.bot.cleanOneAria(f.nome))}">×</button>`
      : ''
    return `<li class="c-${kk}">${segno(kk)}<span>${nome} <span class="vivo">${STATO_FIGLIO[f.stato] || e(f.stato)}${f.da ? T.tempo.forDur(durata((ora - f.da) / 1000)) : ''}</span>
      <span class="etichette"><span class="etichetta">${TIPO_FIGLIO[f.tipo] || TIPO_FIGLIO.agente}</span>${f.tipo === 'sub' ? '' : suCosa(f, q, 'etichetta')}${w && w.pr ? `<span class="etichetta">${T.pr.num(e(w.pr.numero))} ${e(w.pr.stato)}</span><span class="etichetta${ctl && ctl !== 'fermo' ? ` c-${ctl} vivo` : ''}">${T.pr.checks(e(w.pr.controlli || T.pr.none))}</span>` : ''}</span>${pulisci}</span></li>`
  }).join('')
  const subFatti = b.subConclusi ? ` <span class="muto">· ${T.bot.subFinished(plurale(b.subConclusi, ...T.n.subAgent))}</span>` : ''
  const azioniSpawned = [
    pulibili.length ? `<button type="button" class="tasto mini" data-spawned-pulisci="1" ${attrsSpawned}>${e(T.bot.cleanN(pulibili.length))}</button>` : '',
    b.figliNascosti ? `<button type="button" class="tasto mini" data-spawned-ripristina="1" ${attrsSpawned}>${e(T.bot.restoreHidden(b.figliNascosti))}</button>` : ''
  ]
    .filter(Boolean)
    .join(' ')
  const confermaSpawnedHtml = confermaSpawned
    ? `<div class="spawned-conferma"><p>${e(T.bot.cleanConfirm((vista.spawnedConfirm.chiavi || []).length))}</p><p class="azioni"><button type="button" class="tasto" data-spawned-conferma="1">${e(T.bot.cleanConfirmButton)}</button> <button type="button" class="tasto" data-spawned-annulla="1">${e(T.revisione.cancel)}</button></p></div>`
    : ''
  const feedbackSpawnedHtml = feedbackSpawned
    ? `<p class="runs-feedback ${feedbackSpawned.stato === 'ok' ? 'c-verde' : feedbackSpawned.stato === 'attesa' ? 'muto' : 'c-errore'}">${e(feedbackSpawned.stato === 'ok' ? `✓ ${feedbackSpawned.testo}` : feedbackSpawned.stato === 'attesa' ? feedbackSpawned.testo : `✗ ${feedbackSpawned.testo}`)}</p>`
    : ''
  const extraSpawned = `${azioniSpawned ? ` <span class="spawned-azioni">${azioniSpawned}</span>` : ''}${confermaSpawnedHtml}${feedbackSpawnedHtml}`
  const lavori = figli.length
    ? `<b class="num">${figli.length}</b> ${T.bot.started}: ${[['lavoro', T.stato.working, 'lavoro'], ['aspetta', T.stato.waitingOnYou, 'aspetta'], ['errore', T.stato.failed, 'errore']].map(([st, t, kk]) => [figli.filter((f) => f.stato === st && !f.vecchio).length, t, kk]).filter(([x]) => x).map(([x, t, kk]) => `<span class="c-${kk} vivo">${x} ${t}</span>`).concat(totali.fatti ? [`<span class="muto">${totali.fatti} ${T.stato.done}</span>`] : [], totali.vecchi ? [`<span class="non-agg">${totali.vecchi} ${T.fermo.notUpdated}</span>`] : []).join(', ')}${subFatti}<ul class="righe">${righeFigli}${figli.length > 6 ? `<li class="muto"><span></span><span>${T.bot.andMore(figli.length - 6)}</span></li>` : ''}</ul>${fermi ? `<span class="muto">${T.bot.andIdleTabs(plurale(fermi, ...T.n.idleTab))}</span>` : ''}${extraSpawned}`
    : `<span class="muto">${T.bot.noAgents}${fermi ? `, ${plurale(fermi, ...T.n.idleTab)}` : ''}</span>${subFatti}${extraSpawned}`

  const prossime = b.automazioni.filter((a) => a.attiva && a.prossima).sort((x, y) => x.prossima - y.prossima)
  const auto = prossime[0]
  const automazione = auto ? `${e(auto.nome)} <b class="num">${tra(auto.prossima, ora)}</b> <span class="muto">· ${e(regola(auto.regola))}${auto.controlloPrima ? ` · ${T.bot.runsOnlyIfNeeded}` : ''}${prossime.length > 1 ? ` · ${T.bot.andMore(prossime.length - 1)}` : ''}</span>` : `<span class="muto">${b.automazioni.length ? plurale(b.automazioni.length, ...T.n.automationOff) : T.bot.noAutomations}</span>`
  const detto = chat && chat.ultimoDetto ? `${e(chat.ultimoDetto)}${chat.ultimaAttivita ? ` <span class="muto">(${fa(chat.ultimaAttivita, ora)})</span>` : ''}` : `<span class="muto">${T.bot.nothingRecent}</span>`

  return chiude(`<table class="tab"><tbody>${riga(T.bot.rows.now, adesso)}${riga(T.bot.rows.items, item)}${riga(T.bot.rows.spawned, lavori, !figli.length && !b.subConclusi && !fermi && !b.figliNascosti && !feedbackSpawned && !confermaSpawned)}${riga(T.bot.rows.next, automazione, !auto)}${riga(T.bot.rows.said, detto, !(chat && chat.ultimoDetto))}</tbody></table>`)
}

const previstoHtml = (nome, n = 0) => `<article class="bot previsto" data-bot="${e(nome)}" tabindex="-1"><span class="tag">${nn(n)} ${T.bot.comingSoonTag}</span>
    <div class="bot-testa">${ritratto({ nome, bot: true })}<div class="bot-chi"><div class="bot-riga"><span class="bot-nome taglia">${e(nome)}</span>${stato('previsto', T.stato.comingSoon)}</div></div></div>
    <div class="blocco muto">${T.bot.notBotYetLong}</div>
  </article>`

/** La sessione di un bot tra gli agenti dell'ufficio: se ce n'è più d'una, la più recente. */
const sessioneDi = (q, nome) =>
  q.progetti
    .flatMap((p) => p.agenti)
    .filter((a) => a.bot && a.nome.toLowerCase() === nome.toLowerCase())
    .sort((x, y) => (x.daSecondi ?? 1e12) - (y.daSecondi ?? 1e12))[0] || null

export function tabelle(q, ora, vista = {}) {
  // Chi tiene la coda per primo, poi gli altri nell'ordine di Orca.
  const ordinati = [...q.bot].sort((x, y) => (!q.coda.diTutti && y.nome === q.coda.bot) - (!q.coda.diTutti && x.nome === q.coda.bot))
  return `<h2>${T.bot.title} <small>${T.bot.nActive(q.bot.length)}${q.botInArrivo.length ? T.bot.nComing(q.botInArrivo.length) : ''}</small></h2>
    <div class="bots">${ordinati.map((b, i) => tabellaBot(b, ora, i, q, vista)).join('')}${q.botInArrivo.map((nome, i) => previstoHtml(nome, q.bot.length + i)).join('')}</div>
    ${q.bot.length + q.botInArrivo.length ? '' : `<p class="niente">${T.bot.noBots}</p>`}`
}

/**
 * Il menu «Paired servers», in fondo alla Overview: spento (il default: si legge solo questo computer), tutti i
 * server abbinati, o uno. C'è solo se Orca ne nomina almeno uno, o se ne è scelto uno che non nomina più. Si salva
 * nello storage del plugin (regia.js → `regia.server` nel worker); non manda niente a nessun bot.
 */
function menuServer(q) {
  if (EDIZIONE.tuttiIServer) return ''
  const noti = q.fonti.cli.server ?? []
  const scelto = q.serverScelto?.via ?? ''
  if (!noti.length && !scelto) return ''
  const sparito = scelto && scelto !== '*' && !noti.some((s) => s.via === scelto)
  const voce = (via, testo) => `<option value="${e(via)}"${via === scelto ? ' selected' : ''}>${T.server.label}: ${testo}</option>`
  const dice = !scelto ? T.server.off : T.server.on
  return `<div class="invio-scelte server-abbinati"><label class="scegli" title="${e(T.server.hint)}"><span class="suono">${T.server.label}</span><select data-server-scelto data-k="server-scelto"${scelto ? ' class="scelto"' : ''}>${voce('', T.server.none)}${voce('*', T.server.every)}${noti.map((s) => voce(s.via, e(s.nome))).join('')}${sparito ? voce(scelto, T.server.gone(e(q.serverScelto.nome))) : ''}</select></label><p class="muto">${dice}</p></div>`
}

/**
 * Dall'alto: il diagramma, poi le schede dei bot. La coda in breve sta nella scheda del bot che la tiene (se non c'è, o è di tutti, in fondo); intera, nella vista «Coda».
 * In fondo il menu «Paired servers», se ci sono server abbinati. (Il template di colore si sceglie nel riquadro «[ prefs ]».)
 */
export function panoramica(q, ora, vista = {}) {
  return `<h2>${T.who} <small>${T.panoramica.between(q.coda.diTutti ? '' : `${e(q.coda.bot)}, `)}</small></h2>
    ${diagramma(q, ora, vista)}
    ${tabelle(q, ora, vista)}
    ${!q.coda.diTutti && q.bot.some((b) => b.nome === q.coda.bot) ? '' : `<div class="coda-sola box c-quieto">${codaInBreve(q, ora)}</div>`}${menuServer(q)}`
}

// ---------- Flussi ----------
export const TIPI = {
  handoff: [T.flussi.type.handoff, 'lavoro', '→'],
  question: [T.flussi.type.question, 'aspetta', '?'],
  status: [T.flussi.type.status, 'fermo', '·'],
  worker_done: [T.flussi.type.worker_done, 'finito', SEGNI.finito],
  escalation: [T.flussi.type.escalation, 'errore', SEGNI.errore]
}

export function flussi(q, ora, vista = {}) {
  const tipo = vista.tipo || ''
  const scelti = q.messaggi.filter((m) => !tipo || m.tipo === tipo)
  const mostrati = vista.tutti ? scelti : scelti.slice(0, 8)
  const riga = (m) => {
    const [nome, k, d] = TIPI[m.tipo] || [m.tipo, 'fermo', SEGNI.fermo]
    const oggetto = /^(Re: )?Question$/.test(m.oggetto) ? '' : m.oggetto
    return `<li><span class="segno c-${k}" role="img" aria-label="${e(nome)}" title="${e(nome)}">${d}</span>
      <span class="chi taglia c-${k}">${e(m.da.nome)}<span class="freccia">→</span>${e(m.a.nome)}</span><span class="ora">${giornoOra(m.quando, ora)}</span>
      <span class="testo">${oggetto ? `<b>${e(oggetto)}.</b> ` : ''}${e(m.primaRiga)}</span></li>`
  }
  const filtri = Object.keys(TIPI).map((t) => [t, q.messaggi.filter((m) => m.tipo === t).length]).filter(([, n]) => n)
  return `<h2>${T.who}</h2>
    ${diagramma(q, ora, vista)}
    <h2>${T.flussi.recent} <small class="num">${q.messaggi.length}</small></h2>
    ${q.messaggi.length ? `<div class="filtri legenda"><button type="button" data-filtro-tipo="" aria-pressed="${!tipo}"><i></i>${T.flussi.all} <b>${q.messaggi.length}</b></button>${filtri.map(([t, n]) => `<button type="button" class="c-${TIPI[t][1]}" data-filtro-tipo="${t}" aria-pressed="${tipo === t}"><i></i>${TIPI[t][0]} <b>${n}</b></button>`).join('')}</div>
    <ul class="posta">${mostrati.map(riga).join('')}</ul>
    ${scelti.length > 8 ? `<button class="piu tasto" type="button" data-tutti="${vista.tutti ? '' : '1'}">${vista.tutti ? T.flussi.showLast8 : T.flussi.showAll(scelti.length)}</button>` : ''}` : `<p class="niente">${q.fonti.cli.ok ? T.flussi.noMessages : T.flussi.cliSilent}</p>`}
    ${comeSiLegge(T.flussi.note)}`
}

// ---------- Ufficio ----------
const PESO = { 'aspetta te': 0, errore: 1, 'al lavoro': 2, finito: 3, fermo: 4 }
/** La scheda di un agente: foto profilo, chi è e cosa fa, poi le statistiche. Chi è fermo l'ha più stretta. */
function scrivania(a, ora, n = 0, fotoBot = new Map(), q = null, prove = null) {
  const k = a.insieme ? 'aspetta' : chiave(a.stato)
  const secondi = a.daSecondi ?? (a.da ? (ora - a.da) / 1000 : null)
  const da = (secondi === null ? dici(a.stato) : a.stato === 'al lavoro' ? T.ufficio.workingFor(durata(secondi)) : a.stato === 'aspetta te' ? T.ufficio.waitingFor(durata(secondi)) : T.ufficio.idleFor(durata(secondi))) + (a.statoVecchio ? ` · ${T.fermo.notUpdated}` : '')
  const viva = k === 'lavoro' || k === 'aspetta' || k === 'errore'
  // La CLI la dice il segno nel cartellino; la parola resta per chi un segno non ce l'ha.
  const tipo = cheCosa(a, q)
  const altro = [a.scheda && a.scheda !== a.nome ? T.ufficio.tab(a.scheda) : '', a.inSfondo ? T.ufficio.inBackground : '', !a.inOrca && !a.bot ? T.ufficio.outsideOrca : ''].filter(Boolean)
  const fa = a.stato === 'aspetta te' && a.domanda ? a.domanda : a.dettaglio
  return `<li><button type="button" class="scrivania carta c-${k} ${k}${viva ? ' viva' : ' ferma'}${a.insieme ? ' anche-lavoro' : ''}${a.statoVecchio ? ' stato-vecchio' : ''}"${apri({ percorso: a.cartella, terminale: a.terminale, server: a.server })}>
    <span class="tag">${nn(n)} ${e(tipo)}${a.ruolo ? ` · ${e(a.ruolo)}` : ''}</span>
    <span class="chi">${ritratto({ nome: a.nome, bot: a.bot, ...fotoBot.get(a.nome.toLowerCase()), ...cartDi(a, q), sbx: prove, ctx: ctxDi(a) })}
      <span class="nome taglia">${suServer(a)}${e(nomeBreve(a))}</span>${numeroCtx(a)}
      ${a.insieme ? `<span class="s taglia">${dueSegni(a.insieme)}</span>` : `<span class="s taglia">${segno(k)} <span class="da">${e(da)}</span></span>`}${suCosa(a, q)}
      ${fa ? `<span class="fa">${e(fa)}</span>` : ''}</span>
    ${q && q.fonti.motore.spento ? '' : statistiche(a, ora)}
    ${altro.length ? `<span class="meta">${altro.map((t) => `<span>${e(t)}</span>`).join('')}</span>` : ''}
  </button>${tastiSandbox(prove, 'lista:' + (a.chiave || a.nome))}</li>`
}

/**
 * L'Office. Di solito è la mappa dall'alto (una stanza per progetto, un avatar per agente); con
 * `vista.lista` torna l'elenco di schede di prima, con tutte le statistiche. I filtri per stato e per
 * fornitore valgono per tutte e due. `vista.scelto`: l'agente di cui è aperta la scheda sotto la mappa.
 */
export function ufficio(q, ora, vista = {}) {
  const filtro = vista.stato || ''
  // Dal tabellone si arriva anche filtrati per fornitore.
  const fornitore = FORNITORI.some(([id]) => id === vista.fornitore) ? vista.fornitore : ''
  // Chi lavora e aspetta insieme lo porta scritto (`insieme`): resta nel filtro del suo stato, e si disegna coi due.
  const insieme = conInsieme(q)
  const tutti = q.progetti.flatMap((p) => p.agenti).filter((a) => !fornitore || fornitoreDi(a) === fornitore)
  const nomeFornitore = !fornitore ? '' : fornitore === 'altri' ? NOME_FORNITORE.altri : nomeCli(fornitore, tutti, conLoghi(q))
  const conta = (s) => tutti.filter((a) => a.stato === s).length
  const stati = ['al lavoro', 'aspetta te', 'errore', 'finito', 'fermo'].filter(conta)
  const ordine = (x, y) => (PESO[x.stato] ?? 9) - (PESO[y.stato] ?? 9) || (x.daSecondi ?? 0) - (y.daSecondi ?? 0)
  const piene = q.progetti
    .map((p) => ({ ...p, tutti: p.agenti.length, agenti: p.agenti.filter((a) => (!filtro || a.stato === filtro) && (!fornitore || fornitoreDi(a) === fornitore)).sort(ordine).map((a) => ({ ...insieme(a), chiave: chiaveAgente(a, p.nome) })) }))
    .filter((p) => p.agenti.length)
    .sort((x, y) => ordine(x.agenti[0], y.agenti[0]))
  const vuote = q.progetti.filter((p) => !p.agenti.length)
  const fotoBot = new Map(q.bot.map((b) => [b.nome.toLowerCase(), { ico: chiaveIcona(b), foto: b.foto, sua: suaDi(b), emoji: b.emoji ?? null }]))
  const nota = q.fonti.motore.spento
    ? T.ufficio.notes.cliOff[q.fonti.ufficioDa] || ''
    : q.fonti.ufficioDa === 'cli' && q.fonti.motore.ultimi ? T.ufficio.notes.cliWithLast : (T.ufficio.notes.full[q.fonti.ufficioDa] || '') + (q.fonti.ufficioDa === 'motore' && CTX.presente(q) ? T.contesto.officeNote : '')
  const filtri = `<div class="filtri legenda"><button type="button" data-filtro-stato="" aria-pressed="${!filtro}"><i></i>${T.coda.all} <b>${tutti.length}</b></button>${fornitore ? `<button type="button" class="c-menta" data-vista="ufficio" data-stato="${e(filtro)}" data-fornitore="" aria-pressed="true" aria-label="${e(T.ufficio.onlyAria(nomeFornitore))}">${marchio(fornitore, { loghi: conLoghi(q), dice: nomeFornitore })}${T.ufficio.only}</button>` : ''}${stati.map((s) => `<button type="button" class="c-${chiave(s)}" data-filtro-stato="${s}" aria-pressed="${filtro === s}"><i></i>${dici(s)} <b>${conta(s)}</b></button>`).join('')}</div>`
  const modo = `<div class="modo-ufficio" role="group" aria-label="${T.ufficio.howToShow}"><button type="button" data-ufficio-lista="" data-k="modo:mappa" aria-pressed="${!vista.lista}">${T.ufficio.map}</button><button type="button" data-ufficio-lista="1" data-k="modo:lista" aria-pressed="${Boolean(vista.lista)}">${T.ufficio.list}</button></div>`
  const sbx = inSandbox(q), conSandbox = sbx.presente && (sbx.vive.length || sbx.finite.length)
  const vuoteHtml = `${vuote.length ? `<h2>${T.ufficio.emptyRooms} <small class="num">${vuote.length}</small></h2><div class="vuote">${vuote.map((p) => `<span class="etichetta">${e(p.nome)} · ${plurale(p.schede.length, ...T.n.tab)}</span>`).join('')}</div>` : ''}`
  if (vista.lista) {
    return `${filtri}${modo}
    <div class="uffici">${conSandbox ? `<fieldset class="stanza recinto"><legend><span class="t">${lucchetto()}${T.sandbox.room}</span> <span>${sbx.vive.length ? T.sandbox.nRunning(sbx.vive.length) : T.sandbox.nobody}${sbx.bloccati ? `, ${T.sandbox.blockedN(sbx.bloccati)}` : ''}</span></legend><ul class="prove">${[...sbx.vive, ...sbx.finite].map((p) => rigaProva(p, ora, vista.prova)).join('')}</ul></fieldset>` : ''}${piene.map((p, i) => `<fieldset class="stanza"><legend><span class="t">${nn(i)} ${e(p.nome)}</span> <span>${plurale(p.tutti, ...T.n.agent)}, ${plurale(p.schede.length, ...T.n.tab)}</span></legend><ul class="scrivanie">${p.agenti.map((a, j) => scrivania(a, ora, j, fotoBot, q, sbx.perAgente.get(a.chiave))).join('')}</ul></fieldset>`).join('') || (conSandbox ? '' : `<p class="niente">${T.ufficio.noAgents}</p>`)}</div>
    ${vuoteHtml}
    ${comeSiLegge(`${nota} ${T.ufficio.clickDesk}`)}`
  }
  const stanze = piene.map((p) => ({ nome: p.nome, schede: p.schede.length, agenti: p.agenti.map((a) => ({ ...a, chiave: chiaveAgente(a, p.nome) })) })).sort((x, y) => postoStanza(x.nome) - postoStanza(y.nome) || x.nome.localeCompare(y.nome))
  // Chi è appena uscito resta un attimo nella sua stanza, per andarsene con la sua animazione.
  for (const u of vista.partiti || []) {
    const stanza = stanze.find((x) => x.nome === u.progetto)
    if (stanza && !stanza.agenti.some((a) => a.chiave === u.chiave)) stanza.agenti.push({ ...u, esce: true })
  }
  // La stanza recintata: chi sta eseguendo codice di terzi lascia la sua stanza ed entra qui, e ne esce
  // quando la prova finisce. Una prova che non si lega a nessuno dell'Office ci sta lo stesso, come ospite.
  // A stanza vuota restano per un po' le ultime prove finite: da lì si apre il loro registro.
  if (conSandbox) {
    const dentro = [], entrati = new Set()
    // Un bot può avere più sessioni con la stessa chiave: nel recinto ne entra una, quella sveglia.
    const candidati = stanze.flatMap((st) => st.agenti).filter((a) => !a.esce && sbx.perAgente.has(a.chiave))
    const scelti = new Set([...new Set(candidati.map((a) => a.chiave))].map((k) => candidati.find((a) => a.chiave === k && SVEGLIO(a)) || candidati.find((a) => a.chiave === k)))
    for (const st of stanze) {
      st.agenti = st.agenti.filter((a) => {
        if (!scelti.has(a) || entrati.has(a.chiave)) return true
        entrati.add(a.chiave)
        dentro.push({ ...a, sbx: sbx.perAgente.get(a.chiave), casaSua: st.nome })
        return false
      })
    }
    // Un bot che ha lanciato la prova dalla sua chat e nell'Office non ha un avatar: nel recinto c'è lui, con la sua foto.
    for (const bot of new Set(sbx.deiBot.map((x) => x.bot))) {
      const prove = sbx.deiBot.filter((x) => x.bot === bot).map((x) => x.prova)
      dentro.push({ nome: bot.nome, bot: true, stato: 'al lavoro', dettaglio: prove[0].comando, daSecondi: prove[0].secondi, agente: '', terminale: null, cartella: '', subAttivi: 0, chiave: 'bot:' + bot.id, ospite: true, sbx: prove })
    }
    for (const p of sbx.sciolte) dentro.push({ nome: p.bot || NOME_PROGRAMMA[p.agente] || p.agente || p.nome, bot: false, stato: 'al lavoro', dettaglio: p.comando, daSecondi: p.secondi, agente: NOME_PROGRAMMA[p.agente] || p.agente, terminale: null, cartella: '', subAttivi: 0, chiave: 'prova:' + p.id, ospite: true, sbx: [p] })
    stanze.unshift({ nome: T.sandbox.room, recinto: true, schede: 0, agenti: dentro, vive: sbx.vive, finite: sbx.finite.slice(0, 2) })
  }
  if (!stanze.length) return `${filtri}${modo}<p class="niente">${T.ufficio.noAgents}</p>${vuoteHtml}`
  const scelto = vista.scelto ? stanze.flatMap((x) => x.agenti.map((a) => ({ a, stanza: x.recinto ? a.casaSua : x.nome }))).find((x) => x.a.chiave === vista.scelto && !x.a.esce && !x.a.ospite) : null
  const dati = { q, ora, fotoBot, entrati: vista.entrati || [], passati: vista.passati || [], scelto: scelto ? scelto.a.chiave : '', prova: vista.prova || '' }
  return `${filtri}${modo}
    <figure class="mappa">${mappa(stanze, false, dati)}${mappa(stanze, true, dati)}</figure>
    <div class="legenda mappa-legenda">
      <span class="c-lavoro"><i class="pip-l"></i>${T.ufficio.legend.working}</span>
      <span class="c-aspetta"><i class="pip-l"></i>${T.ufficio.legend.waiting}</span>
      <span class="c-errore"><i class="pip-l"></i>${T.ufficio.legend.error}</span>${stanze.some((st) => st.agenti.some((a) => a.insieme)) ? `\n      <span class="c-aspetta"><i class="pip-l anche-l"></i>${T.ufficio.legend.both}</span>` : ''}
      <span class="c-quieto"><i class="pip-l vuoto"></i>${T.ufficio.legend.couch}</span>
      <span class="c-lavoro"><i class="pip-l tondo"></i>${T.diagramma.legend.subAgent}</span>
      <span class="c-lavoro"><i class="filo spesso"></i>${T.ufficio.legend.messages}</span>${conSandbox ? `\n      <span class="c-menta"><i class="pip-l rete"></i>${T.sandbox.legend}</span>` : ''}
    </div>
    ${scelto ? schedaAgente(scelto.a, scelto.stanza, dati) : `<p class="come muto">${T.ufficio.clickAvatar}</p>`}
    ${vuoteHtml}
    ${comeSiLegge(`${T.ufficio.mapHelp}${conSandbox ? ' ' + T.sandbox.help : ''} ${nota}`)}`
}

// ---------- Office: la mappa dall'alto ----------
// Disegno originale, a mano, nello stile del pannello: stanze a bordo sottile col cartellino, pavimento a
// puntini, scrivanie e divano fatti di rettangoli. Tutto SVG, in due tagli come il diagramma.
/**
 * Chi è un agente da un quadro all'altro: il suo terminale, oppure stanza, nome e cartella. Un bot è un
 * avatar solo, che porta la sua chat più attiva: la chiave è il bot, così non esce e rientra quando cambia chat.
 */
export const chiaveAgente = (a, progetto) => (a.bot ? `bot:${progetto}/${a.nome}` : a.terminale || `${progetto}/${a.nome}/${a.cartella || ''}`)
/** Il posto di una stanza, prima dell'alfabeto. */
const postoStanza = (nome) => {
  const ordine = EDIZIONE.stanze || []
  const n = String(nome).toLowerCase(), i = ordine.findIndex((k) => n.includes(k))
  return i < 0 ? ordine.length : i
}
const SVEGLIO = (a) => a.stato === 'al lavoro' || a.stato === 'aspetta te' || a.stato === 'errore'
/** Un posto alla scrivania; è più alto se sotto i nomi c'è il numero del contesto. */
const POSTO = { w: 50, h: 58, hCtx: 66, lato: 26 }, DIVANO = { w: 21, lato: 17 }

/**
 * Dove sta ogni cosa: le stanze in colonne (due nel pannello stretto, quattro in quello largo), ognuna
 * nella colonna più corta; dentro, in alto le scrivanie di chi è sveglio (lavora, aspetta, è in errore) e
 * in basso il divano di chi è fermo o ha finito. Funzione pura: serve anche alle prove.
 */
export function pianta(stanze, largo) {
  const W = largo ? 900 : 340, colonne = largo ? 4 : 2, spazio = 8
  const w = (W - spazio * (colonne + 1)) / colonne
  const perRiga = Math.max(1, Math.floor((w - 10) / POSTO.w)), perDivano = Math.max(1, Math.floor((w - 10) / DIVANO.w))
  const alte = Array.from({ length: colonne }, () => spazio)
  const altoPosto = CTX.nelleStanze(stanze) ? POSTO.hCtx : POSTO.h
  const messe = stanze.map((st) => {
    // Chi è nella sandbox sta sempre a una scrivania: sta eseguendo qualcosa, comunque lo veda il Motore.
    const seduto = (a) => SVEGLIO(a) || Boolean(a.sbx) || Boolean(a.insieme)
    const svegli = st.agenti.filter(seduto), quieti = st.agenti.filter((a) => !seduto(a))
    const righe = Math.ceil(svegli.length / perRiga), sedute = Math.ceil(quieti.length / perDivano)
    // Nella stanza recintata, sotto, una riga per ogni prova appena finita.
    const scritte = st.recinto ? (st.finite || []).length : 0
    const h = 22 + righe * altoPosto + (righe && sedute ? 7 : 0) + sedute * DIVANO.w + scritte * 13 + 8
    const c = alte.indexOf(Math.min(...alte))
    const x = spazio + c * (w + spazio), y = alte[c]
    alte[c] += h + spazio
    const yDivano = y + 22 + righe * altoPosto + (righe && sedute ? 7 : 0)
    const posti = [
      ...svegli.map((a, i) => ({ a, seduto: true, lato: POSTO.lato, sx: x + 5 + (i % perRiga) * POSTO.w, sy: y + 22 + Math.floor(i / perRiga) * altoPosto })).map((p) => ({ ...p, x: p.sx + (POSTO.w - POSTO.lato) / 2, y: p.sy + 16 })),
      ...quieti.map((a, i) => ({ a, seduto: false, lato: DIVANO.lato, sx: x + 5 + (i % perDivano) * DIVANO.w, sy: yDivano + Math.floor(i / perDivano) * DIVANO.w })).map((p) => ({ ...p, x: p.sx + 2, y: p.sy + 2 }))
    ]
    return { nome: st.nome, schede: st.schede, x, y, w, h, yDivano: sedute ? yDivano : null, righeDivano: sedute, posti, ...(st.recinto ? { recinto: true, vive: st.vive || [], finite: st.finite || [], yScritte: yDivano + sedute * DIVANO.w + 9 } : {}) }
  })
  return { W, H: Math.max(...alte), stanze: messe }
}

/** Un avatar: la foto di Orca (o il volto dal nome) in un riquadro con l'anello del colore di stato. */
/** Un avatar è appena entrato, sta uscendo o è passato dalla sandbox: per quell'attimo si muove tutto intero. */
const mossaDi = (a, dati) => (a.esce ? ' esce' : (dati.passati || []).includes(a.chiave) ? ' entra-s' : dati.entrati.includes(a.chiave) ? ' entra' : '')
/**
 * Quello che in un avatar si muove sempre: i tre tasti di chi scrive, la nuvoletta di chi aspetta e i pallini
 * dei sub-agenti al lavoro. Sta nello strato HTML sopra la mappa, alle stesse misure dell'SVG (dove il CSS
 * nasconde i suoi gemelli fermi), così lo muove il compositore e la mappa non si ridisegna.
 * Niente per chi sta entrando o uscendo, né per chi ha lo stato non aggiornato: lì resta l'SVG, fermo.
 */
function avatarVivo(p, dati) {
  const { a, x, y, lato: s } = p
  if (mossaDi(a, dati) || a.statoVecchio) return ''
  const k = a.insieme ? 'aspetta' : chiave(a.stato), cx = x + s / 2, r = (v) => Math.round(v * 10) / 10
  const tasti = p.seduto && (k === 'lavoro' || a.insieme) ? [0, 1, 2].map((i) => `<i class="batte-v b${i}" data-g="x:${r(cx - 6 + i * 5)} y:${r(y - 8.5)}"></i>`).join('') : ''
  const nuvola = k === 'aspetta' ? `<i class="nuvola-v" data-g="x:${r(x + s - 5)} y:${r(y - 9)}">?</i>` : ''
  const sub = a.subAttivi && a.vecchio === undefined ? Array.from({ length: Math.min(a.subAttivi, 3) }, (_, i) => `<i class="sub-v" data-g="x:${r(x - 7.8)} y:${r(y + 1.2 + i * 8)}"></i>`).join('') : ''
  return tasti + nuvola + sub
}
function avatar(p, stanza, id, dati) {
  const { a, x, y, lato: s } = p
  // Chi lavora e aspetta insieme: ambra con la nuvoletta, e alla scrivania coi tasti che battono e lo schermo acceso.
  const ins = a.esce ? null : a.insieme || null
  const k = ins ? 'aspetta' : chiave(a.stato), viva = SVEGLIO(a) || Boolean(ins)
  const f = a.bot ? dati.fotoBot.get(a.nome.toLowerCase()) : null
  const faccia = a.bot
    ? ritrattoSvg(f ? f.ico : a.nome, f ? f.foto : null, x, y, s, f ? f.sua : null, f ? f.emoji : null)
    : `<svg class="volto" x="${x}" y="${y}" width="${s}" height="${s}" viewBox="-3 -3 34 34" aria-hidden="true">${voltoDalNome(a.nome)}</svg>`
  const cx = x + s / 2
  // Chi lavora ha la scrivania davanti: il piano, lo schermo e tre tasti che battono.
  const tavolo = p.seduto ? `<rect class="tavolo" x="${cx - 17}" y="${y - 13}" width="34" height="9"/><rect class="schermo" x="${cx - 7}" y="${y - 14.5}" width="14" height="3"/>${k === 'lavoro' || ins ? [0, 1, 2].map((i) => `<rect class="batte b${i}" x="${cx - 6 + i * 5}" y="${y - 8.5}" width="2.5" height="2.5"/>`).join('') : ''}` : ''
  const nuvola = k === 'aspetta' || k === 'errore' ? `<g class="nuvola"><rect x="${x + s - 5}" y="${y - 9}" width="12" height="12"/><text x="${x + s + 1}" y="${y + 0.6}" text-anchor="middle">${k === 'aspetta' ? '?' : '!'}</text></g>` : ''
  const sub = a.subAttivi ? `<g class="subs${a.vecchio !== undefined ? ' vecchi' : ''}">${Array.from({ length: Math.min(a.subAttivi, 3) }, (_, i) => `<circle cx="${x - 5}" cy="${y + 4 + i * 8}" r="2.8"/>`).join('')}${a.subAttivi > 3 ? `<text x="${x - 5}" y="${y + 33}" text-anchor="middle">+${a.subAttivi - 3}</text>` : ''}</g>` : ''
  const ctx = a.esce ? null : ctxDi(a)
  const metro = ctx ? CTX.metroAvatar(ctx, x, y, s) : ''
  const nome = p.seduto ? `<text class="chi" x="${cx}" y="${y + s + 10}" text-anchor="middle">${e(tronca(nomeBreve(a), 9))}</text>${ctx ? CTX.numeroAvatar(ctx, cx, y + s + 19) : ''}` : ''
  const secondi = a.daSecondi ?? (a.da ? (dati.ora - a.da) / 1000 : null)
  const tipo = a.bot ? T.bot.tag : a.agente || T.ufficio.agent
  // Su un server abbinato: il segno sull'angolo in basso a sinistra, su un fondo suo (in basso a destra sta il lucchetto).
  const altrove = nomeServer(a) && !a.esce ? `<g class="srv-m"><rect x="${x - 5}" y="${y + s - 6}" width="11" height="11"/>${suServerSvg(nomeServer(a), x - 3.5, y + s - 4.5, 8)}</g>` : ''
  // Nella sandbox: il lucchetto sull'angolo, che si preme e apre la prova (col numero dei tentativi bloccati).
  const prove = a.esce ? null : a.sbx, pv = prove ? provaInVista(prove) : null
  const bloccati = prove ? prove.reduce((n, pr) => n + pr.bloccati, 0) : 0
  // Su cosa gira (models.js) entra nel fumetto solo con un modello o uno sforzo: la piattaforma da sola è già nella prima riga.
  const dice = [`${a.nome} · ${tipo}`, nomeServer(a) ? T.server.livesOn(nomeServer(a)) : '', a.esce || a.ospite || !(a.modello || a.sforzo) ? '' : suCosaInfo(a, dati.q), a.esce ? T.figlio.gone : ins ? T.stato.both(ins.lavora, ins.aspetta) : `${dici(a.stato)}${secondi === null ? '' : T.tempo.forDur(durata(secondi))}`, pv ? T.sandbox.hover(pv.comando || pv.nome, bloccati) : '', a.stato === 'aspetta te' && a.domanda ? a.domanda : pv ? '' : a.dettaglio, ctx ? CTX.riga1(ctx, a) : '', a.subAttivi ? (a.vecchio !== undefined ? T.fermo.subsThen(plurale(a.subAttivi, ...T.n.subAgent)) : plurale(a.subAttivi, ...T.n.subAgentWorking)) : '', a.vecchio !== undefined && !a.esce ? T.fermo.avatar(Boolean(a.statoVecchio), oraDi(a.vecchio)) : '', a.esce ? '' : a.ospite ? T.sandbox.clickRun : pv ? T.sandbox.clickCardOrLock : T.hover.itsCard]
  const mossa = mossaDi(a, dati)
  const presa = `<rect class="presa" x="${x - 3}" y="${y - (p.seduto ? 15 : 2)}" width="${s + 6}" height="${s + (p.seduto ? 28 : 4)}"/>`
  const lucch = pv ? `<g class="lucch-m${bloccati ? ' blk' : ''}" data-prova="${e(pv.id)}"><rect x="${x + s - 6}" y="${y + s - 7}" width="12" height="12"/>${lucchetto(` x="${x + s - 4}" y="${y + s - 5}" width="8" height="8"`)}<rect class="lampo-b" data-blocchi="${e(pv.id)}" x="${x + s - 6}" y="${y + s - 7}" width="12" height="12"/></g>` : ''
  const cosaApre = a.ospite ? ` data-prova="${e(pv.id)}"${premibile('av:' + a.chiave, T.sandbox.guestAria(a.nome))}` : ` data-scegli="${e(a.chiave)}"${premibile('av:' + a.chiave, T.ufficio.avatarAria(a.nome, tipo, ins ? T.stato.both(ins.lavora, ins.aspetta) : dici(a.stato), stanza.nome))}`
  return `<g class="avatar c-${k}${viva ? ' viva' : ' quieta'}${ins ? ' anche-lavoro' : ''}${a.statoVecchio ? ' stato-vecchio' : ''}${mossa}${dati.scelto === a.chiave ? ' scelto' : ''}"${a.esce ? ' aria-hidden="true"' : cosaApre}${info(dice)}>${tavolo}<rect class="sfondo" x="${x}" y="${y}" width="${s}" height="${s}"/>${faccia}<rect class="anello" x="${x}" y="${y}" width="${s}" height="${s}"/>${metro}${altrove}${nuvola}${sub}${nome}${presa}${lucch}</g>`
}

/**
 * La mappa in uno dei due tagli. Sotto, le stanze: muri, cartellino, porta in basso, pavimento, divano.
 * In mezzo, gli impulsi dei messaggi: una luce che corre tra un bot e gli agenti con cui parla (il bot che tiene la coda e un
 * bot che si sono scritti negli ultimi 15 minuti, un bot e un suo worker al lavoro). Sopra, gli avatar.
 */
function mappa(stanze, largo, dati) {
  const id = largo ? 'ml' : 'ms'
  const pi = pianta(stanze, largo)
  const dove = new Map(), deiBot = new Map()
  for (const st of pi.stanze) {
    for (const p of st.posti) {
      if (p.a.esce) continue
      const centro = [Math.round((p.x + p.lato / 2) * 10) / 10, Math.round((p.y + p.lato / 2) * 10) / 10]
      dove.set(p.a.chiave, centro)
      if (p.a.bot && !deiBot.has(p.a.nome.toLowerCase())) deiBot.set(p.a.nome.toLowerCase(), centro)
    }
  }
  const f = flusso(dati.q, dati.ora)
  const fili = []
  const capo = f.diTutti ? null : deiBot.get(String(f.lead).toLowerCase())
  for (const b of f.bot) {
    const suo = deiBot.get(b.nome.toLowerCase())
    if (capo && suo && b.vivo) fili.push([capo, suo, 'vivo', `${f.lead} ↔ ${b.nome}`, T.ufficio.msgActive(plurale(b.msg, ...T.n.message))])
  }
  for (const b of dati.q.bot) {
    const suo = deiBot.get(b.nome.toLowerCase())
    for (const figlio of b.figli || []) {
      const lui = figlio.apri && figlio.apri.terminale ? dove.get(figlio.apri.terminale) : null
      if (suo && lui && (figlio.stato === 'lavoro' || figlio.stato === 'aspetta')) fili.push([suo, lui, figlio.stato === 'aspetta' ? 'aspetta' : 'vivo', `${b.nome} → ${figlio.nome}`, `${TIPO_FIGLIO[figlio.tipo] || T.ufficio.agent} ${STATO_FIGLIO[figlio.stato]}`])
    }
  }
  const impulsi = fili.map(([da, a, tono, chi, cosa]) => {
    const d = `M${da[0]} ${da[1]} L${a[0]} ${a[1]}`
    return `<g class="impulso ${tono}"${info(chi, cosa)} aria-hidden="true"><path class="scia" d="${d}"/></g>`
  }).join('')
  // La luce che percorre la scia sta in uno strato HTML sopra la mappa (la muove il compositore, e l'SVG non si
  // ridisegna): parte e arriva al bordo dei due avatar, sotto i quali prima spariva.
  const luci = fili.map(([da, a, tono]) => {
    const l = Math.hypot(a[0] - da[0], a[1] - da[1]), bordo = Math.min(13, l / 4), r = (v) => Math.round(v * 10) / 10
    if (!l) return ''
    const x = da[0] + ((a[0] - da[0]) / l) * bordo, y = da[1] + ((a[1] - da[1]) / l) * bordo
    return `<i class="pezzo impulso-v ${tono}" data-g="x:${r(x)} y:${r(y)} l:${r(l - 2 * bordo)} a:${r((Math.atan2(a[1] - da[1], a[0] - da[0]) * 180) / Math.PI)}"><i class="punto"></i></i>`
  }).join('')
  const stanza = (st, n) => {
    if (st.recinto) return recinto(st)
    // La stanza recintata non ha un numero: le altre si contano come se non ci fosse.
    n -= pi.stanze.slice(0, n).filter((x) => x.recinto).length
    const porta = st.x + st.w / 2
    const divano = st.yDivano === null ? '' : `<rect class="divano" x="${st.x + 3}" y="${st.yDivano - 1}" width="${st.w - 6}" height="${st.righeDivano * DIVANO.w + 3}"/>`
    return `<g class="stanza-m${st.posti.some((p) => SVEGLIO(p.a)) ? ' viva' : ''}" data-stanza="${e(st.nome)}"><rect class="muro" x="${st.x}" y="${st.y}" width="${st.w}" height="${st.h}"/><rect class="pavimento" x="${st.x + 1}" y="${st.y + 1}" width="${st.w - 2}" height="${st.h - 2}" fill="url(#pav-${id})"/><path class="porta" d="M${porta - 9} ${st.y + st.h} H${porta + 9}"/>${divano}<text class="nome-stanza" x="${st.x + 6}" y="${st.y + 13}">${e(tronca(`${nn(n)} ${st.nome}`, Math.floor((st.w - 30) / 6.9)))}</text><text class="conta-stanza" x="${st.x + st.w - 6}" y="${st.y + 13}" text-anchor="end">${st.posti.filter((p) => !p.a.esce).length}</text></g>`
  }
  // La stanza recintata: muro e, dentro, la rete tratteggiata; niente porta. Il lampo rosso è un rettangolo
  // che si accende e si spegne (solo opacità). Tutta la stanza si preme: apre la prova.
  const recinto = (st) => {
    const pv = provaInVista(st.vive) || st.finite[0], bloccati = st.vive.reduce((x, p) => x + p.bloccati, 0), dentro = st.posti.filter((p) => !p.a.esce).length
    const dice = st.vive.length ? T.sandbox.roomSays(plurale(st.vive.length, ...T.sandbox.run), bloccati ? plurale(bloccati, ...T.sandbox.attempt) : '') : T.sandbox.roomEmpty
    const scritte = st.finite.map((p, i) => `<text class="finita-m" data-prova="${e(p.id)}" x="${st.x + 7}" y="${st.yScritte + i * 13}">${e(tronca(`✓ ${p.nome}${p.bloccati ? ` · ${T.sandbox.blockedN(p.bloccati)}` : ''}`, Math.floor((st.w - 26) / 5.2)))}<tspan class="va"> ›</tspan></text>`).join('')
    return `<g class="stanza-m recinto${st.vive.length ? ' viva' : ''}${pv && dati.prova === pv.id ? ' scelta' : ''}" data-stanza="Sandbox"${pv ? ` data-prova="${e(pv.id)}"${premibile('stanza:sandbox', T.sandbox.roomAria(dice))}${info(T.sandbox.room, dice, st.vive.length ? T.sandbox.roomHover : '', T.sandbox.clickRun)}` : ''}><rect class="muro" x="${st.x}" y="${st.y}" width="${st.w}" height="${st.h}"/><rect class="pavimento" x="${st.x + 1}" y="${st.y + 1}" width="${st.w - 2}" height="${st.h - 2}" fill="url(#pav-${id})"/><rect class="rete" x="${st.x + 3.5}" y="${st.y + 3.5}" width="${st.w - 7}" height="${st.h - 7}"/><rect class="lampo-b" data-blocchi="*" x="${st.x}" y="${st.y}" width="${st.w}" height="${st.h}"/>${lucchetto(` x="${st.x + 7}" y="${st.y + 5.5}" width="10" height="10"`)}<text class="nome-stanza" x="${st.x + 20}" y="${st.y + 14}">${T.sandbox.room}</text><text class="conta-stanza" x="${st.x + st.w - 8}" y="${st.y + 14}" text-anchor="end">${dentro}${bloccati ? `<tspan class="blk"> · ${T.sandbox.blockedN(bloccati)}</tspan>` : ''}</text>${scritte}</g>`
  }
  const tutti = pi.stanze.flatMap((st) => st.posti.map((p) => avatar(p, st, id, dati)))
  const vivi = pi.stanze.flatMap((st) => st.posti.map((p) => avatarVivo(p, dati))).join('')
  const quanti = pi.stanze.reduce((n, st) => n + st.posti.filter((p) => !p.a.esce).length, 0)
  return `<svg class="${largo ? 'largo' : 'stretto'}" viewBox="0 0 ${pi.W} ${pi.H}" role="group" aria-label="${e(T.ufficio.mapAria(plurale(pi.stanze.length, ...T.n.room), plurale(quanti, ...T.n.agent)))}"><defs><pattern id="pav-${id}" width="8" height="8" patternUnits="userSpaceOnUse"><rect class="punto-p" x="3.5" y="3.5" width="1" height="1"/></pattern></defs>${pi.stanze.map(stanza).join('')}${impulsi}${tutti.join('')}</svg><div class="strato sopra ${largo ? 'largo' : 'stretto'}" data-g="w:${pi.W}" aria-hidden="true">${luci}${vivi}</div>`
}

/** La scheda dell'avatar scelto: chi è, cosa sta facendo, le sue statistiche, e il tasto per andare da lui. */
function schedaAgente(a, stanza, dati) {
  const k = a.insieme ? 'aspetta' : chiave(a.stato)
  const bot = a.bot ? dati.q.bot.find((b) => b.nome.toLowerCase() === a.nome.toLowerCase()) : null
  const bersaglio = versoAgente(a, bot)
  const secondi = a.daSecondi ?? (a.da ? (dati.ora - a.da) / 1000 : null)
  const fa = a.stato === 'aspetta te' && a.domanda ? a.domanda : a.dettaglio
  const tipo = cheCosa(a, dati.q)
  const figli = bot && (bot.figli || []).length ? `<p class="muto">${T.hover.startedAgents(plurale(bot.figli.length, ...T.n.agent), contaFigli(bot.figli).parole)}</p>` : ''
  const altro = [a.scheda && a.scheda !== a.nome ? T.ufficio.tab(a.scheda) : '', a.inSfondo ? T.ufficio.inBackground : '', !a.inOrca && !a.bot ? T.ufficio.outsideOrca : ''].filter(Boolean)
  const va = siApre(bersaglio) ? `<button type="button" class="tasto"${azApri(bersaglio)}${a.bot && bot && vaAllaChat(a, bot) ? azScegliChat(bot) : ''}>${a.bot ? T.ufficio.openChat : a.terminale ? T.ufficio.openTerminal : T.ufficio.openInOrca} ›</button>` : `<span class="muto">${T.ufficio.noTab}</span>`
  return `<aside class="scheda-agente box c-${k}${SVEGLIO(a) || a.insieme ? ' acceso' : ''}${a.insieme ? ' anche-lavoro' : ''}" id="scheda-agente" aria-label="${e(a.nome)}"><span class="tag">${e(tipo)} · ${e(stanza)}</span><button type="button" class="chiudi" data-scegli="" data-k="scheda:chiudi" aria-label="${T.ufficio.closeCard}" title="${T.ufficio.close}">✕</button>
    <div class="chi">${ritratto({ nome: a.nome, bot: a.bot, ...dati.fotoBot.get(a.nome.toLowerCase()), ...cartDi(a, dati.q), sbx: a.sbx, ctx: ctxDi(a) })}<div><div class="nome taglia">${suServer(a)}${e(nomeBreve(a))}</div>${numeroCtx(a, 'div')}${a.insieme ? `<div class="s">${dueSegni(a.insieme)}</div>` : `<div class="s c-${k}">${segno(k)} ${e(dici(a.stato))}${secondi === null ? '' : T.tempo.forDur(durata(secondi))}${a.statoVecchio ? ` · ${T.fermo.notUpdated}` : ''}</div>`}${suCosa(a, dati.q)}${tastiSandbox(a.sbx, 'scheda')}${fa ? `<div class="fa">${e(fa)}</div>` : `<div class="fa muto">${T.ufficio.nothingToReport}</div>`}</div></div>
    ${statistiche(a, dati.ora)}${figli}${altro.length ? `<p class="meta">${altro.map((t) => `<span>${e(t)}</span>`).join('')}</p>` : ''}
    <p class="azioni">${va}</p></aside>`
}

// ---------- Incroci ----------
export function incroci(q) {
  if (!q.fonti.incrociDisponibili) {
    return `<div class="esito box acceso c-errore"><div><h3 class="t">${segno('errore')} ${T.incroci.unavailable}</h3>
      <p class="muto">${q.fonti.motore.spento ? T.incroci.needFile : T.incroci.notUpdated(q.fonti.motore.errore ? e(q.fonti.motore.errore) : '')}</p></div></div>`
  }
  const gettone = (a) => `<span class="gettone c-${chiave(a.stato)}"><i class="pallino"></i>${e(a.agente)}<span class="muto">${e(a.progetto)}</span></span>`
  const zona = (z) => `<div class="zona"><span class="mono">${e(z.percorso)}</span><div class="chi">${z.agenti.map(gettone).join('')}</div></div>`
  const condivise = q.zone.filter((z) => z.agenti.length > 1), soli = q.zone.filter((z) => z.agenti.length === 1)
  const n = q.incroci.length
  return `<div class="esito box ${n ? 'acceso c-aspetta' : 'tratt c-quieto'}">
      <div><h3 class="t">${n ? segno('aspetta') + ' ' : ''}${n ? T.incroci.rightNow(plurale(n, ...T.n.overlap)) : T.incroci.none}</h3>
      <p class="muto">${n ? T.incroci.decide : T.incroci.noneDetail}</p></div></div>
    ${n ? `<h2>${T.incroci.overlaps}</h2>${q.incroci.map((x) => `<div class="zona box acceso c-aspetta"><div><b class="t">${segno('aspetta')} ${e(x.tipo)}</b> <span class="mono">${e(x.percorso)}</span></div><div class="chi">${x.agenti.map((a) => `<span class="gettone c-aspetta"><i class="pallino"></i>${e(a)}</span>`).join('')}</div></div>`).join('')}` : ''}
    <h2>${T.incroci.shared} <small>${T.incroci.sharedHint}</small></h2>
    ${condivise.map(zona).join('') || `<p class="niente">${T.incroci.noShared}</p>`}
    <h2>${T.incroci.single} <small>${T.incroci.singleHint}</small></h2>
    ${soli.map(zona).join('') || `<p class="niente">${T.incroci.noOther}</p>`}
    ${comeSiLegge(T.incroci.rule)}`
}

// ---------- Review: conversazioni in attesa, in corso, completate ----------

export const REV_TUTTO = { host: '__all__', workspace: '__all__' }

function rvNorm(filtro) {
  return { host: filtro?.host || '__all__', workspace: filtro?.workspace || '__all__' }
}

function rvInScope(host, workspace, filtro) {
  return (filtro.host === '__all__' || host === filtro.host) && (filtro.workspace === '__all__' || workspace === filtro.workspace)
}

/** Le card della revisione filtrate per host e workspace, divise per stato. */
export function revisioneFiltrata(snap, filtro = REV_TUTTO) {
  const f = rvNorm(filtro)
  const cards = (snap?.cards ?? []).filter((c) => rvInScope(c.host, c.workspace, f))
  return {
    cards,
    waiting: cards.filter((c) => c.bucket === 'review'),
    working: cards.filter((c) => c.bucket === 'working'),
    done: cards.filter((c) => c.bucket === 'done')
  }
}

export function rigaInScope(row, filtro = REV_TUTTO) {
  const f = rvNorm(filtro)
  if (f.host !== '__all__' && row.host !== f.host) return false
  if (f.workspace !== '__all__') {
    const nomi = [row.workspace, row.workspaceName].filter(Boolean)
    if (!nomi.includes(f.workspace)) return false
  }
  return true
}

export const rigaPronta = (row) => row.section === 'attention' && !row.confirmed && !row.lost
export const rigaLavoro = (row) => row.section === 'working' && !row.confirmed && !row.lost
export const rigaUrgente = (row) => rigaPronta(row) && ['blocked', 'failed', 'overdue-pending'].includes(row.ticketStatus)
export const rigaVisibile = (row) => rigaPronta(row) || rigaLavoro(row)

/** Le righe Runs che il pannello mostra, con gli stessi filtri del worker. */
export function runsVisibili(rows, f = {}) {
  const scope = { host: f.host || '__all__', workspace: f.workspace || '__all__' }
  const includeHistory = f.includeHistory === true || f.status === 'history' || f.status === 'completed'
  const needle = String(f.query || '').trim().toLowerCase()
  return (rows ?? []).filter((row) => {
    if (!rigaInScope(row, scope)) return false
    if (f.project && f.project !== '__all__' && row.project !== f.project) return false
    if (f.agent && f.agent !== '__all__' && row.agent !== f.agent) return false
    if (f.status && f.status !== '__all__') {
      if (f.status === 'attention') {
        if (!rigaPronta(row)) return false
      } else if (f.status === 'active') {
        if (!rigaLavoro(row) || !['pending', 'ready', 'dispatched'].includes(row.ticketStatus)) return false
      } else if (f.status === 'urgent') {
        if (!rigaUrgente(row)) return false
      } else if (f.status === 'history') {
        if (row.section !== 'history') return false
      } else if (f.status === 'run') {
        if (row.kind !== 'run') return false
      } else if (row.ticketStatus !== f.status) return false
    }
    if (!includeHistory && row.section === 'history') return false
    if (needle) {
      const paglia = [
        row.title,
        row.summary,
        row.spec,
        row.result,
        row.runName,
        row.objective,
        row.agent,
        row.workspaceName,
        row.projectName,
        row.status,
        ...(row.messages ?? []).map((m) => `${m.subject} ${m.body}`)
      ]
        .join(' ')
        .toLowerCase()
      if (!paglia.includes(needle)) return false
    }
    return true
  })
}

/** Raggruppa le righe Runs per Run, progetto, workspace o agente. */
export function raggruppaRighe(rows, modo = 'run') {
  const gruppi = new Map()
  for (const row of rows) {
    const chiave = modo === 'project' ? row.project || '__none__' : modo === 'workspace' ? row.workspace || '__none__' : modo === 'agent' ? row.agent || '__none__' : row.runId
    const nome =
      modo === 'project'
        ? row.projectName || 'Unassigned project'
        : modo === 'workspace'
          ? row.workspaceName || 'Ungrouped workspace'
          : modo === 'agent'
            ? row.agent || 'Unspecified agent'
            : row.runName || row.runId
    const g = gruppi.get(chiave)
    if (g) g.rows.push(row)
    else gruppi.set(chiave, { key: chiave, name: nome, rows: [row] })
  }
  return [...gruppi.values()].sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name))
}

/** I conteggi della stessa visibilità: host/workspace, esclusi storia, persi, conferme e pulizie. */
export function contiCombinati(snap, rows, filtro = REV_TUTTO, opzioni = {}) {
  const f = rvNorm(filtro)
  const rv = revisioneFiltrata(snap, f)
  const visibili = runsVisibili(rows, { host: f.host, workspace: f.workspace, project: opzioni.project, agent: opzioni.agent, query: opzioni.query, includeHistory: false })
  const pronte = visibili.filter(rigaPronta)
  const lavoro = visibili.filter(rigaLavoro)
  const urgenti = visibili.filter(rigaUrgente)
  const urgentiCard = rv.waiting.filter((c) => c.needsDecision)
  const tuttiRuns = runsVisibili(rows, { host: '__all__', workspace: '__all__', includeHistory: false, project: opzioni.project, agent: opzioni.agent, query: opzioni.query })
  const tutteCard = revisioneFiltrata(snap, REV_TUTTO).waiting.filter((c) => c.needsDecision)
  const urgentiTutti = tuttiRuns.filter(rigaUrgente).length + tutteCard.length
  const urgent = urgenti.length + urgentiCard.length
  return {
    review: rv.waiting.length,
    runTickets: pronte.length,
    todo: rv.waiting.length + pronte.length,
    urgent,
    otherUrgent: Math.max(0, urgentiTutti - urgent),
    working: rv.working.length + lavoro.length,
    workingReview: rv.working.length,
    workingRuns: lavoro.length,
    done: rv.done.length,
    shown: rv.waiting.length + rv.working.length + pronte.length + lavoro.length
  }
}

/** I numeri sulle schede Review e Runs, dalla stessa visibilità del pannello. */
export function contiRevisioneElenco(snap, rows, filtro = REV_TUTTO) {
  const c = contiCombinati(snap, rows, filtro)
  return { review: c.review + c.workingReview, runs: c.runTickets + c.workingRuns, urgent: c.urgent }
}

const TICKET_LABEL = (s) => {
  const r = T.runs
  switch (s) {
    case 'blocked':
      return r.blocked
    case 'failed':
      return r.failed
    case 'overdue-pending':
      return r.overdue
    case 'unanswered':
      return r.unanswered
    case 'no-router':
      return r.noRouter
    case 'completed':
      return r.completed
    case 'cancelled':
      return r.completed
    case 'pending':
      return r.pending
    case 'ready':
    case 'dispatched':
      return r.active
    default:
      return s
  }
}

const tempoBreve = (ms, ora) => (ms ? fa(ms, ora) : '')

function filtriScope(hosts, workspaces, filtro, attrs) {
  const f = rvNorm(filtro)
  const opzioniHost = [`<option value="__all__"${f.host === '__all__' ? ' selected' : ''}>${e(T.revisione.allHosts)}</option>`]
    .concat((hosts ?? []).map((h) => `<option value="${e(h.key)}"${f.host === h.key ? ' selected' : ''}>${e(h.name || h.key)}${h.error ? ` · ${e(h.error)}` : ''}</option>`))
    .join('')
  const nomiWs = []
  for (const w of workspaces ?? []) {
    if (f.host !== '__all__' && w.host && w.host !== f.host) continue
    if (!nomiWs.includes(w.name)) nomiWs.push(w.name)
  }
  const opzioniWs = [`<option value="__all__"${f.workspace === '__all__' ? ' selected' : ''}>${e(T.revisione.allWorkspaces)}</option>`]
    .concat(nomiWs.map((n) => `<option value="${e(n)}"${f.workspace === n ? ' selected' : ''}>${e(n)}</option>`))
    .join('')
  return `<label class="rev-filtro"><span>${e(T.revisione.filterHost)}</span><select ${attrs.host} aria-label="${e(T.revisione.filterHost)}">${opzioniHost}</select></label><label class="rev-filtro"><span>${e(T.revisione.filterWorkspace)}</span><select ${attrs.workspace} aria-label="${e(T.revisione.filterWorkspace)}">${opzioniWs}</select></label>`
}

function testataRevisione(q, stato) {
  const f = rvNorm(stato.filtro)
  const hosts = stato.hosts || stato.revisione?.hosts || []
  const workspaces = stato.revisione?.workspaces || []
  const conti = contiCombinati(stato.revisione, stato.rows, f)
  const badge = (vista, filtro, n, testo, tono = '') =>
    n > 0 || filtro === ''
      ? `<button type="button" class="badge-rev ${tono}" data-vista="${vista}"${filtro ? (vista === 'revisione' ? ` data-rev-sezione="${filtro}"` : ` data-runs-filtro-stato="${filtro}"`) : ''}${filtro === '' ? ' data-rev-tutto="1"' : ''} aria-label="${e(testo)}"><b>${n}</b> ${e(testo)}</button>`
      : ''
  const altri = conti.otherUrgent
    ? `<p class="rev-altri">${e(T.revisione.otherUrgent(conti.otherUrgent))} <button type="button" class="tasto" data-rev-tutto="1">${e(T.revisione.showAll)}</button></p>`
    : ''
  return `<section class="rev-testa box">
    <div class="rev-badges" aria-label="${e(T.runs.runsAria)}">
      <button type="button" class="badge-rev" data-vista="revisione" data-rev-sezione="review" title="${e(T.revisione.waiting)}"><b>${conti.review}</b> ${e(T.revisione.waiting)}</button>
      <button type="button" class="badge-rev ${conti.runTickets ? 'ambra' : ''}" data-vista="runs" data-runs-filtro-stato="attention" title="${e(T.runs.pending)}"><b>${conti.runTickets}</b> ${e(T.runs.pending)}</button>
      <button type="button" class="badge-rev ${conti.urgent ? 'rosso' : ''}" data-vista="runs" data-runs-filtro-stato="urgent" title="${e(T.runs.urgent)}"><b>${conti.urgent}</b> ${e(T.runs.urgent)}</button>
      <button type="button" class="badge-rev" data-vista="runs" data-runs-filtro-stato="active" title="${e(T.revisione.working)}"><b>${conti.working}</b> ${e(T.revisione.working)}</button>
      <span class="muto rev-tot">${e(T.revisione.toReview(conti.todo, conti.review, conti.runTickets))}</span>
    </div>
    <div class="rev-filtri">${filtriScope(hosts, workspaces, f, { host: 'data-rev-filtro-host', workspace: 'data-rev-filtro-workspace' })}</div>
    ${altri}
  </section>`
}

function schedaRevisione(c, ctx) {
  const ora = ctx.ora
  const aperta = (ctx.espansi || []).includes(c.id)
  const dett = (ctx.dettagli || {})[c.id]
  const esito = (ctx.esiti || {})[c.id]
  const rispondo = ctx.rispondi === c.id
  const k = c.needsDecision ? 'aspetta' : c.bucket === 'working' ? 'lavoro' : c.bucket === 'done' ? 'finito' : 'fermo'
  const tag = []
  if (c.isBotChat) tag.push(T.revisione.fromBot)
  if (c.needsDecision) tag.push(T.revisione.needsYou)
  if (c.waitingForChildren) tag.push(T.revisione.workingForChildren)
  if (c.delegatedReviewerName) tag.push(T.revisione.delegated(c.delegatedReviewerName))
  const azioni = [
    c.bucket === 'review' ? `<button type="button" class="tasto" data-rev-azione="completa" data-rev-id="${e(c.id)}">${e(T.revisione.confirm)}</button>` : '',
    c.bucket === 'done' ? `<button type="button" class="tasto" data-rev-azione="riapri" data-rev-id="${e(c.id)}">${e(T.revisione.reopen)}</button>` : '',
    c.kind === 'chat' || c.isBotChat ? `<button type="button" class="tasto" data-rev-apri-rispondi="${e(c.id)}">${e(T.revisione.reply)}</button>` : '',
    `<button type="button" class="tasto" data-rev-azione="apri" data-rev-id="${e(c.id)}">${e(T.revisione.open)} ›</button>`,
    `<button type="button" class="tasto" data-rev-espandi="${e(c.id)}">${e(aperta ? T.revisione.collapse : T.revisione.expand)}</button>`
  ].filter(Boolean)
  const dettaglio = !aperta
    ? ''
    : `<div class="rev-dettaglio">${dett?.stato === 'carico' ? `<p class="muto">${e(T.revisione.detailLoading)}</p>` : dett?.stato === 'errore' ? `<p class="muto c-errore">${e(T.revisione.detailFailed(dett.errore || T.pannello.errorWord))}</p>` : `<pre class="rev-testo">${e(dett?.testo || c.replyPreview || T.revisione.noReply)}</pre>`}</div>`
  const modulo = rispondo
    ? `<div class="rev-risposta"><textarea data-rev-testo="${e(c.id)}" rows="3" placeholder="${e(T.revisione.replyPlaceholder)}"></textarea><p class="muto">${e(T.revisione.replyHint)}</p><p class="azioni"><button type="button" class="tasto" data-rev-invia="${e(c.id)}">${e(T.revisione.send)}</button><button type="button" class="tasto" data-rev-annulla="${e(c.id)}">${e(T.revisione.cancel)}</button></p></div>`
    : ''
  const feedback = esito ? `<p class="rev-esito ${esito.stato === 'ok' ? 'c-verde' : esito.stato === 'attesa' ? 'muto' : 'c-errore'}">${e(esito.testo)}</p>` : ''
  return `<article class="rev-card c-${k}" data-rev-card="${e(c.id)}" aria-label="${e(T.revisione.cardAria(c.title))}">
    <div class="rev-card-testa">
      <span class="segno c-${k}" aria-hidden="true">${k === 'aspetta' ? '⚠\uFE0E' : k === 'lavoro' ? '/' : k === 'finito' ? '✓' : '·'}</span>
      <b class="rev-titolo">${e(c.title)}</b>
      <span class="rev-agente">${e(c.agent || '')}</span>
    </div>
    <p class="rev-meta">${e(c.workspace || '—')}${c.hostName && c.host !== 'local' ? ` · ${e(c.hostName)}` : ''}${c.env === 'local' || !c.env ? '' : ` · ${e(c.env)}`} · ${e(tempoBreve(c.updatedAt, ora))}</p>
    ${tag.length ? `<p class="rev-tag">${tag.map((t) => `<span>${e(t)}</span>`).join('')}</p>` : ''}
    ${ctx.mostraUltimaRisposta !== false && c.replyPreview ? `<p class="rev-anteprima">${e(c.replyPreview)}</p>` : ''}
    ${dettaglio}
    ${modulo}
    ${feedback}
    <p class="azioni">${azioni.join('')}</p>
  </article>`
}

function sezioneRevisione(nome, elenco, ctx, vuoto) {
  const cards = elenco.map((c) => schedaRevisione(c, ctx)).join('')
  return `<section class="rev-sezione" data-rev-sezione-corpo="${nome}">
    <h2>${e(nome)} <small>${elenco.length}</small></h2>
    ${cards || `<p class="niente">${e(vuoto)}</p>`}
  </section>`
}

export function revisione(q, ora, stato) {
  const s = stato || {}
  const snap = s.revisione || null
  if (!snap) return `<p class="scheletro">${e(T.revisione.empty)}</p>`
  const f = rvNorm(s.filtro)
  const rv = revisioneFiltrata(snap, f)
  const mostraDone = s.mostraCompletati === true
  const ctx = {
    ora,
    espansi: s.espansi || [],
    dettagli: s.dettagli || {},
    rispondi: s.rispondi || '',
    esiti: s.esiti || {},
    mostraUltimaRisposta: s.mostraUltimaRisposta
  }
  const scelta = s.sezione || ''
  const sezioni = []
  if (!scelta || scelta === 'review') sezioni.push(sezioneRevisione(T.revisione.waiting, rv.waiting, ctx, T.revisione.noneWaiting))
  if (!scelta || scelta === 'working') sezioni.push(sezioneRevisione(T.revisione.working, rv.working, ctx, T.revisione.noneWorking))
  if (mostraDone && (!scelta || scelta === 'done')) sezioni.push(sezioneRevisione(T.revisione.done, rv.done, ctx, T.revisione.noneDone))
  const avvisi = (snap.warnings || []).map((w) => `<p class="muto">${e(w)}</p>`).join('')
  const toggle = `<p class="rev-azioni-vista"><button type="button" class="tasto" data-rev-corpo-done="1">${e(mostraDone ? T.revisione.hideDone : T.revisione.showDone)}</button><span class="muto">${e(T.revisione.counts(rv.waiting.length, rv.working.length, rv.done.length))}</span></p>`
  const chip = (sez, testo) => `<button type="button" class="tasto ${!scelta || scelta === sez ? 'scelto' : ''}" data-rev-sezione="${sez}">${e(testo)}</button>`
  const scelte = scelta
    ? `<p class="rev-sezioni">${chip('', T.runs.all)} ${chip('review', T.revisione.waiting)} ${chip('working', T.revisione.working)} ${mostraDone ? chip('done', T.revisione.done) : ''}</p>`
    : ''
  return `${testataRevisione(q, { ...s, revisione: snap, rows: s.rows || [] })}
    <p class="nota">${e(T.revisione.intro)}</p>
    ${avvisi}
    ${scelte}
    ${toggle}
    ${sezioni.join('')}`
}

// ---------- Runs: Run e 工单 ----------

function rigaFeedback(rowId, ctx) {
  const f = (ctx.feedback || {})[rowId]
  if (!f) return ''
  const testo = f.stato === 'attesa' ? f.testo : f.stato === 'ok' ? `✓ ${f.testo}` : `✗ ${f.testo}`
  return `<p class="runs-feedback ${f.stato === 'ok' ? 'c-verde' : f.stato === 'attesa' ? 'muto' : 'c-errore'}">${e(testo)}</p>`
}

function dettaglioRuns(row, ctx) {
  const d = (ctx.dettagli || {})[row.id]
  if (!d) return ''
  if (d.stato === 'carico') return `<div class="runs-dettaglio"><p class="muto">${e(T.runs.loadingDetail)}</p></div>`
  if (d.stato === 'errore') return `<div class="runs-dettaglio"><p class="muto c-errore">${e(T.runs.resultFailed(d.errore || T.pannello.errorWord))}</p></div>`
  const det = d.dati || d
  const messaggi = (det.messages || [])
    .map(
      (m) =>
        `<li class="runs-msg"><span class="runs-msg-t">${e(m.type || '')} · ${e(m.from || '')}${m.to ? ` → ${e(m.to)}` : ''}${m.unread ? ' · unread' : ''}</span><b>${e(m.subject || '')}</b>${m.body ? `<p>${e(m.body)}</p>` : ''}</li>`
    )
    .join('')
  const worker = (det.workers || [])
    .map((w) => `<li><span class="mono">${e(w.dispatchId || '')}</span> · ${e(T.runs.workerState(w.state, w.liveness))}${w.agent ? ` · ${e(w.agent)}` : ''}${w.terminal ? ` · ${e(w.terminal)}` : ''}</li>`)
    .join('')
  const warn = (det.warnings || []).map((w) => `<p class="muto">${e(w)}</p>`).join('')
  const pulisciUnbound =
    row.runId === 'run_unbound'
      ? `<p class="azioni"><button type="button" class="tasto" data-runs-unbound="1" data-runs-id="${e(row.id)}">${e(T.runs.cleanUnbound)}</button></p>`
      : ''
  return `<div class="runs-dettaglio">
    ${pulisciUnbound}
    ${det.spec ? `<h4>${e(T.runs.spec)}</h4><pre class="runs-pre">${e(det.spec)}</pre>` : ''}
    ${det.result ? `<h4>${e(T.runs.result)}</h4><pre class="runs-pre">${e(det.result)}</pre>` : ''}
    <h4>${e(T.runs.messages)} <small>${(det.messages || []).length}</small></h4>
    ${messaggi ? `<ul class="runs-msgs">${messaggi}</ul>` : `<p class="muto">${e(T.runs.noMessages)}</p>`}
    <h4>${e(T.runs.workers)} <small>${(det.workers || []).length}</small></h4>
    ${worker ? `<ul class="runs-workers">${worker}</ul>` : `<p class="muto">${e(T.runs.noWorkers)}</p>`}
    ${det.text ? `<h4>${e(det.source || T.runs.details)}</h4><pre class="runs-pre runs-storia">${e(det.text)}</pre>` : ''}
    ${det.limited ? `<p class="muto">${e(T.runs.historyLimited)}</p>` : ''}
    ${det.cursor ? `<p><button type="button" class="tasto" data-runs-piu="${e(row.id)}">${e(T.runs.moreHistory)}</button></p>` : ''}
    ${warn}
  </div>`
}

/** Il riquadro di conferma per il mail di `run_unbound`: due strade distinte, «Hide in Regia» e «Clean in Orca». */
function bloccoUnbound(row, ctx) {
  const conferma = ctx.unboundConfirm
  if (!conferma || conferma.host !== row.host || (conferma.runId || 'run_unbound') !== row.runId) return ''
  const run = (ctx.runs || []).find((r) => r.host === row.host && r.runId === row.runId)
  const group = conferma.groupMessages ?? run?.messages?.length ?? row.messages?.length ?? 0
  const total = conferma.totalMessages ?? (ctx.runs || []).filter((r) => r.host === row.host).reduce((n, r) => n + (r.messages?.length || 0), 0)
  const totale = conferma.truncated ? `at least ${total}` : `${total}`
  if (!group && !total) {
    return `<div class="runs-unbound-conferma"><p class="muto">${e(T.runs.unboundNoMessages)}</p><p class="azioni"><button type="button" class="tasto" data-runs-unbound-annulla="1">${e(T.revisione.cancel)}</button></p></div>`
  }
  const conteggi = conferma.truncated
    ? `${group} message(s) in this group; at least ${total} orchestration message(s) across this host.`
    : T.runs.unboundCounts(group, total)
  return `<div class="runs-unbound-conferma">
    <p class="muto">${e(conteggi)}</p>
    <div class="unbound-opzione">
      <p><b>${e(T.runs.unboundHideTitle)}</b> — ${e(T.runs.unboundHideHint(group))}</p>
      <p class="azioni"><button type="button" class="tasto" data-runs-unbound-azione="nascondi">${e(T.runs.unboundHideButton)}</button></p>
    </div>
    <div class="unbound-opzione pericolo">
      <p><b>${e(T.runs.unboundOrcaTitle)}</b> — ${e(T.runs.unboundOrcaWarning(totale, group))}</p>
      <p class="azioni"><button type="button" class="tasto pericolo" data-runs-unbound-azione="azzera">${e(T.runs.unboundCleanButton)}</button> <button type="button" class="tasto" data-runs-unbound-annulla="1">${e(T.revisione.cancel)}</button></p>
    </div>
  </div>`
}

function rigaRuns(row, ctx) {
  const ora = ctx.ora
  const espansa = (ctx.espansi || []).includes(row.id)
  const rispondo = ctx.rispondi === row.id
  const k = rigaUrgente(row) ? 'errore' : rigaPronta(row) ? 'aspetta' : rigaLavoro(row) ? 'lavoro' : 'finito'
  const unbound = row.runId === 'run_unbound'
  const azioni = []
  azioni.push(`<button type="button" class="tasto" data-runs-espandi="${e(row.id)}">${e(espansa ? T.runs.hideDetails : T.runs.details)}</button>`)
  azioni.push(`<button type="button" class="tasto" data-runs-azione="open" data-runs-id="${e(row.id)}">${e(T.runs.open)} ›</button>`)
  if (unbound) azioni.push(`<button type="button" class="tasto" data-runs-unbound="1" data-runs-id="${e(row.id)}">${e(T.runs.cleanUnbound)}</button>`)
  if (row.messageId) azioni.push(`<button type="button" class="tasto" data-runs-apri-rispondi="${e(row.id)}">${e(T.runs.reply)}</button>`)
  if (row.canReassess && row.ticketStatus !== 'no-router') azioni.push(`<button type="button" class="tasto" data-runs-azione="reassess" data-runs-id="${e(row.id)}">${e(T.runs.reassess)}</button>`)
  if (rigaPronta(row)) azioni.push(`<button type="button" class="tasto" data-rev-azione="completa" data-rev-id="${e(row.id)}">${e(T.runs.confirmDone)}</button>`)
  if (row.confirmed || row.section === 'history') azioni.push(`<button type="button" class="tasto" data-rev-azione="riapri" data-rev-id="${e(row.id)}">${e(T.runs.reopen)}</button>`)
  const modulo = rispondo
    ? `<div class="runs-risposta"><textarea data-runs-testo="${e(row.id)}" rows="3" placeholder="${e(T.runs.replyPlaceholder)}"></textarea><p class="azioni"><button type="button" class="tasto" data-runs-invia="${e(row.id)}">${e(T.runs.send)}</button><button type="button" class="tasto" data-runs-annulla="${e(row.id)}">${e(T.revisione.cancel)}</button></p></div>`
    : ''
  const tag = []
  if (row.lost) tag.push(T.runs.lostTag)
  if (row.confirmed) tag.push(T.runs.confirmedTag)
  if (row.overdue) tag.push(T.runs.overdue)
  if (row.unread) tag.push('unread')
  return `<article class="runs-riga c-${k}${row.lost ? ' persa' : ''}" data-runs-riga="${e(row.id)}">
    <div class="runs-riga-testa">
      <span class="runs-stato">${e(TICKET_LABEL(row.ticketStatus))}</span>
      <b class="runs-titolo">${e(row.title)}</b>
      ${tag.length ? `<span class="runs-tag">${tag.map((t) => `<i>${e(t)}</i>`).join('')}</span>` : ''}
    </div>
    <p class="runs-meta"><span>${e(row.runName || row.runId)}</span><span>${e(row.agent || '')}</span><span>${e(row.workspaceName || row.workspace || '—')}</span>${row.projectName && row.projectName !== row.workspaceName ? `<span>${e(row.projectName)}</span>` : ''}<span>${e(tempoBreve(Date.parse(row.updatedAt) || 0, ora))}</span></p>
    <p class="runs-sommario">${e(row.summary || '')}</p>
    ${rigaFeedback(row.id, ctx)}
    ${unbound ? bloccoUnbound(row, ctx) : ''}
    ${espansa ? dettaglioRuns(row, ctx) : ''}
    ${modulo}
    <p class="azioni">${azioni.join('')}</p>
  </article>`
}

function badgeRuns(stato, filtro, etichetta, valore, tono = '') {
  const attivo = (stato.runsFiltro?.status || '') === valore
  return `<button type="button" class="badge-rev ${tono}${attivo ? ' scelto' : ''}" data-runs-filtro-stato="${e(valore)}"><b>${filtro}</b> ${e(etichetta)}</button>`
}

function saluteRuns(stato, ora) {
  const scan = stato.scan
  const doc = stato.doctor
  const g = (stato.feedback || {}).__globale
  const testoScan = scan
    ? `<p>${e(T.salute.scanAt(new Date(scan.scannedAt).toLocaleString(), scan.reason))}</p><p>${e(T.salute.scanSummary(scan.summary.blocked, scan.summary.unanswered, scan.summary.overduePending, scan.summary.failed, scan.summary.noRouter))}</p><p class="muto">${e(T.salute.scanNotify(scan.notificationCount || 0))}</p>${scan.error ? `<p class="c-errore">${e(T.salute.scanError(scan.error))}</p>` : ''}`
    : `<p class="muto">${e(T.salute.scanNever)}</p>`
  const testDoc = doc
    ? `<p>${e(T.salute.doctorAt(new Date(doc.checkedAt).toLocaleString()))} · ${doc.ok ? '✓' : '✗'} ${e(doc.ok ? T.salute.doctorOk : T.salute.doctorProblems((doc.errors || []).length))}</p>
       <ul class="salute-elenco">
         <li>${e(T.salute.cli)}: ${e(doc.cliVersion || '—')}</li>
         <li>${e(T.salute.runtime)}: ${e(doc.runtimeVersion || '—')}</li>
         <li>${e(T.salute.engines)}: ${e(doc.manifest?.engines || '—')} (${e(doc.manifest?.version || '—')})</li>
         <li>${e(T.salute.storage)}: ${e(String(doc.storage?.schemaVersion ?? '—'))} / ${e(String(doc.storage?.supported ?? '—'))}</li>
         <li>${e(T.salute.hostApi)}: ${e(doc.host?.missing?.length ? T.salute.hostMissing(doc.host.missing.length) : 'ok')}</li>
       </ul>
       ${(doc.errors || []).length ? `<p class="c-errore">${e(T.salute.errors)}: ${doc.errors.map(e).join('; ')}</p>` : ''}
       ${(doc.warnings || []).length ? `<p class="muto">${e(T.salute.warnings)}: ${doc.warnings.map(e).join('; ')}</p>` : ''}`
    : `<p class="muto">${e(T.salute.doctorNever)}</p>`
  const feedback = g ? `<p class="muto">${e(g.testo)}</p>` : ''
  return `<details class="salute box" data-salute>
    <summary>${e(T.salute.title)}</summary>
    <div class="salute-corpo">
      <h3>${e(T.salute.scanTitle)}</h3>
      ${testoScan}
      <h3>${e(T.salute.doctorTitle)}</h3>
      ${testDoc}
      ${feedback}
      <p class="azioni"><button type="button" class="tasto" data-runs-scan="1">${e(T.runs.scan)}</button><button type="button" class="tasto" data-runs-doctor="1">${e(T.runs.doctor)}</button><button type="button" class="tasto" data-runs-pulisci="1">${e(T.runs.clean)}</button></p>
    </div>
  </details>`
}

export function runs(q, ora, stato) {
  const s = stato || {}
  const snap = s.runs || null
  const rows = s.rows || []
  const f = rvNorm(s.filtro)
  const fr = { host: f.host, workspace: f.workspace, project: s.runsFiltro?.project || '__all__', agent: s.runsFiltro?.agent || '__all__', query: s.runsFiltro?.query || '', status: s.runsFiltro?.status || '', includeHistory: s.runsFiltro?.storico === true }
  const baseScope = runsVisibili(rows, { host: f.host, workspace: f.workspace, project: fr.project, agent: fr.agent, query: fr.query, includeHistory: true })
  const visibili = runsVisibili(rows, fr)
  const pronte = baseScope.filter(rigaPronta)
  const lavoro = baseScope.filter(rigaLavoro)
  const urgenti = pronte.filter(rigaUrgente)
  const completate = baseScope.filter((r) => r.ticketStatus === 'completed' && !r.lost)
  const altri = baseScope.filter((r) => r.section === 'history').length
  const ctx = {
    ora,
    espansi: s.espansiRuns || [],
    dettagli: s.dettagliRuns || {},
    rispondi: s.rispondiRuns || '',
    feedback: s.feedbackRuns || {},
    runs: snap?.runs || [],
    unboundConfirm: s.unboundConfirm || null
  }
  const gruppi = raggruppaRighe(visibili, s.runsFiltro?.gruppo || 'run')
  const progetti = [...new Set(baseScope.map((r) => r.project).filter(Boolean))].sort()
  const agenti = [...new Set(baseScope.map((r) => r.agent).filter(Boolean))].sort()
  const opz = (v, etichetta, sel) => `<option value="${e(v)}"${v === sel ? ' selected' : ''}>${e(etichetta)}</option>`
  const filtroProgetto = `<label class="rev-filtro"><span>${e(T.runs.project)}</span><select data-runs-filtro-progetto aria-label="${e(T.runs.selectLabel(T.runs.project))}">${opz('__all__', T.runs.all, fr.project)}${progetti.map((p) => opz(p, p, fr.project)).join('')}</select></label>`
  const filtroAgente = `<label class="rev-filtro"><span>${e(T.runs.agent)}</span><select data-runs-filtro-agente aria-label="${e(T.runs.selectLabel(T.runs.agent))}">${opz('__all__', T.runs.all, fr.agent)}${agenti.map((a) => opz(a, a, fr.agent)).join('')}</select></label>`
  const gruppiScelta = ['run', 'project', 'workspace', 'agent'].map((m) => opz(m, T.runs[m === 'run' ? 'groupRun' : m === 'project' ? 'groupProject' : m === 'workspace' ? 'groupWorkspace' : 'groupAgent'], s.runsFiltro?.gruppo || 'run')).join('')
  const filtroGruppo = `<label class="rev-filtro"><span>${e(T.runs.group)}</span><select data-runs-gruppo aria-label="${e(T.runs.groupLabel)}">${gruppiScelta}</select></label>`
  const storico = s.runsFiltro?.storico === true
  const cache = snap?.cache
  const hintCache = cache?.truncated ? `<p class="muto">${e(T.runs.cacheHint(cache.shownRuns ?? snap.runs.length, cache.totalRuns ?? snap.runs.length))}</p>` : ''
  const avvisi = (snap?.warnings || s.warnings || []).map((w) => `<p class="muto">${e(w)}</p>`).join('')
  const elenco = visibili.length
    ? gruppi
        .map(
          (g) => {
            const primo = g.rows[0]
            const pulisciGruppo =
              primo && primo.runId === 'run_unbound'
                ? ` <button type="button" class="tasto mini" data-runs-unbound="1" data-runs-host="${e(primo.host)}" data-runs-run="run_unbound" data-runs-id="${e(primo.id)}">${e(T.runs.cleanUnbound)}</button>`
                : ''
            return `<section class="runs-gruppo"><h2>${e(g.name)} <small>${g.rows.length}</small>${pulisciGruppo}</h2>${g.rows.map((r) => rigaRuns(r, ctx)).join('')}</section>`
          }
        )
        .join('')
    : `<p class="niente">${e(T.runs.empty)}</p>`
  const hiddenHint = `<p class="runs-azioni-elenco">${!storico && altri > 0 ? `<span class="muto">${e(T.runs.hiddenCount(altri))}</span> ` : ''}<button type="button" class="tasto" data-runs-storico="1">${e(storico ? T.runs.hideHistory : T.runs.showHistory)}</button> <button type="button" class="tasto" data-runs-pulisci="1">${e(T.runs.clean)}</button></p>`
  const stats = snap?.stats
  const gruppiCompletati = stats && stats.completedTasks > 0
    ? `<details class="runs-completati box"><summary>${e(T.runs.completedTasks(stats.completedTasks))}</summary><div class="runs-gruppi-completati">${[
        ['byRun', T.runs.completedByRun],
        ['byProject', T.runs.completedByProject],
        ['byWorkspace', T.runs.completedByWorkspace],
        ['byAgent', T.runs.completedByAgent]
      ]
        .map(([chiave, etichetta]) => {
          const gruppi = stats[chiave] || []
          return `<div><h4>${e(etichetta)}</h4>${gruppi.length ? `<ul>${gruppi.map((g) => `<li><span>${e(g.label)}</span><b>${g.count}</b></li>`).join('')}</ul>` : `<p class="muto">—</p>`}</div>`
        })
        .join('')}</div></details>`
    : ''
  return `${testataRevisione(q, { ...s, rows })}
    <p class="nota">${e(T.runs.intro)}</p>
    <div class="runs-badges" aria-label="${e(T.runs.runsAria)}">
      ${badgeRuns(s, pronte.length, T.runs.pending, 'attention')}
      ${badgeRuns(s, urgenti.length, T.runs.urgent, 'urgent', 'rosso')}
      ${badgeRuns(s, lavoro.length, T.runs.active, 'active')}
      ${badgeRuns(s, pronte.filter((r) => r.ticketStatus === 'blocked').length, T.runs.blocked, 'blocked')}
      ${badgeRuns(s, pronte.filter((r) => r.ticketStatus === 'failed').length, T.runs.failed, 'failed')}
      ${badgeRuns(s, pronte.filter((r) => r.ticketStatus === 'overdue-pending').length, T.runs.overdue, 'overdue-pending')}
      ${badgeRuns(s, pronte.filter((r) => r.ticketStatus === 'unanswered').length, T.runs.unanswered, 'unanswered')}
      ${badgeRuns(s, pronte.filter((r) => r.ticketStatus === 'no-router').length, T.runs.noRouter, 'no-router')}
      ${badgeRuns(s, baseScope.filter((r) => r.kind === 'run').length, T.runs.runOnly, 'run')}
      ${badgeRuns(s, completate.length, T.runs.completed, 'completed')}
      <button type="button" class="badge-rev${storico ? ' scelto' : ''}" data-runs-storico="1"><b>${altri}</b> ${e(storico ? T.runs.hideHistory : T.runs.showHistory)}</button>
    </div>
    <div class="runs-filtri">
      ${filtriScope(s.hosts || snap?.hosts || [], s.revisione?.workspaces || [], f, { host: 'data-rev-filtro-host', workspace: 'data-rev-filtro-workspace' })}
      ${filtroProgetto}${filtroAgente}${filtroGruppo}
      <label class="rev-filtro rev-cerca"><span>${e(T.runs.search)}</span><input data-runs-query value="${e(fr.query)}" type="search" placeholder="${e(T.runs.search)}" aria-label="${e(T.runs.searchAria)}"></label>
    </div>
    ${hiddenHint}${hintCache}${rigaFeedback('__unbound', ctx)}${avvisi}
    ${elenco}
    ${gruppiCompletati}
    ${saluteRuns(s, ora)}`
}

CTX.usa({ azApri, azScegliChat, chiaveIcona, comeSiLegge, dici, durata, e, fa, fornitoreDi, gettoni, gruppiTabellone, info, oraDi, plurale, ritratto, suaDi, vaAllaChat, versoAgente })
