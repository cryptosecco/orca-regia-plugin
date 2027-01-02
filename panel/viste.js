// Le viste del pannello (con le foto profilo e le icone dei bot) come funzioni pure: dal quadro
// del worker a stringhe HTML. Niente DOM e niente `orca` qui dentro: così si provano con `orca plugin test`.
import { EDIZIONE } from './edizione.js'
import * as CTX from './contesto.js'
import { LINGUE, T, lingua } from './testi.js'
import { MARCHI as MARCHI_DI_TUTTI, NOMI_CLI } from './marchi/elenco.js'
import { suCosa, suCosaInfo } from './models.js'
import { conferma as confermaPrimoInvio } from './avvio.js'
import { forma, plurale } from './plurali.js'

// L'avvio guidato (0.12.1), per regia.js.
export * as AVVIO from './avvio.js'

/**
 * Le mascotte che il plugin porta con sé: nessuna, di suo. Quella di un bot arriva dal worker, che la legge
 * dall'Orca di chi usa il plugin, e si mostra come un'immagine sua (vedi `ritratto`).
 */
export const MASCOTTE = EDIZIONE.mascotte || []
export const MARCHI = { ...MARCHI_DI_TUTTI, ...EDIZIONE.marchi }
const { ctxDi, numeroCtx } = CTX
/** La vista Context: i bot e gli agenti dal contesto più pieno. C'è se il file di stato porta il dato (contesto.js). */
export const { contesto } = CTX

/** Il nodo di chi usa il pannello, se edizione.js lo dichiara, con le sue parole nella lingua scelta (`tu.in`). */
const TU = () => (EDIZIONE.tu ? { ...EDIZIONE.tu, ...EDIZIONE.tu.in?.[lingua()] } : null)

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
export const vecchioSu = (x) => (x?.server?.vecchio ? `<span class="non-agg" title="${e(T.server.lastRead(x.server.nome))}">${T.server.old}</span>` : '')
/**
 * Il segno di chi vive su un server Orca abbinato, accanto al nome: due ripiani con la loro spia, la stessa icona
 * («server») che Orca mette accanto ai bot di un altro computer. `x.server` è il server di un bot, o il nome di quello di un agente.
 */
const RIPIANI = '<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><path d="M6 6h.01M6 18h.01"/>'
export const nomeServer = (x) => (typeof x?.server === 'string' ? x.server : x?.server?.nome) || ''
export const suServer = (x) => (nomeServer(x) ? `<span class="su-server" role="img" aria-label="${e(T.server.livesOn(nomeServer(x)))}" title="${e(T.server.livesOn(nomeServer(x)))}"><svg viewBox="0 0 24 24" aria-hidden="true">${RIPIANI}</svg></span>` : '')
/** Il nome accanto al segno: due bot con lo stesso nome su due computer si chiamano «Nome (server)», e col segno la parentesi non serve. */
export const nomeBreve = (x) => {
  const nome = String(x?.nome ?? ''), coda = nomeServer(x) ? ` (${nomeServer(x)})` : ''
  return coda && nome.endsWith(coda) && nome.length > coda.length ? nome.slice(0, -coda.length) : nome
}
/** Il nome del server, scritto. Per chi ascolta lo dice già il segno, o il riquadro: qui è nascosto, o si sentirebbe due volte. */
export const serverScritto = (x) => (nomeServer(x) ? `<span class="srv-nome taglia" aria-hidden="true" title="${e(T.server.livesOn(nomeServer(x)))}">${e(nomeServer(x))}</span>` : '')
/**
 * Il nome di un bot e, se vive su un server abbinato, il segno col nome del server accanto. Se il posto manca si accorcia prima il server.
 * `soloSegno`: il nome del server lo dice già la zona in cui sta il bot, e accanto al nome resta il segno.
 */
export const nomeConServer = (x, classe, tag = 'span', soloSegno = false) =>
  nomeServer(x)
    ? `<${tag} class="${classe} con-srv"><span class="taglia">${e(nomeBreve(x))}</span><span class="srv">${suServer(x)}${soloSegno ? '' : serverScritto(x)}</span></${tag}>`
    : `<${tag} class="${classe} taglia">${e(nomeBreve(x))}</${tag}>`
/** Il bot di un avatar. */
const delBot = (q, a) => (a.bot && q ? q.bot.find((b) => b.nome.toLowerCase() === a.nome.toLowerCase()) : null) ?? null
/** Un avatar porta del suo server solo come lo si chiede (`via`): il nome che gli dà Orca lo sa il bot `b`. */
const colServer = (a, b) => (a.server && b?.server?.via === a.server ? { ...a, server: b.server } : a)
/** Il nome di un agente su una scheda: il server è scritto per un bot; di un altro agente c'è il segno. */
const nomeInScheda = (a, b, classe, tag = 'span') => (a.bot ? nomeConServer(colServer(a, b), classe, tag) : `<${tag} class="${classe} taglia">${suServer(a)}${e(nomeBreve(a))}</${tag}>`)
/** Lo stesso segno dentro un disegno SVG, in un quadrato di lato `s`. */
const suServerSvg = (nome, x, y, s = 11) => (nome ? `<svg class="su-server" x="${x}" y="${y}" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">${RIPIANI}</svg>` : '')
const nonAggiornato = (quando) => `<span class="non-agg" title="${T.fermo.lastValue}">${quando ? T.fermo.notUpdatedSince(oraDi(quando)) : T.fermo.notUpdated}</span>`
const tra = (ms, ora) => (ms ? (ms >= ora ? T.tempo.in(durata((ms - ora) / 1000)) : T.tempo.late) : '')
const due = (n) => String(n).padStart(2, '0')
export const giornoOra = (ms, ora) => {
  if (!ms) return ''
  const d = new Date(ms), oggi = new Date(ora)
  const hm = `${due(d.getHours())}:${due(d.getMinutes())}`
  return d.toDateString() === oggi.toDateString() ? hm : `${T.tempo.date(d.getDate(), d.getMonth())} ${hm}`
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
/**
 * Una tabellina di parole prese da `T`, letta ogni volta che serve: così segue la lingua scelta (testi.js). Le parole
 * di `T` non si tengono in una costante: una stringa non cambia da sola.
 */
const vive = (fai) => new Proxy({}, { get: (_, k) => fai()[k], has: (_, k) => k in fai(), ownKeys: () => Reflect.ownKeys(fai()), getOwnPropertyDescriptor: (_, k) => ({ value: fai()[k], enumerable: true, configurable: true }) })
/** Gli stati viaggiano in italiano nel quadro (sono chiavi); a schermo vanno nella lingua scelta. */
const PAROLE = vive(() => ({ 'al lavoro': T.stato.working, 'aspetta te': T.stato.waitingOnYou, finito: T.stato.done, errore: T.stato.error, fermo: T.stato.idle, previsto: T.stato.planned }))
export const dici = (s) => PAROLE[s] || s
/** Lo stato accanto a quanti lo hanno: «working 5». */
const diciIn = (s, n) => {
  const forme = { 'al lavoro': T.n.working, 'aspetta te': T.n.waitingOnYou, fermo: T.n.idle }[s]
  return forme ? forma(n, ...forme) : dici(s)
}
const stato = (nome, testo) => `<span class="stato ${chiave(nome)}">${segno(chiave(nome))}${e(testo || dici(nome))}</span>`
const STATO_ITEM = vive(() => ({ needs_you: ['aspetta te', T.stato.waitingOnYou], in_progress: ['al lavoro', T.stato.inProgress], done: ['finito', T.stato.closed], closed: ['finito', T.stato.closed], blocked: ['errore', T.stato.blocked], snoozed: ['fermo', T.stato.snoozed], waiting: ['fermo', T.stato.waiting], planned: ['previsto', T.stato.planned] }))
export { plurale }

// ---------- le frasi fisse del worker, nella lingua scelta ----------
// Il worker scrive in inglese le poche frasi che mette nei dati quando non ha di meglio (una richiesta di permesso
// senza testo, un team a cui nessuno ha dato un nome). In un'altra lingua il pannello le riconosce, uguali lettera per
// lettera, e mostra le sue (`T.daWorker`). Quello che scrivono agenti e bot non si tocca mai.
const FRASI_WORKER = { 'Asking for a permission': 'askingPermission', 'Waiting for your answer': 'waitingAnswer', 'its own queue': 'ownQueue' }
const NOMI_TEAM = { 'All bots': 'allBots', 'Other bots': 'otherBots' }
const fraseWorker = (t) => (Object.hasOwn(FRASI_WORKER, t) ? T.daWorker[FRASI_WORKER[t]] : t)
/** Il nome di un team proposto dalla Regia; uno a cui si è messo mano resta com'è. */
const nomeTeam = (t) => (t.origine !== 'auto' ? t.nome : Object.hasOwn(NOMI_TEAM, t.nome) ? T.daWorker[NOMI_TEAM[t.nome]] : /^Team \S/.test(t.nome) ? T.daWorker.teamOf(t.nome.slice(5)) : t.nome)
/** Chi sta lavorando a una voce della coda, come lo scrive il worker: un worker col suo titolo, o un progetto coi suoi agenti. */
function chiLavora(t) {
  const w = /^worker «([\s\S]*)»(?: and (\d+) more)?$/.exec(t)
  if (w) return T.daWorker.workerNamed(w[1], Number(w[2] || 0))
  const p = /^project ([\s\S]*): (\d+) agents?, (?:(\d+) working|idle)$/.exec(t)
  return p ? T.daWorker.projectSummary(p[1], Number(p[2]), Number(p[3] || 0)) : t
}
/** Chi ha scritto un messaggio, quando il worker non ne sa il nome: il ruolo con la parola che mette al suo posto. */
const SENZA_NOME = { 'bot session': 'session', 'coordinatore coordinator': 'coordinator', 'worker worker': 'worker' }
const chiScrive = (x) => (Object.hasOwn(SENZA_NOME, `${x?.ruolo} ${x?.nome}`) ? { ...x, nome: T.daWorker[SENZA_NOME[`${x.ruolo} ${x.nome}`]] } : x)
const conChiLavora = (v) => (typeof v.chi === 'string' && v.chi ? { ...v, chi: chiLavora(v.chi) } : v)
/** Una di quelle frasi fisse, in inglese o già nella lingua scelta: non dice niente di suo. */
export const fraseFissa = (t) => Object.hasOwn(FRASI_WORKER, t) || Object.values(FRASI_WORKER).some((k) => T.daWorker[k] === t)
/** Il quadro con quelle frasi nella lingua scelta. In inglese è il quadro com'è, lo stesso oggetto. */
export function nellaLingua(q) {
  if (!q || lingua() === LINGUE[0]) return q
  return {
    ...q,
    ...(Array.isArray(q.progetti) ? { progetti: q.progetti.map((p) => ({ ...p, agenti: p.agenti.map((a) => (Object.hasOwn(FRASI_WORKER, a.dettaglio) ? { ...a, dettaglio: fraseWorker(a.dettaglio) } : a)) })) } : {}),
    ...(Array.isArray(q.attese) ? { attese: q.attese.map((a) => (Object.hasOwn(FRASI_WORKER, a.titolo) || Object.hasOwn(FRASI_WORKER, a.dove) ? { ...a, titolo: fraseWorker(a.titolo), dove: fraseWorker(a.dove) } : a)) } : {}),
    ...(Array.isArray(q.coda?.voci) ? { coda: { ...q.coda, voci: q.coda.voci.map(conChiLavora), ...(Array.isArray(q.coda.altre) ? { altre: q.coda.altre.map(conChiLavora) } : {}) } } : {}),
    ...(Array.isArray(q.messaggi) ? { messaggi: q.messaggi.map((m) => ({ ...m, da: chiScrive(m.da), a: chiScrive(m.a) })) } : {}),
    ...(Array.isArray(q.team) ? { team: q.team.map((t) => ({ ...t, nome: nomeTeam(t) })) } : {})
  }
}

/** Una spiegazione lunga: resta a un clic, chiusa, invece di occupare la pagina con un paragrafo grigio. */
export const comeSiLegge = (testo) => `<details class="nota"><summary>${T.howToRead}</summary><p>${testo}</p></details>`

/** Il bersaglio di un clic: la cartella, il terminale e, se la cosa sta su un server abbinato, quel server. */
const doveVa = (b) => ({ percorso: b.percorso || null, terminale: b.terminale || null, ...(b.server ? { server: b.server } : {}), ...((b.server || b.chat) && b.bot ? { bot: b.bot } : {}), ...(b.chat && b.bot ? { chat: b.chat } : {}) })
/** C'è dove andare: una cartella, un terminale, un bot di un server abbinato (la sua casa la trova il worker), o una chat di un bot. */
const siApre = (b) => Boolean(b && (b.percorso || b.terminale || (b.bot && (b.server || b.chat))))
/** Attributi di un elemento che, cliccato, porta Orca su una scheda o un terminale. */
export const apri = (bersaglio) =>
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
/**
 * La chat di un bot: la sua casa (~/.orca/bots/<nome>) come spazio di lavoro di Orca e, quando se ne sa l'id, la chat da
 * aprire lì dentro: `chat` (quella di un item) o la sua Home. Con l'id il worker apre proprio quella chat (`bot chats open`);
 * senza, o se Orca non ci riesce, si apre la casa.
 */
export const chatDi = (b, chat = '') => {
  const percorso = b && ((b.sessione && b.sessione.percorso) || b.casaPercorso)
  // Di un bot di un server abbinato va anche l'id: chi apre da fuori di Orca lo trova con quello, e se le schede del server
  // non si sono lette (nessun percorso) la casa la cerca il worker.
  const suo = b?.server?.via ? { server: b.server.via, ...(b.id ? { bot: b.id } : {}) } : {}
  const id = chat || b?.chatHome?.id
  const sua = b?.id && typeof id === 'string' && id ? { bot: b.id, chat: id } : {}
  if (percorso) return { percorso, terminale: null, ...suo, ...sua }
  return suo.bot || sua.chat ? { percorso: null, terminale: null, ...suo, ...sua } : null
}
/** Dove porta un clic su un agente: la chat del suo bot `b`. La casa di un bot senza una sessione aperta vale solo per un agente che non ha un terminale suo. */
export const versoAgente = (a, b) => (b && (b.sessione || !a.terminale) && chatDi(b)) || { percorso: a.cartella, terminale: a.terminale, ...(a.server ? { server: a.server } : {}) }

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

/** Da quanti secondi una fonte deve tacere, con dati buoni a schermo, prima che il pannello lo dica. */
const TACE_DA_S = 60
/**
 * Dopo quanti secondi senza un quadro nuovo si dice «Not updating». Di solito 30. Dove la CLI è lenta un giro dura decine di
 * secondi (`durataGiro`), e il quadro dopo arriva dopo la pausa tra i due giri, che dalla 0.9.8 è lunga quanto un giro
 * (`pausaCli` nel worker), e dopo il giro stesso: dall'inizio di un giro alla fine del successivo passano tre giri. Mai più
 * di cinque minuti: un worker fermo si dice comunque.
 */
const attesaQuadro = (q) => Math.min(300, 30 + (typeof q.durataGiro === 'number' && q.durataGiro > 0 ? Math.round((3 * q.durataGiro) / 1000) : 0))

export function fonti(q, ora) {
  const f = q.fonti
  const righe = []
  const eta = Math.max(0, Math.round((ora - q.quando) / 1000))
  if (eta > attesaQuadro(q)) righe.push(T.fonti.notUpdating(fa(q.quando, ora)))
  // Un giro mancato con dati buoni di pochi secondi fa non è un allarme: lo diventa se dura (`TACE_DA_S`). Senza nessun dato si dice subito.
  if (!f.cli.ok && (!f.cli.quando || (ora - f.cli.quando) / 1000 > Math.max(TACE_DA_S, attesaQuadro(q)))) righe.push(f.cli.quando ? T.fonti.botsCliStale(fa(f.cli.quando, ora)) : f.motore.spento ? T.fonti.botsCliDown : T.fonti.botsCliOnlyState)
  // Un server abbinato acceso nel menu che non risponde si segnala: quello che ha resta com'era.
  // Con «tutti» accesi, uno che non risponde e di cui a schermo non c'è niente (spento, o mai raggiunto) non è un allarme.
  // Una lettura mancata nemmeno: si segnala quando tace da più di un minuto, cioè non ha risposto nemmeno alla riprova.
  const haQualcosa = (via) => q.bot.some((b) => b.server && b.server.via === via)
  const taceDavvero = (s) => typeof s.zittoDa !== 'number' || (ora - s.zittoDa) / 1000 >= TACE_DA_S
  if (f.cli.ok) for (const s of f.cli.server ?? []) if (s.letto && !s.ok && taceDavvero(s) && (haQualcosa(s.via) || (q.serverScelto && q.serverScelto.via) !== '*')) righe.push(T.fonti.serverSilent(s.nome))
  const avvisi = f.cli.ok && f.cli.parziale ? [T.fonti.botsPartial(fa(f.cli.parziale.da, ora), f.cli.parziale.secondi)] : []
  return motoreFermo(q, ora) + righe.map((t) => `<span class="fonte guasto">${segno('errore')}<span>${e(t)}</span></span>`).join('') + avvisi.map((t) => `<span class="fonte avviso">${segno('aspetta')}<span>${e(t)}</span></span>`).join('')
}

/** Di chi è la coda, a parole e già protetta per l'HTML: «Atlas's queue», oppure «the queue» quando è di tutti i bot. */
const laCoda = (c) => (c.diTutti || !c.bot ? T.coda.theQueue : T.coda.botQueue(e(c.bot)))
/** La stessa in testa a un riquadro: «The queue». La seconda lettera è la «о» russa di «очередь». */
const maiuscola = (t) => t.replace(/^[t\u043e]/, (l) => l.toUpperCase())
// ---------- la sandbox degli audit: chi sta eseguendo codice di terzi ----------
// Il dato è locale (i file di stato di ~/orca/sandbox, letti dal worker). Dove la sandbox non c'è il quadro
// non ha `sandbox`, e qui non si disegna niente: nessuna stanza, nessun lucchetto, nessun conteggio.
const lisciaNome = (t) => String(t ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
/** Il lucchetto, disegnato a mano sulla griglia 24×24 delle icone: l'arco a tratto, il corpo pieno. */
const lucchetto = (attributi = '') => `<svg class="lucch-i" viewBox="0 0 24 24" aria-hidden="true"${attributi}><path d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3"/><rect class="p" x="5" y="11" width="14" height="10"/></svg>`
const NOME_PROGRAMMA = { claude: 'Claude Code', codex: 'Codex', gemini: 'Gemini CLI', opencode: 'OpenCode', opencode2: 'OpenCode', 'cursor-agent': 'Cursor', pi: 'Pi', copilot: 'Copilot', dsh: 'DeepSeek Harness', muse: 'Muse', omp: 'OMP' }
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
  const limiti = [p.tempoMax === null ? '' : `${p.tempoMax}${T.tempo.unit.s}`, p.cpuMax === null ? '' : `CPU ${p.cpuMax}${T.tempo.unit.s}`, p.memMaxMb === null ? '' : `${p.memMaxMb} ${T.sandbox.mb}`].filter(Boolean).join(' · ')
  const rete = p.rete ? T.sandbox.netOnly(e(p.dominio || T.sandbox.oneDomain)) : T.sandbox.netClosed
  const dalVivo = viva
    ? rigaStat('', T.sandbox.k.elapsed, p.secondi === null ? (p.stato === 'avvio' ? T.sandbox.startingDots : '') : durata(p.secondi)) + rigaStat('', T.sandbox.k.memory, p.memoriaMb === null ? '' : `${p.memoriaMb} ${T.sandbox.mb}${p.memMaxMb === null ? '' : ` <span class="muto">${T.sandbox.of(p.memMaxMb)}</span>`}`) + rigaStat('', T.sandbox.k.processes, p.processi === null ? '' : String(p.processi))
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
export const FORNITORI = [['claude', 'Claude'], ['openai', 'OpenAI'], ['grok', 'Grok'], ['gemini', 'Gemini'], ['altri', '']]
// «other» è una parola di `T`: si legge ogni volta, nella lingua scelta.
Object.defineProperty(FORNITORI[4], 1, { get: () => T.tabellone.other, enumerable: true })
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
const NOME_FORNITORE = vive(() => Object.fromEntries(FORNITORI.map(([id, nome]) => [id, nome])))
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
    { chiave: 'aspettano', lista: g.aspettano, classe: 'c-aspetta', stato: 'aspetta te', fornitore: '', dice: T.tabellone.areWaiting(plurale(g.aspettano.length, ...T.n.agentIs)), dentro: `<span>${forma(g.aspettano.length, ...T.tabellone.waiting)}</span>` },
    { chiave: 'errori', lista: g.errori, classe: 'c-errore', stato: 'errore', fornitore: '', dice: T.tabellone.inError(plurale(g.errori.length, ...T.n.agent)), dentro: `<span>${forma(g.errori.length, ...T.tabellone.errors)}</span>` }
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
    return `<li><button type="button" class="chi-r c-${chiave(a.stato)}" data-k="chi:${e(a.chiave)}"${azApri(bersaglio)} title="${a.bot ? T.tabellone.openChat : T.tabellone.openTerminal}">${ritratto({ nome: a.nome, bot: a.bot, ico: f ? f.ico : a.nome, foto: f ? f.foto : null, sua: f ? f.sua : null, emoji: f ? f.emoji : null, sbx: sbx.perAgente.get(a.chiave) })}${nomeInScheda(a, f && f.diBot, 'chi-nome')}<span class="chi-dove taglia">${e(a.bot ? T.bot.tag : a.progetto)}${secondi === null ? '' : ` · ${durata(secondi)}`}</span><span class="chi-fa taglia">${fa ? e(fa) : `<span class="muto">${T.tabellone.noDetail}</span>`}</span></button></li>`
  }
  const resto = v.lista.length - QUANTI_IN_ELENCO
  const office = `<button type="button" class="collega" data-vista="ufficio" data-stato="${filtrato ? '' : e(v.stato)}" data-fornitore="${filtrato ? '' : v.fornitore}" data-k="chi:office">${filtrato ? T.tabellone.clearOffice : T.tabellone.showInOffice}</button>`
  return `<div class="tab-chi ${v.classe.split(' ')[0]}" id="tab-chi" role="group" aria-label="${e(v.dice)}"><p class="tab-chi-t"><span>${e(v.dice)}</span>${office}</p><ul>${v.lista.slice(0, QUANTI_IN_ELENCO).map(riga).join('')}</ul>${resto > 0 ? `<p class="muto">${T.tabellone.moreInOffice(resto)}</p>` : ''}</div>`
}

/**
 * Quante cose aspettano una risposta, e quante sono di oggi, nel modo in cui si guarda la Queue: le conta il worker
 * (`coda.conti`), una volta, per la scheda «Queue», la riga in fondo e la barra di stato. Con la fila unica e con la board
 * le righe che aspettano, di tutti i bot più gli agenti fermi; con le corsie le voci che aspettano, anche oltre le cinque
 * di «Decide now».
 */
const contiCoda = (q, modo) => {
  const unica = modo === 'fila' || modo === 'board'
  const c = q.coda.conti && q.coda.conti[unica ? 'fila' : 'corsie']
  if (c && Number.isFinite(c.aspettano) && Number.isFinite(c.oggi)) return c
  // Un quadro che non viene dal worker di adesso (un'anteprima salvata prima della 0.12.5) non ha `conti`: si conta dal
  // quadro come si faceva allora, le righe della fila che aspettano o «Decide now» con gli item di oggi. Mai un numero che manca.
  if (unica) return { aspettano: righeFila(q).filter((r) => r.scheda === 'tu' && !r.mandata).length, oggi: 0 }
  return { aspettano: Array.isArray(q.coda.decidi) ? q.coda.decidi.length : 0, oggi: Number.isFinite(q.coda.oggi) ? q.coda.oggi : 0 }
}

/** La riga in fondo, come la barra di stato della prova 2: il riassunto in una frase. Il primo pezzo porta alla coda. */
export function piede(q, modo = 'corsie') {
  // Gli stessi due numeri della barra di stato, nel modo scelto.
  const unica = modo === 'fila' || modo === 'board'
  const c = contiTabellone(q), { aspettano: n, oggi } = contiCoda(q, modo)
  const coda = n || oggi ? [n ? T.piede.toDecide(n) : '', oggi ? T.piede.today(oggi) : ''].filter(Boolean).join(' · ') : T.piede.nothing
  return `<button type="button" class="vai-coda"${azVai('coda')} title="${T.piede.goTo(unica ? T.coda.theQueue : laCoda(q.coda))}">${coda}</button> · ${plurale(c.agenti, ...T.n.agent)} · ${T.piede.working(c.lavoro)}${q.fonti.motore.spento ? '' : ` · ${plurale(q.incroci.length, ...T.n.overlap)}`}`
}

/** Le schede delle viste, ognuna col suo numero: quello della «Queue» è in ambra se c'è qualcosa che aspetta. */
export function schede(q, modo = 'corsie') {
  const daDecidere = contiCoda(q, modo).aspettano
  return [
    ['panoramica', T.schede.overview, q.bot.length, ''],
    ['coda', T.schede.queue, daDecidere, daDecidere ? 'aspetta' : ''],
    ['flussi', T.schede.flows, q.messaggi.length, ''],
    ['ufficio', T.schede.office, contiTabellone(q).agenti, ''],
    ...CTX.schede(q),
    // Gli incroci li sa solo il file di stato facoltativo: senza, la scheda non c'è.
    ...(q.fonti.motore.spento ? [] : [['incroci', T.schede.overlaps, q.incroci.length, q.incroci.length ? 'aspetta' : '']]),
    // I team e il costruttore della gerarchia, in fondo: il numero è quello che adesso è fuori dalle regole, in ambra se c'è.
    ...(q.bot.length ? [['gerarchia', T.schede.hierarchy, (q.violazioni || []).length, (q.violazioni || []).length ? 'aspetta' : '']] : [])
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
const fotoUmano = (x, y, s, px) => `<g class="ritratto umano" data-foto><image href="${TU().foto(px)}" x="${x}" y="${y}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid slice"/>${icona('·tu', ` x="${x + 4}" y="${y + 4}" width="${s - 8}" height="${s - 8}"`)}<rect class="cornice" x="${x}" y="${y}" width="${s}" height="${s}"/></g>`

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
const MANCA = () => `<span class="manca" title="${T.stat.noData}">${T.stat.missing}</span>`
/** `corto`: il nome da rimettere davanti al valore dove la scheda è stretta e la colonna dei nomi non c'è (regia.css). */
const rigaStat = (classe, nome, valore, corto = '') => `<span class="r ${classe}${valore ? '' : ' vuota'}"><span class="k">${nome}</span><span class="v"${corto ? ` data-corto="${corto}"` : ''}>${valore || MANCA()}</span></span>`
/** Un agente di cui non si sa niente: tutte le righe risultano mancanti. */
const SCONOSCIUTO = { modello: '', sforzo: '', contesto: null, finestra: null, contestoPct: null, cacheScade: null, subAttivi: 0, subConclusi: null }

/** Quante righe di sub-agenti si mostrano su una scheda: oltre, una riga dice quanti altri sono al lavoro. */
const SUB_IN_VISTA = 4
/**
 * I sub-agenti al lavoro, una riga corta per uno sotto il loro numero: cosa sono (tipo o descrizione), e a destra il modello
 * e da quanto girano, quando il file di stato li dà. Niente righe se il file dà solo quanti sono.
 */
function righeSub(a, ora) {
  // Le righe valgono solo insieme al numero: un agente che non ne ha al lavoro non ne mostra.
  const sub = a.subAttivi > 0 && Array.isArray(a.sub) ? a.sub : []
  if (!sub.length) return ''
  const righe = sub.slice(0, SUB_IN_VISTA).map((s) => {
    const dopo = [s.modello ? e(s.modello) : '', typeof s.da === 'number' ? e(durata((ora - s.da) / 1000)) : ''].filter(Boolean).join(' · ')
    return `<span class="r sub-uno"><span class="su taglia" title="${e(s.cosa)}">↳ ${e(s.cosa || T.stat.subAgent)}</span><span class="v">${dopo}</span></span>`
  })
  const altri = Math.max(a.subAttivi || 0, sub.length) - righe.length
  if (altri > 0) righe.push(`<span class="r sub-uno altri"><span class="su">${e(T.stat.subMore(altri))}</span></span>`)
  return righe.join('')
}

/** Lo sforzo a segmenti (▮▮▮▯▯) e in parole. Vuoto: non si sa. */
function segniSforzo(a) {
  const pieni = SFORZI[a.sforzo]
  return a.sforzo ? `${pieni ? `<span class="seg" aria-hidden="true"><b>${'▮'.repeat(pieni)}</b>${'▯'.repeat(5 - pieni)}</span> ` : ''}${e(a.sforzo)}` : ''
}
/**
 * Senza un file di stato: contesto, cache e sub-agenti non li dà nessuno, e le loro righe vuote non si mostrano. Restano
 * modello e sforzo quando li dà la CLI (i worker di orchestrazione), e solo quelli che dà.
 */
const statisticheSenzaStato = (a) =>
  a && (a.modello || a.sforzo) ? `<span class="stat">${a.modello ? rigaStat('modello', T.stat.model, e(a.modello)) : ''}${a.sforzo ? rigaStat('sforzo', T.stat.effort, segniSforzo(a)) : ''}</span>` : ''

/**
 * Modello, sforzo, contesto, cache e sub-agenti. Lo sforzo a segmenti (▮▮▮▯▯), il contesto come barra
 * col vuoto tratteggiato e «37% di 1M» (ambra dal 60%, rosso dall'80%), la cache come conto alla
 * rovescia. Un dato che manca si vede come mancante. `prima` sono righe in più, da mettere in testa.
 */
export function statistiche(a, ora, prima = '') {
  a = a || SCONOSCIUTO
  const sforzo = segniSforzo(a)
  const pct = a.contestoPct
  const tono = pct >= 80 ? 'c-errore' : pct >= 60 ? 'c-aspetta' : 'c-menta'
  const finestra = a.finestra ? gettoni(a.finestra) : ''
  const contesto =
    pct === null
      ? `<span class="r ctx vuota"><span class="k">${T.stat.context}</span><span class="v">${MANCA()}${finestra ? ` <span class="muto">${T.stat.of(finestra)}</span>` : ''}</span></span>`
      : `<span class="r ctx" title="${T.stat.contextUsed(e(gettoni(a.contesto)), e(finestra))}"><span class="k">${T.stat.context}</span>${barra(pct, tono)}<span class="v${pct >= 60 ? ` ${tono} vivo` : ''}"><b class="num">${pct}%</b> ${T.stat.of(e(finestra))}</span></span>`
  const resta = a.cacheScade === null ? null : (a.cacheScade - ora) / 1000
  const cache = resta === null ? '' : resta > 0 ? `<span class="muto lungo">${T.stat.expiresIn}</span><span class="conto num" data-scade="${a.cacheScade}">${conto(resta)}</span>` : `<span class="fredda">${T.stat.cold}</span><span class="muto lungo">${T.tempo.forDur(durata(-resta))}</span>`
  const sub = a.subConclusi === null && !a.subAttivi ? '' : `${a.subAttivi ? `<span class="c-lavoro vivo">${plurale(a.subAttivi, ...T.n.working)}</span>` : plurale(0, ...T.n.working)}${a.subConclusi === null ? '' : ` · ${a.subConclusi} ${T.stato.done}`}`
  const mancano = [[T.stat.model, a.modello], [T.stat.effort, sforzo], [T.stat.context, pct !== null], [T.stat.cache, cache], [T.stat.subAgents, sub]].filter(([, c]) => !c).map(([n]) => n)
  // File di stato fermo: i valori sono gli ultimi che portava. Restano, spenti, con «not updated since 10:53».
  const vecchia = a.vecchio !== undefined
  return `<span class="stat${vecchia ? ' vecchia' : ''}">${vecchia ? nonAggiornato(a.vecchio) : ''}${prima}${rigaStat('modello', T.stat.model, e(a.modello))}${rigaStat('sforzo', T.stat.effort, sforzo)}${contesto}${rigaStat('cache', T.stat.cache, cache, T.stat.cache)}${rigaStat(`sub${a.subAttivi || a.subConclusi ? '' : ' zero'}`, T.stat.subAgents, sub, `↳ ${T.stat.sub}`)}${righeSub(a, ora)}${mancano.length ? `<span class="mancanti">${T.stat.missingList(mancano.join(', '))}</span>` : ''}</span>`
}

// ---------- lo stato di un bot, uguale nel diagramma e nelle tabelle ----------
/** La chat del bot che ha un turno in corso: quella che vale per lui (`sessione`), o un'altra della sua casa. Null: nessuna. */
const chatAlLavoro = (b) => (b.sessione && b.sessione.stato === 'al lavoro' ? b.sessione : b.sessioneLavoro && !b.sessioneLavoro.worker ? b.sessioneLavoro : null)
/**
 * Lavora adesso, e come si dice: una sua chat ha un turno in corso («working»); oppure un agente lavora in un suo
 * spazio o un worker nella sua casa, o una sua consegna è in corso («workers busy»: il worker può stare in una cartella
 * che non è tra i suoi spazi, e allora di lui si vede solo la consegna). Vuoto: no.
 */
const lavoroBot = (b) =>
  chatAlLavoro(b)
    ? T.stato.working
    : b.sessioneLavoro || b.worker.some((w) => w.agenti.some((g) => g.stato === 'al lavoro')) || b.item.some((i) => i.consegne.some((x) => x.stato === 'working'))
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
  if (aspetta) return ['aspetta', plurale(aspetta, ...T.n.waitingOnYou), ...(lavora ? [lavora] : [])]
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

// ---------- i team e la gerarchia: gli stessi conti di src/norma.ts (`postiDi`, `riportaA`), per disegnarli ----------
export const teamDelQuadro = (q) => (Array.isArray(q.team) ? q.team : [])
/** Dove sta ogni bot che ha un posto nella gerarchia: il livello (da 1: lo 0 è chi usa il pannello) e il team. */
export function postiDi(q) {
  const di = new Map(teamDelQuadro(q).flatMap((t) => t.bot.map((id) => [id, t.id])))
  const posti = new Map()
  ;(q.gerarchia ? q.gerarchia.livelli : []).forEach((l, i) => {
    if (i) for (const id of l.membri) if (di.has(id) && !posti.has(id)) posti.set(id, { livello: i, team: di.get(id) })
  })
  return posti
}
/** A chi riporta un bot: i bot del suo team nel primo livello più su che ne ha; `proprietario` se non ce ne sono. Null: non ha un posto. */
export function riportaA(q, id, posti = postiDi(q)) {
  const suo = posti.get(id)
  if (!suo) return null
  for (let i = suo.livello - 1; i >= 1; i--) {
    const sopra = q.gerarchia.livelli[i].membri.filter((m) => posti.get(m)?.team === suo.team)
    if (sopra.length) return { proprietario: false, bot: sopra }
  }
  return { proprietario: true, bot: [] }
}
/**
 * La barra di Orca, quando i team sono i suoi gruppi: le righe (gruppi e bot sciolti) nel suo ordine. Null: non lo sono.
 * Vale anche quando nessun gruppo ha un bot che si vede (un gruppo appena creato, un server scollegato): allora ci sono
 * solo bot sciolti, e si disegnano lo stesso.
 */
export const barraDelQuadro = (q) => (q.barra && Array.isArray(q.barra.righe) ? q.barra : null)
/**
 * Le righe da mostrare coi gruppi di Orca, nell'ordine della barra: un gruppo (`team`), oppure i bot sciolti che nella
 * barra stanno di fila (`bot`), che non fanno un gruppo: nessun riquadro e nessun nome inventato.
 */
export function righeDiBarra(q) {
  const barra = barraDelQuadro(q)
  if (!barra) return null
  const team = new Map(teamDelQuadro(q).map((t) => [t.id, t])), bot = new Map(q.bot.map((b) => [b.id, b]))
  const righe = []
  for (const r of barra.righe) {
    if (r.team && team.has(r.team)) righe.push({ team: team.get(r.team) })
    else if (r.bot && bot.has(r.bot)) {
      const prima = righe.at(-1)
      if (prima && prima.bot) prima.bot.push(bot.get(r.bot))
      else righe.push({ bot: [bot.get(r.bot)] })
    }
  }
  return righe
}
/** L'icona di un gruppo di Orca, quando si può scrivere: un'emoji o delle lettere. Un'icona Lucide non si disegna. */
export const iconaTeam = (t) => (t && t.icona ? t.icona.emoji || t.icona.lettere || '' : '')
/** Il segno di un gruppo di Orca: un quadretto del suo colore (in SVG: niente stili scritti nella pagina) e la sua icona. */
export const segnoTeam = (t) => `${t.colore && /^#[0-9a-f]{6}$/i.test(t.colore) ? `<svg class="segno-colore" viewBox="0 0 8 8" aria-hidden="true"><path d="M0 0h8v8H0z" fill="${e(t.colore)}"/></svg>` : ''}${iconaTeam(t) ? `<span class="segno-icona" aria-hidden="true">${e(iconaTeam(t))}</span>` : ''}`
// ---------- le zone: una per macchina (questo computer, e ogni server Orca abbinato) ----------
/** Su che macchina vive un bot: vuoto per questo computer, altrimenti come si chiede il suo server (o come Orca lo chiama). */
export const zonaDi = (b) => (b && b.server ? b.server.via || b.server.nome || '' : '')
/**
 * Le macchine, quando i bot si raggruppano anche per macchina (`zoneServer`): prima questo computer, poi i server
 * abbinati nell'ordine in cui Orca li nomina, poi quelli che Orca non nomina più ma su cui vive ancora un bot. Di ognuna
 * il nome come lo dà Orca, quanti bot ci vivono e come sta: `zitto` (non risponde: quello che si vede è l'ultimo letto,
 * `da` dice da quando), `spento` (non lo si legge), o niente. Una macchina senza bot resta, e lo dice.
 * Null: non si raggruppa per macchina, o c'è solo questo computer.
 */
export function zoneDi(q) {
  if (!EDIZIONE.zoneServer || !q || !Array.isArray(q.bot)) return null
  const zone = [{ id: '', nome: '', qui: true, quanti: 0, stato: '', da: 0 }], per = new Map([['', zone[0]]])
  const metti = (id, nome) => {
    if (!id || per.has(id)) return per.get(id)
    const z = { id, nome: nome || id, qui: false, quanti: 0, stato: '', da: 0 }
    zone.push(z)
    per.set(id, z)
    return z
  }
  for (const sv of (q.fonti && q.fonti.cli && q.fonti.cli.server) || []) {
    const z = metti(sv.via || sv.nome, sv.nome)
    if (!z || z.qui) continue
    z.stato = !sv.letto ? 'spento' : sv.ok ? '' : 'zitto'
    z.da = !sv.ok && sv.zittoDa ? sv.zittoDa : 0
  }
  for (const b of q.bot) {
    const z = metti(zonaDi(b), b.server ? b.server.nome : '') || zone[0]
    z.quanti++
    if (b.server && b.server.vecchio && !z.stato) z.stato = 'zitto'
  }
  return zone.length > 1 ? zone : null
}
/** Il nome di una zona, come si scrive: quello del server, o «This computer» (`dentro`: in mezzo a una frase). */
export const nomeZona = (z, dentro = false) => (z.qui ? (dentro ? T.zone.thisComputerIn : T.zone.thisComputer) : z.nome)
/** I bot di una zona, e il riquadro che la tiene fuori dal diagramma: l'intestazione e quello che c'è dentro. */
export const nellaZona = (z) => (b) => zonaDi(b) === z.id
export const riquadroZona = (z, dentro) => `<section class="zona-srv${z.qui ? ' qui' : ' server'}${z.stato ? ` ${z.stato}` : ''}" data-zona="${e(z.id)}" aria-label="${e(T.zone.ariaOne(nomeZona(z), z.quanti ? plurale(z.quanti, ...T.gerarchia.nBot) : T.zone.empty, statoZona(z)))}">${testaZona(z)}${dentro || `<p class="zona-vuota">${T.zone.emptyLong}</p>`}</section>`
/** Come sta una zona, in parole; vuoto: risponde. */
export const statoZona = (z) => (z.stato === 'zitto' ? (z.da ? T.zone.silentSince(oraDi(z.da)) : T.zone.silent) : z.stato === 'spento' ? T.zone.off : '')
/** Il segno di una zona: i ripiani di un server, o lo schermo di questo computer. */
const SCHERMO = '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>'
export const segnoZona = (z) => `<svg class="segno-zona" viewBox="0 0 24 24" aria-hidden="true">${z.qui ? SCHERMO : RIPIANI}</svg>`
/** L'intestazione di una zona fuori dal diagramma: segno, nome, quanti bot, e come sta. */
export const testaZona = (z, tag = 'h3') =>
  `<${tag} class="zona-testa${z.stato ? ' c-aspetta' : ''}">${segnoZona(z)}<b class="taglia">${e(nomeZona(z))}</b><span class="zona-tipo">${z.qui ? '' : T.zone.server}</span><span class="zona-n">${z.quanti ? plurale(z.quanti, ...T.gerarchia.nBot) : T.zone.empty}</span>${statoZona(z) ? `<span class="zona-stato vivo">${e(statoZona(z))}</span>` : ''}</${tag}>`

/** Il diagramma diventa un albero, con un riquadro per team, quando i team sono più d'uno, c'è una gerarchia, sono i gruppi di Orca, o i bot si raggruppano per macchina. */
export const conAlbero = (q) => teamDelQuadro(q).length > 1 || Boolean(q.gerarchia) || Boolean(barraDelQuadro(q)) || (Boolean(zoneDi(q)) && teamDelQuadro(q).length > 0)

// ---------- il diagramma dei flussi ----------
const RECENTE_MS = 15 * 60_000
/**
 * Una PR collegata a una scheda è aperta finché Orca non dice che è stata fusa o chiusa (`linkedPR.state`): una scheda
 * tiene la sua PR anche dopo, finché esiste. Senza uno stato (una CLI più vecchia) vale aperta, come prima.
 */
export const prAperta = (pr) => Boolean(pr) && !/^(merged|closed)$/i.test(String(pr.stato ?? '').trim())
/** Come si scrive: «PR #7», o «MR !22» per una merge request di GitLab (di quella Orca dà solo il numero). Senza numero resta vuoto, mai «null». */
const rifPr = (pr) => (pr.gitlab ? T.pr.mr(pr.numero ?? '') : T.pr.num(pr.numero ?? ''))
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
  const snodo = q.coda.diTutti ? { nome: T.diagramma.queue, ico: '·coda', figli: [], foto: null, sua: null, emoji: null, chat: null, previsto: false, snodo: true, stato: [q.coda.aspettano ? 'aspetta' : 'fermo', q.coda.aspettano ? plurale(q.coda.aspettano, ...T.n.waitingOnYou) : plurale(q.coda.voci.length, ...T.n.itemOpen)], msg: 0, vivo: false, consegne: 0, inCorso: 0, msgWorker: 0, worker: [], fermi: 0, aspettano: q.coda.aspettano, inCoda: q.coda.voci.length } : null
  const diBot = (b) => {
    const consegne = b.item.flatMap((i) => i.consegne)
    const conWorker = diOggi.filter((m) => (m.da.nome === b.nome && m.a.ruolo === 'worker') || (m.a.nome === b.nome && m.da.ruolo === 'worker'))
    const vivi = b.worker.filter((w) => w.agenti.length)
    const conLead = lead && b !== lead ? tra(b.nome, lead.nome) : []
    return {
      nome: b.nome,
      aperti: b.item.length,
      ico: chiaveIcona(b),
      foto: b.foto,
      sua: suaDi(b),
      emoji: b.emoji ?? null,
      chat: chatDi(b),
      server: b.server ? b.server.nome : '',
      zona: zonaDi(b),
      ctx: CTX.diBot(q, b),
      previsto: false,
      stato: statoBot(b),
      msg: conLead.length,
      vivo: recente(conLead),
      figli: b.figli || [],
      consegne: consegne.length,
      inCorso: consegne.filter((x) => x.stato === 'working').length,
      msgWorker: conWorker.length,
      worker: vivi.map((w) => ({ nome: w.nome, stato: w.agenti[0].stato, da: w.agenti[0].da, su: suCosaInfo({ agente: NOME_PROGRAMMA[w.agenti[0].tipo] || w.agenti[0].tipo || '', modello: w.agenti[0].modello || '', sforzo: w.agenti[0].sforzo || '' }, q), pr: w.pr ? { numero: w.pr.numero, gitlab: Boolean(w.pr.gitlab), controlli: prAperta(w.pr) ? controlli(w.pr) : '', aperta: prAperta(w.pr), stato: String(w.pr.stato ?? '') } : null, apri: { percorso: w.percorso, terminale: w.agenti[0].terminale, ...(w.server ? { server: w.server } : {}) } })),
      fermi: b.worker.length - vivi.length
    }
  }
  // Solo le PR aperte: quella fusa o chiusa di una scheda che esiste ancora non conta, nemmeno tra quelle coi controlli rossi.
  const pr = q.schede.filter((s) => prAperta(s.pr))
  return {
    albero: conAlbero(q) ? alberoDi(q, { diBot, tra, recente, lead }) : null,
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

/**
 * I dati dell'albero: per ogni team le sue righe di nodi, dall'alto. Con una gerarchia le righe sono i livelli, e
 * ogni bot sa a chi riporta (`sopra`: i nomi; vuoto: a chi usa il pannello); i bot senza un livello stanno in fondo,
 * tratteggiati. Senza gerarchia ogni team ha il suo snodo in cima (chi tiene la coda, se è di quel team; altrimenti
 * un nodo col nome del team) e gli altri bot sotto. `fuori`: i collegamenti fuori regola, per coppia.
 */
function alberoDi(q, { diBot, tra, recente, lead }) {
  const G = T.gerarchia
  const posti = postiDi(q), perId = new Map(q.bot.map((b) => [b.id, b]))
  const livelli = q.gerarchia ? q.gerarchia.livelli : null
  const conCapi = (b, capi) => {
    const posta = capi.flatMap((n) => tra(b.nome, n))
    return { sopra: capi, msg: posta.length, vivo: recente(posta) }
  }
  const diTeam = (t) => {
    const suoi = t.bot.map((id) => perId.get(id)).filter(Boolean)
    const righe = []
    if (livelli) {
      for (let i = 1; i < livelli.length; i++) {
        const dentro = suoi.filter((b) => posti.get(b.id)?.livello === i)
        if (dentro.length) righe.push({ livello: livelli[i].nome, nodi: dentro.map((b) => ({ ...diBot(b), id: b.id, livello: livelli[i].nome, ...conCapi(b, riportaA(q, b.id, posti).bot.map((id) => perId.get(id)).filter(Boolean).map((x) => x.nome)) })) })
      }
      const senza = suoi.filter((b) => !posti.has(b.id))
      if (senza.length) righe.push({ livello: G.treeNoLevel, senza: true, nodi: senza.map((b) => ({ ...diBot(b), id: b.id, livello: '', sopra: null, msg: 0, vivo: false })) })
    } else {
      const capo = lead && suoi.includes(lead) ? lead : null
      const snodo = capo ? { ...diBot(capo), id: capo.id, sopra: [], msg: 0, vivo: false } : { nome: t.nome, finto: true, ico: '·coda', foto: null, sua: null, emoji: null, chat: null, stato: ['fermo', plurale(suoi.length, ...G.nBot)], figli: [], sopra: [], msg: 0, vivo: false }
      righe.push({ livello: '', nodi: [snodo] })
      const altri = suoi.filter((b) => b !== capo)
      if (altri.length) righe.push({ livello: '', nodi: altri.map((b) => ({ ...diBot(b), id: b.id, ...(capo ? conCapi(b, [capo.nome]) : { sopra: [t.nome], msg: 0, vivo: false }) })) })
    }
    return { id: t.id, nome: t.nome, quanti: suoi.length, righe, ...(t.origine === 'orca' ? { colore: /^#[0-9a-f]{6}$/i.test(t.colore || '') ? t.colore : '', icona: iconaTeam(t), fissato: Boolean(t.fissato) } : {}) }
  }
  // Coi gruppi di Orca i riquadri seguono la barra, e i bot sciolti di fila stanno insieme senza riquadro: non hanno
  // un lead e riportano a chi usa il pannello.
  const barra = righeDiBarra(q)
  const team = barra
    ? barra.map((r, i) => (r.team ? diTeam(r.team) : { id: `sciolti-${i}`, nome: '', sciolti: true, quanti: r.bot.length, righe: [{ livello: '', nodi: r.bot.map((b) => ({ ...diBot(b), id: b.id, livello: '', sopra: [], msg: 0, vivo: false })) }] }))
    : teamDelQuadro(q).map(diTeam)
  const zone = zoneDi(q)
  const inZone = zone ? perZona(team, zone) : team
  const coppie = new Map()
  for (const v of q.violazioni || []) {
    const k = `${v.daId}\n${v.aId}`, c = coppie.get(k) || { da: v.daId, a: v.aId, tipo: v.tipo, nomi: [v.da, v.a], n: 0, cosa: v.cosa, via: v.via }
    c.n++
    coppie.set(k, c)
  }
  return { team: inZone, ...(zone ? { zone } : {}), quantiTeam: team.length, fuori: [...coppie.values()], livelloTu: livelli ? livelli[0].nome : '', conGerarchia: Boolean(livelli), orca: Boolean(barra), vecchia: Boolean(barra && q.barra.vecchia), gruppi: team.filter((t) => !t.sciolti).length }
}

/**
 * I team dell'albero divisi per macchina: in ogni zona, nell'ordine di prima, la parte di ogni team coi bot che vivono
 * lì. Un team con bot su due macchine compare in tutte e due con lo stesso nome e lo stesso colore (`totale`: quanti
 * sono in tutto; `altrove`: dove stanno gli altri). Il capo resta uno solo: la parte che non ce l'ha porta in cima un
 * rimando a lui (`rimando`: la stessa faccia, più piccola, e dove vive), a cui i suoi bot sono appesi come prima; e sa
 * dove sta la carta vera (`capoIn`), per il filo che lega le due parti. Lo snodo di un team senza capo sta nella prima zona
 * che ha un suo bot.
 */
function perZona(team, zone) {
  const parti = []
  const veri = (righe) => righe.flatMap((r) => r.nodi).filter((nd) => !nd.finto)
  const dove = (t) => zone.findIndex((z) => veri(t.righe).some((nd) => (nd.zona || '') === z.id))
  zone.forEach((z, zi) => {
    for (const t of team) {
      const prima = dove(t)
      const righe = t.righe.map((r) => ({ ...r, nodi: r.nodi.filter((nd) => (nd.finto ? zi === prima : (nd.zona || '') === z.id)) })).filter((r) => r.nodi.length)
      const qui = veri(righe)
      if (!qui.length) continue
      const tutti = t.righe.flatMap((r) => r.nodi), nomi = new Set(righe.flatMap((r) => r.nodi).map((nd) => nd.nome))
      // I capi dei bot di qui che vivono altrove: uno per nome, nell'ordine in cui il team li ha.
      const cercati = new Set(qui.flatMap((nd) => nd.sopra || []).filter((n) => !nomi.has(n)))
      // Lo snodo di un team senza capo porta il nome del team: se un bot si chiama uguale, il capo è lo snodo, non lui.
      const snodi = new Set(tutti.filter((nd) => nd.finto).map((nd) => nd.nome))
      const capi = tutti.filter((nd) => cercati.has(nd.nome) && (nd.finto || !snodi.has(nd.nome)))
      const zonaDelNodo = (nd) => (nd.finto ? prima : zone.findIndex((x) => x.id === (nd.zona || '')))
      const rimandi = capi.map((nd) => ({ ...nd, rimando: true, in: zonaDelNodo(nd), figli: [], ctx: null }))
      const altrove = zone.map((x, i) => ({ zona: i, n: veri(t.righe).filter((nd) => (nd.zona || '') === x.id).length })).filter((x) => x.zona !== zi && x.n)
      parti.push({ ...t, id: `${t.id}@${z.id}`, team: t.id, zona: zi, quanti: qui.length, totale: t.quanti, altrove, righe: rimandi.length ? [{ livello: rimandi[0].livello || '', rimando: true, nodi: rimandi }, ...righe] : righe })
    }
  })
  return parti
}

/**
 * Quanto è larga una scritta, in lettere del carattere a passo fisso: un ideogramma (cinese, giapponese, coreano) o un
 * segno a tutta larghezza ne occupa quasi due. Le misure del diagramma si fanno contando le lettere: senza questo una
 * scritta in cinese uscirebbe dalla sua carta.
 */
const LARGHI = /[\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/g
const PESO_LARGO = 1.7
export const larga = (t) => {
  const s = String(t), larghi = s.match(LARGHI)
  return larghi ? Math.ceil(s.length + larghi.length * (PESO_LARGO - 1)) : s.length
}
/** I primi caratteri di `t` che stanno in `n` lettere di larghezza: quanti sono. */
function entro(t, n) {
  let larghezza = 0, fine = 0
  for (const c of t) {
    larghezza += c.length === 1 && c.match(LARGHI) ? PESO_LARGO : c.length
    if (larghezza > n) break
    fine += c.length
  }
  return fine
}
const tronca = (t, n) => {
  const s = String(t)
  if (larga(s) <= n) return s
  // Senza segni larghi è il taglio di sempre, lettera per lettera.
  return s.slice(0, s.length === larga(s) ? Math.max(1, n - 1) : Math.max(1, entro(s, n - 1))) + '…'
}
/** «N waiting on you» in meno lettere, «N for you»: la forma corta è quella che va con lo stesso numero. */
const perTe = (t) => {
  const i = T.n.waitingOnYou.findIndex((f) => t.includes(f))
  return i < 0 ? t : t.replace(T.n.waitingOnYou[i], T.n.forYou[i])
}
/** Una riga di un nodo: se «N waiting on you» non ci sta, si dice in meno lettere («N for you») prima di troncare. */
const stringi = (t, n) => tronca(larga(t) > n ? perTe(String(t)) : t, n)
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
// Sulla scheda di un bot lo stato di una PR e dei suoi controlli si leggono come li dice Orca; nelle altre lingue, tradotti.
const parolaPr = (pr) => {
  const s = String(pr.stato ?? '').toLowerCase()
  return lingua() !== LINGUE[0] && Object.hasOwn(T.board.pr, s) ? T.board.pr[s] : pr.stato
}
const esitoControlli = (pr) => (lingua() !== LINGUE[0] && pr.controlli ? CONTROLLI[controlli(pr)] : pr.controlli || T.pr.none)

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
  if (larga(t) <= n) return [t]
  // Fin dove arriva la prima riga: `n` lettere, meno se ci sono segni larghi.
  const fin = t.length === larga(t) ? n : Math.max(1, entro(t, n))
  const spazio = t.lastIndexOf(' ', fin)
  const taglio = spazio >= Math.min(3, fin) ? spazio : fin
  return [t.slice(0, taglio).trimEnd(), tronca(t.slice(taglio).trimStart(), n)]
}

// ---------- gli agenti avviati da un bot: il bollino sul nodo e i nodini appesi sotto ----------
const STATO_FIGLIO = vive(() => ({ lavoro: T.stato.working, aspetta: T.stato.waitingOnYou, finito: T.stato.done, errore: T.stato.failed, fermo: T.stato.idle }))
const TIPO_FIGLIO = T.figlio.type
const ATTIVO = (f) => f.stato === 'lavoro' || f.stato === 'aspetta' || f.stato === 'errore'
/** Quanti figli per stato, in parole: «2 working, 1 waiting on you, 3 done». */
export function contaFigli(figli) {
  // Un sub-agente visto nell'ultimo file di stato, ora fermo, non si conta tra chi lavora: c'era allora.
  const freschi = figli.filter((f) => !f.vecchio), vecchi = figli.length - freschi.length
  const n = (s) => freschi.filter((f) => f.stato === s).length
  const fatti = n('finito') + n('fermo')
  return { attivi: freschi.filter(ATTIVO).length, fatti, vecchi, peggiore: n('aspetta') ? 'aspetta' : n('errore') ? 'errore' : n('lavoro') ? 'lavoro' : 'finito', parole: [[n('lavoro'), ...T.n.working], [n('aspetta'), ...T.n.waitingOnYou], [n('errore'), T.stato.failed], [fatti, T.stato.done], [vecchi, T.fermo.notUpdated]].filter(([x]) => x).map((x) => plurale(...x)).join(', ') }
}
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

/** Quanto è più alta la carta di chi vive su un server abbinato: la riga col nome del server. */
const RIGA_SERVER = 12
function nodo({ x, y, w, h, figli = null, ora = 0, k = 'fermo', forma = 'carta', ico, foto = null, sua = null, emoji = null, umano = 0, id = '', nome, righe = [], classe = '', azione = '', dice = [], pillola = null, aCapo = false, bollino = null, ctx = null, server = '', soloSegno = false, fuori = '' }) {
  // Quello che si legge sulla carta; `nome` resta la chiave del nodo.
  const scritto0 = nomeBreve({ nome, server })
  const conFoto = Boolean(sua) || haFoto(foto) || Boolean(emoji)
  // Il server ha una riga sua sotto il nome, col segno davanti: il nome del bot non cede posto. `posto`: quante lettere.
  // Con `soloSegno` il nome del server lo dice già la zona in cui sta la carta: resta il segno, in un angolo.
  const scritta = server && !soloSegno
  const giuS = scritta ? RIGA_SERVER : 0, passoS = id === 'l' ? 6.35 : 5.75
  const rigaServer = (sx, y, posto) => (scritta ? `${suServerSvg(server, sx, y - 8, 9)}<text class="ruolo srv-nome" x="${sx + 13}" y="${y}" aria-hidden="true">${e(tronca(server, posto))}</text>` : '')
  const segnoServer = server && soloSegno ? suServerSvg(server, x - w / 2 + 5, y - h / 2 + 8, 10) : ''
  const acceso = k === 'lavoro' || k === 'aspetta' || k === 'errore'
  // Una riga può portare un colore suo (`{ t, k }`): è «working» su chi intanto aspetta, in blu sulla carta ambra,
  // che prende anche un bordo blu a sinistra. Così i due stati si leggono insieme.
  const testoDi = (r) => (typeof r === 'string' ? r : r.t), suaDiRiga = (r) => (typeof r === 'string' ? '' : ` anche c-${r.k}`)
  const ancheLavora = righe.some((r) => typeof r !== 'string')
  const riquadro = `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}"/>${ancheLavora ? `<rect class="anche-l" x="${x - w / 2 + 1}" y="${y - h / 2 + 1}" width="3" height="${h - 2}"/>` : ''}`
  let dentro, tasto = ''
  if (forma === 'riga') {
    const s = umano ? h - 10 : h < 40 ? h - 12 : conFoto ? 30 : h >= 50 ? 24 : 20, ix = x - w / 2 + (umano ? 5 : conFoto ? 8 : 10), tx = ix + s + 9, larghi = Math.floor((w - (tx - (x - w / 2)) - 5) / 5.75)
    const yn = y - (righe.length * 12 + giuS) / 2 + 3, y0 = yn + giuS, ultima = righe.length - 1
    const faccia = (umano ? fotoUmano(ix, y - s / 2, s, umano) : ritrattoSvg(ico, foto, ix, y - s / 2, s, sua, emoji)) + (ctx ? CTX.metro(ctx, ix, y - s / 2, s, `x="${ix + s / 2}" y="${y + s / 2 + 9}" text-anchor="middle"`) : '')
    dentro = `${faccia}<text class="nome" x="${tx}" y="${yn}">${e(tronca(scritto0, Math.floor(larghi * 0.76)))}</text>${rigaServer(tx, y0, Math.floor((w - (tx - (x - w / 2)) - 18) / passoS))}${righe.map((r, i) => (pillola && i === ultima ? '' : `<text class="ruolo${i === ultima && righe.length > 1 ? ' st' : ''}${suaDiRiga(r)}" x="${tx}" y="${y0 + 12.5 * (i + 1)}">${e(stringi(testoDi(r), larghi))}</text>`)).join('')}`
    if (pillola) {
      const t = stringi(testoDi(righe[ultima]), larghi - 3) + ' ›', yp = y0 + 12.5 * righe.length
      tasto = `<g class="pillola clic c-${k}"${pillola.azione}${info(pillola.dice)}${premibile(pillola.chiave, pillola.dice.join('. '))}><rect x="${tx - 4.5}" y="${yp - 10}" width="${Math.round(larga(t) * (id === 'l' ? 6.35 : 5.75) + 9)}" height="14"/><text class="ruolo" x="${tx}" y="${yp}">${e(t)}</text></g>`
    }
  } else {
    const s = conFoto ? 32 : h >= 62 ? 28 : 16, alto = y - h / 2, larghi = Math.floor((w - 8) / 5.75)
    const yn = alto + s + (conFoto ? 21 : h >= 62 ? 23 : 19)
    // Con `aCapo` il nome resta intero: se non sta su una riga va su due, e la carta è più alta di 13.
    const nomi = aCapo ? spezza(scritto0, lettereNome(w, h >= 62)) : [tronca(scritto0, lettereNome(w, h >= 62))]
    const giu = (nomi.length - 1) * 13 + giuS
    const postoS = Math.floor((w - 21) / passoS), largoS = 13 + larga(tronca(server, postoS)) * passoS
    // Il bollino: un conteggio in alto a destra, dentro la carta, quando la scritta sul filo non ci starebbe.
    // Dice «3 msg», non solo «3»: accanto al bollino dei figli (in alto a sinistra) un numero nudo si
    // leggerebbe come «tre agenti al lavoro».
    const scritto = bollino ? T.diagramma.msgBadge(bollino.n) : ''
    const lb = bollino ? larga(scritto) * 4.9 + 6 : 0
    const segno = bollino ? `<g class="bollino${bollino.vivo ? ' vivo' : ''}"><rect x="${x + w / 2 - lb - 4}" y="${alto + 4}" width="${lb}" height="12"/><text x="${x + w / 2 - 4 - lb / 2}" y="${alto + 13}" text-anchor="middle">${e(scritto)}</text></g>` : ''
    dentro = `${ritrattoSvg(ico, foto, x - s / 2, alto + 7, s, sua, emoji)}${ctx ? CTX.metro(ctx, x - s / 2, alto + 7, s, `x="${x + s / 2 + 4}" y="${alto + 7 + s}"`) : ''}${nomi.map((t, i) => `<text class="nome${h >= 62 ? '' : ' piccolo'}" x="${x}" y="${yn + i * 13}" text-anchor="middle">${e(t)}</text>`).join('')}${rigaServer(x - largoS / 2, yn + giu, postoS)}${righe.map((r, i) => `<text class="ruolo${i === righe.length - 1 ? ' st' : ''}${suaDiRiga(r)}" x="${x}" y="${yn + giu + 12.5 * (i + 1)}" text-anchor="middle">${e(tronca(testoDi(r), larghi))}</text>`).join('')}${segno}`
  }
  const preme = azione ? premibile('nodo:' + nome, [scritto0, server ? T.server.livesOn(server) : '', ...righe.map(testoDi), bollino ? bollino.dice : '', dice[dice.length - 1] || ''].filter(Boolean).join(', ')) : ''
  const appesi = figli ? figliSvg(figli, x - w / 2, y + h / 2, y - h / 2, { nome, ora }).html : ''
  return `<g class="nodo c-${k}${acceso ? ' acceso' : ''}${ancheLavora ? ' anche-lavoro' : ''}${azione ? ' clic' : ''} ${classe}"${azione}${fuori ? ` data-scavalca="${e(fuori)}"` : ''}${dice.length ? info(dice) : ''}${preme}>${riquadro}${dentro}${segnoServer}</g>${tasto}${appesi}`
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
  const A = { tu: 46, lead: 58 + (f.orchestratore?.server ? RIGA_SERVER : 0), bot: 74, wk: 58, pr: 40 }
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
  const chatLead = o ? (o.snodo ? azVai('coda') : azApri(o.chat, 'bot:' + o.nome)) : ''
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
  } else archi.push(arco(`M${xt + 22} ${yTu} L${xu - 22} ${yLead - 2}`, 'fermo', 0, azVista('ufficio') + info(T.hover.youToOffice, T.hover.agentsWorking(plurale(u.agenti, ...T.n.agent), u.lavoro), T.hover.noOneWaitingTerminals, T.hover.officeView)))
  // Un bot che tiene la coda tiene anche d'occhio l'ufficio; la coda di tutti no.
  if (!f.diTutti) archi.push(arco(`M${xh + wh / 2} ${Y.lead} L${xu - wu / 2 - 2} ${Y.lead}`, 'fermo tratto', 0, azVista('ufficio') + info(T.hover.leadOffice(f.lead), T.hover.leadWatches(f.lead), T.hover.officeView)))
  if (largo && !f.diTutti) scritte.push({ gruppo: 'alto', x: (xh + wh / 2 + xu - wu / 2) / 2, y: Y.lead - 6, t: T.diagramma.watches, classe: 'muto', ancora: 'middle', extra: '' })
  nodi.push({ x: xt, y: Y.tu, w: wt, h: A.tu, forma: 'riga', ico: '·tu', ...(TU() ? { umano: largo ? 256 : 128, nome: TU().nome, righe: TU().righe } : { nome: T.diagramma.you, righe: [] }), classe: 'tu', dice: [TU() ? TU().dice : T.diagramma.you, o ? (o.aspettano ? T.hover.tasksWaitingIn(plurale(o.aspettano, ...T.n.taskIs), o.snodo ? T.coda.theQueue : T.coda.botQueue(o.nome)) : T.hover.nothingWaitingIn(o.snodo ? T.coda.theQueue : T.coda.botQueue(o.nome))) : '', u.aspettano ? T.hover.agentsWaitingTerminals(plurale(u.aspettano, ...T.n.agentIs)) : T.hover.noAgentWaitingTerminals] })
  nodi.push(
    o
      ? { x: xh, y: Y.lead, w: wh, h: A.lead, k: o.stato[0], forma: 'riga', ico: o.ico, foto: o.foto, sua: o.sua, emoji: o.emoji, ctx: o.ctx || null, server: o.server || '', id, nome: o.nome, righe: [o.snodo ? T.diagramma.allBots : T.diagramma.orchestrator, ...(o.stato[2] ? [{ t: o.stato[2], k: 'lavoro' }] : []), o.stato[1]], azione: chatLead, figli: figliDi(o), ora: f.ora, dice: [o.snodo ? T.hover.queueNode : T.hover.orchestrator(o.nome), o.server ? T.server.livesOn(o.server) : '', dueStati(o.stato), o.ctx ? CTX.riga1(o.ctx) : '', dicePerFigli(o), T.hover.queueLine(o.aspettano, o.inCoda), o.consegne ? T.hover.handoffs(plurale(o.consegne, ...T.n.handoff), o.inCorso) : '', o.msgWorker ? T.hover.todayWithWorkers(messaggi(o.msgWorker)) : '', clicChat(o)], pillola: o.aspettano && o.stato[0] === 'aspetta' ? { azione: azVai('coda'), chiave: 'coda:' + o.nome, dice: [T.hover.tasksWaiting(plurale(o.aspettano, ...T.n.taskIs)), T.hover.queueView] } : null }
      : { x: xh, y: Y.lead, w: wh, h: A.lead, k: 'previsto', forma: 'riga', ico: f.lead, nome: f.lead, righe: [T.diagramma.orchestrator, T.diagramma.notBotYet], classe: 'previsto', dice: [T.hover.orchestrator(f.lead), T.hover.notOrcaBot, T.hover.checkSetting] }
  )
  const statoUfficio = u.aspettano ? plurale(u.aspettano, ...T.n.waitingOnYou) : u.errori ? `${u.errori} ${T.stato.failing}` : T.diagramma.noOneWaiting
  nodi.push({ x: xu, y: Y.lead, w: wu, h: A.lead, k: u.aspettano ? 'aspetta' : u.errori ? 'errore' : u.lavoro ? 'lavoro' : 'fermo', forma: 'riga', ico: '·ufficio', nome: T.diagramma.office, righe: [T.diagramma.ofWorking(u.lavoro, u.agenti), statoUfficio], azione: azVista('ufficio'), dice: [T.hover.officeNode, T.hover.agentsWorking(plurale(u.agenti, ...T.n.agent), u.lavoro), statoUfficio, u.incroci ? plurale(u.incroci, ...T.n.overlap) : '', T.hover.officeView] })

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
  // Ogni riga è alta quanto serve al suo nome più lungo: 13 in più se uno va a capo, 12 se uno lavora e
  // aspetta insieme, perché i due stati stanno su due righe, e 12 se uno vive su un server.
  const maxNome = lettereNome(wb)
  const righeBot = Math.max(1, Math.ceil(n / per))
  const altaRiga = Array.from({ length: piu ? righeBot : 1 }, (_, r) => A.bot + (f.bot.some((b, i) => posto(i).r === r && spezza(nomeBreve(b), maxNome).length > 1) ? 13 : 0) + (f.bot.some((b, i) => posto(i).r === r && b.stato[2]) ? 12 : 0) + (f.bot.some((b, i) => posto(i).r === r && b.server) ? RIGA_SERVER : 0))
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
    const chat = azApri(b.chat, 'bot:' + b.nome)
    const filo = chat + info(`${f.lead} ↔ ${b.nome}`, b.previsto ? T.hover.comingSoonNotBot : f.diTutti ? T.hover.openInQueue(plurale(b.aperti, ...T.n.openItem)) : T.hover.today(messaggi(b.msg)), b.vivo ? T.hover.active15 : '', clicChat(b))
    const via = r ? `M${xa} ${yLeadGiu} L${arrivo[i]} ${cima[0] - 12} V${su - 9} H${x} V${su - 2}` : `M${xa} ${yLeadGiu} L${x} ${su - 2}`
    // I fili accesi si disegnano dopo, sopra quelli fermi che fanno la stessa strada.
    filiBot.push([b.vivo && !b.previsto ? 1 : 0, arco(via, b.previsto ? 'previsto tratto' : b.vivo ? 'vivo' : 'fermo', b.msg, filo)])
    if (b.msg) scritte.push({ gruppo: 'bot', x: xa + (x - xa) * 0.6, y: yLeadGiu + (su - yLeadGiu) * 0.6 + 3, t: T.diagramma.msgToday(b.msg), classe: b.vivo ? 'vivo' : '', ancora: 'middle', extra: filo })
    // Con le carte strette lo stato si dice in meno lettere.
    const breve = wb < 96 ? perTe(b.stato[1].replace(T.stato.workersBusy, wb < 80 ? T.stato.working : T.stato.workersBusy)) : b.stato[1]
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
    const aDestra = p.x + 12 + Math.max(0, ...et.map((t) => larga(t))) * 5.8 < W - 4
    et.forEach((t, i) => scritte.push({ gruppo: 'lavoro', x: p.x + (aDestra ? 12 : -12), y: p.y + 15 + i * 12.5, t, classe: b.inCorso ? 'vivo' : '', ancora: aDestra ? 'start' : 'end', extra: info(`${b.nome} → ${T.diagramma.itsWorkers}`, ...lavoroDi(b)) }))
  }
  mostrati.forEach((w, i) => {
    const k = STATO_WORKER[w.stato] || 'fermo'
    const da = w.da ? ' ' + durata((f.ora - w.da) / 1000) : '', per = w.da ? T.tempo.forDur(durata((f.ora - w.da) / 1000)) : ''
    const p = w.padrone, capo = p.b
    const terminale = azApri(w.apri)
    const dice = [T.hover.workerOf(w.nome, capo.nome), w.su, `${dici(w.stato)}${per}`, !w.pr ? T.hover.noPr : w.pr.aperta ? T.hover.prChecks(rifPr(w.pr), CONTROLLI[w.pr.controlli] || T.pr.none) : `${rifPr(w.pr)} ${(Object.hasOwn(T.board.pr, w.pr.stato.toLowerCase()) && T.board.pr[w.pr.stato.toLowerCase()]) || w.pr.stato}`, terminale ? T.hover.itsTerminal : '']
    // I worker del bot al centro stanno a sinistra: il loro filo gira attorno ai bot lungo il margine, invece di passarci dietro.
    // Quelli di un bot che ha altre righe di bot sotto scendono per il canale accanto alla sua colonna.
    const via = o && capo === o ? `M${xh - wh / 2} ${Y.lead} H3 V${yWk - 10} H${xw[i]} V${yWk - 2}` : p.r < ultima ? `M${p.x} ${p.y} V${p.y + 8} H${canale(p.c) + 3} V${yWk - 16} H${xw[i]} V${yWk - 2}` : `M${p.x} ${p.y} L${xw[i]} ${yWk - 2}`
    archi.push(arco(via, k === 'lavoro' ? 'vivo' : k === 'aspetta' ? 'aspetta' : k === 'finito' ? 'finito' : 'fermo', capo.msgWorker, terminale + info(`${capo.nome} → ${w.nome}`, `${dici(w.stato)}${per}`, ...lavoroDi(capo), terminale ? T.hover.workerTerminal : '')))
    // Il filo verso «Pull requests» c'è solo per una PR aperta: quel nodo conta quelle.
    if (w.pr && w.pr.aperta) {
      const versoPr = info(T.hover.workerPrLine(w.nome, rifPr(w.pr)), T.pr.checks(CONTROLLI[w.pr.controlli] || T.pr.none))
      archi.push(arco(`M${xw[i]} ${yWkGiu} L${m.tu[0] + (xw[i] - m.tu[0]) * 0.2} ${yPr - 2}`, w.pr.controlli === 'lavoro' ? 'vivo' : w.pr.controlli || 'fermo', 0, versoPr))
      scritte.push({ gruppo: 'pr', x: xw[i] + (m.tu[0] - xw[i]) * 0.4 + (xw[i] < m.tu[0] ? -8 : 8), y: yWkGiu + (yPr - yWkGiu) * 0.5 + 4, t: rifPr(w.pr), classe: '', ancora: xw[i] < m.tu[0] ? 'end' : 'start', extra: versoPr })
    }
    nodi.push({ x: xw[i], y: Y.wk, w: ww, h: A.wk, k, ico: '·worker', nome: w.nome, righe: [dici(w.stato) + da], azione: terminale, dice })
  })
  if (resto) nodi.push({ x: xw[mostrati.length], y: Y.wk, w: ww, h: A.wk, k: 'previsto', ico: '·worker', nome: `+${resto}`, righe: [T.diagramma.moreWorkers(resto)], classe: 'previsto', azione: azVista('ufficio', ''), dice: [`${plurale(resto, ...T.n.moreWorker)}`, T.hover.noRoom, T.hover.officeView] })
  if (!tutti.length) {
    const fermi = padroni.reduce((s, p) => s + p.b.fermi, 0)
    nodi.push({ x: W / 2, y: Y.wk, w: Math.max(m.wk, 168), h: A.wk, k: 'previsto', ico: '·worker', nome: T.diagramma.workers, righe: [fermi ? T.diagramma.noneWorkingIdle(plurale(fermi, ...T.n.idleTab)) : T.diagramma.noneWorking], classe: 'previsto', dice: [T.diagramma.workers, T.hover.noWorkerAgent, fermi ? plurale(fermi, ...T.n.idleTab) : ''] })
  }
  // 4. Le pull request: ci arriva il lavoro dei worker.
  if (!mostrati.some((w) => w.pr && w.pr.aperta)) archi.push(arco(`M${m.tu[0]} ${yWkGiu} L${m.tu[0]} ${yPr - 2}`, 'fermo tratto', 0, info(T.hover.workersToPr, T.hover.noWorkerPr)))
  const statoPr = f.pr.aperte ? `${plurale(f.pr.aperte, ...T.n.prOpen)}${f.pr.rosse ? ` · ${f.pr.rosse} ${T.stato.failing}` : ''}` : T.diagramma.noneOpen
  nodi.push({ x: m.tu[0], y: Y.pr, w: m.pr, h: A.pr, k: f.pr.rosse ? 'errore' : 'fermo', forma: 'riga', ico: '·pr', nome: T.diagramma.pullRequests, righe: [statoPr], dice: [T.diagramma.pullRequests, statoPr, T.hover.prLands] })

  // 5. Le scritte accanto ai fili restano solo dove non toccano niente: né una carta né un'altra scritta.
  // Quelle in alto («2 per te») hanno sempre il loro posto. I messaggi di oggi tra il centro e i bot stanno sui
  // fili tutti insieme oppure, se anche una sola non ci sta (o i bot sono su più righe), diventano tutti
  // bollini sulle carte: mai metà e metà. Lo stesso per le consegne sotto i bot, che se non ci stanno si
  // leggono nel riquadro al passaggio del mouse; le PR una per una.
  const lc = largo ? 6.8 : 5.9
  const cassa = (l) => {
    const lungo = larga(l.t) * lc + 4, x0 = l.ancora === 'middle' ? l.x - lungo / 2 : l.ancora === 'end' ? l.x - lungo : l.x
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

/**
 * L'albero dei team: chi usa il pannello in cima, un riquadro per team, e dentro ogni bot appeso ai bot a cui
 * riporta (o, senza gerarchia, allo snodo del team). I fili sono quelli del diagramma a un centro solo (`filoAcceso`):
 * fermi e tratteggiati di solito; accesi, coi trattini che scorrono verso chi riceve, quando c'è movimento. Blu tra due
 * bot che si sono scritti negli ultimi 15 minuti, e da chi usa il pannello a un team il cui capo lavora; ambra, dal
 * team verso chi usa il pannello, quando chi gli riporta lo aspetta. I riquadri dei team e i fili stanno nello strato
 * sotto il disegno, così un filo acceso passa sopra il riquadro del team e sotto le carte.
 * Quello che è fuori regola non è una linea sempre a vista: chi ha scavalcato porta un cartellino rosso sull'angolo
 * della carta («↗ You», «↗ Dario», «↗ 3» se i destinatari sono più d'uno). La sua linea compare solo passando sulla
 * carta o sul cartellino (mouse o fuoco da tastiera: lo fa regia.js) o premendo il cartellino, che la tiene accesa
 * (`vista.scavalco`); passa nei corridoi, cioè sopra le righe e lungo il margine sinistro dei riquadri, mai su una carta.
 * Nel taglio stretto i team stanno uno sotto l'altro, in quello largo fino a tre per riga.
 */
function albero(f, largo, vista = {}) {
  const G = T.gerarchia, a = f.albero, id = largo ? 'l' : 's'
  const W = largo ? 900 : 340
  const m = largo ? { tu: [450, 150], colonne: Math.min(3, a.team.length), wb: 132, minW: 92 } : { tu: [170, 128], colonne: 1, wb: 100, minW: 74 }
  // Con le zone il nome del server lo dice l'intestazione della zona: la carta non ha la riga in più.
  const Z = a.zone || null, ZT = 20, RIMANDO = 32
  const A = { tu: 46, bot: 74 + (!Z && a.team.some((t) => t.righe.some((r) => r.nodi.some((nd) => nd.server))) ? RIGA_SERVER : 0) }, Y_TU = 29, TESTA = 22, BORDO = 8, TRA = 36, TRA_STESSA = 28, SBARRA = 72
  const colonne = Math.max(1, m.colonne), lb = (W - 16 - (colonne - 1) * 10) / colonne
  const [xt, wt] = m.tu, yTuGiu = Y_TU + A.tu / 2
  const sfondo = [], sotto = [], accesi = [], tocchi = [], scritte = [], nodi = []
  const figliDi = (b) => (b.figli && b.figli.length ? { lista: b.figli, usciti: [], nati: vista.nati || [], spenti: vista.spenti || [], max: 4 } : null)
  // Un filo per i punti dove passa, nel verso in cui scorre. Acceso (vivo, aspetta) va nello strato in HTML, coi
  // trattini che scorrono e `n` che dà il passo; fermo resta tratteggiato nell'SVG dello strato. Nel disegno resta il
  // gemello invisibile che prende il mouse.
  const filo = (punti, classe, extra = '', n = 0) => {
    const d = 'M' + punti.map((p) => p.join(' ')).join(' L'), k = classe.split(' ')[0], t = tracciato(d)
    if (ACCESI.includes(k)) accesi.push(filoAcceso(t, `${classe} v${passoDi(n)}`))
    else sotto.push(`<g class="flusso ${classe}"><path class="arco" d="${d}"/><rect class="capo" x="${t.capo[0] - 2.5}" y="${t.capo[1] - 2.5}" width="5" height="5"/></g>`)
    if (extra) tocchi.push(`<path class="tocco" d="${d}"${extra} aria-hidden="true"/>`)
  }
  // Dove sta ogni team: le sue righe vanno a capo quando i bot non ci stanno, e il riquadro è alto quanto serve.
  const per = Math.max(1, Math.floor((lb - 2 * BORDO + 8) / (m.minW + 8)))
  // Con le zone ogni macchina ricomincia dalla prima colonna, su righe sue: `posti` dice colonna e riga di ogni team.
  const posti = [], primaRiga = []
  let righeFin = 0
  for (const zi of Z ? Z.keys() : [0]) {
    primaRiga[zi] = righeFin
    let k = 0
    a.team.forEach((t, n) => {
      if (Z && t.zona !== zi) return
      posti[n] = { c: k % colonne, r: righeFin + Math.floor(k / colonne) }
      k++
    })
    righeFin += Math.ceil(k / colonne)
  }
  const bande = a.team.map((t, n) => {
    const x0 = 8 + posti[n].c * (lb + 10), linee = []
    let y = TESTA + 14
    t.righe.forEach((riga) => {
      // Un rimando al capo che vive altrove è una riga bassa e larga: la faccia, il nome, e dove vive.
      const alto = riga.rimando ? RIMANDO : A.bot, quanti = riga.rimando ? 1 : per
      for (let i = 0; i < riga.nodi.length; i += quanti) {
        const pezzo = riga.nodi.slice(i, i + quanti)
        const w = riga.rimando ? Math.min(190, lb - 2 * BORDO - 20) : Math.min(m.wb, (lb - 2 * BORDO - (pezzo.length - 1) * 8) / pezzo.length), tutta = pezzo.length * w + (pezzo.length - 1) * 8
        linee.push({ riga, prima: i === 0, y, w, h: alto, nodi: pezzo.map((nd, j) => ({ ...nd, x: x0 + lb / 2 - tutta / 2 + w / 2 + j * (w + 8) })) })
        y += alto + (i + quanti < riga.nodi.length ? (riga.rimando ? 8 : TRA_STESSA) : TRA)
      }
    })
    return { t, x0, r: posti[n].r, alta: Math.max(TESTA + 30, y - TRA + 24), linee }
  })
  // Dall'alto: senza zone le righe di team una sotto l'altra. Con le zone, per ogni macchina la sua intestazione
  // (segno, nome, quanti bot, come sta) e sotto le sue righe; una macchina senza bot ha solo l'intestazione.
  const cima = [], fondo = [], riquadri = []
  let giu = 92
  for (const zi of Z ? Z.keys() : [0]) {
    const su = giu - 8, fine = Z && zi + 1 < Z.length ? primaRiga[zi + 1] : Math.max(righeFin, Z ? 0 : 1)
    if (Z) giu += ZT + 5
    for (let r = primaRiga[zi]; r < fine; r++) {
      cima[r] = giu
      giu += Math.max(0, ...bande.filter((b) => b.r === r).map((b) => b.alta)) + 18
      fondo[r] = giu - 18
    }
    if (Z) {
      const basso = fine > primaRiga[zi] ? giu - 9 : giu - 4
      riquadri.push({ z: Z[zi], y: su, h: basso - su })
      giu = basso + 16
    }
  }
  for (const { z, y, h } of riquadri) {
    const nome = nomeZona(z), dopo = [z.qui ? '' : T.zone.server, z.quanti ? plurale(z.quanti, ...G.nBot) : T.zone.empty, statoZona(z)].filter(Boolean).join(' · ')
    const posto = Math.floor((W - 40 - larga(dopo) * 5.8) / 6.6)
    sfondo.push(`<g class="zona${z.qui ? ' qui' : ''}${z.stato ? ` ${z.stato}` : ''}${z.quanti ? '' : ' vuota'}"><rect x="0.5" y="${y}" width="${W - 1}" height="${h}"/><rect class="zona-fascia" x="0.5" y="${y}" width="${W - 1}" height="${ZT}"/><svg class="su-server" x="8" y="${y + 4.5}" width="11" height="11" viewBox="0 0 24 24" aria-hidden="true">${z.qui ? SCHERMO : RIPIANI}</svg><text class="zona-nome" x="24" y="${y + 14}">${e(tronca(nome, posto))}</text><text class="zona-n" x="${W - 8}" y="${y + 14}" text-anchor="end">${e(dopo)}</text></g>`)
  }
  const dove = new Map(), rimandi = []
  for (const b of bande) {
    const su = cima[b.r], cx = b.x0 + lb / 2
    // Un gruppo di Orca porta in cima una riga del suo colore, davanti al nome la sua icona, e «pinned» se è fissato.
    // I bot sciolti non hanno un riquadro: solo una scritta tenue.
    if (b.t.sciolti) sfondo.push(`<g class="banda sciolti"><text class="banda-n" x="${b.x0 + 8}" y="${su + 15}">${e(G.treeLoose)}</text><text class="banda-n" x="${b.x0 + lb - 8}" y="${su + 15}" text-anchor="end">${e(plurale(b.t.quanti, ...G.nBot))}</text></g>`)
    else {
      const dopo = `${b.t.fissato ? `${G.tagPinned} · ` : ''}${b.t.totale > b.t.quanti ? T.zone.partOf(b.t.quanti, plurale(b.t.totale, ...G.nBot)) : plurale(b.t.quanti, ...G.nBot)}`
      const nome = `${b.t.icona ? `${b.t.icona} ` : ''}${b.t.nome}`
      sfondo.push(`<g class="banda${b.t.fissato ? ' fissata' : ''}"><rect x="${b.x0}" y="${su}" width="${lb}" height="${b.alta}"/>${b.t.colore ? `<path class="banda-colore" d="M${b.x0} ${su + 1.5}h${lb}" stroke="${e(b.t.colore)}"/>` : ''}<text class="banda-nome" x="${b.x0 + 8}" y="${su + 15}">${e(tronca(nome, Math.floor((lb - 30 - larga(dopo) * 5.8) / 6.6)))}</text><text class="banda-n" x="${b.x0 + lb - 8}" y="${su + 15}" text-anchor="end">${e(dopo)}</text></g>`)
    }
    // Da chi usa il pannello a ogni team: i team della prima riga dall'alto, gli altri girando lungo il margine.
    // Chi riporta a lui (con una gerarchia la riga in cima, senza tutto il team) accende il filo: se qualcuno lo
    // aspetta è ambra e sale dal team; se no, quando qualcuno lavora, è blu e scende.
    // Con le zone ogni filo gira lungo il margine: così non passa sull'intestazione di una macchina.
    const via = b.r === 0 && !Z ? [[xt, yTuGiu], [xt, SBARRA], [cx, SBARRA], [cx, su - 2]] : [[xt, yTuGiu], [xt, SBARRA], [3, SBARRA], [3, su - 9], [cx, su - 9], [cx, su - 2]]
    const diretti = b.linee.flatMap((l) => l.nodi).filter((nd) => !nd.finto && !nd.rimando && (!a.conGerarchia || (nd.sopra && !nd.sopra.length)))
    const attese = diretti.filter((nd) => nd.stato[0] === 'aspetta').length
    const altrove = (b.t.altrove || []).map((x) => T.zone.elsewhere(x.n, nomeZona(Z[x.zona], true))).join(', ')
    const dice = info(b.t.sciolti ? G.treeLooseN(plurale(b.t.quanti, ...G.nBot)) : a.orca ? G.treeGroup(b.t.nome, plurale(b.t.totale || b.t.quanti, ...G.nBot)) : G.treeTeam(b.t.nome, plurale(b.t.totale || b.t.quanti, ...G.nBot)), Z ? T.zone.here(b.t.quanti, nomeZona(Z[b.t.zona], true)) + (altrove ? `, ${altrove}` : '') : '', a.conGerarchia || b.t.sciolti ? G.treeReportsToYou : '', attese ? G.treeWaiting(plurale(attese, ...G.nBot)) : '')
    // La parte di un team che ha il capo altrove non è appesa a chi usa il pannello: è legata alla carta del suo capo.
    const appesa = b.linee.some((l) => l.riga.rimando) && !diretti.length
    if (!appesa && attese) filo([[cx, su], [cx, via.at(-2)[1]], ...via.slice(1, -2).reverse(), [xt, yTuGiu + 2]], 'aspetta', dice, attese)
    else if (!appesa) filo(via, diretti.some((nd) => nd.stato[0] === 'lavoro') ? 'vivo' : 'fermo', dice)
    // Il canale: il margine destro del riquadro (a sinistra ci sono i nomi dei livelli). Ci scende il filo verso un bot
    // che non sta nella riga subito sotto il suo capo (una riga andata a capo, o un livello più giù), invece di passare
    // dietro le carte in mezzo.
    const canale = b.x0 + lb - BORDO / 2
    const posto = new Map()
    b.linee.forEach((l, i) => { for (const nd of l.nodi) posto.set(nd.nome, { x: nd.x, y: su + l.y + l.h / 2, w: l.w, h: l.h, i }) })
    for (const [i, l] of b.linee.entries()) {
      if (l.prima && l.riga.livello) scritte.push(`<text class="arco-testo muto livello-nome" x="${b.x0 + 8}" y="${su + l.y - 7}">${e(tronca(l.riga.livello, 26))}</text>`)
      for (const nd of l.nodi) {
        const y = su + l.y + l.h / 2
        // Dov'è la carta vera di ognuno (per id, e per nome dentro il suo team): un rimando non lo è.
        if (!nd.rimando) {
          const qui = { x: nd.x, y, w: l.w, h: l.h, su, sinistra: b.x0 + BORDO / 2, banda: b, i }
          if (nd.id) dove.set(nd.id, qui)
          dove.set(`${b.t.team || b.t.id}\n${nd.nome}`, qui)
        } else {
          const sotto = b.linee.flatMap((x) => x.nodi).filter((x) => !x.rimando && (x.sopra || []).includes(nd.nome))
          rimandi.push({ team: b.t.team || b.t.id, nome: nd.nome, x: nd.x, sopra: y - l.h / 2, su, vivo: sotto.some((x) => x.vivo), msg: sotto.reduce((n, x) => n + (x.msg || 0), 0), dove: nomeZona(Z[b.t.zona], true) })
          nodi.push({ bot: '', x: nd.x, y, w: l.w, h: l.h, k: 'fermo', forma: 'riga', ico: nd.ico, foto: nd.foto, sua: nd.sua, emoji: nd.emoji, id, nome: nd.nome, righe: [T.zone.on(nomeZona(Z[nd.in], true))], classe: 'rimando', azione: nd.finto ? '' : azApri(nd.chat, 'bot:' + nd.nome), dice: [nd.finto ? G.treeTeam(nd.nome, nd.stato[1]) : T.hover.botKind(nd.nome, false), nd.livello ? G.treeLevel(nd.livello, b.t.nome) : b.t.nome, T.zone.leadElsewhere(nomeZona(Z[nd.in], true)), nd.finto ? '' : T.hover.botChat(nd.nome, nd.chat)] })
          continue
        }
        const capi = (nd.sopra || []).map((n) => [n, posto.get(n)]).filter(([, p]) => p && p.y < y)
        for (const [nome, p] of capi) {
          const giu = p.y + p.h / 2, sopra = y - l.h / 2
          const punti = i - p.i <= 1 ? [[p.x, giu], [p.x, sopra - 13], [nd.x, sopra - 13], [nd.x, sopra - 2]] : [[p.x, giu], [p.x, su + b.linee[p.i + 1].y - 13], [canale, su + b.linee[p.i + 1].y - 13], [canale, sopra - 13], [nd.x, sopra - 13], [nd.x, sopra - 2]]
          filo(punti, nd.vivo ? 'vivo' : 'fermo', info(`${nd.nome} → ${nome}`, G.treeReportsTo(nome), nd.msg ? T.hover.today(plurale(nd.msg, ...T.n.message)) : '', nd.vivo ? T.hover.active15 : ''), nd.msg)
        }
        const breve = l.w < 96 ? perTe(nd.stato[1].replace(T.stato.workersBusy, l.w < 80 ? T.stato.working : T.stato.workersBusy)) : nd.stato[1]
        const chat = nd.finto ? '' : azApri(nd.chat, 'bot:' + nd.nome)
        const riporta = nd.finto ? '' : b.t.sciolti ? G.treeReportsToYou : nd.sopra === null ? G.treeNoLevel : !a.conGerarchia ? '' : nd.sopra.length ? G.treeReportsTo(nd.sopra.join(', ')) : G.treeReportsToYou
        nodi.push({ bot: nd.id || '', x: nd.x, y, w: l.w, h: l.h, k: nd.stato[0], ico: nd.ico, foto: nd.foto, sua: nd.sua, emoji: nd.emoji, ctx: nd.ctx || null, server: nd.server || '', soloSegno: Boolean(Z), id, nome: nd.nome, righe: [breve], classe: nd.finto ? 'snodo-team' : l.riga.senza ? 'previsto' : '', azione: chat, figli: figliDi(nd), ora: f.ora, dice: [nd.finto ? G.treeTeam(nd.nome, nd.stato[1]) : T.hover.botKind(nd.nome, false), nd.finto ? '' : b.t.sciolti ? G.treeLoose : nd.livello ? G.treeLevel(nd.livello, b.t.nome) : b.t.nome, riporta, nd.finto ? '' : dueStati(nd.stato), nd.server ? T.server.livesOn(nd.server) : '', nd.finto ? '' : T.hover.botChat(nd.nome, nd.chat)] })
      }
    }
  }
  // Il legame tra le due parti di un team che sta su due macchine: dalla carta del capo, per la corsia sopra la sua riga
  // e il margine destro del suo riquadro, giù sotto la riga dei riquadri, lungo il margine destro del disegno fin sopra
  // la parte che vive altrove, e da lì sul rimando. Corsie e margini sono liberi: nessun tratto passa su una carta.
  // Si accende quando chi sta di là e il suo capo si sono scritti da poco, come ogni altro filo.
  // Due legami non corrono uno sull'altro: ognuno ha la sua corsia, tre pixel più in là, sotto la riga da cui parte,
  // lungo il margine destro e sopra la parte in cui arriva. Le corsie sono due: dal terzo legame si riparte dalla prima.
  let quale = 0
  for (const r of rimandi) {
    const c = dove.get(`${r.team}\n${r.nome}`)
    if (!c) continue
    const k = quale++ % 2
    const sx = c.x + c.w / 2 - 10, sopraC = c.y - c.h / 2, xb = c.banda.x0 + lb - 2, sottoRiga = fondo[c.banda.r] + 3 + 3 * k, xm = W - 2.5 - 3 * k, sopraParte = r.su - 4 - 3 * k
    filo([[sx, sopraC - 2], [sx, sopraC - 6], [xb, sopraC - 6], [xb, sottoRiga], [xm, sottoRiga], [xm, sopraParte], [r.x, sopraParte], [r.x, r.sopra - 2]], r.vivo ? 'vivo legame' : 'fermo legame', info(T.zone.link(r.nome, r.dove), r.msg ? T.hover.today(plurale(r.msg, ...T.n.message)) : '', r.vivo ? T.hover.active15 : ''), r.msg)
  }
  // Quello che è fuori regola, per chi ha scavalcato: il cartellino sulla sua carta e, nello strato, le sue linee.
  // Una linea esce da sopra la carta, corre nella corsia sopra la sua riga fino al margine sinistro del riquadro del
  // team, sale o scende lungo il margine, e arriva da sopra su chi ha ricevuto (o di fianco a chi usa il pannello):
  // corsie e margini sono liberi, quindi nessun tratto passa su una carta. Scorre da chi ha scritto a chi ha ricevuto.
  const tu = { x: xt, y: Y_TU, w: wt, h: A.tu }, CORSIA = 4
  const strada = (da, verso) => {
    const sx = da.x + 14, sopraDa = da.y - da.h / 2, corsiaDa = sopraDa - CORSIA, xl = da.sinistra
    const inizio = [[sx, sopraDa - 2], [sx, corsiaDa]]
    if (verso === tu) return [...inizio, [xl, corsiaDa], ...(xl < xt - wt / 2 - 6 ? [[xl, Y_TU], [xt - wt / 2 - 2, Y_TU]] : xl > xt + wt / 2 + 6 ? [[xl, Y_TU], [xt + wt / 2 + 2, Y_TU]] : [[xl, yTuGiu + 2]])]
    const tx = verso.x - 14, sopraA = verso.y - verso.h / 2, corsiaA = sopraA - CORSIA, fine = [[tx, corsiaA], [tx, sopraA - 2]]
    if (da.banda === verso.banda && da.i === verso.i) return [...inizio, ...fine]
    if (da.banda === verso.banda) return [...inizio, [xl, corsiaDa], [xl, corsiaA], ...fine]
    return [...inizio, [xl, corsiaDa], [xl, da.su - 9], [verso.sinistra, da.su - 9], [verso.sinistra, corsiaA], ...fine]
  }
  const scavalchi = new Map()
  for (const v of a.fuori) {
    const da = dove.get(v.da), verso = v.tipo === 'salto' ? tu : dove.get(v.a)
    if (!da || !verso) continue
    const c = scavalchi.get(v.da) || { da, nome: v.nomi[0], n: 0, verso: [], righe: [], fili: [] }
    c.n += v.n
    c.verso.push(v.tipo === 'salto' ? G.skipYou : v.nomi[1])
    c.righe.push([v.tipo === 'salto' ? G.askedYou(v.nomi[0]) : G.wroteTo(v.nomi[0], v.nomi[1]), v.via.length ? G.through(v.via.join(', ')) : ''].filter(Boolean).join(' ') + (v.n > 1 ? ` · ${G.treeOutside(v.n)}` : ''), v.cosa)
    c.fili.push(filoAcceso(tracciato('M' + strada(da, verso).map((p) => p.join(' ')).join(' L')), 'errore fuori v1'))
    scavalchi.set(v.da, c)
  }
  const cartellini = [], fuoriRegola = []
  for (const [bot, c] of scavalchi) {
    const scelto = vista.scavalco === bot
    // Sul cartellino sta il destinatario, se è uno solo e ci sta; altrimenti quanti sono gli scavalchi.
    const posto = Math.floor((c.da.w - 12) / 5.4) - 2 - (c.n > 1 ? 3 : 0)
    const t = c.verso.length === 1 && posto >= 3 ? G.skipTag(tronca(c.verso[0], posto), c.n) : G.skipTagMany(c.n)
    const lw = larga(t) * 5.4 + 8, x = c.da.x + c.da.w / 2 - lw + 3, y = c.da.y - c.da.h / 2 - 7
    const dice = [G.skipTitle(c.nome, c.n), ...c.righe, scelto ? G.skipHide : G.skipKeep]
    cartellini.push(`<g class="scavalco clic${scelto ? ' scelto' : ''}" data-scavalco="${e(bot)}"${info(dice)}${premibile('scavalco:' + bot, dice.join('. '))} aria-pressed="${scelto}"><rect x="${Math.round(x * 10) / 10}" y="${y}" width="${Math.round(lw * 10) / 10}" height="13"/><text x="${Math.round((x + lw / 2) * 10) / 10}" y="${y + 9.5}" text-anchor="middle">${e(t)}</text></g>`)
    fuoriRegola.push(`<span class="fuori-di${scelto ? ' mostra' : ''}" data-fuori="${e(bot)}">${c.fili.join('')}</span>`)
    const carta = nodi.find((d) => d.bot === bot)
    if (carta) Object.assign(carta, { fuori: bot, dice: [...carta.dice.slice(0, -1), G.skipTitle(c.nome, c.n), carta.dice.at(-1)] })
  }
  const quanteFuori = a.fuori.reduce((n, v) => n + v.n, 0)
  nodi.unshift({ x: xt, y: Y_TU, w: wt, h: A.tu, forma: 'riga', ico: '·tu', ...(TU() ? { umano: largo ? 256 : 128, nome: TU().nome, righe: TU().righe } : { nome: T.diagramma.you, righe: a.livelloTu ? [a.livelloTu] : [] }), classe: 'tu', dice: [TU() ? TU().dice : T.diagramma.you, a.livelloTu, a.orca ? plurale(a.gruppi, ...G.nGroup) : plurale(a.quantiTeam ?? a.team.length, ...G.nTeam), Z ? plurale(Z.length, ...T.zone.nMachine) : '', a.vecchia ? G.orcaStaleLong : '', quanteFuori ? G.treeOutside(quanteFuori) : ''] })
  const H = giu - 10
  const etichetta = G.treeAria(a.orca ? plurale(a.gruppi, ...G.nGroup) : plurale(a.quantiTeam ?? a.team.length, ...G.nTeam), plurale(a.team.reduce((n, t) => n + t.quanti, 0), ...G.nBot)) + (Z ? ' ' + T.zone.aria(Z.map((z) => `${nomeZona(z)}: ${z.quanti ? plurale(z.quanti, ...G.nBot) : T.zone.empty}${statoZona(z) ? `, ${statoZona(z)}` : ''}`).join('; ')) : '')
  // I nodini di chi lavora pulsano nello strato sotto il disegno, come nel diagramma a un centro solo.
  const vivi = nodi.map((d) => (d.figli ? figliSvg(d.figli, d.x - d.w / 2, d.y + d.h / 2, d.y - d.h / 2, { nome: d.nome, ora: f.ora }).vivi : '')).join('')
  const taglio = largo ? 'largo' : 'stretto'
  return `<svg class="${taglio} albero" viewBox="0 0 ${W} ${H}" role="group" aria-label="${e(etichetta)}">${tocchi.join('')}${scritte.join('')}${nodi.map(nodo).join('')}${cartellini.join('')}</svg><div class="strato ${taglio} albero" data-g="w:${W}" aria-hidden="true"><svg viewBox="0 0 ${W} ${H}">${sfondo.join('')}${sotto.join('')}</svg>${accesi.join('')}${fuoriRegola.join('')}${vivi}</div>`
}

/** Il diagramma nei due tagli (il CSS mostra quello adatto alla larghezza) con la sua legenda. */
export function diagramma(q, ora, vista = {}) {
  const f = { ...flusso(q, ora), ora }
  // Più di un team, o una gerarchia definita: l'albero, con uno snodo per team invece di uno solo.
  if (f.albero) {
    const G = T.gerarchia, fuori = f.albero.fuori.reduce((n, v) => n + v.n, 0)
    return `<figure class="diagramma con-albero">${albero(f, false, vista)}${albero(f, true, vista)}</figure>
    <div class="legenda fili">
      <span class="c-filo"><i class="filo"></i>${f.albero.conGerarchia ? G.treeLegendReports : f.albero.orca ? G.treeLegendGroup : G.treeLegendTeam}</span>${f.albero.vecchia ? `<span class="c-aspetta vivo">${G.orcaStale}</span>` : ''}
      <span class="c-aspetta"><i class="filo spesso"></i>${T.diagramma.legend.waiting}</span>
      <span class="c-lavoro"><i class="filo spesso"></i>${T.diagramma.legend.active}</span>
      <span class="c-errore"><i class="cartellino-l" aria-hidden="true">↗</i>${G.treeLegendOutside}${fuori ? ` <b class="num">${fuori}</b>` : ''}</span>
      <span class="c-lavoro"><i class="pip-l"></i>${T.diagramma.legend.agentStarted}</span>${f.albero.zone && f.albero.team.some((t) => t.altrove && t.altrove.length) ? `<span class="c-filo"><i class="filo tratto"></i>${T.zone.legend}</span>` : ''}
      <button type="button" class="collega" data-vista="gerarchia">${T.schede.hierarchy} ›</button>
      <span class="muto">${plurale(f.messaggiOggi, ...T.n.messageToday)}</span>
    </div>
    ${comeSiLegge((f.albero.orca ? G.treeHelpOrca : G.treeHelp) + (f.albero.zone ? T.zone.help : ''))}`
  }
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
const STATO_BREVE = vive(() => ({ needs_you: ['aspetta', T.stato.waitingOnYou], in_progress: ['lavoro', T.stato.inProgress], planned: ['previsto', T.stato.planned] }))
const nomeCorsia = (p) => p || T.coda.noProject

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
  return { tono: 'poi', testo: T.tempo.date(d.getDate(), d.getMonth(), d.getFullYear() === adesso.getFullYear() || g < 300 ? 0 : d.getFullYear()) }
}
const scadenza = (v, ora) => {
  const s = scadenzaUmana(v, ora)
  return s ? `<span class="scad ${s.tono}" title="${T.scad.due(e(giornoOra(v.scadenza, ora).replace(/ ?23:59$/, '') || T.scad.today))}">${e(s.testo)}</span>` : ''
}
/** L'età di una voce: da quando è nata (o, se non si sa, dall'ultima attività). */
const eta = (v, ora) => (v.nato || v.da ? durata((ora - (v.nato || v.da)) / 1000) : '')

/** Le domande di una voce: `domande` dal worker. */
export const quesitiDi = (v) => (v.domanda && Array.isArray(v.domanda.domande) ? v.domanda.domande : [])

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
  for (const [chiave, s] of Object.entries(q.scelte || {})) fuori[chiave] = { o: s.o, quando: s.quando, stato: 'inviata' }
  return fuori
}

/**
 * Il bot che riceve le scelte, quando nel menu «Send choices to» ce n'è uno che c'è; altrimenti null (il clic
 * copia e apre la chat). Con «the bot that asked» e una voce `v`: il bot che ha quella voce; senza voce, la
 * scritta «the bot that asked».
 */
export const botScelte = (q, v) =>
  // Dove le scelte vanno a chi tiene la coda, quella su un item di un altro bot (sta nella fila unica) va a quel bot.
  EDIZIONE.scelteAllaCoda ? (v && (q.coda.altre || []).some((x) => x.uid === v.uid) ? v.bot : q.coda.bot || (v && v.bot) || '') : q.invioScelte && q.invioScelte.suo ? (v ? v.bot || q.coda.bot || T.coda.theBotThatAsked : T.coda.theBotThatAsked) : q.invioScelte && q.invioScelte.bot ? q.invioScelte.bot : null

/**
 * Il testo della risposta copiato quando niente parte: come lo scriverebbe la risposta rapida di Orca
 * («domanda → scelta» quando le domande sono più d'una), col numero dell'item davanti, perché nella chat
 * le domande aperte possono essere tante. Null: quella scelta non c'è.
 */
export function testoRisposta(v, q, o) {
  const quesiti = quesitiDi(v)
  const opzione = quesiti[q] && quesiti[q].opzioni[o]
  if (!opzione) return null
  return T.coda.answerText(v.numero, quesiti.length > 1 ? quesiti[q].chiede : '', opzione.etichetta)
}

/** Le scelte di una domanda che hanno un esito: una sola per una domanda normale, una per opzione se se ne possono scegliere più d'una. */
export const esitiDomanda = (v, q, x, esiti) =>
  (x.multi ? x.opzioni.map((_, i) => esiti[chiaveScelta(v.uid, v.domanda.evento, q, i)]) : [esiti[chiaveScelta(v.uid, v.domanda.evento, q)]]).filter((es) => es && x.opzioni[es.o])

/** Una scelta che sta partendo o è partita: su quella domanda di quella voce non se ne manda un'altra. */
const sceltaFerma = (es) => Boolean(es && (es.stato === 'invio' || es.stato === 'inviata'))

/**
 * L'opzione che una riga ha già preso per una domanda a scelta singola: quella che sta partendo o è partita per
 * almeno uno dei suoi item (`membri`: la voce della riga e gli altri item che le stanno dentro). Da lì in poi la riga
 * manda a tutti quella, o niente: un'altra opzione non parte per nessuno, nemmeno per gli item rimasti indietro.
 * Null: nessuna ancora (o la domanda accetta più scelte, e ogni opzione va per conto suo).
 */
export function opzionePresa(membri, q, esiti) {
  for (const m of membri) {
    const x = quesitiDi(m)[q]
    if (!x || x.multi) return null
    const es = esitiDomanda(m, q, x, esiti || {}).find(sceltaFerma)
    if (es) return es.o
  }
  return null
}

/** Cosa dice una domanda dopo il clic su una sua opzione. `bot` riceve le scelte; `chi` è il bot della voce, la cui chat si apre. */
function esitoScelta(esito, opzione, bot, chi) {
  const scelta = `«${e(opzione.etichetta)}»`
  // La spiegazione prima del primo invio (avvio.js) la mette `domanda`, sotto i tasti: qui non c'è un esito da dire.
  if (esito.stato === 'conferma') return ''
  if (esito.stato === 'aperta') return `<p class="dopo-scelta c-aspetta" role="status">${T.coda.answerThere(scelta, e(chi))}${esito.copiata ? T.coda.copied : ''}</p>`
  if (esito.stato === 'invio') return `<p class="dopo-scelta c-lavoro" role="status">${T.coda.sending(scelta, e(bot))}</p>`
  if (esito.stato === 'inviata') return `<p class="dopo-scelta c-finito" role="status">${T.coda.sent(e(bot || chi || T.coda.theBot), esito.quando ? oraDi(esito.quando) : '', scelta)}</p>`
  if (esito.stato === 'cambiata') return `<p class="dopo-scelta c-aspetta" role="status">${e(esito.motivo || T.coda.changed)}</p>`
  // «Forse è partita» (il comando è stato fermato a metà, o l'attesa è scaduta): niente «riprova», prima si guarda la chat.
  // Lo dice `forse`, non le parole del motivo: quelle del pannello sono nella lingua scelta.
  const motivo = esito.motivo || T.coda.unknownError
  return `<p class="dopo-scelta c-errore" role="alert">${esito.forse ? T.coda.notConfirmed(e(motivo)) : T.coda.notSent(e(motivo), e(chi))}</p>`
}

/** L'esito della stessa scelta su un altro item con la stessa domanda: una riga corta, col numero dell'item. */
function esitoGemella(g, esito) {
  const [k, detto] = esito.stato === 'inviata' ? ['finito', T.fila.twinSent] : esito.stato === 'invio' ? ['lavoro', T.fila.twinSending] : esito.stato === 'aperta' ? ['aspetta', ''] : ['errore', (esito.forse ? T.fila.twinUnsure : T.fila.twinFailed)(e(esito.motivo || T.coda.unknownError))]
  return detto ? `<p class="dopo-scelta c-${k}" role="${k === 'errore' ? 'alert' : 'status'}">${T.fila.twinOutcome(e(g.numero), detto)}</p>` : ''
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
 * (voce, evento, domanda, opzione): nessun testo del bot finisce negli attributi. Mentre una scelta parte e
 * dopo che è partita, i tasti di quella domanda sono spenti (di una domanda a più scelte, solo quello
 * premuto): niente doppio invio. Una domanda senza opzioni resta testo. Il contesto (l'ultimo commento) si
 * mostra solo quando una domanda non c'è. `dove` distingue i tasti della stessa voce in «Decide now» e
 * nella sua corsia; `esiti` sono le scelte con un esito, per `chiaveScelta`.
 */
/**
 * Il titolo di un item accanto a un tasto che manda qualcosa: quello che il worker ha preparato con `titoloItem`
 * (src/norma.ts), la stessa funzione che lo scrive nel messaggio al bot. Qui non si accorcia e non si riscrive: si
 * legge quello che parte, coi percorsi interi. Vuoto: l'item non ha un titolo, e da lì non parte niente.
 */
export const titoloDi = (v) => (v && typeof v.titolo === 'string' ? v.titolo : '')
/** Lo stesso, pronto per l'HTML; senza titolo lo dice, in grigio. */
export const titoloScritto = (v) => (titoloDi(v) ? e(titoloDi(v)) : `<span class="muto">${e(T.coda.noTitleWord)}</span>`)

export function domanda(v, dove, esiti, bot, verso, gemelle = []) {
  const d = v.domanda
  const quesiti = quesitiDi(v)
  const cb = avvisoCreaBot(v, dove, verso)
  if (!d || !(quesiti.length || d.contesto)) return cb || `<p class="chiede muto">${T.coda.noQuestion}</p>`
  if (!quesiti.length) return `${cb}<p class="contesto">${e(d.contesto)}</p>`
  const molti = quesiti.length > 1
  const chi = v.bot || bot || ''
  // Un item senza titolo, dove un clic manda: il messaggio non direbbe a che cosa si risponde. I tasti restano spenti, e lo si dice.
  // In una riga che risponde a più item ne basta uno senza titolo: per lui non partirebbe, e la riga promette una risposta a tutti.
  const unoSenza = gemelle.some((g) => !titoloDi(g)) || (gemelle.length > 0 && !titoloDi(v))
  const senzaTitolo = Boolean(bot) && (!titoloDi(v) || unoSenza)
  return `${cb}<div class="quesiti">${quesiti
    .map((x, q) => {
      const fatti = esitiDomanda(v, q, x, esiti || {})
      const ferma = sceltaFerma
      // La stessa domanda su altri item dello stesso bot: un clic manda la scelta a ognuno, e ognuno ha il suo esito.
      const delleGemelle = gemelle.map((g) => ({ g, fatti: esitiDomanda(g, q, x, esiti || {}) }))
      const tutteFerme = (i) => delleGemelle.every(({ fatti: f }) => (x.multi ? ferma(f.find((es) => es.o === i)) : f.some(ferma)))
      // A scelta singola la riga ha una risposta sola: presa un'opzione (sta partendo, o è partita per un item), le
      // altre si spengono per tutti, e quella resta accesa finché un item della riga non l'ha ancora avuta.
      const presa = opzionePresa([v, ...gemelle], q, esiti)
      const tasti = x.opzioni.map((o, i) => {
        const si = x.consigliata === i
        const suo = fatti.find((es) => es.o === i)
        const spento = d.mancano || senzaTitolo || (x.multi ? ferma(suo) && tutteFerme(i) : presa !== null && (i !== presa || (fatti.some(ferma) && tutteFerme(i))))
        const premuta = suo && suo.stato !== 'cambiata'
        const fa = suo && suo.stato === 'inviata' ? T.coda.sentTo(bot) : bot ? T.coda.sendsTo(bot) : T.coda.copiesAndOpens(chi)
        const dice = d.mancano ? `${LETTERE[i] || '·'}: ${o.etichetta}. ${T.coda.moreInOrcaShort}` : senzaTitolo ? `${LETTERE[i] || '·'}: ${o.etichetta}. ${unoSenza ? T.coda.noTitleRowShort : T.coda.noTitleShort}` : `${LETTERE[i] || '·'}: ${o.etichetta}${si ? ` (${T.coda.recommended})` : ''}. ${fa}`
        // Il tasto porta l'impronta della domanda com'è disegnata qui (e quelle degli altri item della riga, nello
        // stesso ordine di `data-anche`): il worker manda solo se in Orca la domanda ha ancora quell'impronta.
        const anche = gemelle.length ? ` data-anche="${e(gemelle.map((g) => g.uid).join(' '))}" data-anche-impronte="${e(gemelle.map((g) => (g.domanda && g.domanda.impronta) || '-').join(' '))}"` : ''
        return `<button type="button" class="scelta${si ? ' si' : ''}${premuta ? ` premuta ${suo.stato}` : ''}" data-scelta="${e(v.uid)}" data-evento="${e(d.evento)}" data-impronta="${e(d.impronta || '')}" data-q="${q}" data-o="${i}"${anche}${bot ? '' : verso.azione} data-k="scelta:${dove}:${e(v.uid)}:${q}:${i}" title="${e(dice)}"${spento ? ' disabled' : ''}${premuta ? ' aria-current="true"' : ''}><b class="lettera" aria-hidden="true">${LETTERE[i] || '·'}</b><span class="op-testo">${e(o.etichetta)}${o.dettaglio ? `<span class="spiega">${e(o.dettaglio)}</span>` : ''}</span>${suo && suo.stato === 'inviata' ? '<span class="spunta" aria-hidden="true">✓</span>' : suo && suo.stato === 'invio' ? `<span class="invio-ora">${T.fila.sendingShort}</span>` : si ? `<span class="consigliata">${T.coda.recommended}</span>` : ''}</button>`
      })
      const nota = x.multi ? `<p class="muto nota-multi">${bot ? T.coda.pickManyEach(e(bot)) : T.coda.pickMany}</p>` : ''
      return `<div class="quesito" role="group" aria-label="${e(x.chiede)}"><p class="chiede">${molti ? `<b class="num">${q + 1}.</b> ` : ''}${e(x.chiede)}</p>${tasti.length ? `<div class="scelte">${tasti.join('')}</div>${nota}` : ''}${fatti.map((es) => (es.stato === 'conferma' && bot && (es.impronta === undefined || es.impronta === (d.impronta || '')) ? confermaPrimoInvio({ v, q, o: es.o, opzione: x.opzioni[es.o], bot, dove, gemelle, quando: es.quando, blocco: es.blocco === true }) : esitoScelta(es, x.opzioni[es.o], bot || '', chi))).join('')}${delleGemelle.flatMap(({ g, fatti: f }) => f.map((es) => esitoGemella(g, es))).join('')}</div>`
    })
    .join('')}</div>${d.mancano ? `<p class="mancano c-aspetta" role="note">${T.coda.moreInOrca(e(chi || T.coda.theBot))}</p>` : senzaTitolo && quesiti.some((x) => x.opzioni.length) ? `<p class="mancano c-aspetta" role="note">${(unoSenza ? T.coda.noTitleRow : T.coda.noTitle)(e(chi || T.coda.theBot))}</p>` : ''}`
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
export const versoChat = (q, v) => {
  const nome = (v && v.bot) || q.coda.bot
  const chat = chatDi(q.bot.find((b) => b.nome === nome && (!v || (b.server?.via ?? '') === (v.server?.via ?? ''))), (v && v.chat) || '')
  return { azione: azApri(chat, 'bot:' + nome), dice: chat ? T.coda.answerIn(nome) : T.coda.goCard(nome), inOrca: Boolean(chat) }
}

/**
 * Una decisione in cima: la testa (progetto, scadenza, titolo) è un tasto che apre la chat del bot, sotto
 * ci sono le domande coi loro tasti, in fondo il link alla chat. Una carta senza opzioni lo mostra sempre.
 */
function decisione(v, ora, verso, esiti, bot, lavora = '', server = null) {
  const da = eta(v, ora)
  const conTasti = quesitiDi(v).some((x) => x.opzioni.length)
  return `<li class="dec p${v.priorita}${conTasti ? ' con-tasti' : ''}"><button type="button" class="dec-tasto"${verso.azione} data-k="dec:${e(v.uid)}" title="${e(verso.dice)}">
    <span class="dec-testa">${pallino(v)}${nomeConServer({ nome: nomeCorsia(v.progetto), server }, 'prog')}${scadenza(v, ora)}${vecchioSu(v)}</span>
    <span class="dec-cosa">${titoloScritto(v)}</span>
  </button>
  <div class="dec-domande">${domanda(v, 'dec', esiti, bot, verso)}</div>
  <div class="dec-piede">${da ? `<span class="muto num">${T.coda.open(da)}</span>` : ''}${lavora}<button type="button" class="va collega"${verso.azione} data-k="va:${e(v.uid)}">${e(verso.dice)} ›</button></div></li>`
}

/** Una voce in corsia: pallino, testo senza il progetto, stato breve, età, scadenza. Un clic apre la domanda. */
function voceCorsia(v, ora, aperta, verso, esiti, bot, lavora = '') {
  // Una voce mandata dice che è partita e a che ora, non più che aspetta; dopo dieci minuti senza che il bot la tocchi, lo dice.
  const [k, testo] = v.inviata ? (v.inviata.fermo ? ['aspetta', T.fila.sentStale(durata((ora - v.inviata.quando) / 1000), bot || v.bot || T.coda.theBot)] : ['finito', T.fila.sentShort(bot || v.bot || T.coda.theBot, oraDi(v.inviata.quando))]) : STATO_BREVE[v.stato] || [chiave((STATO_ITEM[v.stato] || ['fermo'])[0]), (STATO_ITEM[v.stato] || [0, v.stato])[1]]
  const da = eta(v, ora), id = `task-${v.numero}`
  return `<li class="voce p${v.priorita}${v.conPallino || v.priorita < 3 ? '' : ' grigia'}${aperta ? ' aperta' : ''}"><button type="button" class="voce-testa" data-voce="${e(v.uid)}" data-k="voce:${e(v.uid)}" aria-expanded="${aperta ? 'true' : 'false'}" aria-controls="${id}">${pallino(v)}<span class="cosa">${titoloScritto(v)}</span><span class="sotto"><span class="st c-${k}">${e(testo)}</span>${da ? `<span class="num">${T.coda.open(da)}</span>` : ''}${scadenza(v, ora)}${vecchioSu(v)}${lavora}</span></button>
    <div class="dettaglio" id="${id}"${aperta ? '' : ' hidden'}>${domanda(v, 'voce', esiti, bot, verso)}${v.chi ? `<div class="muto">${e(v.chi)}</div>` : ''}<button type="button" class="collega"${verso.azione}>${e(verso.dice)} ›</button></div></li>`
}

/** Una voce con tutte le scelte mandate, che il bot ha ancora tempo di raccogliere: non è più da decidere. */
const voceMandata = (v) => Boolean(v.inviata && !v.inviata.fermo)
const FILTRI = { oggi: (v) => v.oggi && !voceMandata(v), decidere: (v) => v.stato === 'needs_you' && !voceMandata(v), corso: (v) => v.stato === 'in_progress' }
/** I filtri delle corsie, per chi li ricorda (filtri.js). */
export const FILTRI_CORSIE = Object.keys(FILTRI)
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
  if (!c.voci.length) return `<div class="quieto"><b>${T.coda.empty}</b><span>${c.diTutti ? T.coda.noBotItem : T.coda.botNothingPending(e(c.bot))}</span></div>${fuoriCoda(q)}`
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
  const bot = botScelte(q)
  // Il bot che riceve la scelta su una voce: quello del menu, o con «the bot that asked» quello della voce.
  const botDi = (v) => botScelte(q, v)
  const fila = corsie(c, filtro, progetto)
  const quante = fila.reduce((n, x) => n + x.voci.length, 0)

  const decidi = prime.length
    ? `<ol class="decidi">${prime.map((v) => decisione(v, ora, verso(v), esiti, botDi(v), lavora(v), c.diTutti ? v.server : null)).join('')}</ol>
      <p class="sola-lettura muto">${q.invioScelte && q.invioScelte.suo && !EDIZIONE.scelteAllaCoda ? T.coda.choicesGoOwner : bot ? T.coda.choicesGo(e(bot)) : q.invioScelte && q.invioScelte.manca ? T.coda.choicesBotMissing(e(q.invioScelte.manca)) : T.coda.readOnly(c.diTutti ? T.coda.theBot : e(c.bot))}${c.aspettano > prime.length ? T.coda.otherWait(c.aspettano - prime.length) : ''}</p>`
    : `<div class="quieto"><b>${T.coda.nothingToDecideToday}</b><span>${T.coda.whenChoice(c.diTutti ? T.coda.itShowsUp : T.coda.botPutsIt(e(c.bot)))}</span></div>`

  const tasto = (id, nome, n) => `<button type="button" data-filtro-coda="${id}" data-k="filtro:${id || 'tutto'}" aria-pressed="${filtro === id && (id !== '' || progetto === undefined)}">${nome} <b class="num">${n}</b></button>`
  const scelta = `<label class="scegli"><span class="suono">${c.diTutti ? T.coda.labelBot : T.coda.labelProject}</span><select data-filtro-progetto data-k="filtro:progetto"${progetto === undefined ? '' : ' class="scelto"'}><option value="·tutti"${progetto === undefined ? ' selected' : ''}>${T.coda.allOf(cosa)}</option>${c.progetti.map((p) => `<option value="${e(p)}"${p === progetto ? ' selected' : ''}>${e(nomeCorsia(p))} (${c.voci.filter((v) => v.progetto === p).length})</option>`).join('')}</select></label>`
  const filtri = `<div class="filtri-coda" role="group" aria-label="${T.coda.filtersLabel}">${tasto('', T.coda.all, c.voci.length)}${tasto('decidere', T.coda.toDecide, c.aspettano)}${scelta}</div>`

  const corsia = (x) => {
    const chiusa = chiuse.has(x.progetto) && progetto === undefined
    const urgenti = [0, 1].map((p) => [p, x.voci.filter((v) => v.priorita === p).length]).filter(([, n]) => n)
    // Con la coda di tutti la corsia è un bot: se vive su un server, il server è scritto accanto.
    const id = 'corsia-' + (c.progetti.indexOf(x.progetto) + 1)
    return `<section class="corsia${chiusa ? ' chiusa' : ''}"><h3><button type="button" class="corsia-testa" data-corsia="${e(x.progetto)}" data-k="corsia:${e(x.progetto)}" aria-expanded="${chiusa ? 'false' : 'true'}" aria-controls="${id}"><span class="apre" aria-hidden="true">${chiusa ? '▸' : '▾'}</span>${nomeConServer({ nome: x.nome, server: c.diTutti ? x.voci[0].server : null }, 'nome')}${urgenti.length ? `<span class="urgenti">${urgenti.map(([p, n]) => `<span class="u" title="${n} ${PRIORITA[p]}"><span class="pal p${p}" aria-hidden="true"></span><span class="num">${n}</span><span class="suono"> ${PRIORITA[p]}</span></span>`).join('')}</span>` : ''}<span class="quanti num" title="${plurale(x.aperti, ...T.n.openItem)}">${x.voci.length === x.aperti ? x.aperti : T.coda.nOf(x.voci.length, x.aperti)}</span></button></h3>
      <ol class="voci" id="${id}"${chiusa ? ' hidden' : ''}>${x.voci.map((v) => voceCorsia(v, ora, aperte.has(v.uid), verso(v), esiti, botDi(v), lavora(v))).join('')}</ol></section>`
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
      <h2>${T.coda.by(cosa)} <small class="num">${filtro || progetto !== undefined ? T.coda.nOf(quante, c.voci.length) : plurale(c.voci.length, ...T.n.itemOpen)}</small></h2>
      ${filtri}
      <div class="corsie">${fila.map(corsia).join('') || vuoto}</div>
      <p class="legenda-p muto" aria-hidden="true">${PRIORITA.map((t, p) => `<span><span class="pal p${p}"></span>${t}</span>`).join('')}</p>
      ${fuoriCoda(q)}
    </section>
  </div>`
}

// ---------- la fila unica: gli item di tutti i bot e gli agenti fermi, in un ordine solo ----------
// L'ordine, la fascia, la priorità mostrata e i motivi li ha già calcolati il worker (`coda.fila`, src/precedenza.ts).
// Qui si disegna: quattro schede (aspettano te, in corso, in attesa, previsti), la striscia delle foto dei bot che fa
// da filtro, le fasce d'urgenza, e per ogni riga posizione, foto, titolo, bot, motivi, priorità ed età.

/** Le voci su cui si può scegliere: quelle della coda e quelle degli altri bot, che stanno nella fila. Per uid. */
export const vociPerUid = (c) => new Map([...(c.voci || []), ...(c.altre || [])].map((v) => [v.uid, v]))
export const SCHEDE_FILA = ['tu', 'corso', 'attesa', 'previsti']
// `working` è come Orca chiama dentro di sé quello che la CLI stampa `in_progress`.
const schedaDi = (stato) => (stato === 'needs_you' ? 'tu' : stato === 'in_progress' || stato === 'working' ? 'corso' : stato === 'waiting' ? 'attesa' : 'previsti')
/** Un testo per il confronto: com'è, tolti solo gli spazi in testa e in coda e pareggiata la forma Unicode (una «è» scritta in due modi). */
const pari = (t) => String(t ?? '').normalize('NFC').trim()
/**
 * Due voci chiedono la stessa cosa, e una scelta può valere per tutte e due: le stesse domande nello stesso ordine, e
 * per ognuna lo stesso testo, la stessa scelta multipla, la stessa consigliata, le stesse opzioni allo stesso posto con
 * la stessa etichetta e lo stesso dettaglio. Il confronto è sul testo intero, carattere per carattere: «1.11» e «11.1»,
 * «<» e «>», «+5» e «-5» sono domande diverse. Una domanda che il worker ha accorciato o ritoccato per lo schermo
 * (`intera` falso, o assente) non è uguale a nessun'altra: di lei qui c'è solo l'inizio. Nel dubbio, due righe.
 * Dalla 0.12.5 le righe le fa il worker con la stessa regola (`stessaDomanda` in src/norma.ts), ed è lui che le conta.
 * Questa resta per un solo uso, `gemellaAncora`: riguardare al clic, prima di mandare, l'item com'è adesso. Le copie
 * sono quindi due, questa e quella di src/norma.ts: chi ne cambia una cambia anche l'altra. Che dicano lo stesso lo
 * controlla, coppia per coppia, la prova «the same-question rule is written twice» di src/generic.test.ts.
 */
export function stessaDomanda(a, b) {
  if (!a || !b || !a.domanda || !b.domanda || a.domanda.intera !== true || b.domanda.intera !== true || a.domanda.mancano || b.domanda.mancano) return false
  const x = quesitiDi(a), y = quesitiDi(b)
  return x.length > 0 && x.length === y.length && x.every((d, i) => {
    const z = y[i]
    if (pari(d.chiede) !== pari(z.chiede) || d.multi !== z.multi || (d.consigliata ?? null) !== (z.consigliata ?? null)) return false
    if (!Array.isArray(d.opzioni) || !Array.isArray(z.opzioni) || !d.opzioni.length || d.opzioni.length !== z.opzioni.length) return false
    return d.opzioni.every((o, j) => pari(o.etichetta) === pari(z.opzioni[j].etichetta) && pari(o.dettaglio) === pari(z.opzioni[j].dettaglio))
  })
}

/**
 * Le righe della fila, nell'ordine del worker. Ogni riga ha la sua voce (`v`) o la sua attesa (`attesa`, per un agente
 * fermo in un terminale), la scheda in cui sta, il bot (per la foto), le `gemelle` (altri item dello stesso bot con la
 * stessa domanda: stanno in questa riga, e una scelta va a ognuno) e i `rimandi` (gli altri doppioni, che restano
 * righe a sé). Quali voci stanno in una riga sola lo dice il worker (`gemelle` sulla riga della fila): è con quelle
 * righe che conta, e qui si disegnano.
 */
export function righeFila(q) {
  const c = q.coda
  const voci = vociPerUid(c)
  const attese = new Map((q.attese || []).map((a) => [a.chiave, a]))
  const bot = new Map((q.bot || []).map((b) => [b.id, b]))
  const inFila = new Map((c.fila || []).map((f) => [f.uid, f]))
  const prese = new Set(), righe = []
  for (const f of c.fila || []) {
    if (prese.has(f.uid)) continue
    if (f.tipo === 'agente') {
      const attesa = attese.get(f.uid)
      if (attesa) righe.push({ f, uid: f.uid, scheda: 'tu', attesa, bot: f.botId ? bot.get(f.botId) : undefined, gemelle: [], rimandi: [], mandata: false, ferma: false })
      continue
    }
    const v = voci.get(f.uid)
    if (!v) continue
    const scheda = schedaDi(v.stato)
    const doppi = scheda === 'tu' ? (f.doppioni || []).map((uid) => ({ f: inFila.get(uid), v: voci.get(uid) })).filter((d) => d.f && d.v && d.v.stato === 'needs_you') : []
    const gemelle = doppi.filter((d) => !prese.has(d.f.uid) && (f.gemelle || []).includes(d.f.uid))
    for (const g of gemelle) prese.add(g.f.uid)
    // Mandata: ogni item della riga ha tutte le sue scelte partite, e il bot ha ancora tempo per raccoglierle. Per chi
    // usa il pannello è fatta: non conta tra le righe che aspettano, e sta nel gruppo «sent, waiting for the bot».
    // Ferma: tutte partite, ma da più di dieci minuti il bot non ha toccato un item: torna tra quelle che aspettano.
    const membri = [v, ...gemelle.map((g) => g.v)]
    const partite = scheda === 'tu' && membri.every((m) => m.inviata)
    const ferma = partite && membri.some((m) => m.inviata.fermo)
    righe.push({ f, uid: f.uid, scheda, v, bot: f.botId ? bot.get(f.botId) : undefined, gemelle: gemelle.map((g) => g.v), rimandi: doppi.filter((d) => !gemelle.includes(d)).map((d) => d.v), mandata: partite && !ferma, ferma })
  }
  return righe
}

/**
 * Al clic su un'opzione di una riga unita: gli altri item a cui va la scelta. Solo quelli che il tasto portava quando
 * è stato disegnato (`anche`: erano nell'elenco sopra i tasti) e che nel quadro di adesso stanno ancora nella riga di
 * `uid`: stesso bot, e la stessa domanda sul testo intero. Uno comparso dopo il disegno non c'è: non era nell'elenco.
 */
export function gemelleAlClic(q, uid, anche, impronte) {
  const riga = righeFila(q).find((r) => r.uid === uid && r.v)
  const nellaRiga = new Map((riga ? riga.gemelle : []).map((g) => [g.uid, g]))
  const disegnata = new Map((anche || []).map((x, i) => [x, impronte ? impronte[i] : undefined]))
  // Con le impronte: l'item dev'essere ancora quello disegnato sul tasto, non solo uno che sta nella riga adesso.
  return [...disegnata.keys()].map((x) => nellaRiga.get(x)).filter((g) => g && (!impronte || (g.domanda.impronta || '') === disegnata.get(g.uid)))
}

/**
 * Subito prima di mandare la scelta a uno di quegli item (`vista`: com'era al clic), lo si riguarda nel quadro di
 * adesso: deve aspettare ancora, con la stessa domanda di allora (lo stesso evento e la stessa impronta), uguale parola
 * per parola a quella premuta (`capo`), e con quell'opzione. Restituisce la voce com'è adesso, o null: allora non riceve niente.
 */
export function gemellaAncora(q, capo, vista, qi, oi) {
  const g = vociPerUid(q.coda).get(vista.uid)
  if (!g || g.stato !== 'needs_you' || !g.domanda || !g.domanda.evento || !vista.domanda || g.domanda.evento !== vista.domanda.evento) return null
  if ((g.domanda.impronta || '') !== (vista.domanda.impronta || '') || g.domanda.mancano) return null
  const sua = quesitiDi(g)[qi]
  return sua && sua.opzioni[oi] && stessaDomanda(capo, g) ? g : null
}

/** Il titolo di una riga che si legge soltanto (in corso, in attesa, previsti): quello dell'item senza pallino né sveglia, col progetto davanti quando il titolo ne ha uno. */
const titoloFila = (q, v) => (q.coda.diTutti || !v.progetto ? v.testo : `${v.progetto} · ${v.testo}`)
/** La foto di una riga: quella che il bot ha in Orca (caricata, mascotte, emoji, o le iniziali), col segno del server. Senza cornice di stato. */
export const fotoFila = (b) => `<span class="fpfp">${siglaFila(b) || ritratto({ nome: b.nome, ico: chiaveIcona(b), bot: true, foto: b.foto, sua: suaDi(b), emoji: b.emoji ?? null })}${suServer(b)}</span>`
/** Quanti colori hanno i riquadri delle iniziali (`.sigla-q.q0`…, in regia.css). */
export const COLORI_SIGLA = 8
/**
 * Un bot senza foto (né caricata, né mascotte, né emoji): un riquadro pieno, grande come una foto, con le sue iniziali.
 * Il colore è uno degli otto del foglio di stile, sempre lo stesso per quel bot: lo decide il suo id. Vuoto: ha una foto.
 */
function siglaFila(b) {
  const sigla = b.fotoSua || b.emoji || haFoto(b.foto) ? '' : inizialiDi(b.nome)
  return sigla ? `<span class="pfp sigla-q q${impronta(b.id || b.nome, 2166136261) % COLORI_SIGLA}" aria-hidden="true"><b>${e(sigla)}</b></span>` : ''
}
/** Un agente in un terminale, che non è di un bot: il segno del terminale. */
export const fotoAgente = () => `<span class="fpfp"><span class="pfp segno-t" aria-hidden="true"><b>${T.fila.agentSign}</b></span></span>`

/** Perché una riga è dov'è, in parole: solo quello che il worker ha calcolato. */
export function motiviFila(r, ora, q) {
  const detti = []
  // Mandata da più di dieci minuti e il bot non l'ha raccolta: è il primo motivo, perché è per questo che la riga è tornata.
  if (r.ferma) detti.push(T.fila.sentStale(durata((ora - Math.max(...[r.v, ...r.gemelle].map((m) => m.inviata.quando))) / 1000), botScelte(q, r.v) || r.f.bot))
  if (r.attesa && r.attesa.da) detti.push(T.fila.stoppedFor(durata((ora - r.attesa.da) / 1000)))
  for (const m of r.f.precedenza.motivi) {
    if (m.chiave === 'scaduta' || m.chiave === 'scadenza') {
      const s = r.v ? scadenzaUmana(r.v, ora) : null
      if (s) detti.push(s.tono === 'scaduto' ? s.testo : T.fila.due(s.testo))
    } else if (m.chiave === 'ferma' && !r.attesa) detti.push(T.fila.stopped(m.n))
    else if (m.chiave === 'attesa' && !r.attesa) detti.push(T.fila.waitingFor(durata(m.n / 1000)))
    else if (m.chiave === 'tua') detti.push(T.fila.byYou)
  }
  return detti
}

/** Il segno P di una riga: la priorità mostrata, o un trattino grigio (mai una P inventata). Un tasto, se da qui si può cambiare. */
export function segnoP(r, vista) {
  const p = r.f.precedenza.p
  const tua = r.f.precedenza.motivi.some((m) => m.chiave === 'tua')
  const dice = p === null ? (r.attesa ? T.fila.pMissingAgent : T.fila.pMissing(r.f.bot)) : tua ? T.fila.pByYou(p) : T.fila.pByBot(p, r.f.bot)
  const classe = `fp ${p === null ? 'px' : 'p' + p}${tua ? ' tua' : ''}`
  const testo = p === null ? T.fila.pNone : 'P' + p
  if (vista.puoPriorita === false) return `<span class="${classe}" role="img" aria-label="${e(dice)}" title="${e(`${dice}. ${T.fila.pNotHere}`)}">${testo}</span>`
  const aperto = vista.menuP === r.uid
  return `<button type="button" class="${classe}" data-fila-p="${e(r.uid)}" data-k="fp:${e(r.uid)}" aria-haspopup="true" aria-expanded="${aperto}" aria-label="${e(`${dice}. ${T.fila.pChange}`)}" title="${e(`${dice}. ${T.fila.pChange}`)}">${testo}</button>`
}

/** Le quattro scelte del segno P, più il ritorno a quella del bot. Scegliere non tocca Orca: resta nello storage del plugin. */
export function menuP(r, titolo) {
  const tua = r.f.precedenza.motivi.find((m) => m.chiave === 'tua')
  // Su una riga che tiene più item (la stessa domanda) la scelta vale per tutti, in una richiesta sola.
  const anche = r.gemelle.length ? ` data-anche="${e(r.gemelle.map((g) => g.uid).join(' '))}"` : ''
  const scelta = (p) => `<button type="button" class="fp-s p${p}" data-fila-p-set="${e(r.uid)}" data-p="${p}"${anche} data-k="fps:${e(r.uid)}:${p}" aria-pressed="${Boolean(tua) && tua.n === p}">${e(T.fila.pChoice(p, T.fila.bands[p]))}</button>`
  return `<div class="fp-menu" role="group" aria-label="${e(T.fila.pMenu(titolo))}">${[0, 1, 2, 3].map(scelta).join('')}<button type="button" class="fp-s torna" data-fila-p-set="${e(r.uid)}" data-p=""${anche} data-k="fps:${e(r.uid)}:x"${tua ? '' : ' disabled'}>${r.attesa ? T.fila.pBackNone : T.fila.pBack}</button><p class="muto">${r.gemelle.length ? `${T.fila.pAll(r.gemelle.length + 1)} ` : ''}${T.fila.pHint}</p></div>`
}

/** Dove va una scelta su questa voce, detto prima del clic: al bot (nella chat dell'item, o nella sua Home), oppure da nessuna parte. */
export function doveVaScelta(q, v) {
  const chi = v.bot || q.coda.bot || T.coda.theBot
  const bot = botScelte(q, v)
  if (!bot) return T.fila.goesNowhere(e(chi))
  const alSuo = EDIZIONE.scelteAllaCoda ? (q.coda.altre || []).some((x) => x.uid === v.uid) : Boolean(q.invioScelte && q.invioScelte.suo)
  const nellItem = bot === chi && ((Boolean(EDIZIONE.scelteAllaCoda) && !alSuo) || !/^bot-group-member-/.test(v.chat || ''))
  return nellItem ? T.fila.goesToItem(e(bot)) : T.fila.goesToHome(e(bot))
}

/**
 * Su una riga che tiene più item, sopra i tasti: numero e titolo di ogni item a cui va la risposta, tutti, il primo
 * compreso. Nessuno è nascosto: si legge a chi si risponde prima del clic, non dopo. Il titolo è quello che parte nel
 * messaggio (`titoloDi`), intero; a distinguere due item è sempre il numero.
 */
function itemDellaRiga(r, q) {
  if (!r.gemelle.length) return ''
  const membri = [r.v, ...r.gemelle]
  return `<div class="fr-item" role="group" aria-label="${e(T.fila.answerGoesTo(membri.length))}"><p class="fr-item-t">${e(T.fila.answerGoesTo(membri.length))}</p><ul>${membri.map((m) => `<li><b class="num">${e(T.fila.itemNumber(m.numero))}</b><span>${titoloScritto(m)}</span></li>`).join('')}</ul></div>`
}

/**
 * Quello che una riga aperta mostra per rispondere: a quali item va la risposta (se sono più d'uno), la domanda coi
 * suoi tasti, dove va una scelta, e chi l'ha chiesta. È lo stesso pezzo nella lista e sulla carta della board
 * (`dove`: «fila» o «board», che entra solo nelle chiavi del fuoco): stesso testo, stessi tasti spenti, stessa impronta.
 */
export function rispostaRiga(r, q, dove, esiti, verso) {
  const v = r.v
  return `${itemDellaRiga(r, q)}${domanda(v, dove, esiti, botScelte(q, v), verso, r.gemelle)}${quesitiDi(v).some((x) => x.opzioni.length) && !(v.domanda && v.domanda.mancano) && !(botScelte(q, v) && [v, ...r.gemelle].some((m) => !titoloDi(m))) ? `<p class="va-a muto">${doveVaScelta(q, v)}</p>` : ''}${v.chi ? `<p class="muto">${e(v.chi)}</p>` : ''}`
}

/** Una riga di «Waiting on you»: un item (si apre, con le sue domande) o un agente fermo in un terminale (si apre in Orca). */
function rigaFila(r, n, k, ora, q, vista, esiti) {
  const f = r.f
  const motivi = motiviFila(r, ora, q).map((m) => `<span class="mot">${e(m)}</span>`).join('')
  const menu = vista.menuP === r.uid && vista.puoPriorita !== false
  if (r.attesa) {
    const a = r.attesa
    // Il titolo è la domanda dell'agente quando ne ha scritta una; altrimenti il suo nome, e sotto dove sta.
    const suo = a.domanda ? a.domanda.chiede || a.titolo : a.titolo
    const generico = !suo || fraseFissa(suo)
    const titolo = generico ? a.chi : suo
    // Il worker di una consegna collegata a un item che non aspetta: sotto, di chi è e a quale item lavora, col rimando.
    const di = f.diItem
    const chi = di ? (generico ? (r.bot ? T.fila.workerOf(nomeBreve(r.bot)) : T.fila.agentIn(a.dove)) : T.fila.inTerminal(a.chi)) : r.bot ? nomeBreve(r.bot) : generico ? T.fila.agentIn(a.dove) : T.fila.inTerminal(a.chi)
    const rimando = !di ? '' : di.uid && !di.rinviato ? `<button type="button" class="collega dop" data-fila-vai="${e(di.uid)}" data-k="fri:${e(r.uid)}">${T.fila.forItem(e(di.numero))} ›</button>` : `<span class="dop">${di.rinviato ? T.fila.forItemSnoozed(e(di.numero)) : T.fila.forItem(e(di.numero))}</span>`
    return `<li class="fr f${f.precedenza.fascia} agente" data-riga="${e(r.uid)}"><div class="fr-su"><span class="fr-apre"><span class="fr-n num">${n}</span>${r.bot ? fotoFila(r.bot) : fotoAgente()}<span class="fr-c"><span class="fr-t">${e(titolo)}</span><span class="fr-m"><span class="chi">${e(chi)}</span>${serverScritto(r.bot)}${motivi}${rimando}</span></span></span><span class="fr-d">${segnoP(r, vista)}${a.apri ? `<button type="button" class="collega"${apri(a.apri)} data-k="fra:${e(r.uid)}">${T.fila.openAgent}</button>` : ''}</span></div>${menu ? menuP(r, titolo) : ''}</li>`
  }
  const v = r.v
  // Sopra i tasti che mandano: il titolo com'è nel messaggio, non quello accorciato delle altre schede.
  const titolo = titoloDi(v) || T.coda.noTitleWord
  const aperta = vista.aperte && vista.aperte.includes(r.uid) ? true : vista.richiuse && vista.richiuse.includes(r.uid) ? false : n <= 2
  const verso = versoChat(q, v)
  const quante = quesitiDi(v).length
  const note = `${r.gemelle.length ? `<span class="dop">${T.fila.sameQuestion(r.gemelle.length + 1)}</span>` : ''}${r.rimandi.length ? `<span class="dop">${r.rimandi.length === 1 ? e(T.fila.alsoItem(r.rimandi[0].numero, r.rimandi[0].bot)) : T.fila.alsoItems(r.rimandi.length)}</span>` : ''}${quante > 1 ? `<span>${T.fila.questions(quante)}</span>` : ''}`
  const rimandi = r.rimandi.map((x) => `<button type="button" class="collega" data-fila-vai="${e(x.uid)}" data-k="frv:${e(r.uid)}:${e(x.uid)}">${e(T.fila.alsoItem(x.numero, x.bot))} ›</button>`).join('')
  return `<li class="fr f${f.precedenza.fascia}${aperta ? ' aperta' : ''}" data-riga="${e(r.uid)}"><div class="fr-su"><button type="button" class="fr-apre" data-fila-riga="${e(r.uid)}" data-k="fr:${e(r.uid)}" aria-expanded="${aperta}" aria-controls="frq-${k}"><span class="fr-n num">${n}</span>${r.bot ? fotoFila(r.bot) : fotoAgente()}<span class="fr-c"><span class="fr-t">${titoloScritto(v)}</span><span class="fr-m"><span class="chi">${e(r.bot ? nomeBreve(r.bot) : f.bot)}</span>${serverScritto(r.bot)}${vecchioSu(v)}${motivi}${note}</span></span></button><span class="fr-d">${segnoP(r, vista)}${v.da ? `<span class="fr-eta num" title="${T.fila.lastActivity}">${e(fa(v.da, ora))}</span>` : ''}</span></div>${menu ? menuP(r, titolo) : ''}
    <div class="fr-q" id="frq-${k}"${aperta ? '' : ' hidden'}>${rispostaRiga(r, q, 'fila', esiti, verso)}${rimandi}<button type="button" class="collega"${verso.azione} data-k="frc:${e(r.uid)}">${e(verso.dice)} ›</button></div></li>`
}

/** Una riga delle altre schede (in corso, in attesa, previsti): foto, titolo, bot, cosa aspetta, ultima attività. */
function rigaPiana(r, ora, q) {
  const v = r.v
  return `<li class="fr piana" data-riga="${e(r.uid)}"><div class="fr-su"><span class="fr-apre">${r.bot ? fotoFila(r.bot) : fotoAgente()}<span class="fr-c"><span class="fr-t">${e(titoloFila(q, v))}</span><span class="fr-m"><span class="chi">${e(r.bot ? nomeBreve(r.bot) : r.f.bot)}</span>${serverScritto(r.bot)}${vecchioSu(v)}${v.lavora ? suCosa(v.lavora, q) : ''}${v.attende ? `<span class="fr-w">${e(v.attende)}</span>` : ''}</span></span></span><span class="fr-d">${v.da ? `<span class="fr-eta num" title="${T.fila.lastActivity}">${e(fa(v.da, ora))}</span>` : ''}</span></div></li>`
}

/**
 * Una riga del gruppo «Sent, waiting for the bot»: foto, titolo, e per ogni scelta partita cosa è stato mandato, a chi e
 * a che ora; a destra il tasto che apre la chat. Regia non scrive sull'item: dice «sent», mai che è stato registrato.
 */
function rigaInviata(r, ora, q, esiti) {
  const verso = versoChat(q, r.v)
  const bot = botScelte(q, r.v) || r.f.bot
  const membri = [r.v, ...r.gemelle]
  const partite = membri.flatMap((v) => quesitiDi(v).flatMap((x, i) => esitiDomanda(v, i, x, esiti).filter((es) => es.stato === 'inviata').map((es) => `<span class="fr-ok">${e(T.fila.sentLine(x.opzioni[es.o].etichetta, bot, es.quando ? oraDi(es.quando) : oraDi(v.inviata.quando)))}${membri.length > 1 ? ` <span class="muto">${T.fila.forItem(e(v.numero))}</span>` : ''}</span>`)))
  return `<li class="fr piana inviata" data-riga="${e(r.uid)}"><div class="fr-su"><span class="fr-apre">${r.bot ? fotoFila(r.bot) : fotoAgente()}<span class="fr-c"><span class="fr-t">${titoloScritto(r.v)}</span><span class="fr-m"><span class="chi">${e(r.bot ? nomeBreve(r.bot) : r.f.bot)}</span>${serverScritto(r.bot)}${vecchioSu(r.v)}${partite.join('')}</span></span></span><span class="fr-d"><button type="button" class="collega"${verso.azione} data-k="fri-chat:${e(r.uid)}">${T.fila.openChat}</button></span></div></li>`
}

/** Quanti item in fila non hanno una priorità nel titolo: sono quelli per cui si può chiedere ai bot di scriverla. */
export const senzaPriorita = (q) => {
  if (q.coda.titoli === false) return 0
  const voci = vociPerUid(q.coda)
  return (q.coda.fila || []).filter((f) => f.tipo === 'item' && f.botId && voci.get(f.uid) && !voci.get(f.uid).conPallino).length
}

/**
 * «N items have no priority. Ask the bots to set it…»: il tasto mostra l'anteprima del messaggio e a chi andrebbe;
 * parte solo con la conferma, una volta per bot (regia.js → `regia.priorita.chiedi` nel worker).
 */
/** Perché un bot è saltato, nella lingua del pannello quando il worker dice il codice; altrimenti la sua frase com'è. */
const percheSaltato = (x) => {
  const dice = x.perche && Object.hasOwn(T.fila.askWhy, x.perche.codice) ? T.fila.askWhy[x.perche.codice] : null
  return dice ? dice(e(x.perche.server || '')) : e(x.motivo || '')
}

function chiediPriorita(q, vista) {
  const n = senzaPriorita(q)
  const c = vista.chiedi || {}
  const aperto = c.attesa || c.anteprima || c.esiti || c.errore
  if (!n && !aperto) return ''
  const testa = n ? `<p class="fq-riga"><span>${T.fila.noPriority(n)}</span>${vista.puoPriorita === false || aperto ? '' : ` <button type="button" class="collega" data-fila-chiedi="anteprima" data-k="fq:chiedi">${T.fila.askBots}</button>`}</p>` : ''
  const chiudi = `<button type="button" class="collega" data-fila-chiedi="chiudi" data-k="fq:chiudi">${T.fila.askClose}</button>`
  let dentro = ''
  if (c.errore) dentro = `<p class="c-errore dopo-scelta" role="alert">${e(c.errore)}</p>${chiudi}`
  else if (c.esiti) dentro = `<h3>${T.fila.askDone}</h3><ul class="fq-bot">${c.esiti.map((x) => `<li><b>${e(x.nome)}</b> <span class="c-${x.stato === 'inviata' ? 'finito' : x.stato === 'errore' ? 'errore' : 'fermo'} dopo-scelta">${T.fila.askOutcome[x.stato] || e(x.stato)}${x.motivo ? `: ${percheSaltato(x)}` : ''}</span></li>`).join('')}</ul>${chiudi}`
  else if (c.anteprima) {
    const regole = c.anteprima.regole || []
    const partono = regole.filter((r) => r.gia === undefined && !r.motivo).length
    dentro = `<h3>${T.fila.askTitle}</h3><p class="muto">${T.fila.askIntro}</p>${regole[0] ? `<pre class="fq-corpo" tabindex="0">${e(regole[0].corpo)}</pre>` : ''}
      <p class="muto">${T.fila.askTo}</p><ul class="fq-bot">${regole.map((r) => `<li><b>${e(r.nome)}</b>${r.gia !== undefined ? ` <span class="muto">${T.fila.askAlready(oraDi(r.gia))}</span>` : r.motivo ? ` <span class="c-aspetta dopo-scelta">${T.fila.askSkipped(percheSaltato(r))}</span>` : ''}</li>`).join('')}</ul>
      ${partono ? '' : `<p class="muto">${T.fila.askNobody}</p>`}
      <p class="fq-tasti">${c.invio ? `<span class="c-lavoro dopo-scelta" role="status">${T.fila.askSending}</span>` : `${partono ? `<button type="button" class="tasto" data-fila-chiedi="conferma" data-id="${e(c.anteprima.impronta)}" data-k="fq:conferma">${T.fila.askConfirm(partono)}</button>` : ''}<button type="button" class="collega" data-fila-chiedi="chiudi" data-k="fq:chiudi">${T.fila.askCancel}</button>`}</p>`
  } else if (c.attesa) dentro = `<p class="muto" role="status">${T.fila.askPreparing}</p>`
  return `<section class="fq" id="fila-chiedi" aria-label="${e(T.fila.askTitle)}">${testa}${dentro ? `<div class="fq-dentro" tabindex="-1" data-k="fq:dentro">${dentro}</div>` : ''}</section>`
}

/**
 * La vista «Queue» come fila unica. `vista`: scheda («tu», «corso», «attesa», «previsti»), botFila (l'id del bot a cui
 * è ristretta; vuoto: tutti), aperte e richiuse (le righe aperte o chiuse a mano: le prime due partono aperte), menuP (la
 * riga col menu della priorità aperto), chiedi (lo stato di «Ask the bots to set it»), esiti (le scelte premute qui),
 * puoPriorita (falso dove la priorità non si può cambiare).
 */
export function fila(q, ora, vista = {}) {
  const c = q.coda
  const righe = righeFila(q)
  if (!righe.length && !c.rinviate && !q.bot.some((b) => !b.soloMotore)) return `<p class="niente">${!q.fonti.cli.ok ? T.coda.noCli(T.coda.theQueue) : T.coda.noBots}</p>`
  const scheda = SCHEDE_FILA.includes(vista.scheda) ? vista.scheda : 'tu'
  const scelto = vista.botFila && q.bot.some((b) => b.id === vista.botFila) ? vista.botFila : ''
  const esiti = esitiDi(q, vista.esiti || {})
  // Le righe mandate non contano: né nella scheda, né nella striscia. Stanno in fondo a «Waiting on you», in un gruppo chiuso.
  const conti = Object.fromEntries(SCHEDE_FILA.map((s) => [s, righe.filter((r) => r.scheda === s && !r.mandata).length]))
  const dellaScheda = righe.filter((r) => r.scheda === scheda && !r.mandata)
  const mandate = scheda === 'tu' ? righe.filter((r) => r.mandata && (!scelto || r.f.botId === scelto)) : []
  const gruppo = mandate.length
    ? `<section class="fascia inviate"><h3><button type="button" class="fi-apre" data-fila-inviate data-k="fila-inviate" aria-expanded="${Boolean(vista.inviateAperte)}" aria-controls="fila-inviate"><span class="apre" aria-hidden="true">${vista.inviateAperte ? '▾' : '▸'}</span>${T.fila.sentGroup(mandate.length)}</button></h3><p class="fi-nota muto">${T.fila.sentHint}</p><ol class="fila-piana" id="fila-inviate"${vista.inviateAperte ? '' : ' hidden'}>${mandate.map((r) => rigaInviata(r, ora, q, esiti)).join('')}</ol></section>`
    : ''
  const inVista = dellaScheda.filter((r) => !scelto || r.f.botId === scelto)
  // Con una foto scelta le righe degli altri non si vedono: si dice quante sono, perché una domanda nuova non resti nascosta.
  // Sta sopra i tasti che mandano una risposta: finché la foto è scelta la riga c'è sempre, alta uguale (una riga sola, il
  // numero nascosto quando è zero). Se comparisse da sola, sotto un puntatore fermo su «B» finirebbe «A».
  const altrove = dellaScheda.length - inVista.length
  const rigaAltrove = scelto ? `\n    <p class="fila-altrove${scheda === 'tu' ? ' c-aspetta' : ''}"><button type="button" class="collega" data-fila-bot="" data-k="fila-bot:mostra" data-fuoco="fila-bot:tutti">${T.fila.showEveryone}</button><span${altrove ? '' : ' class="vuota"'}>${T.fila.othersHidden[scheda === 'tu' ? 'tu' : 'altro'](altrove)}</span></p>` : ''
  // Questo computer, più i server abbinati su cui vive almeno un bot.
  const computer = 1 + new Set(q.bot.map((b) => nomeServer(b)).filter(Boolean)).size

  const tasti = SCHEDE_FILA.map((s) => `<button type="button" data-fila-scheda="${s}" data-k="fila-scheda:${s}" aria-pressed="${s === scheda}"${s === 'tu' && conti.tu ? ' class="amb"' : ''}>${T.fila.tabs[s]}<b class="num">${conti[s]}</b></button>`).join('')

  // La striscia delle foto: un filtro. Ogni bot porta quante righe ha nella scheda aperta; chi non ne ha non compare
  // (tranne quello scelto, che resta per poterlo togliere).
  const perBot = new Map()
  for (const r of dellaScheda) if (r.f.botId) perBot.set(r.f.botId, (perBot.get(r.f.botId) || 0) + 1)
  // Coi gruppi di Orca le foto stanno nell'ordine della barra (i bot del quadro lo sono già); senza, chi ha più righe prima.
  const presenti = q.bot.filter((b) => perBot.has(b.id) || b.id === scelto)
  const inStriscia = barraDelQuadro(q) ? presenti : presenti.sort((x, y) => (perBot.get(y.id) || 0) - (perBot.get(x.id) || 0) || nomeBreve(x).localeCompare(nomeBreve(y), 'en', { sensitivity: 'base' }))
  const unBot = (id, foto, nome, n, dice, server = '') => `<button type="button" class="fb${n ? '' : ' zero'}" data-fila-bot="${e(id)}" data-k="fila-bot:${e(id || 'tutti')}" aria-pressed="${id === scelto}" aria-label="${e(dice)}" title="${e(dice)}">${foto}<span class="fb-n">${e(nome)}</span>${server}<em class="num${scheda === 'tu' && n ? ' amb' : ''}" aria-hidden="true">${n}</em></button>`
  const striscia = `<div class="fila-bot" role="group" aria-label="${T.fila.botsLabel}">${unBot('', `<span class="fpfp"><span class="pfp segno-t tutti" aria-hidden="true"><b>∗</b></span></span>`, T.fila.allBots, dellaScheda.length, T.fila.botCount(T.fila.allBots, dellaScheda.length))}${inStriscia.map((b) => unBot(b.id, fotoFila(b), nomeBreve(b), perBot.get(b.id) || 0, `${T.fila.botCount(b.nome, perBot.get(b.id) || 0)}${nomeServer(b) ? ` · ${T.server.livesOn(nomeServer(b))}` : ''}`, serverScritto(b))).join('')}</div>`

  let corpo
  if (!inVista.length) {
    corpo = scelto
      ? `<p class="fila-vuoto">${T.fila.nothingForBot}</p>`
      : scheda === 'tu'
        ? `<div class="quieto"><b>${c.rinviate ? T.fila.allSnoozed(c.rinviate) : T.fila.nothingToDecide}</b><span>${c.rinviate ? T.fila.snoozedHint : T.fila.nothingToDecideSub}</span></div>`
        : `<p class="fila-vuoto">${T.fila.nothingHere[scheda]}</p>`
  } else if (scheda === 'tu') {
    let n = 0
    corpo = [0, 1, 2, 3]
      .map((fascia) => {
        const sue = inVista.filter((r) => r.f.precedenza.fascia === fascia)
        if (!sue.length) return ''
        const da = n + 1
        return `<section class="fascia f${fascia}"><h3><i aria-hidden="true"></i>${T.fila.bands[fascia]}<small class="num">${sue.length}</small></h3><ol start="${da}">${sue.map((r) => rigaFila(r, ++n, n, ora, q, vista, esiti)).join('')}</ol></section>`
      })
      .join('')
  } else corpo = `<ol class="fila-piana">${inVista.map((r) => rigaPiana(r, ora, q)).join('')}</ol>`

  const rinviate = c.rinviate && (scheda !== 'tu' || inVista.length || scelto) ? `<p class="fila-rinviate muto" title="${T.fila.snoozedHint}">${T.fila.snoozed(c.rinviate)}</p>` : ''
  return `<section class="vfila" id="decidi" tabindex="-1" aria-label="${T.fila.heading}">
    <div class="fila-testa"><h2>${T.fila.heading}</h2><p class="muto">${T.fila.everyone(computer)}</p></div>
    <div class="fila-schede" role="group" aria-label="${T.fila.tabsLabel}">${tasti}</div>
    ${striscia}${rigaAltrove}
    <div class="fila-corpo" role="region" aria-label="${T.fila.tabs[scheda]}">${corpo}${gruppo}</div>
    ${rinviate}
    ${menuScelte(q)}
    ${chiediPriorita(q, vista)}
  </section>`
}

/** I modi della Queue: la fila unica (il default), la board (board.js) e le corsie di prima. Un modo che non è tra questi vale la fila. */
export const MODI_CODA = ['fila', 'board', 'corsie']
export const modoCoda = (modo) => (MODI_CODA.includes(modo) ? modo : 'fila')
/** I tasti che scelgono il modo, in cima alla Queue: «one queue», «board», e «by project» (o «by bot» quando la coda è di tutti). */
export function tastiModo(q, modo) {
  const scelto = modoCoda(modo)
  const tasto = (m, nome) => `<button type="button" data-coda-modo="${m}" data-k="coda-modo:${m}" aria-pressed="${scelto === m}">${nome}</button>`
  return `<div class="fila-modo" role="group" aria-label="${T.fila.modeLabel}">${tasto('fila', T.fila.modeLine)}${tasto('board', T.board.mode)}${tasto('corsie', T.fila.modeLanes(q.coda.diTutti ? T.coda.bot : T.coda.project))}</div>`
}

/**
 * La vista «Queue»: la fila unica (il default), oppure le corsie di prima («by project», o «by bot» quando la coda è di
 * tutti). La scelta è `vista.modo`, ricordata nello storage del pannello. Il terzo modo, la board, lo disegna board.js:
 * regia.js sceglie tra questa funzione e quella.
 */
export function codaVista(q, ora, vista = {}) {
  const corsie = vista.modo === 'corsie'
  return `<div class="vq">${tastiModo(q, corsie ? 'corsie' : 'fila')}${corsie ? coda(q, ora, vista) : fila(q, ora, vista)}</div>`
}

/** Perché la coda non si vede: il bot scelto non è tra i bot, non ci sono bot, oppure la CLI non risponde. */
const senzaCoda = (q) => (!q.fonti.cli.ok ? T.coda.noCli(laCoda(q.coda)) : q.coda.diTutti ? T.coda.noBots : T.coda.botNotFound(e(q.coda.bot)))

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
  const apre = `<section class="coda c-${c.decidi.length ? 'aspetta' : 'quieto'}" id="coda" aria-label="${T.coda.inShort(laCoda(c))}"><h3 class="coda-testa"><span class="t">${maiuscola(laCoda(c))}</span></h3>`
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
  const testa = `<div class="bot-testa">${ritratto({ nome: b.nome, ico: chiaveIcona(b), bot: true, foto: b.foto, sua: suaDi(b), emoji: b.emoji ?? null, sbx: prove })}<div class="bot-chi"><div class="bot-riga">${nomeConServer(b, 'bot-nome', 'span', Boolean(zoneDi(q)))}${lavora ? `<span class="stati"><span class="stato lavoro">${segno('lavoro')}${e(lavora)}</span><span class="stato ${k}">${segno(k)}${e(testo)}</span></span>` : `<span class="stato ${k}">${segno(k)}${e(testo)}</span>`}${vecchioSu(b)}</div><p class="bot-cosa">${e(b.specialita)}</p>${suCosaBot(b, sessioneDi(q, b.nome), q)}${tastiSandbox(prove, 'bot:' + b.id)}${chatDi(b) ? `<button type="button" class="collega chat"${azApri(chatDi(b))}>${T.bot.openChat}</button>` : ''}</div></div>`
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
  const suaChat = chatAlLavoro(b)
  const adesso = [suaChat ? `<span class="c-lavoro vivo">${T.bot.answering(suaChat.da ? durata((ora - suaChat.da) / 1000) : '')}</span>` : '', attivo, richiesta].filter(Boolean).map((t) => `<span class="pezzo">${t}</span>`).join('') || `<span class="muto">${T.bot.listeningNoRequest}</span>`

  // Item aperti: i numeri; i titoli solo per chi non è l'orchestratore (i suoi sono la coda, nella stessa scheda).
  const conta = (s) => b.item.filter((i) => i.stato === s).length
  const numeri = [[conta('needs_you'), T.n.waitingOnYou, 'aspetta'], [conta('in_progress'), [T.stato.inProgress], 'lavoro'], [conta('planned'), [T.stato.planned], 'previsto']].filter(([x]) => x).map(([x, forme, kk]) => `<span class="c-${kk} vivo">${plurale(x, ...forme)}</span>`).join(', ')
  const titoli = eLaCoda ? '' : [...b.item].sort((x, y) => (y.stato === 'needs_you') - (x.stato === 'needs_you') || x.numero - y.numero).slice(0, 4).map((i) => {
    const [nome, t] = STATO_ITEM[i.stato] || ['fermo', i.stato]
    const fatte = i.consegne.filter((x) => x.stato === 'completed').length
    return `<li class="c-${chiave(nome)}"><span class="m" aria-hidden="true">${i.stato === 'needs_you' ? '◆' : '◇'}</span><span>${e(titoloPulito(q, b, i))} <span class="vivo">${e(t)}</span>${i.consegne.length ? ` <span class="muto">· ${T.bot.handoffsClosed(fatte, plurale(i.consegne.length, ...T.n.handoff))}</span>` : ''}</span></li>`
  }).join('')
  const item = b.item.length ? `<b class="num">${b.item.length}</b> ${forma(b.item.length, ...T.n.itemOpen)}${numeri ? `: ${numeri}` : ''}${eLaCoda ? ` · <button type="button" class="collega"${azVai('coda')}>${T.bot.goQueue}</button>` : ''}${titoli ? `<ul class="righe">${titoli}${b.item.length > 4 ? `<li class="muto"><span></span><span>${T.bot.andMore(b.item.length - 4)}</span></li>` : ''}</ul>` : ''}` : `<span class="muto">${T.bot.noOpenItems}</span>`

  // Gli agenti che il bot ha avviato: worker, agenti nei suoi spazi di lavoro, sub-agenti. Quanti e in che
  // stato, poi uno per riga (i worker con la PR e i controlli); le schede ferme in un numero.
  const figli = b.figli || [], totali = contaFigli(figli)
  const fermi = b.worker.filter((w) => !w.agenti.length).length
  const SEGNO_FIGLIO = { lavoro: 'lavoro', aspetta: 'aspetta', finito: 'finito', errore: 'errore', fermo: 'fermo' }
  const righeFigli = figli.slice(0, 6).map((f) => {
    const kk = SEGNO_FIGLIO[f.stato] || 'fermo'
    const w = f.apri ? b.worker.find((x) => x.percorso === f.apri.percorso && x.server === f.apri.server) : null
    // I controlli di una PR fusa o chiusa non si accendono: accanto c'è scritto lo stato.
    const ctl = w && prAperta(w.pr) ? controlli(w.pr) : ''
    const nome = f.apri ? `<button type="button" class="collega nome"${apri(f.apri)}>${e(f.nome)}</button>` : `<span class="nome-figlio">${e(f.nome)}</span>`
    if (f.vecchio) return `<li class="c-fermo vecchio">${segno('fermo')}<span>${nome} ${nonAggiornato(0)}<span class="etichette"><span class="etichetta">${TIPO_FIGLIO[f.tipo] || TIPO_FIGLIO.agente}</span></span></span></li>`
    return `<li class="c-${kk}">${segno(kk)}<span>${nome} <span class="vivo">${STATO_FIGLIO[f.stato] || e(f.stato)}${f.da ? T.tempo.forDur(durata((ora - f.da) / 1000)) : ''}</span>
      <span class="etichette"><span class="etichetta">${TIPO_FIGLIO[f.tipo] || TIPO_FIGLIO.agente}</span>${f.tipo === 'sub' ? '' : suCosa(f, q, 'etichetta')}${w && w.pr ? `<span class="etichetta">${e(`${rifPr(w.pr)} ${parolaPr(w.pr)}`.trim())}</span><span class="etichetta${ctl && ctl !== 'fermo' ? ` c-${ctl} vivo` : ''}">${T.pr.checks(e(esitoControlli(w.pr)))}</span>` : ''}</span></span></li>`
  }).join('')
  const subFatti = b.subConclusi ? ` <span class="muto">· ${T.bot.subFinished(plurale(b.subConclusi, ...T.n.subAgent))}</span>` : ''
  const lavori = figli.length
    ? `<b class="num">${figli.length}</b> ${T.bot.started}: ${[['lavoro', T.n.working], ['aspetta', T.n.waitingOnYou], ['errore', [T.stato.failed]]].map(([st, forme]) => [figli.filter((f) => f.stato === st && !f.vecchio).length, forme, st]).filter(([x]) => x).map(([x, forme, kk]) => `<span class="c-${kk} vivo">${plurale(x, ...forme)}</span>`).concat(totali.fatti ? [`<span class="muto">${totali.fatti} ${T.stato.done}</span>`] : [], totali.vecchi ? [`<span class="non-agg">${totali.vecchi} ${T.fermo.notUpdated}</span>`] : []).join(', ')}${subFatti}<ul class="righe">${righeFigli}${figli.length > 6 ? `<li class="muto"><span></span><span>${T.bot.andMore(figli.length - 6)}</span></li>` : ''}</ul>${fermi ? `<span class="muto">${T.bot.andIdleTabs(plurale(fermi, ...T.n.idleTab))}</span>` : ''}`
    : `<span class="muto">${T.bot.noAgents}${fermi ? `, ${plurale(fermi, ...T.n.idleTab)}` : ''}</span>${subFatti}`

  const prossime = b.automazioni.filter((a) => a.attiva && a.prossima).sort((x, y) => x.prossima - y.prossima)
  const auto = prossime[0]
  const automazione = auto ? `${e(auto.nome)} <b class="num">${tra(auto.prossima, ora)}</b> <span class="muto">· ${e(regola(auto.regola))}${auto.controlloPrima ? ` · ${T.bot.runsOnlyIfNeeded}` : ''}${prossime.length > 1 ? ` · ${T.bot.andMore(prossime.length - 1)}` : ''}</span>` : `<span class="muto">${b.automazioni.length ? plurale(b.automazioni.length, ...T.n.automationOff) : T.bot.noAutomations}</span>`
  const detto = chat && chat.ultimoDetto ? `${e(chat.ultimoDetto)}${chat.ultimaAttivita ? ` <span class="muto">(${fa(chat.ultimaAttivita, ora)})</span>` : ''}` : `<span class="muto">${T.bot.nothingRecent}</span>`

  return chiude(`<table class="tab"><tbody>${riga(T.bot.rows.now, adesso)}${riga(T.bot.rows.items, item)}${riga(T.bot.rows.spawned, lavori, !figli.length && !b.subConclusi && !fermi)}${riga(T.bot.rows.next, automazione, !auto)}${riga(T.bot.rows.said, detto, !(chat && chat.ultimoDetto))}</tbody></table>`)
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
  // Con più di un team le schede stanno raggruppate per team, ognuno col suo titolo; i bot in arrivo in fondo.
  const team = teamDelQuadro(q)
  // Coi gruppi di Orca le schede seguono la barra: un gruppo col suo titolo (colore, icona, «pinned»), poi i bot sciolti
  // dove li mette la barra, senza titolo. I bot sono già in quell'ordine: chi tiene la coda non passa davanti.
  const barra = righeDiBarra(q)
  const zone = zoneDi(q)
  if (barra) {
    const posto = new Map(q.bot.map((b, i) => [b.id, i]))
    const scheda = (b) => tabellaBot(b, ora, posto.get(b.id), q, vista)
    const G = T.gerarchia
    // Le righe della barra, per i bot di `suoi` (tutti, o quelli di una macchina): un gruppo col suo titolo, poi gli sciolti.
    const righe = (suoi) =>
      barra.map((r) => {
        if (!r.team) return r.bot.filter(suoi).length ? `<div class="bots sciolti">${r.bot.filter(suoi).map(scheda).join('')}</div>` : ''
        const tutti = r.team.bot.map((id) => q.bot.find((b) => b.id === id)).filter(Boolean), qui = tutti.filter(suoi)
        return qui.length ? `<section class="gruppo-team di-orca" data-team="${e(r.team.id)}"><h3 class="titolo-team">${segnoTeam(r.team)}${e(r.team.nome)} <small>${r.team.fissato ? `${G.tagPinned} · ` : ''}${qui.length < tutti.length ? T.zone.partOf(qui.length, plurale(r.team.bot.length, ...G.nBot)) : plurale(r.team.bot.length, ...G.nBot)}</small></h3><div class="bots">${qui.map(scheda).join('')}</div></section>` : ''
      }).join('')
    return `<h2>${T.bot.title} <small>${T.bot.nActive(q.bot.length)}${q.botInArrivo.length ? T.bot.nComing(q.botInArrivo.length) : ''} · ${plurale(team.length, ...G.nGroup)}${zone ? ` · ${plurale(zone.length, ...T.zone.nMachine)}` : ''}${q.barra.vecchia ? ` · <span class="c-aspetta vivo" title="${e(G.orcaStaleLong)}">${G.orcaStale}</span>` : ''}</small></h2>
    ${zone ? zone.map((z) => riquadroZona(z, righe(nellaZona(z)))).join('') : righe(() => true)}
    ${q.botInArrivo.length ? `<div class="bots">${q.botInArrivo.map((nome, i) => previstoHtml(nome, q.bot.length + i)).join('')}</div>` : ''}`
  }
  if (team.length > 1) {
    const posto = new Map(ordinati.map((b, i) => [b.id, i]))
    const gruppi = team.map((t) => ({ t, suoi: ordinati.filter((b) => t.bot.includes(b.id)) })).filter((g) => g.suoi.length)
    const sciolti = ordinati.filter((b) => !team.some((t) => t.bot.includes(b.id)))
    // Per i bot di `suoi` (tutti, o quelli di una macchina): un team col suo titolo, poi chi non è in nessun team.
    const righe = (suoi) =>
      gruppi.map((g) => {
        const qui = g.suoi.filter(suoi)
        return qui.length ? `<section class="gruppo-team" data-team="${e(g.t.id)}"><h3 class="titolo-team">${e(g.t.nome)} <small>${qui.length < g.suoi.length ? T.zone.partOf(qui.length, plurale(g.suoi.length, ...T.gerarchia.nBot)) : plurale(g.suoi.length, ...T.gerarchia.nBot)}</small></h3><div class="bots">${qui.map((b) => tabellaBot(b, ora, posto.get(b.id), q, vista)).join('')}</div></section>` : ''
      }).join('') + (sciolti.filter(suoi).length ? `<div class="bots">${sciolti.filter(suoi).map((b) => tabellaBot(b, ora, posto.get(b.id), q, vista)).join('')}</div>` : '')
    return `<h2>${T.bot.title} <small>${T.bot.nActive(q.bot.length)}${q.botInArrivo.length ? T.bot.nComing(q.botInArrivo.length) : ''} · ${plurale(gruppi.length, ...T.gerarchia.nTeam)}${zone ? ` · ${plurale(zone.length, ...T.zone.nMachine)}` : ''}</small></h2>
    ${zone ? zone.map((z) => riquadroZona(z, righe(nellaZona(z)))).join('') : righe(() => true)}
    ${q.botInArrivo.length ? `<div class="bots">${q.botInArrivo.map((nome, i) => previstoHtml(nome, q.bot.length + i)).join('')}</div>` : ''}`
  }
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
 * In fondo il menu «Paired servers», se ci sono server abbinati. (Il template di colore si sceglie nel riquadro «preferences».)
 */
export function panoramica(q, ora, vista = {}) {
  return `<h2>${T.who} <small>${T.panoramica.between(q.coda.diTutti ? '' : `${e(q.coda.bot)}, `)}</small></h2>
    ${diagramma(q, ora, vista)}
    ${tabelle(q, ora, vista)}
    ${!q.coda.diTutti && q.bot.some((b) => b.nome === q.coda.bot) ? '' : `<div class="coda-sola box c-quieto">${codaInBreve(q, ora)}</div>`}${menuServer(q)}`
}

// ---------- Flussi ----------
export const TIPI = vive(() => ({
  handoff: [T.flussi.type.handoff, 'lavoro', '→'],
  question: [T.flussi.type.question, 'aspetta', '?'],
  status: [T.flussi.type.status, 'fermo', '·'],
  worker_done: [T.flussi.type.worker_done, 'finito', SEGNI.finito],
  escalation: [T.flussi.type.escalation, 'errore', SEGNI.errore]
}))

/** Un filtro acceso che nasconde tutto: quale, quanto nasconde, e il tasto che lo toglie (`azione`: i suoi attributi; `data-fuoco` dice dove va il fuoco, perché il tasto se ne va col filtro). */
const filtroVuoto = (testo, azione) => `<p class="niente filtro-vuoto">${e(testo)} <button type="button" class="tasto" ${azione}>${T.showAll}</button></p>`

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
  const filtri = Object.keys(TIPI).map((t) => [t, q.messaggi.filter((m) => m.tipo === t).length]).filter(([t, n]) => n || t === tipo)
  return `<h2>${T.who}</h2>
    ${diagramma(q, ora, vista)}
    <h2>${T.flussi.recent} <small class="num">${q.messaggi.length}</small></h2>
    ${q.messaggi.length ? `<div class="filtri legenda"><button type="button" data-filtro-tipo="" data-k="tipo:tutti" aria-pressed="${!tipo}"><i></i>${T.flussi.all} <b>${q.messaggi.length}</b></button>${filtri.map(([t, n]) => `<button type="button" class="c-${TIPI[t][1]}" data-filtro-tipo="${t}" aria-pressed="${tipo === t}"><i></i>${TIPI[t][0]} <b>${n}</b></button>`).join('')}</div>
    ${scelti.length ? `<ul class="posta">${mostrati.map(riga).join('')}</ul>` : filtroVuoto(T.flussi.allHidden((TIPI[tipo] || [tipo])[0], q.messaggi.length), 'data-filtro-tipo="" data-k="flussi:tutti" data-fuoco="tipo:tutti"')}
    ${scelti.length > 8 ? `<button class="piu tasto" type="button" data-tutti="${vista.tutti ? '' : '1'}">${vista.tutti ? T.flussi.showLast8 : T.flussi.showAll(scelti.length)}</button>` : ''}` : `<p class="niente">${q.fonti.cli.ok ? T.flussi.noMessages : T.flussi.cliSilent}</p>`}
    ${comeSiLegge(T.flussi.note)}`
}

// ---------- Ufficio ----------
/**
 * Le stanze dell'Office quando i team sono più d'uno: una stanza coi bot di team diversi (di solito «Bots») si
 * divide in una per team, «Bots · <team>». `daStanza` tiene il nome di prima: è con quello che si riconosce un
 * agente da un quadro all'altro (`chiaveAgente`). Chi nella stanza non è un bot resta in quella di prima.
 */
export function stanzePerTeam(q) {
  const team = teamDelQuadro(q)
  if (team.length < 2) return q.progetti
  const perNome = new Map(q.bot.map((b) => [b.nome.toLowerCase(), b.id]))
  const teamDi = (a) => (a.bot ? team.find((t) => t.bot.includes(perNome.get(a.nome.toLowerCase()))) : undefined)
  return q.progetti.flatMap((p) => {
    const dentro = team.map((t) => ({ t, agenti: p.agenti.filter((a) => teamDi(a) === t) })).filter((x) => x.agenti.length)
    if (dentro.length < 2) return [p]
    const altri = p.agenti.filter((a) => !teamDi(a))
    const nomi = (x) => new Set(x.agenti.map((a) => a.nome.toLowerCase()))
    const sue = dentro.map((x) => p.schede.filter((s) => nomi(x).has(String(s).toLowerCase())))
    const resto = p.schede.filter((s) => !sue.some((l) => l.includes(s)))
    return [...dentro.map((x, i) => ({ ...p, nome: `${p.nome} · ${x.t.nome}`, daStanza: p.nome, postoTeam: team.indexOf(x.t), schede: sue[i], agenti: x.agenti })), ...(altri.length || resto.length ? [{ ...p, schede: resto, agenti: altri }] : [])]
  })
}
const PESO = { 'aspetta te': 0, errore: 1, 'al lavoro': 2, finito: 3, fermo: 4 }
/** Gli stati per cui si filtra l'Office, nell'ordine dei tasti. */
export const STATI_UFFICIO = ['al lavoro', 'aspetta te', 'errore', 'finito', 'fermo']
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
    <span class="tag">${nn(n)} ${e(tipo)}${a.ruolo ? ` · ${e(a.ruolo === 'worker' ? T.daWorker.worker : a.ruolo)}` : ''}</span>
    <span class="chi">${ritratto({ nome: a.nome, bot: a.bot, ...fotoBot.get(a.nome.toLowerCase()), ...cartDi(a, q), sbx: prove, ctx: ctxDi(a) })}
      ${nomeInScheda(a, delBot(q, a), 'nome')}${numeroCtx(a)}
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
  // Il tasto del filtro acceso resta anche a zero: se no il filtro c'è e non si vede.
  const stati = STATI_UFFICIO.filter((s) => conta(s) || s === filtro)
  const ordine = (x, y) => (PESO[x.stato] ?? 9) - (PESO[y.stato] ?? 9) || (x.daSecondi ?? 0) - (y.daSecondi ?? 0)
  const progetti = stanzePerTeam(q)
  const piene = progetti
    .map((p) => ({ ...p, tutti: p.agenti.length, agenti: p.agenti.filter((a) => (!filtro || a.stato === filtro) && (!fornitore || fornitoreDi(a) === fornitore)).sort(ordine).map((a) => ({ ...insieme(a), chiave: chiaveAgente(a, p.daStanza || p.nome) })) }))
    .filter((p) => p.agenti.length)
    .sort((x, y) => ordine(x.agenti[0], y.agenti[0]))
  const vuote = progetti.filter((p) => !p.agenti.length)
  // Il filtro nasconde tutti: si dice quale filtro è e quanti ne nasconde, con un tasto solo che toglie stato e fornitore.
  // Un filtro ricordato non deve sembrare un ufficio vuoto.
  const nascosti = piene.length ? 0 : progetti.reduce((n, p) => n + p.agenti.length, 0)
  const tuttiNascosti = nascosti ? filtroVuoto(T.ufficio.allHidden([nomeFornitore, filtro ? dici(filtro) : ''].filter(Boolean).join(' · '), nascosti), `data-vista="ufficio" data-stato="" data-fornitore="" data-k="ufficio:tutti" data-fuoco="stato:tutti"`) : ''
  const fotoBot = new Map(q.bot.map((b) => [b.nome.toLowerCase(), { ico: chiaveIcona(b), foto: b.foto, sua: suaDi(b), emoji: b.emoji ?? null }]))
  const nota = q.fonti.motore.spento
    ? T.ufficio.notes.cliOff[q.fonti.ufficioDa] || ''
    : q.fonti.ufficioDa === 'cli' && q.fonti.motore.ultimi ? T.ufficio.notes.cliWithLast : (T.ufficio.notes.full[q.fonti.ufficioDa] || '') + (q.fonti.ufficioDa === 'motore' && CTX.presente(q) ? T.contesto.officeNote : '')
  const filtri = `<div class="filtri legenda"><button type="button" data-filtro-stato="" data-k="stato:tutti" aria-pressed="${!filtro}"><i></i>${T.coda.all} <b>${tutti.length}</b></button>${fornitore ? `<button type="button" class="c-menta" data-vista="ufficio" data-stato="${e(filtro)}" data-fornitore="" aria-pressed="true" aria-label="${e(T.ufficio.onlyAria(nomeFornitore))}">${marchio(fornitore, { loghi: conLoghi(q), dice: nomeFornitore })}${T.ufficio.only}</button>` : ''}${stati.map((s) => `<button type="button" class="c-${chiave(s)}" data-filtro-stato="${s}" aria-pressed="${filtro === s}"><i></i>${diciIn(s, conta(s))} <b>${conta(s)}</b></button>`).join('')}</div>`
  const modo = `<div class="modo-ufficio" role="group" aria-label="${T.ufficio.howToShow}"><button type="button" data-ufficio-lista="" data-k="modo:mappa" aria-pressed="${!vista.lista}">${T.ufficio.map}</button><button type="button" data-ufficio-lista="1" data-k="modo:lista" aria-pressed="${Boolean(vista.lista)}">${T.ufficio.list}</button></div>`
  const sbx = inSandbox(q), conSandbox = sbx.presente && (sbx.vive.length || sbx.finite.length)
  const vuoteHtml = `${vuote.length ? `<h2>${T.ufficio.emptyRooms} <small class="num">${vuote.length}</small></h2><div class="vuote">${vuote.map((p) => `<span class="etichetta">${e(p.nome)} · ${plurale(p.schede.length, ...T.n.tab)}</span>`).join('')}</div>` : ''}`
  if (vista.lista) {
    return `${filtri}${modo}${tuttiNascosti}
    <div class="uffici">${conSandbox ? `<fieldset class="stanza recinto"><legend><span class="t">${lucchetto()}${T.sandbox.room}</span> <span>${sbx.vive.length ? T.sandbox.nRunning(sbx.vive.length) : T.sandbox.nobody}${sbx.bloccati ? `, ${T.sandbox.blockedN(sbx.bloccati)}` : ''}</span></legend><ul class="prove">${[...sbx.vive, ...sbx.finite].map((p) => rigaProva(p, ora, vista.prova)).join('')}</ul></fieldset>` : ''}${piene.map((p, i) => `<fieldset class="stanza"><legend><span class="t">${nn(i)} ${e(p.nome)}</span> <span>${plurale(p.tutti, ...T.n.agent)}, ${plurale(p.schede.length, ...T.n.tab)}</span></legend><ul class="scrivanie">${p.agenti.map((a, j) => scrivania(a, ora, j, fotoBot, q, sbx.perAgente.get(a.chiave))).join('')}</ul></fieldset>`).join('') || (conSandbox || nascosti ? '' : `<p class="niente">${T.ufficio.noAgents}</p>`)}</div>
    ${vuoteHtml}
    ${comeSiLegge(`${nota} ${T.ufficio.clickDesk}`)}`
  }
  // Coi gruppi di Orca le stanze di una stanza divisa per gruppo («Bots · <gruppo>») stanno nell'ordine della barra.
  const stanze = piene.map((p) => ({ nome: p.nome, daStanza: p.daStanza || p.nome, postoTeam: p.postoTeam ?? 99, schede: p.schede.length, agenti: p.agenti.map((a) => ({ ...a, chiave: chiaveAgente(a, p.daStanza || p.nome) })) })).sort((x, y) => postoStanza(x.nome) - postoStanza(y.nome) || (q.barra ? x.daStanza.localeCompare(y.daStanza) || x.postoTeam - y.postoTeam : 0) || x.nome.localeCompare(y.nome))
  // Chi è appena uscito resta un attimo nella sua stanza, per andarsene con la sua animazione.
  for (const u of vista.partiti || []) {
    const stanza = stanze.find((x) => x.daStanza === u.progetto)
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
  if (!stanze.length) return `${filtri}${modo}${tuttiNascosti || `<p class="niente">${T.ufficio.noAgents}</p>`}${vuoteHtml}`
  const scelto = vista.scelto ? stanze.flatMap((x) => x.agenti.map((a) => ({ a, stanza: x.recinto ? a.casaSua : x.nome }))).find((x) => x.a.chiave === vista.scelto && !x.a.esce && !x.a.ospite) : null
  const dati = { q, ora, fotoBot, entrati: vista.entrati || [], passati: vista.passati || [], scelto: scelto ? scelto.a.chiave : '', prova: vista.prova || '' }
  return `${filtri}${modo}${tuttiNascosti}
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
/** Un posto alla scrivania; è più alto se sotto i nomi c'è il server di un bot, o il numero del contesto. */
const POSTO = { w: 50, h: 58, hCtx: 66, hServer: 9, lato: 26 }, DIVANO = { w: 21, lato: 17 }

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
  const altoPosto = (CTX.nelleStanze(stanze) ? POSTO.hCtx : POSTO.h) + (stanze.some((st) => st.agenti.some((a) => a.bot && nomeServer(a))) ? POSTO.hServer : 0)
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
  // Sotto il nome di un bot, il suo server; il nome intero è nel riquadro che appare passandoci sopra.
  const su = colServer(a, delBot(dati.q, a)), server = a.bot ? nomeServer(su) : ''
  const nome = p.seduto ? `<text class="chi" x="${cx}" y="${y + s + 10}" text-anchor="middle">${e(tronca(nomeBreve(su), 9))}</text>${server ? `<text class="chi srv-nome" x="${cx}" y="${y + s + 19}" text-anchor="middle" aria-hidden="true">${e(tronca(server, 9))}</text>` : ''}${ctx ? CTX.numeroAvatar(ctx, cx, y + s + 19 + (server ? POSTO.hServer : 0)) : ''}` : ''
  const secondi = a.daSecondi ?? (a.da ? (dati.ora - a.da) / 1000 : null)
  const tipo = a.bot ? T.bot.tag : a.agente || T.ufficio.agent
  // Su un server abbinato: il segno sull'angolo in basso a sinistra, su un fondo suo (in basso a destra sta il lucchetto).
  const altrove = nomeServer(a) && !a.esce ? `<g class="srv-m"><rect x="${x - 5}" y="${y + s - 6}" width="11" height="11"/>${suServerSvg(nomeServer(a), x - 3.5, y + s - 4.5, 8)}</g>` : ''
  // Nella sandbox: il lucchetto sull'angolo, che si preme e apre la prova (col numero dei tentativi bloccati).
  const prove = a.esce ? null : a.sbx, pv = prove ? provaInVista(prove) : null
  const bloccati = prove ? prove.reduce((n, pr) => n + pr.bloccati, 0) : 0
  // Su cosa gira (models.js) entra nel fumetto solo con un modello o uno sforzo: la piattaforma da sola è già nella prima riga.
  const dice = [`${a.nome} · ${tipo}`, nomeServer(su) ? T.server.livesOn(nomeServer(su)) : '', a.esce || a.ospite || !(a.modello || a.sforzo) ? '' : suCosaInfo(a, dati.q), a.esce ? T.figlio.gone : ins ? T.stato.both(ins.lavora, ins.aspetta) : `${dici(a.stato)}${secondi === null ? '' : T.tempo.forDur(durata(secondi))}`, pv ? T.sandbox.hover(pv.comando || pv.nome, bloccati) : '', a.stato === 'aspetta te' && a.domanda ? a.domanda : pv ? '' : a.dettaglio, ctx ? CTX.riga1(ctx, a) : '', a.subAttivi ? (a.vecchio !== undefined ? T.fermo.subsThen(plurale(a.subAttivi, ...T.n.subAgent)) : plurale(a.subAttivi, ...T.n.subAgentWorking)) : '', a.vecchio !== undefined && !a.esce ? T.fermo.avatar(Boolean(a.statoVecchio), oraDi(a.vecchio)) : '', a.esce ? '' : a.ospite ? T.sandbox.clickRun : pv ? T.sandbox.clickCardOrLock : T.hover.itsCard]
  const mossa = mossaDi(a, dati)
  const presa = `<rect class="presa" x="${x - 3}" y="${y - (p.seduto ? 15 : 2)}" width="${s + 6}" height="${s + (p.seduto ? 28 : 4)}"/>`
  const lucch = pv ? `<g class="lucch-m${bloccati ? ' blk' : ''}" data-prova="${e(pv.id)}"><rect x="${x + s - 6}" y="${y + s - 7}" width="12" height="12"/>${lucchetto(` x="${x + s - 4}" y="${y + s - 5}" width="8" height="8"`)}<rect class="lampo-b" data-blocchi="${e(pv.id)}" x="${x + s - 6}" y="${y + s - 7}" width="12" height="12"/></g>` : ''
  const cosaApre = a.ospite ? ` data-prova="${e(pv.id)}"${premibile('av:' + a.chiave, T.sandbox.guestAria(a.nome))}` : ` data-scegli="${e(a.chiave)}"${premibile('av:' + a.chiave, T.ufficio.avatarAria(server ? nomeBreve(su) : a.nome, tipo, ins ? T.stato.both(ins.lavora, ins.aspetta) : dici(a.stato), stanza.nome) + (server ? `, ${T.server.livesOn(server)}` : ''))}`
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
  const bot = delBot(dati.q, a)
  const bersaglio = versoAgente(a, bot)
  const secondi = a.daSecondi ?? (a.da ? (dati.ora - a.da) / 1000 : null)
  const fa = a.stato === 'aspetta te' && a.domanda ? a.domanda : a.dettaglio
  const tipo = cheCosa(a, dati.q)
  const figli = bot && (bot.figli || []).length ? `<p class="muto">${T.hover.startedAgents(plurale(bot.figli.length, ...T.n.agent), contaFigli(bot.figli).parole)}</p>` : ''
  const altro = [a.scheda && a.scheda !== a.nome ? T.ufficio.tab(a.scheda) : '', a.inSfondo ? T.ufficio.inBackground : '', !a.inOrca && !a.bot ? T.ufficio.outsideOrca : ''].filter(Boolean)
  const va = siApre(bersaglio) ? `<button type="button" class="tasto"${azApri(bersaglio)}>${a.bot ? T.ufficio.openChat : a.terminale ? T.ufficio.openTerminal : T.ufficio.openInOrca} ›</button>` : `<span class="muto">${T.ufficio.noTab}</span>`
  return `<aside class="scheda-agente box c-${k}${SVEGLIO(a) || a.insieme ? ' acceso' : ''}${a.insieme ? ' anche-lavoro' : ''}" id="scheda-agente" aria-label="${e(a.nome)}"><span class="tag">${e(tipo)} · ${e(stanza)}</span><button type="button" class="chiudi" data-scegli="" data-k="scheda:chiudi" aria-label="${T.ufficio.closeCard}" title="${T.ufficio.close}">✕</button>
    <div class="chi">${ritratto({ nome: a.nome, bot: a.bot, ...dati.fotoBot.get(a.nome.toLowerCase()), ...cartDi(a, dati.q), sbx: a.sbx, ctx: ctxDi(a) })}<div>${nomeInScheda(a, bot, 'nome', 'div')}${numeroCtx(a, 'div')}${a.insieme ? `<div class="s">${dueSegni(a.insieme)}</div>` : `<div class="s c-${k}">${segno(k)} ${e(dici(a.stato))}${secondi === null ? '' : T.tempo.forDur(durata(secondi))}${a.statoVecchio ? ` · ${T.fermo.notUpdated}` : ''}</div>`}${suCosa(a, dati.q)}${tastiSandbox(a.sbx, 'scheda')}${fa ? `<div class="fa">${e(fa)}</div>` : `<div class="fa muto">${T.ufficio.nothingToReport}</div>`}</div></div>
    ${dati.q.fonti.motore.spento ? statisticheSenzaStato(a) : statistiche(a, dati.ora)}${figli}${altro.length ? `<p class="meta">${altro.map((t) => `<span>${e(t)}</span>`).join('')}</p>` : ''}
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

CTX.usa({ azApri, chiaveIcona, comeSiLegge, dici, durata, e, fa, fornitoreDi, gettoni, gruppiTabellone, info, oraDi, plurale, ritratto, suaDi, versoAgente })
