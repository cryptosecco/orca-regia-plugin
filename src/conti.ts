// L'ultimo account di Claude registrato per ogni chat, spento finché non si accende «show last recorded account» in «[ prefs ]».
// Claude Code scrive nella trascrizione, più volte, di chi è la sessione (righe `session-owner`: l'id dell'organizzazione e
// quello della persona, nessun nome). L'ultima vale; il nome viene da `orca account list`, che la persona non la dice: quello
// che si sa è l'organizzazione, e così si scrive. Una chat spostata su un altro account può non averlo ancora registrato. L'account scelto in Orca per i
// prossimi avvii non c'entra e non si guarda: non dice su cosa gira una chat già aperta. Funzioni pure, niente letture qui.
import { abbina, sessioniCon, type Sessione, type Trascrizione } from './campi'
import type { Conto, SenzaConto } from './protocol'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Di chi è una sessione: gli id dell'organizzazione e della persona. */
export type Titolare = { org: string; persona: string }
/** L'ultima riga `session-owner` di questa sessione nel fondo di una trascrizione. Undefined: qui non ce n'è. Null: c'è, e non si capisce; quella prima non vale più. */
export function titolareDalFondo(testo: string, sessione: string): Titolare | null | undefined {
  const righe = testo.split('\n')
  for (let i = righe.length - 1; i >= 0; i--) {
    if (!righe[i].includes('"session-owner"')) continue
    let r: any
    try {
      r = JSON.parse(righe[i])
    } catch {
      // Tagliata, o la si sta scrivendo adesso: alla prossima lettura sarà intera.
      continue
    }
    if (r?.type !== 'session-owner' || r.sessionId !== sessione) continue
    return UUID.test(r.organizationUuid) && UUID.test(r.accountUuid) ? { org: r.organizationUuid.toLowerCase(), persona: r.accountUuid.toLowerCase() } : null
  }
  return undefined
}

/** Un account di Claude che Orca conosce, per quanto serve qui. `etichetta`: il nome corto, diverso per ognuno. */
export type ContoNoto = { org: string; email: string; nome: string; etichetta: string }
const pulito = (x: unknown, n: number): string => (typeof x === 'string' ? x.replace(/[\p{Cc}\p{Cf}]+/gu, ' ').trim().slice(0, n) : '')

/**
 * Gli account di Claude in una risposta di `account list`: quelli di Orca, e l'accesso fatto fuori da Orca. Si tengono
 * l'organizzazione, il suo nome e l'email; il resto (l'uso, gli altri fornitori, qual è scelto) si butta qui. Lancia se la
 * risposta non ha questa forma.
 */
export function normaConti(risposta: any): ContoNoto[] {
  // Con `--agent claude` gli account stanno in cima; senza, sotto `claude`.
  const c = risposta?.claude ?? risposta
  if (!Array.isArray(c?.accounts)) throw new Error('unexpected account list')
  const conti = new Map<string, Omit<ContoNoto, 'etichetta'>>()
  for (const [org, posta, detto] of [...c.accounts.map((a: any) => [a?.organizationUuid, a?.email, a?.organizationName]), [c.systemDefaultOrganizationUuid, c.systemDefaultEmail, '']]) {
    const email = pulito(posta, 254)
    if (typeof org !== 'string' || !UUID.test(org) || !/^[^\s@]+@[^\s@]+$/.test(email)) continue
    const chiave = `${org} ${email}`.toLowerCase()
    // Il nome che Claude dà all'organizzazione di una persona sola contiene la sua email: quello non si mostra.
    const nome = pulito(detto, 60)
    if (!conti.has(chiave)) conti.set(chiave, { org: org.toLowerCase(), email, nome: nome.includes('@') ? '' : nome })
  }
  return conEtichette([...conti.values()])
}

const corta = (t: string, n = 22): string => ([...t].length > n ? [...t].slice(0, n - 1).join('') + '…' : t)
/**
 * Il nome corto di ogni account: l'email fino alla chiocciola. Se due ne avrebbero uno uguale, tutti e due prendono anche
 * l'inizio del dominio; se non basta, il nome dell'organizzazione; se no un numero, sempre lo stesso per lo stesso elenco.
 */
function conEtichette(conti: Omit<ContoNoto, 'etichetta'>[]): ContoNoto[] {
  const ordinati = [...conti].sort((a, b) => (a.email + a.org < b.email + b.org ? -1 : 1))
  const forme: ((c: Omit<ContoNoto, 'etichetta'>) => string)[] = [
    (c) => corta(c.email.split('@')[0]),
    (c) => `${corta(c.email.split('@')[0], 14)} · ${corta(c.email.split('@')[1].split('.')[0], 14)}`,
    (c) => `${corta(c.email.split('@')[0], 14)} · ${corta(c.nome || c.email.split('@')[1].split('.')[0], 18)}`
  ]
  const viste = new Set<string>()
  return ordinati.map((c, i) => {
    const forma = forme.find((f) => !ordinati.some((x, j) => j !== i && f(x).toLowerCase() === f(c).toLowerCase())) ?? forme[1]
    let etichetta = forma(c)
    for (let n = 2; viste.has(etichetta.toLowerCase()); n++) etichetta = `${forma(c)} ${n}`
    viste.add(etichetta.toLowerCase())
    return { ...c, etichetta }
  })
}

/** Quello che serve per dire l'account di ogni chat. `conti`: `attesa` finché l'elenco non si è chiesto, `elenco` se non è arrivato. `aperto`: le trascrizioni si stanno leggendo. */
export type FonteConti = {
  schede: any[]
  righe: Sessione[] | null | 'attesa'
  idDi: (scheda: any) => string[]
  chat: Map<string, { titolo: unknown; home: boolean }>
  trascrizioni: Map<string, Trascrizione>
  conti: ContoNoto[] | 'attesa' | 'elenco'
  aperto: boolean
}
/** Una chat o un agente di cui dire l'account: `g` e `scheda` come li dà `worktree ps` (`g` manca se la chat non ha un riquadro), `programma` il tipo di agente. `doppia`: un'altra chat dello stesso bot, che non è tra le righe, ha lo stesso titolo. */
export type DiChi = { chiave: string; g?: any; scheda?: any; titoli: unknown[]; programma: string; server: boolean; doppia?: boolean }

/**
 * Chi dà l'account di ogni chat. Si passa due volte su tutte le chat: la prima dice in `sessioni` quali trascrizioni
 * servono, la seconda, a letture fatte, l'account. Ogni passo che non è certo dà il motivo, mai un account probabile.
 */
export function contiDelle(x: FonteConti): { sessioni: Set<string>; conto: (d: DiChi) => Conto } {
  const righe = x.righe === 'attesa' ? null : x.righe
  const agenti = abbina(x.schede, righe, x.idDi, x.chat)
  const sessioni = new Set<string>(), chi = new Map<string, Set<string>>()
  const manca = (m: SenzaConto): Conto => ({ manca: m })

  const sessioneDi = (d: DiChi): { sessione: string } | { manca: SenzaConto } => {
    if (d.server) return { manca: 'server' }
    if (d.g) {
      const suo = agenti.get(d.g) ?? { manca: 'sessione' as const }
      return 'sessione' in suo ? suo : { manca: suo.manca as SenzaConto }
    }
    if (d.programma.toLowerCase() !== 'claude') return { manca: 'programma' }
    if (!righe) return { manca: 'cronologia' }
    // Una chat senza riquadro non ha niente che dica quale sessione è la sua, oltre al titolo: vale solo se è una.
    const sue = d.scheda ? sessioniCon(righe, x.idDi(d.scheda), d.titoli) : []
    if (sue.length !== 1 || sue[0].agente !== 'claude') return { manca: sue.length > 1 ? 'ambigua' : 'sessione' }
    return d.doppia ? { manca: 'ambigua' } : { sessione: sue[0].id }
  }

  const conto = (d: DiChi): Conto => {
    const s = sessioneDi(d)
    if ('manca' in s) return manca(s.manca === 'cronologia' && x.righe === 'attesa' ? 'attesa' : s.manca)
    sessioni.add(s.sessione)
    const suoi = chi.get(s.sessione) ?? new Set()
    chi.set(s.sessione, suoi.add(d.chiave))
    // Due righe per la stessa sessione: è di quella che gira; delle altre non si sa.
    if (!d.g && suoi.size > 1) return manca('ambigua')
    const t = x.trascrizioni.get(s.sessione)
    if (!t) return manca(x.aperto ? 'trascrizione' : 'attesa')
    if (!t.percorso) return manca('trascrizione')
    if (t.titolare === undefined) return manca('attesa')
    if (!t.titolare) return manca('titolare')
    if (typeof x.conti === 'string') return manca(x.conti)
    const { org } = t.titolare
    const noti = x.conti.filter((c) => c.org === org)
    if (!noti.length) return manca('sconosciuto')
    // Due account nella stessa organizzazione: l'elenco di Orca non dice quale è quale persona.
    const persone = new Set([...x.trascrizioni.values()].flatMap((y) => (y.titolare?.org === org ? [y.titolare.persona] : [])))
    if (noti.length > 1 || persone.size > 1) return manca('condivisa')
    // L'account è l'unico che Orca ha lì, ma nell'organizzazione può esserci chi Orca non conosce: a schermo va l'organizzazione.
    const { nome: suo, email, etichetta } = noti[0], sigla = corta(suo)
    const unica = !x.conti.some((c) => c.org !== org && corta(c.nome).toLowerCase() === sigla.toLowerCase())
    return { sigla: unica ? sigla : '', nome: etichetta, email, org: suo }
  }
  return { sessioni, conto }
}
