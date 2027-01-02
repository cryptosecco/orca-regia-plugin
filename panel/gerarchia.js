// La vista «Hierarchy»: i team (proposti dalla Regia, corretti a mano) e il costruttore della gerarchia, cioè chi
// riporta a chi e chi può scrivere a chi; poi «Apply to bots», che manda a ogni bot la sua regola solo dopo
// l'anteprima e la conferma, e quello che adesso è fuori dalle regole.
//
// Qui c'è solo HTML e conti: dal quadro (e da quello che si sta facendo nel pannello) alla pagina, e da una modifica
// al valore da salvare. A salvare e a mandare ci pensa il worker, su richiesta di regia.js; niente parte da qui.
import { T } from './testi.js'
import { chiaveIcona, comeSiLegge, e, nellaZona, nomeBreve, nomeConServer, nomeZona, oraDi, postiDi, riquadroZona, ritratto, segnoTeam, segnoZona, suaDi, zonaDi, zoneDi } from './viste.js'
import { plurale } from './plurali.js'

/** La zona in cui vive un bot. */
const nellaZonaDi = (b) => (z) => z.id === zonaDi(b)

const G = T.gerarchia
export const MASSIMO_LIVELLI = 8
export const NUOVO_TEAM = '·nuovo'
export const SENZA_LIVELLO = -1
// Una gerarchia nuova parte con le domande dirette a chi usa il pannello permesse.
const REGOLE = { salti: false, traPari: true, traTeam: 'lead', dirette: true }

const teamDi = (q) => (Array.isArray(q.team) ? q.team : [])
/** I team sono i gruppi della barra di Orca: qui non si creano, non si rinominano e non ci si spostano bot. */
const diOrca = (q) => Boolean(q.barra && Array.isArray(q.barra.righe))
const botPerId = (q) => new Map(q.bot.map((b) => [b.id, b]))
const nn = (i) => String(i + 1).padStart(2, '0')

// ---------- le modifiche: dal quadro e da un gesto al valore da salvare ----------

/** I team da mandare al worker: solo quelli corretti a mano, con nome e bot. */
const manuali = (team) => team.filter((t) => t.origine === 'manuale').map(({ id, nome, bot }) => ({ id, nome, bot }))

/** Un team rinominato: diventa corretto a mano, coi bot che ha adesso. Un nome vuoto non cambia niente. */
export function teamRinominato(q, id, nome) {
  const pulito = String(nome ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)
  if (!pulito) return null
  return manuali(teamDi(q).map((t) => (t.id === id ? { ...t, nome: pulito, origine: 'manuale' } : t)))
}

/**
 * Un bot spostato in un altro team (o in uno nuovo, con `NUOVO_TEAM`): il team che lascia e quello in cui entra
 * diventano corretti a mano, coi bot che hanno dopo lo spostamento. `adesso` fa l'id del team nuovo.
 */
export function botSpostato(q, bot, verso, adesso = Date.now()) {
  const team = teamDi(q), da = team.find((t) => t.bot.includes(bot))
  if (!da || da.id === verso || !q.bot.some((b) => b.id === bot)) return null
  if (verso !== NUOVO_TEAM && !team.some((t) => t.id === verso)) return null
  const nomi = new Set(team.map((t) => t.nome))
  let nome = G.newTeamName(team.length + 1)
  for (let n = team.length + 2; nomi.has(nome); n++) nome = G.newTeamName(n)
  const dopo = team.map((t) => (t.id === da.id ? { ...t, bot: t.bot.filter((x) => x !== bot), origine: 'manuale' } : t.id === verso ? { ...t, bot: [...t.bot, bot], origine: 'manuale' } : t))
  if (verso === NUOVO_TEAM) dopo.push({ id: `m-${adesso.toString(36)}`, nome, bot: [bot], origine: 'manuale' })
  // Un team che resta vuoto serve ancora: tiene il suo nome se un bot ci torna. Il worker non lo mostra finché è vuoto.
  return manuali(dopo)
}

/** La gerarchia del quadro com'è da modificare: livelli e regole, senza l'ora. Null: non ce n'è una. */
const bozza = (q) => (q.gerarchia ? { livelli: q.gerarchia.livelli.map((l) => ({ nome: l.nome, membri: [...l.membri] })), regole: { ...REGOLE, ...q.gerarchia.regole } } : null)

/** Chi fa da lead in un team quando non lo si è detto: chi tiene la coda, se è lì; altrimenti chi si scrive con più bot del team; altrimenti il primo. */
function leadDi(q, t) {
  const per = botPerId(q)
  const suoi = t.bot.map((id) => per.get(id)).filter(Boolean)
  const coda = !q.coda.diTutti && suoi.find((b) => b.nome === q.coda.bot)
  if (coda) return coda.id
  const nomi = new Set(suoi.map((b) => b.nome))
  const scritti = (b) => q.messaggi.filter((m) => m.da.ruolo === 'bot' && m.a.ruolo === 'bot' && nomi.has(m.da.nome) && nomi.has(m.a.nome) && (m.da.nome === b.nome || m.a.nome === b.nome)).length
  return [...suoi].sort((x, y) => scritti(y) - scritti(x))[0]?.id ?? ''
}

/** Il preset «3 levels»: chi usa il pannello, un lead per team, e tutti gli altri bot del team sotto di lui. */
export function presetTreLivelli(q) {
  // Coi gruppi di Orca il lead di ogni gruppo è quello scelto, o il primo nell'ordine di Orca: i livelli partono vuoti.
  if (diOrca(q)) return { livelli: [{ nome: G.levelOwner, membri: [] }, { nome: G.levelLead, membri: [] }, { nome: G.levelWorker, membri: [] }], regole: { ...REGOLE, ...(q.gerarchia?.regole ?? {}) } }
  const lead = teamDi(q).map((t) => leadDi(q, t)).filter(Boolean)
  const tutti = teamDi(q).flatMap((t) => t.bot)
  return { livelli: [{ nome: G.levelOwner, membri: [] }, { nome: G.levelLead, membri: lead }, { nome: G.levelWorker, membri: tutti.filter((id) => !lead.includes(id)) }], regole: { ...REGOLE } }
}

/** Un bot messo in un livello (da 1 in giù; `SENZA_LIVELLO` lo toglie dalla gerarchia). */
export function botNelLivello(q, bot, livello) {
  const g = bozza(q)
  // Coi gruppi di Orca il primo livello di bot è dei lead (si scelgono nel gruppo), e nessun bot di un gruppo resta senza livello.
  if (diOrca(q) && (!conLead(q) || livello === SENZA_LIVELLO || livello === 1 || teamDi(q).some((t) => t.lead === bot) || !postiDi(q).has(bot))) return null
  if (!g || !q.bot.some((b) => b.id === bot) || !(livello === SENZA_LIVELLO || (Number.isInteger(livello) && livello >= 1 && livello < g.livelli.length))) return null
  for (const l of g.livelli) l.membri = l.membri.filter((id) => id !== bot)
  if (livello !== SENZA_LIVELLO) g.livelli[livello].membri.push(bot)
  return g
}

/** Un livello spostato al posto di un altro. Il primo (chi usa il pannello) resta dov'è. */
export function livelloSpostato(q, da, a) {
  const g = bozza(q)
  // Coi gruppi di Orca il primo livello di bot resta il primo: è quello dei lead.
  if (diOrca(q) && (da === 1 || a === 1)) return null
  if (!g || ![da, a].every((i) => Number.isInteger(i) && i >= 1 && i < g.livelli.length) || da === a) return null
  const [tolto] = g.livelli.splice(da, 1)
  g.livelli.splice(a, 0, tolto)
  return g
}

export function livelloRinominato(q, i, nome) {
  const g = bozza(q), pulito = String(nome ?? '').replace(/\s+/g, ' ').trim().slice(0, 30)
  if (!g || !pulito || !g.livelli[i]) return null
  g.livelli[i].nome = pulito
  return g
}

export function livelloAggiunto(q) {
  const g = bozza(q)
  if (!g || g.livelli.length >= MASSIMO_LIVELLI) return null
  const nomi = new Set(g.livelli.map((l) => l.nome))
  let nome = G.newLevelName(g.livelli.length + 1)
  for (let n = g.livelli.length + 2; nomi.has(nome); n++) nome = G.newLevelName(n)
  g.livelli.push({ nome, membri: [] })
  return g
}

/** Un livello tolto: i suoi bot restano senza livello. Ne restano sempre almeno due. */
export function livelloTolto(q, i) {
  const g = bozza(q)
  // Coi gruppi di Orca ne restano almeno tre: chi usa il pannello, i lead, e chi riporta a loro.
  if (diOrca(q) && (i === 1 || (g && g.livelli.length <= 3))) return null
  if (!g || i < 1 || i >= g.livelli.length || g.livelli.length <= 2) return null
  g.livelli.splice(i, 1)
  return g
}

export function regolaCambiata(q, nome, valore) {
  const g = bozza(q)
  if (!g) return null
  if (nome === 'salti' || nome === 'traPari' || nome === 'dirette') g.regole[nome] = Boolean(valore)
  else if (nome === 'traTeam' && ['tutti', 'lead', 'nessuno'].includes(valore)) g.regole.traTeam = valore
  else return null
  return g
}

// ---------- la vista ----------

const faccia = (b) => ritratto({ nome: b.nome, ico: chiaveIcona(b), bot: true, foto: b.foto, sua: suaDi(b), emoji: b.emoji ?? null })
const menu = (attributi, voci, scelto, etichetta) => `<label class="scegli"><span class="suono">${e(etichetta)}</span><select ${attributi}>${voci.map(([v, t]) => `<option value="${e(v)}"${String(v) === String(scelto) ? ' selected' : ''}>${e(t)}</option>`).join('')}</select></label>`

/** Coi gruppi di Orca c'è un lead per gruppo quando sotto il primo livello di bot ce n'è un altro: con un solo livello di bot tutti riportano a chi usa il pannello. */
const conLead = (q) => Boolean(q.gerarchia && q.gerarchia.livelli.length >= 3)

/** I team quando sono i gruppi di Orca: nell'ordine della barra, col colore e l'icona di Orca, e il lead di ogni gruppo. */
function sezioneGruppi(q) {
  const per = botPerId(q), perTeam = new Map(teamDi(q).map((t) => [t.id, t])), posti = postiDi(q)
  // Con le zone ogni macchina ha il suo riquadro, e dentro la parte di ogni gruppo che vive lì: accanto al nome di un
  // bot resta il segno del server, che il nome lo dice già la zona.
  const zone = zoneDi(q)
  const livello = (id) => (posti.has(id) ? `<small class="muto">${e(q.gerarchia.livelli[posti.get(id).livello].nome)}</small>` : '')
  const riga = (b) => `<li>${faccia(b)}${nomeConServer(b, 'nome', 'span', Boolean(zone))}${livello(b.id)}</li>`
  let n = 0
  const carta = (t, z) => {
    const tutti = t.bot.map((id) => per.get(id)).filter(Boolean), suoi = z ? tutti.filter(nellaZona(z)) : tutti
    if (!suoi.length) return ''
    const voci = [['', G.leadDefault(nomeBreve(tutti[0]))], ...tutti.map((b) => [b.id, nomeBreve(b)])]
    // Il lead è uno per gruppo, e si sceglie nella parte in cui vive: l'altra dice chi è e dove sta.
    const capo = per.get(t.lead) || tutti[0], zonaCapo = zone ? zone.find(nellaZonaDi(capo)) : null
    const scelta = `<div class="sq-lead"><span>${e(q.gerarchia ? q.gerarchia.livelli[1].nome : '')}</span>${menu(`data-ger-campo="gruppo-lead" data-id="${e(t.id)}" data-k="gruppo-lead:${e(t.id)}"`, voci, t.leadScelto ? t.lead : '', G.leadOf(t.nome))}</div>`
    const altrove = z ? zone.filter((x) => x !== z).map((x) => [x, tutti.filter(nellaZona(x)).length]).filter(([, quanti]) => quanti) : []
    return `<section class="squadra box c-quieto di-orca" data-team="${e(t.id)}">
      <span class="tag">${nn(n++)} ${G.tagOrca}${t.fissato ? ` · ${G.tagPinned}` : ''}</span>
      <p class="sq-titolo">${segnoTeam(t)}<b class="taglia">${e(t.nome)}</b>${suoi.length < tutti.length ? `<small class="muto">${T.zone.partOf(suoi.length, plurale(tutti.length, ...G.nBot))}</small>` : ''}</p>
      <ul class="sq-bot">${suoi.map(riga).join('')}</ul>
      ${conLead(q) ? (!z || zonaCapo === z ? scelta : `<div class="sq-altrove">${segnoZona(zonaCapo)}<span class="taglia">${e(T.zone.leadOn(nomeBreve(capo), nomeZona(zonaCapo, true)))}</span></div>`) : ''}
      ${altrove.map(([x, quanti]) => `<div class="sq-altrove">${segnoZona(x)}<span class="taglia">${e(T.zone.alsoOn(quanti, nomeZona(x, true)))}</span></div>`).join('')}
    </section>`
  }
  // Gli sciolti di fila stanno in una carta sola, dove li mette la barra.
  const carteDi = (z) => {
    const carte = []
    let sciolti = []
    const chiudi = () => {
      if (sciolti.length) carte.push(`<section class="squadra box c-quieto sciolti"><span class="tag">${G.looseTitle}</span><ul class="sq-bot">${sciolti.map(riga).join('')}</ul></section>`)
      sciolti = []
    }
    for (const r of q.barra.righe) {
      if (r.team && perTeam.has(r.team)) {
        const c = carta(perTeam.get(r.team), z)
        if (!c) continue
        chiudi()
        carte.push(c)
      } else if (r.bot && per.has(r.bot) && (!z || nellaZona(z)(per.get(r.bot)))) sciolti.push(per.get(r.bot))
    }
    chiudi()
    return carte.length ? `<div class="squadre">${carte.join('')}</div>` : ''
  }
  const quanti = q.barra.righe.filter((r) => r.bot).length
  return `<p class="ger-dice">${G.orcaEdit}</p>
    ${q.barra.vecchia ? `<p class="ger-errore c-aspetta vivo">${G.orcaStaleLong}</p>` : ''}
    ${zone ? zone.map((z) => riquadroZona(z, carteDi(z))).join('') : carteDi(null)}
    ${quanti ? `<p class="ger-dice muto">${G.looseNote}</p>` : ''}`
}

function sezioneTeam(q) {
  const team = teamDi(q), per = botPerId(q)
  if (diOrca(q)) return sezioneGruppi(q)
  if (!team.length) return `<p class="niente">${G.noBots}</p>`
  const voci = [...team.map((t) => [t.id, t.nome]), [NUOVO_TEAM, G.newTeam]]
  const carta = (t, i) => `<section class="squadra box c-quieto" data-team="${e(t.id)}">
      <span class="tag">${nn(i)} ${t.origine === 'manuale' ? G.tagByHand : G.tagProposed}</span>
      <label class="sq-nome"><span class="suono">${G.teamName}</span><input type="text" maxlength="40" value="${e(t.nome)}" data-ger-campo="team-nome" data-id="${e(t.id)}" data-k="team-nome:${e(t.id)}" spellcheck="false" /></label>
      <ul class="sq-bot">${t.bot.map((id) => per.get(id)).filter(Boolean).map((b) => `<li>${faccia(b)}${nomeConServer(b, 'nome')}${menu(`data-ger-campo="team-bot" data-id="${e(b.id)}" data-k="team-bot:${e(b.id)}"`, voci, t.id, G.teamOf(b.nome))}</li>`).join('')}</ul>
    </section>`
  const aMano = team.some((t) => t.origine === 'manuale')
  return `<div class="squadre">${team.map(carta).join('')}</div>
    ${aMano ? `<p class="ger-azioni"><button type="button" class="collega" data-ger="team-auto" data-k="team-auto">${G.backToProposal}</button></p>` : ''}`
}

/** Una riga per team: chi riporta a chi, dal basso verso chi usa il pannello. */
function catene(q) {
  const posti = postiDi(q), per = botPerId(q), livelli = q.gerarchia.livelli
  const nomi = (ids) => ids.map((id) => per.get(id)).filter(Boolean).map((b) => e(nomeBreve(b))).join(', ')
  return teamDi(q).map((t) => {
    const righe = []
    for (let i = livelli.length - 1; i >= 1; i--) {
      const suoi = livelli[i].membri.filter((id) => posti.get(id)?.team === t.id)
      if (suoi.length) righe.push(`<span class="anello"><small>${e(livelli[i].nome)}</small> ${nomi(suoi)}</span>`)
    }
    if (!righe.length) return ''
    return `<li><b>${e(t.nome)}</b> ${righe.join('<span class="freccia" aria-hidden="true">→</span>')}<span class="freccia" aria-hidden="true">→</span><span class="anello"><small>${e(livelli[0].nome)}</small> ${G.you}</span></li>`
  }).join('')
}

function sezioneLivelli(q) {
  const g = q.gerarchia, orca = diOrca(q)
  if (!g) {
    return `<div class="niente ger-vuota"><p>${orca ? G.noneOrca : G.none}</p>
      <p><button type="button" class="tasto" data-ger="preset" data-k="ger-preset"${teamDi(q).length || (orca && q.bot.length) ? '' : ' disabled'}>${orca ? G.presetOrca : G.preset}</button></p></div>`
  }
  const team = teamDi(q), per = botPerId(q), posti = postiDi(q)
  const voci = orca ? g.livelli.map((l, i) => [i, l.nome]).slice(2) : [...g.livelli.map((l, i) => [i, l.nome]).slice(1), [SENZA_LIVELLO, G.noLevel]]
  // Coi gruppi di Orca un bot non si trascina: il lead si sceglie nel suo gruppo, e gli altri scelgono solo tra i livelli
  // sotto (il menu c'è quando sono più d'uno). Un bot sciolto non ha un livello.
  const lead = new Set(orca && conLead(q) ? team.map((t) => t.lead) : [])
  const pedina = (b, livello) =>
    orca
      ? `<li class="pedina">${faccia(b)}${nomeConServer(b, 'nome')}${lead.has(b.id) ? `<small class="muto" title="${G.leadFixed}">${G.leadMark}</small>` : livello !== SENZA_LIVELLO && voci.length > 1 ? menu(`data-ger-campo="livello-di" data-id="${e(b.id)}" data-k="livello-di:${e(b.id)}"`, voci, livello, G.levelOf(b.nome)) : ''}</li>`
      : `<li class="pedina" draggable="true" data-ger-bot="${e(b.id)}">${faccia(b)}${nomeConServer(b, 'nome')}${menu(`data-ger-campo="livello-di" data-id="${e(b.id)}" data-k="livello-di:${e(b.id)}"`, voci, livello, G.levelOf(b.nome))}</li>`
  // Dentro un livello i bot stanno divisi per team, quando i team sono più d'uno.
  const perTeam = (ids, livello) => {
    const gruppi = team.map((t) => [t, ids.filter((id) => t.bot.includes(id)).map((id) => per.get(id)).filter(Boolean)]).filter(([, suoi]) => suoi.length)
    // I bot sciolti (coi gruppi di Orca): in nessun team, tutti insieme.
    const sciolti = orca && livello === SENZA_LIVELLO ? ids.map((id) => per.get(id)).filter(Boolean) : []
    if (sciolti.length) return `<ul class="pedine">${sciolti.map((b) => pedina(b, livello)).join('')}</ul>`
    if (!gruppi.length) return `<p class="muto posa">${livello === SENZA_LIVELLO || orca ? '' : G.dropHere}</p>`
    return gruppi.map(([t, suoi]) => `${team.length > 1 ? `<span class="di-team">${e(t.nome)}</span>` : ''}<ul class="pedine">${suoi.map((b) => pedina(b, livello)).join('')}</ul>`).join('')
  }
  const riga = (l, i) => {
    const ultimo = g.livelli.length - 1
    // Coi gruppi di Orca il livello dei lead resta il primo e non si toglie, e sotto ne resta almeno uno.
    const fermo = orca && i === 1
    const tasti = i === 0 ? `<span class="muto">${G.you}</span>` : `<span class="lv-tasti"><button type="button" data-ger="su" data-i="${i}" data-k="lv-su:${i}" title="${G.moveUp}" aria-label="${G.moveUp}"${i <= (orca ? 2 : 1) ? ' disabled' : ''}>↑</button><button type="button" data-ger="giu" data-i="${i}" data-k="lv-giu:${i}" title="${G.moveDown}" aria-label="${G.moveDown}"${i >= ultimo || fermo ? ' disabled' : ''}>↓</button><button type="button" data-ger="togli" data-i="${i}" data-k="lv-togli:${i}" title="${G.removeLevel}" aria-label="${G.removeLevel}"${g.livelli.length <= (orca ? 3 : 2) || fermo ? ' disabled' : ''}>✕</button></span>`
    return `<li class="livello${i === 0 ? ' di-chi-usa' : ''}" data-livello="${i}"${i && !orca ? ' draggable="true"' : ''}>
      <div class="lv-testa">${i && !orca ? `<span class="presa-lv" aria-hidden="true" title="${G.dragLevel}">⠿</span>` : ''}<span class="lv-n">${nn(i)}</span><label class="lv-nome"><span class="suono">${G.levelName}</span><input type="text" maxlength="30" value="${e(l.nome)}" data-ger-campo="livello-nome" data-i="${i}" data-k="livello-nome:${i}" spellcheck="false" /></label>${tasti}</div>
      ${i ? `<div class="lv-corpo">${perTeam(l.membri, i)}</div>` : ''}
    </li>`
  }
  const senza = q.bot.filter((b) => !posti.has(b.id)).map((b) => b.id)
  const r = g.regole
  const spunta = (nome, testo) => `<label class="spunta"><input type="checkbox" data-ger-campo="regola" data-id="${nome}" data-k="regola:${nome}"${r[nome] ? ' checked' : ''} /> ${testo}</label>`
  return `<ol class="livelli">${g.livelli.map(riga).join('')}</ol>
    ${senza.length ? `<div class="livello senza" data-livello="${SENZA_LIVELLO}"><div class="lv-testa"><span class="lv-n">··</span><span class="lv-nome muto">${orca ? G.looseLong(senza.length) : G.noLevelLong(senza.length)}</span></div><div class="lv-corpo">${perTeam(senza, SENZA_LIVELLO)}</div></div>` : ''}
    <p class="ger-azioni"><button type="button" class="tasto" data-ger="aggiungi" data-k="ger-aggiungi"${g.livelli.length >= MASSIMO_LIVELLI ? ' disabled' : ''}>${G.addLevel}</button><button type="button" class="collega" data-ger="preset" data-k="ger-preset">${G.presetAgain}</button><button type="button" class="collega" data-ger="via" data-k="ger-via">${G.remove}</button></p>
    <fieldset class="regole"><legend>${G.rulesTitle}</legend>
      <p class="muto">${orca ? G.ruleBaseOrca : G.ruleBase}</p>
      ${spunta('dirette', G.ruleAsk)}
      ${spunta('salti', G.ruleSkip)}
      ${spunta('traPari', G.rulePeers)}
      <div class="tra-team"><span>${G.ruleTeams}</span>${menu('data-ger-campo="regola" data-id="traTeam" data-k="regola:traTeam"', [['lead', G.teamsLeads], ['tutti', G.teamsAll], ['nessuno', G.teamsNone]], r.traTeam, G.ruleTeams)}</div>
    </fieldset>
    ${catene(q) ? `<ul class="catene">${catene(q)}</ul>` : ''}`
}

// Una funzione: le parole si leggono quando servono, così seguono la lingua scelta (testi.js).
const statiEsito = () => ({ inviata: ['finito', G.sent], gia: ['fermo', G.alreadySent], saltato: ['fermo', G.skipped], errore: ['errore', G.notSent] })

function sezioneApplica(q, ger) {
  if (!q.gerarchia) return ''
  const posti = postiDi(q), inviate = q.regoleInviate || {}
  const dentro = q.bot.filter((b) => posti.has(b.id))
  const fatte = dentro.filter((b) => inviate[b.id] !== undefined).length
  const quanti = dentro.length ? (fatte === dentro.length ? G.allSent(dentro.length) : fatte ? G.someSent(fatte, dentro.length) : G.noneSent(dentro.length)) : G.nobodyInside
  let sotto = ''
  if (ger.esiti) {
    const STATO_ESITO = statiEsito()
    sotto = `<div class="esiti box c-quieto"><span class="tag">${G.resultTag}</span><ul class="righe">${ger.esiti.map((x) => {
      const [k, t] = STATO_ESITO[x.stato] || STATO_ESITO.errore
      return `<li class="c-${k}"><span class="m" aria-hidden="true">${x.stato === 'inviata' ? '✓' : x.stato === 'errore' ? '✗' : '·'}</span><span><b>${e(x.nome)}</b> <span class="vivo">${t}${x.quando ? ` ${G.at(oraDi(x.quando))}` : ''}</span>${x.motivo ? ` <span class="muto">${e(x.motivo)}</span>` : ''}</span></li>`
    }).join('')}</ul></div>`
  } else if (ger.anteprima) {
    const a = ger.anteprima
    const daMandare = a.regole.filter((x) => !x.motivo && x.gia === undefined)
    sotto = `<div class="anteprima box c-aspetta acceso" id="ger-anteprima"><span class="tag">${G.previewTag}</span>
      <p>${daMandare.length ? G.previewLead(plurale(daMandare.length, ...T.n.message)) : G.previewNothing}</p>
      ${a.regole.map((x) => `<details class="regola-bot"${x.motivo || x.gia !== undefined ? '' : ' open'}><summary><b>${e(x.nome)}</b> <span class="${x.motivo ? 'c-errore vivo' : x.gia !== undefined ? 'muto' : 'c-aspetta vivo'}">${x.motivo ? e(G.cannot(x.motivo)) : x.gia !== undefined ? G.alreadyAt(oraDi(x.gia)) : G.willSend}</span></summary><p class="muto oggetto">${e(x.oggetto)}</p><pre>${e(x.corpo)}</pre></details>`).join('')}
      <p class="ger-azioni"><button type="button" class="tasto conferma" data-ger="conferma" data-id="${e(a.impronta)}" data-k="ger-conferma"${daMandare.length && !ger.invio ? '' : ' disabled'}>${ger.invio ? G.sending : G.confirm(plurale(daMandare.length, ...T.n.message))}</button><button type="button" class="collega" data-ger="annulla" data-k="ger-annulla"${ger.invio ? ' disabled' : ''}>${G.cancel}</button></p></div>`
  }
  return `<h2>${G.applyTitle} <small>${quanti}</small></h2>
    <p class="ger-dice">${G.applyNote}</p>
    ${ger.errore ? `<p class="ger-errore c-errore vivo">${e(ger.errore)}</p>` : ''}
    <p class="ger-azioni"><button type="button" class="tasto" data-ger="anteprima" data-k="ger-anteprima"${dentro.length && !ger.attesa ? '' : ' disabled'}>${ger.attesa ? G.preparing : G.apply}</button></p>
    ${sotto}`
}

/** Una violazione in una riga: chi, verso chi, da chi doveva passare, e cosa. */
export function rigaViolazione(v, ora) {
  const via = v.via.length ? G.through(v.via.map(e).join(', ')) : ''
  const chi = v.tipo === 'salto' ? G.askedYou(e(v.da)) : G.wroteTo(e(v.da), e(v.a))
  return `<li class="c-errore"><span class="m" aria-hidden="true">✗</span><span><b class="vivo">${chi}</b>${via ? ` <span class="muto">${via}</span>` : ''}${v.quando ? ` <span class="muto">· ${oraDi(v.quando)}</span>` : ''}<span class="cosa">${e(v.cosa)}</span></span></li>`
}

function sezioneViolazioni(q, ora) {
  if (!q.gerarchia) return ''
  const v = q.violazioni || []
  return `<h2>${G.outsideTitle} <small class="num">${v.length}</small></h2>
    ${v.length ? `<ul class="righe violazioni">${v.map((x) => rigaViolazione(x, ora)).join('')}</ul>` : `<p class="niente">${G.outsideNone}</p>`}`
}

/** La vista. `vista.ger`: l'anteprima di «Apply to bots», gli esiti dell'ultimo invio, e se una richiesta è in corso. */
export function gerarchia(q, ora, vista = {}) {
  const ger = vista.ger || {}
  const team = teamDi(q)
  const orca = diOrca(q)
  return `<h2>${orca ? G.orcaTitle : G.teamsTitle} <small>${!team.length ? '' : orca ? G.orcaSub(plurale(team.length, ...G.nGroup)) : G.teamsSub(plurale(team.length, ...G.nTeam))}${orca && q.barra.vecchia ? ` · <span class="c-aspetta vivo">${G.orcaStale}</span>` : ''}</small></h2>
    ${sezioneTeam(q)}
    <h2>${G.title} <small>${q.gerarchia ? (orca ? (conLead(q) ? G.subOrca : G.subOrcaFlat)(q.gerarchia.livelli.length) : G.sub(q.gerarchia.livelli.length)) : ''}</small></h2>
    ${sezioneLivelli(q)}
    ${sezioneApplica(q, ger)}
    ${sezioneViolazioni(q, ora)}
    ${comeSiLegge(orca ? G.helpOrca : G.help)}`
}
