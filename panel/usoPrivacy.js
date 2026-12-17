// Best-effort masking of common credentials and personal home folder names in Usage titles and excerpts.
// The logs stay on this computer: no network calls and no model calls are made from the panel.

const REDACTED = '[redacted]'
const PRIVATE_KEY = ['PRIVATE', 'KEY'].join(' ')

const RULES = [
  [new RegExp(`-----BEGIN ([A-Z0-9 ]*)${PRIVATE_KEY}-----[\\s\\S]*?-----END \\1${PRIVATE_KEY}-----`, 'g'), () => `-----BEGIN ${PRIVATE_KEY}----- [redacted] -----END ${PRIVATE_KEY}-----`],
  [/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{12,}\b/g, () => `sk-${REDACTED}`],
  [/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g, (m) => `${m.slice(0, 3)}_${REDACTED}`],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, () => `github_pat_${REDACTED}`],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, (m) => `${m.slice(0, 4)}-${REDACTED}`],
  [/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, () => `AWS_${REDACTED}`],
  [/\bAIza[0-9A-Za-z_-]{20,}\b/g, () => `AIza${REDACTED}`],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, () => `jwt.${REDACTED}`],
  [/\b(Bearer)\s+[A-Za-z0-9._~+/-]{12,}=*/gi, (_m, prefix) => `${prefix} ${REDACTED}`],
  [/\b(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|refresh[_-]?token|token)\b(\s*[:=]\s*)(["']?)([^\s'",;]{4,})\3/gi, (_m, key, sep, quote) => `${key}${sep}${quote}${REDACTED}${quote}`],
  [/([a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+):([^/\s@]+)@/gi, (_m, scheme) => `${scheme}${REDACTED}:${REDACTED}@`]
]

export function maskSensitiveText(value) {
  let text = String(value ?? '')
  if (!text) return text
  for (const [re, replace] of RULES) text = text.replace(re, replace)
  text = text.replace(/\/Users\/[^/\s\\]+/g, '/Users/[user]')
  text = text.replace(/\/home\/[^/\s\\]+/g, '/home/[user]')
  text = text.replace(/([A-Za-z]:\\Users\\)[^\\\s]+/g, '$1[user]')
  return text
}

export function capExcerpt(value, max = 3000) {
  const text = maskSensitiveText(value).replace(/\u0000/g, '')
  if (text.length <= max) return text
  if (max <= 1) return text.slice(0, Math.max(0, max))
  return `${text.slice(0, max - 1).trimEnd()}…`
}

export function maskDeep(value) {
  if (typeof value === 'string') return maskSensitiveText(value)
  if (Array.isArray(value)) return value.map(maskDeep)
  if (value && typeof value === 'object') {
    const out = {}
    for (const [key, val] of Object.entries(value)) out[key] = typeof val === 'string' ? maskSensitiveText(val) : maskDeep(val)
    return out
  }
  return value
}
