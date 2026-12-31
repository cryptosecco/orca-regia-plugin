// I gruppi della barra laterale di Orca: nome, icona, colore, bot, ordine e pin. È il solo file che sa dove
// Orca li tiene: quando `orca bot list --json` li darà, si sostituisce questo e il resto non cambia.
//
// Oggi stanno nel `localStorage` della finestra di Orca (LevelDB), sotto due chiavi:
//   orca.botSidebarFolders.v1   { folders: [{ id, name, icon, color, keys }], loose: [chiavi] }
//   orca.botSidebarPins.v1      { keys: [chiavi] }
// Una chiave è un bot (`local/<id>`, `runtime:<server>/<id>`) o un gruppo (`folder:<id>`). Si legge dai byte dei
// file (`deposito.ts`): il deposito non si apre come lo apre Orca, non si blocca e non si copia, e qui non si scrive
// mai. Dai file escono solo quelle due chiavi; il resto non si decodifica e non resta in memoria.
import { INIZIO_CHIAVI, testoDelDeposito, vociDelRegistro, vociDellaTabella, type Voce } from './deposito'

export const CHIAVE_GRUPPI = 'orca.botSidebarFolders.v1'
export const CHIAVE_FISSATI = 'orca.botSidebarPins.v1'

/** L'icona di un gruppo: un'emoji, una o due lettere, o il nome di un'icona Lucide (che il pannello non disegna). */
export type IconaGruppo = { emoji: string } | { lettere: string } | { lucide: string } | { immagine: string }
/** Un gruppo di Orca. `bot`: gli id dei suoi bot, nell'ordine della barra; ogni bot sta in un gruppo solo. */
export type GruppoOrca = { id: string; nome: string; bot: string[]; icona?: IconaGruppo; colore?: string }
/** Una riga della barra: un gruppo (il suo id) o un bot sciolto. */
export type RigaOrca = { gruppo: string } | { bot: string }
/**
 * La barra com'è salvata. `righe`: gruppi e bot sciolti nell'ordine di Orca. `iniziali`: quante delle prime righe
 * sono i gruppi che Orca tiene in testa; un bot che Orca non ha ancora piazzato va subito dopo. `fissati`: le righe
 * fissate in cima, nel loro ordine (un bot fissato può stare anche in un gruppo).
 */
export type BarraOrca = { gruppi: GruppoOrca[]; righe: RigaOrca[]; iniziali: number; fissati: RigaOrca[] }

/**
 * Cosa si è letto. `letta`: i gruppi di adesso. `nessuno`: Orca non ha gruppi (la chiave c'è senza gruppi, o è
 * stata cancellata). `manca`: la chiave non c'è. `rotta`: c'è, ma non è nella forma che ci si aspetta.
 */
export type EsitoBarra = { stato: 'letta'; barra: BarraOrca } | { stato: 'nessuno' | 'manca' | 'rotta' }

const MASSIMO_GRUPPI = 100
const MASSIMO_CHIAVI = 2000
const LATIN1 = new TextDecoder('latin1')
const BOT = /^(?:local|runtime:[^/]{1,200})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i
const COLORE = /^#[0-9a-f]{6}$/i
/** Una riga sola, senza caratteri di controllo. */
const riga = (t: string, massimo: number): string => Array.from(t.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, massimo).join('')

/**
 * L'origine da cui la finestra di Orca scrive il suo `localStorage` (l'app carica la sua pagina da un file). Una voce
 * con lo stesso nome scritta da un'altra origine (un'altra pagina, una build diversa) non è la barra: si ignora.
 */
export const ORIGINE_ORCA = 'file://'
/** Quale delle due chiavi è questa voce; vuoto se è un'altra, o se viene da un'altra origine. */
function nomeDi(v: Voce): string {
  if (v.chiave.length > 300) return ''
  const m = /^_([^\0]*)\0\x01(.+)$/s.exec(LATIN1.decode(v.chiave))
  if (!m || m[1] !== ORIGINE_ORCA) return ''
  return m[2] === CHIAVE_GRUPPI || m[2] === CHIAVE_FISSATI ? m[2] : ''
}
/** Di tutte le voci lette da un file, solo le due chiavi della barra, copiate: il resto del file non resta in memoria. */
export const soloBarra = (voci: Voce[]): Voce[] => voci.filter((v) => nomeDi(v)).map((v) => ({ chiave: v.chiave.slice(), valore: v.valore ? v.valore.slice() : null, ordine: v.ordine }))

export const MASSIMO_IMMAGINE_ICONA = 200 * 1024 * 1.37
const SRC_IMMAGINE = /^data:image\/(?:png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i
/** Uno `src` data:image ammesso (formato noto e non enorme); stringa vuota se no. */
export function immagineIcona(src: unknown): string {
  return typeof src === 'string' && src.length > 30 && src.length <= MASSIMO_IMMAGINE_ICONA && SRC_IMMAGINE.test(src) ? src : ''
}

/** La barra senza le immagini delle icone: quella che si scrive nello storage del plugin (solo memoria per i data URI). */
export const barraSenzaImmagini = (b: BarraOrca | null): BarraOrca | null =>
  b
    ? {
        ...b,
        gruppi: b.gruppi.map((g) => {
          if (!g.icona || !('immagine' in g.icona)) return g
          const { icona: _tolta, ...resto } = g
          return resto
        })
      }
    : null

export function icona(x: unknown): IconaGruppo | undefined {
  // Com'è nel `localStorage`: il nome di un'icona Lucide è una stringa, le altre sono oggetti. Nella copia che Orca
  // manda al suo profilo sono tutte oggetti: si leggono tutte e due le forme.
  const o = (typeof x === 'string' ? { type: 'lucide', name: x } : x) as { type?: unknown; name?: unknown; emoji?: unknown; text?: unknown; src?: unknown } | null
  if (!o || typeof o !== 'object') return undefined
  const img = immagineIcona(o.type === 'image' ? o.src : undefined)
  if (img) return { immagine: img }
  if (o.type === 'emoji' && typeof o.emoji === 'string' && riga(o.emoji, 8)) return { emoji: riga(o.emoji, 8) }
  if (o.type === 'letters' && typeof o.text === 'string' && riga(o.text, 4)) return { lettere: riga(o.text, 4) }
  if (o.type === 'lucide' && typeof o.name === 'string' && /^[A-Za-z0-9-]{1,40}$/.test(o.name)) return { lucide: o.name }
  return undefined
}

/**
 * La barra, dalle voci di un deposito: di ogni chiave vale la scrittura più nuova. La chiave di un bot che non ha
 * la forma attesa si salta; quella di un bot che non esiste più resta, e la salta chi compone il quadro (qui non si
 * sa quali bot ci sono). Un valore che non è nella forma attesa dà `rotta`, mai un gruppo inventato.
 */
export function barraDa(voci: Voce[]): EsitoBarra {
  const ultime = new Map<string, Voce>()
  for (const v of voci) {
    const nome = nomeDi(v)
    const gia = nome ? ultime.get(nome) : undefined
    if (nome && (!gia || v.ordine >= gia.ordine)) ultime.set(nome, v)
  }
  const leggi = (nome: string): unknown => {
    const v = ultime.get(nome)
    const testo = v?.valore ? testoDelDeposito(v.valore) : null
    if (!testo) return undefined
    try {
      return JSON.parse(testo)
    } catch {
      return undefined
    }
  }
  const voce = ultime.get(CHIAVE_GRUPPI)
  if (!voce) return { stato: 'manca' }
  if (!voce.valore) return { stato: 'nessuno' }
  const letto = leggi(CHIAVE_GRUPPI) as { folders?: unknown; loose?: unknown } | undefined
  if (!letto || typeof letto !== 'object' || !Array.isArray(letto.folders) || (letto.loose !== undefined && !Array.isArray(letto.loose))) return { stato: 'rotta' }
  const gruppi: GruppoOrca[] = []
  const ids = new Set<string>(), presi = new Set<string>()
  let chiavi = 0
  for (const f of letto.folders.slice(0, MASSIMO_GRUPPI)) {
    if (!f || typeof f !== 'object') return { stato: 'rotta' }
    const { id, name, keys } = f as { id?: unknown; name?: unknown; keys?: unknown }
    if (typeof id !== 'string' || !id || id.length > 256 || typeof name !== 'string' || !Array.isArray(keys)) return { stato: 'rotta' }
    const nome = riga(name, 100)
    if (ids.has(id) || !nome) continue
    ids.add(id)
    const bot: string[] = []
    for (const k of keys) {
      if (++chiavi > MASSIMO_CHIAVI) break
      const b = typeof k === 'string' ? BOT.exec(k)?.[1].toLowerCase() : undefined
      // Un bot sta in un gruppo solo: vale il primo che lo nomina.
      if (b && !presi.has(b)) bot.push(b)
      if (b) presi.add(b)
    }
    const ico = icona((f as { icon?: unknown }).icon), colore = (f as { color?: unknown }).color
    gruppi.push({ id, nome, bot, ...(ico ? { icona: ico } : {}), ...(typeof colore === 'string' && COLORE.test(colore) ? { colore: colore.toLowerCase() } : {}) })
  }
  if (!gruppi.length) return { stato: 'nessuno' }
  // L'ordine: Orca tiene in testa i gruppi che `loose` non nomina, poi `loose` com'è.
  const righe: RigaOrca[] = []
  const messi = new Set<string>(), sciolti = new Set<string>()
  for (const k of (letto.loose ?? []).slice(0, MASSIMO_CHIAVI)) {
    if (typeof k !== 'string') continue
    if (k.startsWith('folder:')) {
      const id = k.slice(7)
      if (ids.has(id) && !messi.has(id)) righe.push({ gruppo: id })
      messi.add(id)
      continue
    }
    const b = BOT.exec(k)?.[1].toLowerCase()
    if (b && !presi.has(b) && !sciolti.has(b)) righe.push({ bot: b })
    if (b) sciolti.add(b)
  }
  const inTesta = gruppi.filter((g) => !messi.has(g.id)).map((g) => ({ gruppo: g.id }))
  const pin = leggi(CHIAVE_FISSATI) as { keys?: unknown } | undefined
  const fissati: RigaOrca[] = []
  const gia = new Set<string>()
  for (const k of Array.isArray(pin?.keys) ? pin.keys.slice(0, MASSIMO_CHIAVI) : []) {
    if (typeof k !== 'string' || gia.has(k)) continue
    gia.add(k)
    if (k.startsWith('folder:')) {
      if (ids.has(k.slice(7))) fissati.push({ gruppo: k.slice(7) })
      continue
    }
    const b = BOT.exec(k)?.[1].toLowerCase()
    if (b) fissati.push({ bot: b })
  }
  return { stato: 'letta', barra: { gruppi, righe: [...inTesta, ...righe], iniziali: inTesta.length, fissati } }
}

/** La barra com'è stata salvata nello storage del plugin (l'ultima letta), controllata. Null: non è una barra. */
export function barraSalvata(x: unknown): BarraOrca | null {
  const b = x as Partial<BarraOrca> | null
  if (!b || typeof b !== 'object' || !Array.isArray(b.gruppi) || !Array.isArray(b.righe) || !Array.isArray(b.fissati) || !b.gruppi.length || b.gruppi.length > MASSIMO_GRUPPI) return null
  const testo = (v: unknown, massimo: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= massimo
  const righe = (v: unknown[]): RigaOrca[] | null => {
    const fuori: RigaOrca[] = []
    for (const r of v.slice(0, MASSIMO_CHIAVI)) {
      const { gruppo, bot } = (r ?? {}) as { gruppo?: unknown; bot?: unknown }
      if (testo(gruppo, 256)) fuori.push({ gruppo })
      else if (testo(bot, 36)) fuori.push({ bot })
      else return null
    }
    return fuori
  }
  const gruppi: GruppoOrca[] = []
  for (const g of b.gruppi) {
    if (!g || !testo(g.id, 256) || !testo(g.nome, 400) || !Array.isArray(g.bot) || g.bot.length > MASSIMO_CHIAVI || !g.bot.every((id) => testo(id, 36))) return null
    const ico = g.icona as { emoji?: unknown; lettere?: unknown; lucide?: unknown } | undefined
    const icoImg = (ico as { immagine?: unknown } | undefined)?.immagine
    const icona: IconaGruppo | undefined = testo(ico?.emoji, 40) ? { emoji: ico.emoji } : testo(ico?.lettere, 20) ? { lettere: ico.lettere } : testo(ico?.lucide, 40) ? { lucide: ico.lucide } : immagineIcona(icoImg) ? { immagine: icoImg as string } : undefined
    gruppi.push({ id: g.id, nome: riga(g.nome, 100), bot: [...g.bot], ...(icona ? { icona } : {}), ...(typeof g.colore === 'string' && COLORE.test(g.colore) ? { colore: g.colore } : {}) })
  }
  const r = righe(b.righe), f = righe(b.fissati)
  if (!r || !f) return null
  return { gruppi, righe: r, iniziali: typeof b.iniziali === 'number' && b.iniziali >= 0 && b.iniziali <= r.length ? Math.floor(b.iniziali) : 0, fissati: f }
}

/** Quello che serve del file system: lo dà `Dipendenze` (fonti.ts). */
export type LettoreDeposito = {
  elenca: (cartella: string) => Promise<string[]>
  stato: (percorso: string) => Promise<{ file: boolean; byte: number; modificato: number }>
  leggiByte: (percorso: string, massimo: number) => Promise<Uint8Array>
}
const FILE_DEPOSITO = /^\d{6}\.(log|ldb)$/
const MASSIMO_BYTE = 8 * 1024 * 1024
const MASSIMO_FILE = 24
/** Quello che si ricorda tra un giro e l'altro: com'erano i file e cosa davano. Una tabella non cambia mai, e si legge una volta sola. */
export type MemoriaBarra = { impronta: string; esito: EsitoBarra | null; tabelle: Map<string, Voce[]> }
export const memoriaBarra = (): MemoriaBarra => ({ impronta: '', esito: null, tabelle: new Map() })

/**
 * Legge la barra dai file del deposito (`cartella`: `Local Storage/leveldb` dell'app di Orca). Solo `NNNNNN.log` e
 * `NNNNNN.ldb`, fino a 8 MB l'uno, i 24 più nuovi; se non sono cambiati non si rilegge niente. La voce più recente
 * può stare nel registro non ancora compattato: si legge anche quello. Lancia un errore se la cartella non c'è, se un
 * file elencato non si trova più o non si legge in questo giro (Chromium sta compattando), o se il file più nuovo è
 * troppo grande per essere letto (la lettura resterebbe indietro senza dirlo): chi chiama tiene i gruppi di prima e
 * riprova al giro dopo. Mai una lettura fatta su una parte dei file.
 */
export async function leggiBarraOrca(dip: LettoreDeposito, mem: MemoriaBarra, cartella: string): Promise<EsitoBarra> {
  const nomi = (await dip.elenca(cartella)).filter((n) => FILE_DEPOSITO.test(n)).sort().slice(-MASSIMO_FILE)
  const file: { nome: string; chiave: string }[] = []
  for (const nome of nomi) {
    // Sparito tra l'elenco e lo sguardo (LevelDB ha appena riordinato i suoi file): l'errore esce, e non si legge il resto
    // come se fosse tutto. Senza quel file varrebbe una scrittura più vecchia.
    const s = await dip.stato(`${cartella}/${nome}`)
    if (s.file && s.byte > MASSIMO_BYTE && nome === nomi[nomi.length - 1]) throw new Error('il file più nuovo del deposito è troppo grande')
    if (s.file && s.byte > 0 && s.byte <= MASSIMO_BYTE) file.push({ nome, chiave: `${nome}:${s.byte}:${s.modificato}` })
  }
  const impronta = file.map((f) => f.chiave).join('|')
  if (mem.esito && impronta === mem.impronta) return mem.esito
  const voci: Voce[] = []
  const tabelle = new Map<string, Voce[]>()
  for (const f of file) {
    const tabella = f.nome.endsWith('.ldb')
    let sue = tabella ? mem.tabelle.get(f.chiave) : undefined
    if (!sue) {
      const byte = await dip.leggiByte(`${cartella}/${f.nome}`, MASSIMO_BYTE)
      sue = soloBarra(tabella ? vociDellaTabella(byte, INIZIO_CHIAVI) : vociDelRegistro(byte, INIZIO_CHIAVI))
    }
    if (tabella) tabelle.set(f.chiave, sue)
    voci.push(...sue)
  }
  mem.tabelle = tabelle
  mem.impronta = impronta
  mem.esito = barraDa(voci)
  return mem.esito
}
