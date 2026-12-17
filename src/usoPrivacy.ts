// Maschera best-effort di credenziali comuni e nomi delle cartelle personali nei titoli e negli estratti
// mostrati dal pannello Usage. Non è una garanzia: i log restano sul computer e non vengono mai inviati.

const MASCHERA = '[redacted]'
const CHIAVE_PRIVATA = ['PRIVATE', 'KEY'].join(' ')

const REGOLE: { re: RegExp; sostituisci: (m: string, ...catture: string[]) => string }[] = [
  {
    re: new RegExp(`-----BEGIN ([A-Z0-9 ]*)${CHIAVE_PRIVATA}-----[\\s\\S]*?-----END \\1${CHIAVE_PRIVATA}-----`, 'g'),
    sostituisci: () => `-----BEGIN ${CHIAVE_PRIVATA}----- [redacted] -----END ${CHIAVE_PRIVATA}-----`
  },
  { re: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{12,}\b/g, sostituisci: () => `sk-${MASCHERA}` },
  { re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g, sostituisci: (m) => `${m.slice(0, 3)}_${MASCHERA}` },
  { re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, sostituisci: () => `github_pat_${MASCHERA}` },
  { re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, sostituisci: (m) => `${m.slice(0, 4)}-${MASCHERA}` },
  { re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, sostituisci: () => `AWS_${MASCHERA}` },
  { re: /\bAIza[0-9A-Za-z_-]{20,}\b/g, sostituisci: () => `AIza${MASCHERA}` },
  { re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, sostituisci: () => `jwt.${MASCHERA}` },
  { re: /\b(Bearer)\s+[A-Za-z0-9._~+/-]{12,}=*/gi, sostituisci: (_m, prefisso) => `${prefisso} ${MASCHERA}` },
  {
    re: /\b(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|refresh[_-]?token|token)\b(\s*[:=]\s*)(["']?)([^\s'",;]{4,})\3/gi,
    sostituisci: (_m, chiave, sep, virgolette) => `${chiave}${sep}${virgolette}${MASCHERA}${virgolette}`
  },
  { re: /([a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+):([^/\s@]+)@/gi, sostituisci: (_m, schema) => `${schema}${MASCHERA}:${MASCHERA}@` }
]

const CASE_REGOLA = /\/Users\/[^/\s\\]+/g
const HOME_REGOLA = /\/home\/[^/\s\\]+/g
const WINDOWS_REGOLA = /([A-Za-z]:\\Users\\)[^\\\s]+/g

/** Maschera credenziali comuni e il nome della cartella personale (`/Users/<nome>`, `/home/<nome>`, `C:\Users\<nome>`). */
export function maskSensitiveText(value: unknown): string {
  let t = String(value ?? '')
  if (!t) return t
  for (const regola of REGOLE) t = t.replace(regola.re, regola.sostituisci)
  t = t.replace(CASE_REGOLA, '/Users/[user]')
  t = t.replace(HOME_REGOLA, '/home/[user]')
  t = t.replace(WINDOWS_REGOLA, '$1[user]')
  return t
}

/** Riduce un estratto alla lunghezza massima (di default 3000 caratteri) dopo averlo mascherato. */
export function capExcerpt(value: unknown, max = 3000): string {
  const t = maskSensitiveText(value).replace(/\u0000/g, '')
  if (t.length <= max) return t
  if (max <= 1) return t.slice(0, Math.max(0, max))
  return `${t.slice(0, max - 1).trimEnd()}…`
}

/** Maschera ricorsivamente i campi di testo più comuni di un oggetto (titoli, estratti, comandi, percorsi). */
export function maskDeep<T>(value: T): T {
  if (typeof value === 'string') return maskSensitiveText(value) as unknown as T
  if (Array.isArray(value)) return value.map((v) => maskDeep(v)) as unknown as T
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = typeof v === 'string' ? maskSensitiveText(v) : maskDeep(v)
    }
    return out as T
  }
  return value
}
