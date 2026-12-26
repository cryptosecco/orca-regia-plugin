// Le chat dei bot e degli agenti per la vista «Chats»: una riga per chat, con uno stato solo. Funzioni pure, dai dati
// grezzi della CLI che il worker ha già letto (fonti.ts); niente letture qui.
//
// Le regole dello stato (la prima che vale), i gruppi e le chat chiuse di recente vengono da Mission Control 0.2.0 di
// Junior Sartori (licenza MIT, in NOTICE.md), riscritte sui dati della Regia.
import { botUnici, corto, leggiAgente, ms, nomeAgente, serverDi, type CliGrezza } from './norma'
import type { DiChi } from './conti'
import type { BotConChat, Conto, ElencoChat, PercheChat, ProgettoConChat, RigaChat, StatoChat } from './protocol'

type Grezzo = any

/** Chi ha avviato una consegna e chi ci lavora (gli id delle loro chat), e quando è finita: da `orchestration dispatch-show`. */
export type LegameWorker = { creatore: string; incaricato: string; finita: number | null }

/** Per quanto una chat che ha finito resta «done» (e una consegna fallita resta «failed»), poi è ferma. */
export const FINITA_DA_POCO_MS = 30 * 60_000
/** Quante chat chiuse si mostrano per ogni bot: le più recenti. */
export const CHIUSE_RECENTI = 5
/** Come comincia la chiave del riquadro di una chat di Orca; quella del riquadro di un terminale è `<tab>:<foglia>`. */
const RIQUADRO_CHAT = 'structured-agent-session-'
const PESO: Record<StatoChat, number> = { 'aspetta te': 5, 'al lavoro': 4, errore: 3, finito: 2, fermo: 1 }
/** Gli stati in cui una consegna è finita. */
const CONCLUSE = new Set(['succeeded', 'failed', 'stopped', 'cancelled', 'canceled', 'abandoned'])

/** L'ora che scrive il database di Orca («2026-06-10 11:20:00») è UTC, anche se non lo dice. */
export function oraDelDatabase(valore: unknown): number | null {
  const t = typeof valore === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d(:\d\d(\.\d+)?)?$/.test(valore) ? valore.replace(' ', 'T') + 'Z' : valore
  return ms(t)
}

/** I tre dati di una risposta di `dispatch-show` che servono qui. Null: parla di un'altra consegna, o non dice niente. */
export function leggiLegame(risposta: Grezzo, consegna: string): LegameWorker | null {
  const d = risposta?.dispatch
  if (!d || typeof d !== 'object' || String(d.id ?? '') !== consegna) return null
  const id = (x: unknown): string => (typeof x === 'string' ? x.slice(0, 120) : '')
  return { creatore: id(d.creator_orca_session_id), incaricato: id(d.assignee_orca_session_id), finita: oraDelDatabase(d.completed_at) }
}

const vivo = (w: Grezzo): boolean => w?.liveness === 'live' && !CONCLUSE.has(String(w?.state ?? ''))
/** Di queste consegne serve sapere chi le ha avviate: quelle col worker ancora acceso, e quelle fallite. */
export const daLegare = (w: Grezzo): boolean => w?.liveness === 'live' || w?.state === 'failed'

const aspetta = (g: Grezzo): boolean => g?.state === 'blocked' || g?.state === 'waiting' || g?.state === 'permission'
const piuRecente = (...x: (number | null | undefined)[]): number | null => {
  const noti = x.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0)
  return noti.length ? Math.max(...noti) : null
}
const primoTesto = (casa: string, ...testi: unknown[]): string => {
  for (const t of testi) {
    const s = corto(t, 240, casa)
    if (s) return s
  }
  return ''
}
export const statoPiuUrgente = (stati: StatoChat[]): StatoChat => stati.reduce<StatoChat>((m, s) => (PESO[s] > PESO[m] ? s : m), 'fermo')
/** Prima chi ha più bisogno, poi la Home, poi chi si è mosso da meno. */
const perUrgenza = (a: { stato: StatoChat; quando: number | null; home?: boolean }, b: { stato: StatoChat; quando: number | null; home?: boolean }): number =>
  PESO[b.stato] - PESO[a.stato] || Number(Boolean(b.home)) - Number(Boolean(a.home)) || (b.quando ?? 0) - (a.quando ?? 0)

/** La chiave della riga di un agente: l'id della sua sessione, o il suo riquadro. Vuota: non ha né l'uno né l'altro. */
export const chiaveAgente = (g: Grezzo): string => String(g?.orcaSessionId || g?.paneKey || '').slice(0, 120)
/** La chiave con cui si chiude un agente: solo l'id della sua sessione, intero. Un riquadro no: tra un clic e l'altro può ospitarne un altro. */
const chiaveChiudibile = (g: Grezzo): string => {
  const id = typeof g?.orcaSessionId === 'string' ? g.orcaSessionId : ''
  return id.length <= 120 ? id : ''
}
/** L'agente da chiudere, per la chiave della sua riga: uno solo, con la sua sessione, in un terminale di qui. Se no null. */
export function agenteDaChiudere(schede: Grezzo[], chiave: string): { g: Grezzo; w: Grezzo } | null {
  const suoi = chiave ? schede.flatMap((w) => (Array.isArray(w?.agents) ? w.agents : []).filter((g: Grezzo) => chiaveChiudibile(g) === chiave).map((g: Grezzo) => ({ g, w }))) : []
  return suoi.length === 1 && inUnTerminale(suoi[0].g, suoi[0].w) ? suoi[0] : null
}
/**
 * Si può chiudere da fuori? Solo un agente in un terminale di questo computer (riquadro `<tab>:<foglia>`), in una cartella
 * che si conosce. Il riquadro di una chat di Orca no.
 */
export const inUnTerminale = (g: Grezzo, w: Grezzo): boolean =>
  !w?._server && !String(g?.paneKey ?? '').startsWith(RIQUADRO_CHAT) && /^[\w-]+:[\w-]+$/.test(String(g?.paneKey ?? '')) && typeof w?.path === 'string' && PERCORSO.test(w.path)
/** Un percorso intero (anche di Windows), su una riga. */
const PERCORSO = /^(?:\/|[A-Za-z]:[\\/]|\\\\)[^\r\n\0]{0,1000}$/

/** I campi in più di una riga (src/campi.ts): dalla scheda di Orca in cui sta la chat e dai titoli che può avere. `operaio`: il modello che dice `worker-list`. */
export type Dettagli = (d: { scheda: Grezzo; titoli: unknown[]; operaio: string }) => { modello?: string; token?: number }

/** Un agente di `worktree ps` con la sua scheda. */
type Pannello = { g: Grezzo; w: Grezzo; server: string }

/**
 * L'elenco della vista Chats. `nomi`: il nome con cui il quadro chiama ogni bot, per id. `legami`: chi ha avviato quale
 * consegna, per id della consegna (solo quelli già arrivati: finché mancano, un worker non conta per la chat che l'ha avviato).
 * `dettagli`: i campi in più, se ne è acceso uno; mai per una chat di un server abbinato, che la cronologia di qui non ha.
 * `conto`: l'account di ogni chat, o perché non si sa (src/conti.ts); assente finché la preferenza è spenta.
 */
export function componiChat(grezza: CliGrezza | null, x: { adesso: number; casa: string; nomi?: Map<string, string>; legami?: Record<string, LegameWorker>; anteprime?: boolean; dettagli?: Dettagli; conto?: (d: DiChi) => Conto }): ElencoChat {
  const { adesso, casa } = x
  const legami = x.legami ?? {}
  const bots = botUnici(grezza?.bots ?? [])
  const pannelli: Pannello[] = (grezza?.schede ?? []).flatMap((w: Grezzo) => (w?.agents ?? []).map((g: Grezzo) => ({ g, w, server: String(w?._server ?? '') })))
  const perSessione = new Map<string, Pannello>()
  for (const p of pannelli) if (p.g?.orcaSessionId) perSessione.set(String(p.g.orcaSessionId), p)

  // Le consegne, per la chat che le ha avviate e per quella di chi ci lavora: la prima dell'elenco è la più nuova.
  const avviateDa = new Map<string, Grezzo[]>()
  const consegnaDi = new Map<string, LegameWorker & { modello: string }>()
  for (const w of grezza?.operai ?? []) {
    const l = legami[String(w?.dispatchId ?? '')]
    if (!l) continue
    if (l.creatore) avviateDa.set(l.creatore, [...(avviateDa.get(l.creatore) ?? []), { ...w, _legame: l }])
    if (l.incaricato && !consegnaDi.has(l.incaricato)) consegnaDi.set(l.incaricato, { ...l, modello: leggiAgente(w.agent)?.modello ?? '' })
  }

  // Di quale bot è ogni chat, e di quale bot è la casa di ogni scheda.
  const botDi = new Map<string, Grezzo>()
  for (const b of bots) for (const c of grezza?.perBot[String(b.id)]?.chat?.chats ?? []) if (c?.id) botDi.set(String(c.id), b)
  const padrone = (w: Grezzo): Grezzo | undefined => {
    if (w?.botHome !== true && w?.repo !== 'Bots') return undefined
    const nome = w.bot ?? w.displayName
    return bots.find((b) => b.name === nome && (serverDi(b)?.via ?? '') === String(w._server ?? ''))
  }
  for (const p of pannelli) {
    const id = String(p.g?.orcaSessionId ?? '')
    if (!id || botDi.has(id) || !String(p.g?.paneKey ?? '').startsWith(RIQUADRO_CHAT)) continue
    const b = padrone(p.w)
    if (b) botDi.set(id, b)
  }
  const nomeDi = (b: Grezzo): string => x.nomi?.get(String(b.id)) ?? corto(b.name, 80)

  const contaWorker = (sessione: string): RigaChat['worker'] => {
    const conto = { lavorano: 0, aspettano: 0, falliti: 0 }
    for (const w of avviateDa.get(sessione) ?? []) {
      const l: LegameWorker = w._legame
      if (vivo(w)) {
        const suo = l.incaricato ? perSessione.get(l.incaricato)?.g : undefined
        if (aspetta(suo)) conto.aspettano++
        // Un worker acceso che ha finito il suo turno aspetta chi l'ha avviato: non conta né qui né là.
        else if (!suo || suo.state === 'working') conto.lavorano++
      } else if (w.state === 'failed' && l.finita && adesso - l.finita < FINITA_DA_POCO_MS) conto.falliti++
    }
    // Un fallimento è storia, quando qualcosa di nuovo gira.
    if (conto.lavorano + conto.aspettano) conto.falliti = 0
    return conto
  }

  /** Lo stato di una riga e il suo perché: la prima regola che vale. */
  const decidi = (g: Grezzo | undefined, quando: number | null, worker: RigaChat['worker'], item: number, nonLetto = false): { stato: StatoChat; perche: PercheChat; n: number } => {
    const da = (stato: StatoChat, perche: PercheChat, n = 0) => ({ stato, perche, n })
    if (aspetta(g)) return da('aspetta te', 'risposta')
    if (worker.aspettano) return da('aspetta te', 'worker', worker.aspettano)
    if (item) return da('aspetta te', 'item', item)
    if (g?.state === 'working') return da('al lavoro', 'risponde')
    if (worker.lavorano) return da('al lavoro', 'workerAlLavoro', worker.lavorano)
    if (g?.mainAgent?.outcome === 'failure') return da('errore', 'turnoFallito')
    if (worker.falliti) return da('errore', 'workerFallito', worker.falliti)
    if (g?.state === 'done' && nonLetto) return da('finito', 'nonLetto')
    if (g?.state === 'done' && quando !== null && adesso - quando < FINITA_DA_POCO_MS) return da('finito', 'daPoco')
    return da('fermo', g ? 'ferma' : 'senzaRiquadro')
  }

  // Il testo di una conversazione: finché la preferenza è spenta la riga non ha nemmeno il campo.
  const anteprima = (...testi: unknown[]): { anteprima?: string } => {
    const testo = x.anteprime ? primoTesto(casa, ...testi) : ''
    return testo ? { anteprima: testo } : {}
  }

  const conto = (d: DiChi): { conto?: Conto } => (x.conto ? { conto: x.conto(d) } : {})

  const bot: BotConChat[] = bots.map((b) => {
    const id = String(b.id), dati = grezza?.perBot[id] ?? {}
    const chats: Grezzo[] = (dati.chat?.chats ?? []).filter((c: Grezzo) => c?.id)
    const server = serverDi(b)?.via ?? ''
    const nome = nomeDi(b)
    const casaBot = (grezza?.schede ?? []).find((w: Grezzo) => padrone(w) === b)
    const percorso = casaBot ? corto(casaBot.path, 300, server ? '' : casa) : ''
    const apri = (chat: string) => ({ percorso: percorso || null, terminale: null, ...(server ? { server } : {}), bot: id, chat })
    // Un item che aspetta una risposta conta per la sua chat; per la Home se non dice quale, o se quella non è tra queste.
    const home = String(chats.find((c) => c.home === true)?.id ?? '')
    const item = new Map<string, number>()
    for (const i of dati.item?.items ?? []) {
      if (i?.status !== 'needs_you') continue
      const sua = String(i.chat?.id ?? '')
      const dove = chats.some((c) => String(c.id) === sua) ? sua : home
      if (dove) item.set(dove, (item.get(dove) ?? 0) + 1)
    }
    const aperte: RigaChat[] = [], chiuse: RigaChat[] = [], di = new Map<RigaChat, { c: Grezzo; g?: Grezzo }>()
    const titoliDi = (c: Grezzo): unknown[] => (c.home === true ? [c.title, 'Home'] : [c.title])
    /** Quello che di una riga si cerca nella cronologia e nelle trascrizioni: il modello, i token, l'account. */
    const inPiu = (c: Grezzo, g: Grezzo | undefined, doppia: boolean): Partial<RigaChat> => ({
      // La cronologia dà alla chat Home il suo titolo, o «Home».
      ...(server || !casaBot ? {} : x.dettagli?.({ scheda: casaBot, titoli: titoliDi(c), operaio: '' })),
      ...conto({ chiave: String(c.id), g, scheda: casaBot, titoli: titoliDi(c), programma: String(b.agent ?? ''), server: Boolean(serverDi(b)), ...(doppia ? { doppia } : {}) })
    })
    const comune = { bot: nome, via: '', progetto: '', scheda: '', ...(server ? { server } : {}) }
    for (const c of chats) {
      const sessione = String(c.id), g = perSessione.get(sessione)?.g
      const worker = contaWorker(sessione), quanti = item.get(sessione) ?? 0
      const quando = piuRecente(ms(g?.updatedAt), ms(c.lastActivityAt))
      const riga: RigaChat = {
        ...comune,
        chiave: sessione.slice(0, 120),
        genere: 'chat',
        titolo: c.home === true ? '' : corto(c.title, 120, casa),
        home: c.home === true,
        ...decidi(g, quando, worker, quanti),
        quando,
        ...anteprima(c.lastSaid, g?.lastAssistantMessage, c.lastAsked),
        agente: nomeAgente(g?.agentType ?? b.agent),
        worker,
        item: quanti,
        apri: apri(sessione)
      }
      // Chiusa solo se lo dice Orca: una chat senza riquadro (Orca riavviato, la sua scheda tolta) è ancora aperta, e la sua riga
      // lo scrive. Una chiusa resta tra le aperte se ha un riquadro, o se qualcosa che ha avviato va ancora guardato.
      if (c.closed !== true || g || worker.lavorano + worker.aspettano + quanti) aperte.push(riga)
      else chiuse.push(Object.assign(riga, { stato: 'fermo', perche: 'chiusa', n: 0 }))
      di.set(riga, { c, g })
    }
    // Le chat nella casa del bot che `bot chats` non ha ancora nominato (nate un attimo fa).
    for (const [sessione, suo] of botDi) {
      if (suo !== b || chats.some((c) => String(c.id) === sessione)) continue
      const g = perSessione.get(sessione)?.g
      if (!g) continue
      const worker = contaWorker(sessione), quando = piuRecente(ms(g.updatedAt))
      aperte.push({ ...comune, chiave: sessione.slice(0, 120), genere: 'chat', titolo: '', home: false, ...decidi(g, quando, worker, 0), quando, ...anteprima(g.lastAssistantMessage), agente: nomeAgente(g.agentType ?? b.agent), worker, item: 0, ...conto({ chiave: sessione, g, scheda: casaBot, titoli: [], programma: '', server: Boolean(serverDi(b)) }), apri: apri(sessione) })
    }
    aperte.sort(perUrgenza)
    chiuse.sort((a, z) => (z.quando ?? 0) - (a.quando ?? 0))
    // Prima il taglio, poi il resto: di una chat chiusa che non si mostra non si cerca né la sessione né la trascrizione. Conta
    // solo il suo titolo: se è quello di una chat che si vede, non si sa più di quale delle due sia la sessione.
    const pulito = (t: unknown): string => String(t ?? '').trim()
    const tagliati = new Set(chiuse.slice(CHIUSE_RECENTI).flatMap((r) => titoliDi(di.get(r)!.c).map(pulito)).filter(Boolean))
    const intera = (r: RigaChat): RigaChat => {
      const sua = di.get(r)
      return sua ? { ...r, ...inPiu(sua.c, sua.g, titoliDi(sua.c).some((t) => tagliati.has(pulito(t)))) } : r
    }
    return {
      id,
      nome,
      inPausa: b.paused === true,
      stato: statoPiuUrgente(aperte.map((r) => r.stato)),
      quando: piuRecente(...aperte.map((r) => r.quando), ...chiuse.map((r) => r.quando)),
      aperte: aperte.map(intera),
      chiuse: chiuse.slice(0, CHIUSE_RECENTI).map(intera)
    }
  })
  bot.sort((a, b) => perUrgenza(a, b) || a.nome.localeCompare(b.nome))

  // Gli agenti fuori dalle chat dei bot, per progetto.
  const progetti = new Map<string, ProgettoConChat>()
  for (const [i, { g, w, server }] of pannelli.entries()) {
    const sessione = String(g?.orcaSessionId ?? '')
    if (!sessione && !g?.paneKey) continue
    if (sessione && botDi.has(sessione)) continue
    const legame = consegnaDi.get(sessione), creatore = legame ? botDi.get(legame.creatore) : undefined
    // Finché non si sa chi ha avviato un worker vale il bot che Orca dà alla sua scheda.
    const via = creatore ? nomeDi(creatore) : g.taskTitle && w.bot ? corto(w.bot, 80) : ''
    const worker = sessione ? contaWorker(sessione) : { lavorano: 0, aspettano: 0, falliti: 0 }
    const quando = piuRecente(ms(g.updatedAt), ms(g.stateStartedAt))
    const nome = corto(w.repo, 80) || corto(w.displayName, 80)
    const riga: RigaChat = {
      chiave: chiaveAgente(g) || `a${i}`,
      genere: 'agente',
      titolo: corto(g.taskTitle || g.conversationName || w.displayName, 120, casa),
      home: false,
      ...decidi(g, quando, worker, 0, w.unread === true),
      quando,
      ...anteprima(g.lastAssistantMessage),
      agente: nomeAgente(g.agentType),
      worker,
      item: 0,
      bot: '',
      via,
      progetto: nome,
      scheda: corto(w.displayName, 80),
      ...(server ? {} : x.dettagli?.({ scheda: w, titoli: [g.conversationName, g.taskTitle], operaio: legame?.modello ?? '' })),
      ...conto({ chiave: chiaveAgente(g) || `a${i}`, g, scheda: w, titoli: [], programma: '', server: Boolean(server) }),
      ...(chiaveChiudibile(g) && inUnTerminale(g, w) ? { chiudibile: true as const } : {}),
      ...(server ? { server } : {}),
      apri: { percorso: corto(w.path, 300, server ? '' : casa) || null, terminale: typeof g.address === 'string' ? g.address : null, ...(server ? { server } : {}) }
    }
    const p = progetti.get(nome) ?? { nome, stato: 'fermo' as StatoChat, quando: null, aperte: [] }
    p.aperte.push(riga)
    progetti.set(nome, p)
  }
  const gruppi = [...progetti.values()].map((p) => ({ ...p, aperte: p.aperte.sort(perUrgenza), stato: statoPiuUrgente(p.aperte.map((r) => r.stato)), quando: piuRecente(...p.aperte.map((r) => r.quando)) }))
  gruppi.sort((a, b) => perUrgenza(a, b) || a.nome.localeCompare(b.nome))
  return { quando: adesso, bot, progetti: gruppi }
}

/** Quante chat aspettano chi usa il pannello: il numero sulla scheda «Chats». */
export const chatCheAspettano = (x: ElencoChat): number => [...x.bot, ...x.progetti].reduce((n, g) => n + g.aperte.filter((r) => r.stato === 'aspetta te').length, 0)
