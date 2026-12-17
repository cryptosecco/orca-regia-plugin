// The Usage / Context Insights view. Pure functions only: no DOM and no `orca` here, so it can be tested
// with `orca plugin test`. The worker provides host session summaries (`history:read`); local logs stay in
// this panel only when the person clicks Read this session or imports files, and are masked before display.
import { T } from './testi.js'
import { capExcerpt, maskSensitiveText } from './usoPrivacy.js'

const e = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const me = (v) => e(maskSensitiveText(v))

export const USO_LIMITS = Object.freeze({ files: 12, bytes: 32 * 1024 * 1024, events: 60000, excerpt: 3000 })
const DEFAULT_SETTINGS = Object.freeze({
  fasciaPredefinita: '7d',
  tariffaInput: 0,
  tariffaOutput: 0,
  granularitaTrend: 'step',
  modalitaTrend: 'total',
  fleetVisibile: true,
  ordineStrumenti: 'time',
  ordineFile: 'recent'
})
const RANGES = [
  ['today', T.uso.rangeToday],
  ['7d', T.uso.range7d],
  ['30d', T.uso.range30d]
]
const UNIT_DAY = 24 * 60 * 60 * 1000
const due = (n) => String(n).padStart(2, '0')

export function formatTokens(n) {
  const v = Number(n) || 0
  if (v >= 1e9) return `${+(v / 1e9).toFixed(1)}B`
  if (v >= 1e6) return `${+(v / 1e6).toFixed(1)}M`
  if (v >= 1e3) return `${Math.round(v / 1e3)}k`
  return String(Math.round(v))
}

export function formatUsd(n, digits) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—'
  const v = Number(n)
  const d = digits ?? (v >= 1 ? 2 : v >= 0.01 ? 3 : 4)
  return `$${v.toFixed(d)}`
}

export function formatPct(ratio) {
  if (ratio === null || ratio === undefined || !Number.isFinite(Number(ratio))) return '—'
  const pct = Math.max(0, Math.min(100, Number(ratio) * 100))
  return `${pct >= 10 ? Math.round(pct) : pct.toFixed(1)}%`
}

export function formatDuration(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '—'
  const s = Number(ms) / 1000
  if (s < 1) return `${Math.round(Number(ms))} ms`
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)} s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min ${Math.round(s % 60)} s`
  return `${Math.floor(m / 60)} h ${m % 60} min`
}

export function formatAge(ms, now) {
  if (!ms) return '—'
  const s = Math.max(0, Math.round((now - ms) / 1000))
  if (s < 90) return `${s} s ago`
  if (s < 5400) return `${Math.round(s / 60)} min ago`
  if (s < 129600) return `${Math.round(s / 3600)} h ago`
  return `${Math.round(s / 86400)} d ago`
}

function dayKey(ms) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`
}
function dayStart(ms) {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}
function rangeDays(range) {
  return range === 'today' ? 1 : range === '7d' ? 7 : 30
}
function rangeStart(now, range) {
  const d = new Date(dayStart(now))
  d.setDate(d.getDate() - (rangeDays(range) - 1))
  return d.getTime()
}
function hm(ms) {
  if (!ms) return ''
  const d = new Date(ms)
  return `${due(d.getHours())}:${due(d.getMinutes())}`
}
function dateTime(ms) {
  if (!ms) return '—'
  const d = new Date(ms)
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())} ${hm(ms)}`
}

export function emptyUsage() {
  return { otherInput: 0, cachedInput: 0, cacheWrite: 0, output: 0, reasoning: 0, total: 0, inputKnown: false, outputKnown: false, breakdownKnown: false }
}
export const billableInput = (u) => (u ? (u.otherInput || 0) + (u.cachedInput || 0) + (u.cacheWrite || 0) : 0)
export function cacheRate(u) {
  if (!u || !u.breakdownKnown) return null
  const denom = billableInput(u)
  if (!(denom > 0)) return null
  return Math.max(0, Math.min(1, (u.cachedInput || 0) / denom))
}
export function costoDi(totals, rates) {
  if (!totals || !totals.breakdownKnown) return null
  if (!rates || !(rates.inputPerM > 0) || !(rates.outputPerM > 0)) return null
  if (!totals.inputKnown || !totals.outputKnown) return null
  const cost = (billableInput(totals) / 1e6) * rates.inputPerM + ((totals.output || 0) / 1e6) * rates.outputPerM
  return Number.isFinite(cost) ? Math.round(cost * 1e6) / 1e6 : null
}
export function ratesOf(settings) {
  return { inputPerM: Number(settings?.tariffaInput) || 0, outputPerM: Number(settings?.tariffaOutput) || 0 }
}
export function costOfParsed(parsed, rates) {
  const reqs = Array.isArray(parsed?.requests) ? parsed.requests : []
  if (!reqs.length) return { costUsd: costoDi(parsed?.totals, rates), partial: false }
  let sum = 0
  let known = 0
  let unknown = 0
  for (const r of reqs) {
    const c = costoDi(r.usage, rates)
    if (c === null) unknown += 1
    else {
      sum += c
      known += 1
    }
  }
  return { costUsd: known ? Math.round(sum * 1e6) / 1e6 : null, partial: known > 0 && unknown > 0 }
}

export function sessioneDaParsed(parsed, rates) {
  const daily = {}
  for (const r of parsed.requests || []) {
    const ts = r.timestamp ?? parsed.updatedAt ?? parsed.createdAt
    if (ts === null || ts === undefined) continue
    const key = dayKey(ts)
    const cur = daily[key] || { tokens: 0, costUsd: 0 }
    cur.tokens += r.usage?.total || 0
    const c = costoDi(r.usage, rates)
    if (c === null) cur.costUsd = null
    else if (cur.costUsd !== null) cur.costUsd = Math.round(((cur.costUsd || 0) + c) * 1e6) / 1e6
    daily[key] = cur
  }
  if (!parsed.requests?.length && (parsed.updatedAt || parsed.createdAt)) {
    daily[dayKey(parsed.updatedAt ?? parsed.createdAt)] = { tokens: parsed.totals?.total || 0, costUsd: null }
  }
  const c = costOfParsed(parsed, rates)
  const u = parsed.totals || emptyUsage()
  const lastTs = Math.max(...(parsed.requests || []).map((r) => r.timestamp || 0), parsed.updatedAt || 0, parsed.createdAt || 0)
  return {
    key: `local::${parsed.sessionId}`,
    sessionId: parsed.sessionId,
    agent: parsed.agent || 'unknown',
    title: parsed.title || parsed.folder || 'Untitled session',
    workspaceId: null,
    workspaceName: '',
    hostId: 'local',
    hostLabel: 'This computer',
    branch: parsed.branch || null,
    createdAt: parsed.createdAt ?? null,
    updatedAt: lastTs || parsed.createdAt || 0,
    messageCount: parsed.messageCount || 0,
    totalTokens: u.total || 0,
    running: Boolean(parsed.running),
    source: parsed.source === 'import' ? 'local' : 'local',
    dayAttribution: 'requestTime',
    daily,
    contextTokens: parsed.contextTokens ?? null,
    contextWindow: parsed.contextWindow ?? null,
    costUsd: c.costUsd,
    costPartial: c.partial,
    cacheHitRate: cacheRate(u),
    requests: (parsed.requests || []).length,
    tools: (parsed.tools || []).length,
    inputTokens: billableInput(u),
    cachedInputTokens: u.cachedInput || 0,
    outputTokens: u.output || 0,
    reasoningTokens: u.reasoning || 0,
    localOnly: true,
    parsed
  }
}

/** Merge host summaries and local details without double counting; temporary folder matches only affect the grouping. */
export function unioneSessioni(host = [], local = [], matches = null) {
  const out = new Map()
  const bySession = new Map()
  for (const h of host || []) {
    const copy = { ...h }
    out.set(copy.key || `${copy.hostId || 'local'}::${copy.sessionId}`, copy)
    if ((copy.hostId || 'local') === 'local') bySession.set(String(copy.sessionId).toLowerCase(), copy.key || `${copy.hostId || 'local'}::${copy.sessionId}`)
  }
  for (const l of local || []) {
    const matchKey = bySession.get(String(l.sessionId).toLowerCase())
    if (matchKey && out.has(matchKey)) {
      const h = out.get(matchKey)
      out.set(matchKey, {
        ...h,
        ...l,
        key: h.key,
        title: l.title || h.title,
        agent: l.agent && l.agent !== 'unknown' ? l.agent : h.agent,
        workspaceId: h.workspaceId,
        workspaceName: h.workspaceName,
        hostId: h.hostId,
        hostLabel: h.hostLabel,
        branch: h.branch || l.branch,
        createdAt: h.createdAt ?? l.createdAt,
        updatedAt: Math.max(h.updatedAt || 0, l.updatedAt || 0),
        messageCount: Math.max(h.messageCount || 0, l.messageCount || 0),
        totalTokens: l.totalTokens || h.totalTokens,
        running: h.running,
        source: 'both',
        dayAttribution: l.daily && Object.keys(l.daily).length ? 'requestTime' : 'lastActive',
        daily: l.daily,
        costUsd: l.costUsd ?? h.costUsd,
        costPartial: l.costPartial,
        cacheHitRate: l.cacheHitRate,
        requests: l.requests,
        tools: l.tools,
        inputTokens: l.inputTokens,
        cachedInputTokens: l.cachedInputTokens,
        outputTokens: l.outputTokens,
        reasoningTokens: l.reasoningTokens,
        localOnly: false,
        parsed: l.parsed
      })
    } else {
      out.set(l.key || `${l.hostId || 'local'}::${l.sessionId}`, { ...l })
    }
  }
  const list = [...out.values()].map((s) => {
    if (!matches) return s
    if (s.workspaceId || s.workspaceName) return s
    const m = matches[s.sessionId]
    if (!m || !m.folder) return s
    return { ...s, matchedFolder: m.folder, matchKey: m.key || `folder:${m.folder.toLowerCase()}` }
  })
  return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}

function sessionLastMs(s) {
  if (s.daily && Object.keys(s.daily).length) {
    return Math.max(...Object.keys(s.daily).map((k) => new Date(`${k}T00:00:00`).getTime()))
  }
  return s.updatedAt || s.createdAt || 0
}

export function filtraSessioni(sessions, filter = {}, now = Date.now()) {
  const range = filter.range || DEFAULT_SETTINGS.fasciaPredefinita
  const start = rangeStart(now, range)
  const end = dayStart(now) + UNIT_DAY
  const needle = String(filter.search || '').trim().toLowerCase()
  const day = String(filter.day || '')
  const list = (sessions || []).filter((s) => {
    if (filter.workspace && filter.workspace !== '__all__' && (s.workspaceName || '__unlinked__') !== filter.workspace) return false
    if (filter.agent && filter.agent !== '__all__' && String(s.agent || 'unknown').toLowerCase() !== String(filter.agent).toLowerCase()) return false
    if (day) {
      if (s.daily && Object.keys(s.daily).length) {
        if (!(day in s.daily)) return false
      } else if (!s.updatedAt || dayKey(s.updatedAt) !== day) return false
    } else {
      const ts = sessionLastMs(s)
      if (!ts || ts < start || ts >= end) return false
    }
    if (needle) {
      const hay = `${s.title} ${s.agent} ${s.workspaceName} ${s.branch || ''} ${s.sessionId} ${s.matchedFolder || ''}`.toLowerCase()
      if (!hay.includes(needle)) return false
    }
    return true
  })
  const sort = filter.sort || 'usage'
  return list.sort((a, b) => {
    if (sort === 'usage') return tokensIn(a, day) - tokensIn(b, day) || (b.updatedAt || 0) - (a.updatedAt || 0)
    if (sort === 'context') return (b.contextTokens ?? -1) - (a.contextTokens ?? -1) || (b.updatedAt || 0) - (a.updatedAt || 0)
    return (b.updatedAt || 0) - (a.updatedAt || 0)
  })
}
function tokensIn(s, day) {
  if (day && s.daily) return s.daily[day]?.tokens || 0
  return s.totalTokens || 0
}

export function serieGiornaliera(sessions, now, days) {
  const keys = []
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(dayStart(now))
    d.setDate(d.getDate() - i)
    keys.push(dayKey(d.getTime()))
  }
  const map = new Map(keys.map((k) => [k, { date: k, tokens: 0, costUsd: null, costKnown: false, historyTokens: 0, localTokens: 0 }]))
  const add = (key, tokens, cost, src) => {
    const day = map.get(key)
    if (!day) return
    day.tokens += tokens
    if (src === 'history') day.historyTokens += tokens
    else day.localTokens += tokens
    if (typeof cost === 'number' && Number.isFinite(cost)) {
      day.costUsd = (day.costUsd ?? 0) + cost
      day.costKnown = true
    }
  }
  for (const s of sessions || []) {
    if (s.daily && Object.keys(s.daily).length) {
      for (const [k, v] of Object.entries(s.daily)) add(k, v.tokens || 0, v.costUsd, 'local')
    } else {
      const ts = s.updatedAt || s.createdAt
      if (ts) add(dayKey(ts), s.totalTokens || 0, s.costUsd, s.source === 'local' ? 'local' : 'history')
    }
  }
  return keys.map((k) => map.get(k))
}

export function heatmap(sessions, now, weeks = 8) {
  const today = dayStart(now)
  const weekday = (new Date(today).getDay() + 6) % 7
  const monday = today - weekday * UNIT_DAY
  const start = monday - (weeks - 1) * 7 * UNIT_DAY
  const dayMap = new Map()
  for (const d of serieGiornaliera(sessions, now, 70)) if (d && d.tokens > 0) dayMap.set(d.date, d.tokens)
  const cells = []
  let max = 0
  for (let w = 0; w < weeks; w += 1) {
    for (let dow = 0; dow < 7; dow += 1) {
      const ts = start + (w * 7 + dow) * UNIT_DAY
      const date = dayKey(ts)
      const future = ts > today
      const tokens = future ? 0 : dayMap.get(date) || 0
      if (tokens > max) max = tokens
      cells.push({ date, tokens, level: 0, future, week: w, dow })
    }
  }
  if (max > 0) {
    for (const cell of cells) {
      if (!cell.tokens) continue
      const r = cell.tokens / max
      cell.level = r <= 0.25 ? 1 : r <= 0.5 ? 2 : r <= 0.75 ? 3 : 4
    }
  }
  return { cells, weeks, max }
}

export function serieTrend(parsed, granularity = 'step', mode = 'total') {
  const steps = Array.isArray(parsed?.steps) ? parsed.steps : []
  const points = []
  if (granularity === 'turn') {
    const turns = new Map()
    for (const st of steps) {
      const t = st.turn || 1
      const cur = turns.get(t) || { ts: st.timestamp, usage: emptyUsage(), excerpts: [], steps: [], turn: t }
      cur.steps.push(st.index)
      if (st.timestamp && (!cur.ts || st.timestamp < cur.ts)) cur.ts = st.timestamp
      if (st.excerpt) cur.excerpts.push(st.excerpt)
      if (st.usage && st.usage.total > 0) {
        cur.usage = {
          otherInput: cur.usage.otherInput + (st.usage.otherInput || 0),
          cachedInput: cur.usage.cachedInput + (st.usage.cachedInput || 0),
          cacheWrite: cur.usage.cacheWrite + (st.usage.cacheWrite || 0),
          output: cur.usage.output + (st.usage.output || 0),
          reasoning: cur.usage.reasoning + (st.usage.reasoning || 0),
          total: cur.usage.total + (st.usage.total || 0)
        }
      }
      turns.set(t, cur)
    }
    let cum = 0
    for (const [turn, v] of [...turns.entries()].sort((a, b) => a[0] - b[0])) {
      cum += v.usage.total
      points.push({
        index: turn,
        label: `Turn ${turn}`,
        timestamp: v.ts,
        total: mode === 'total' ? cum : v.usage.total,
        delta: v.usage.total,
        usage: v.usage,
        excerpt: capExcerpt(v.excerpts.join('\n\n'), USO_LIMITS.excerpt),
        steps: v.steps
      })
    }
    return points
  }
  let cum = 0
  for (const st of steps) {
    const delta = st.usage?.total || 0
    cum += delta
    points.push({
      index: st.index,
      label: `Step ${st.index + 1}${st.toolName ? ` · ${st.toolName}` : ''}`,
      timestamp: st.timestamp,
      total: mode === 'total' ? cum : delta,
      delta,
      usage: st.usage || emptyUsage(),
      excerpt: capExcerpt(st.excerpt || '', USO_LIMITS.excerpt),
      steps: [st.index]
    })
  }
  return points
}

function costOfSession(s, rates) {
  if (s.parsed) return costOfParsed(s.parsed, rates).costUsd
  if (s.costUsd !== undefined && s.costUsd !== null) return s.costUsd
  return null
}

function sessionCostInfo(sessions, rates) {
  let sum = 0
  let known = 0
  let unknown = 0
  for (const s of sessions) {
    const c = costOfSession(s, rates)
    if (c === null || c === undefined) unknown += 1
    else {
      sum += c
      known += 1
    }
  }
  return { value: known ? Math.round(sum * 1e6) / 1e6 : null, partial: known > 0 && unknown > 0 }
}

function cacheInfo(sessions) {
  let cached = 0
  let input = 0
  let known = false
  for (const s of sessions) {
    if (typeof s.cachedInputTokens === 'number' && typeof s.inputTokens === 'number' && s.inputTokens > 0) {
      cached += s.cachedInputTokens
      input += s.inputTokens
      known = true
    }
  }
  return known && input > 0 ? cached / input : null
}

function maskTitle(s) {
  return maskSensitiveText(s.title || 'Untitled session')
}

function badgeSource(s) {
  const parts = []
  if (s.source === 'both') parts.push(T.uso.sourceBoth)
  else if (s.source === 'local') parts.push(s.parsed?.source === 'import' ? T.uso.sourceImport : T.uso.sourceLocal)
  else parts.push(T.uso.sourceHost)
  parts.push(s.dayAttribution === 'requestTime' ? T.uso.attrRequest : T.uso.attrLastActive)
  if (s.matchedFolder) parts.push(T.uso.matchedFolder(s.matchedFolder))
  return parts
}

function ctxLabel(s) {
  if (s.contextTokens === null || s.contextTokens === undefined) return '—'
  if (s.contextWindow) return `${formatTokens(s.contextTokens)} / ${formatTokens(s.contextWindow)}`
  return formatTokens(s.contextTokens)
}

// ---------- charts ----------
function grafico7(sessions, now, rates) {
  const days = serieGiornaliera(sessions, now, 7)
  const maxTok = Math.max(1, ...days.map((d) => d.tokens || 0))
  const maxCost = Math.max(0, ...days.map((d) => (typeof d.costUsd === 'number' ? d.costUsd : 0)))
  const W = 300
  const H = 96
  const base = 84
  const colW = W / 7
  const barW = 12
  const rects = []
  days.forEach((d, i) => {
    const x = i * colW
    const hTok = Math.round(((d.tokens || 0) / maxTok) * 62)
    const hCost = maxCost > 0 ? Math.round((((d.costUsd || 0) / maxCost) * 62)) : 0
    rects.push(`<rect class="uso-bar-tok" x="${(x + colW / 2 - barW - 1).toFixed(1)}" y="${base - hTok}" width="${barW}" height="${hTok}" rx="2"><title>${e(d.date)} · ${formatTokens(d.tokens)} tokens</title></rect>`)
    rects.push(`<rect class="uso-bar-cost" x="${(x + colW / 2 + 1).toFixed(1)}" y="${base - hCost}" width="${barW}" height="${hCost}" rx="2"><title>${e(d.date)} · ${formatUsd(d.costUsd)} estimated</title></rect>`)
    rects.push(`<text class="uso-axis" x="${(x + colW / 2).toFixed(1)}" y="${H - 2}" text-anchor="middle">${e(d.date.slice(5))}</text>`)
  })
  const totalTok = days.reduce((n, d) => n + (d.tokens || 0), 0)
  const costs = days.map((d) => d.costUsd).filter((c) => typeof c === 'number')
  const totalCost = costs.length ? costs.reduce((a, b) => a + b, 0) : null
  return `<div class="uso-chart">
    <svg class="uso-svg" viewBox="0 0 ${W} ${H + 6}" role="img" aria-label="${e(T.uso.chart7Aria)}">
      <line class="uso-axisline" x1="0" y1="${base}" x2="${W}" y2="${base}"/>
      ${rects.join('')}
    </svg>
    <p class="muto uso-chart-note">${e(T.uso.chart7Legend(formatTokens(totalTok), formatUsd(totalCost)))}</p>
  </div>`
}

function heatmapHtml(sessions, now, selectedDay) {
  const hmData = heatmap(sessions, now, 8)
  const cells = hmData.cells
    .map((c) => {
      if (c.future) return `<span class="uso-cell futuro" aria-hidden="true"></span>`
      const active = selectedDay && selectedDay === c.date
      return `<button type="button" class="uso-cell l${c.level}${active ? ' scelto' : ''}" data-uso-giorno="${e(c.date)}" aria-pressed="${active ? 'true' : 'false'}" title="${e(T.uso.heatCell(c.date, formatTokens(c.tokens)))}" aria-label="${e(T.uso.heatCell(c.date, formatTokens(c.tokens)))}"></button>`
    })
    .join('')
  const dayInfo = selectedDay ? `<p class="muto">${e(T.uso.dayFiltered(selectedDay))} <button type="button" class="tasto" data-uso-pulisci-giorno="1">${e(T.uso.clearDay)}</button></p>` : `<p class="muto">${e(T.uso.heatLegend)}</p>`
  return `<div class="uso-heatwrap"><div class="uso-heatmap" role="group" aria-label="${e(T.uso.heatAria)}">${cells}</div>${dayInfo}</div>`
}

function bar(pct, cls = '') {
  const w = Math.max(0, Math.min(100, pct))
  return `<span class="uso-track ${cls}"><span class="uso-fill" data-g="l:${w.toFixed(1)}"></span></span>`
}

function miniTrendChart(points, idx, compare) {
  if (!points.length) return ''
  const max = Math.max(1, ...points.map((p) => p.total || 0))
  const W = 300
  const H = 54
  const step = points.length > 1 ? W / (points.length - 1) : W
  const coords = points.map((p, i) => `${(i * step).toFixed(1)},${(H - ((p.total || 0) / max) * (H - 6)).toFixed(1)}`)
  const dots = points
    .map((p, i) => {
      const cx = i * step
      const cy = H - ((p.total || 0) / max) * (H - 6)
      const cls = i === idx ? 'punto scelto' : i === compare ? 'punto confronto' : 'punto'
      return `<circle class="${cls}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${i === idx || i === compare ? 3.4 : 2}" data-uso-point="${i}"><title>${e(p.label)} · ${formatTokens(p.total)}</title></circle>`
    })
    .join('')
  return `<svg class="uso-svg uso-trend-svg" viewBox="0 0 ${W} ${H + 4}" role="img" aria-label="${e(T.uso.trendChartAria)}"><polyline class="uso-trend-line" points="${coords.join(' ')}"/>${dots}</svg>`
}

// ---------- detail helpers ----------
function categoryOfStep(st) {
  if (st.kind === 'tool_call' || st.kind === 'tool_result') return 'tools'
  if (st.kind === 'command' || st.command) return 'commands'
  if (st.files && st.files.length) return 'files'
  if (st.kind === 'context' || st.kind === 'event') return 'context'
  if (st.kind === 'reasoning') return 'reasoning'
  return 'messages'
}

function stepsForCategory(parsed, cat) {
  const steps = Array.isArray(parsed?.steps) ? parsed.steps : []
  if (!cat || cat === 'all') return steps
  return steps.filter((st) => categoryOfStep(st) === cat)
}

function renderStep(st, selected) {
  const when = st.timestamp ? dateTime(st.timestamp) : ''
  const files = (st.files || []).map((f) => `<span class="uso-filechip">${me(f)}</span>`).join('')
  const extra = [
    st.toolName ? `<span class="muto">${e(T.uso.toolLabel)}: ${me(st.toolName)}</span>` : '',
    st.command ? `<span class="muto">${e(T.uso.commandLabel)}: ${me(st.command)}</span>` : '',
    files ? `<span class="uso-files">${files}</span>` : '',
    st.usage && st.usage.total ? `<span class="muto">${formatTokens(st.usage.total)} tok</span>` : ''
  ]
    .filter(Boolean)
    .join(' ')
  return `<li class="uso-step k-${e(st.kind)}${selected ? ' scelto' : ''}"><button type="button" class="uso-step-btn" data-uso-step="${st.index}">
    <span class="uso-step-head"><b>${e(T.uso.stepLabel(st.index + 1))}</b><span class="muto">${e(st.kind)}${st.role ? ` · ${e(st.role)}` : ''}</span><span class="muto">${e(when)}</span></span>
    <span class="uso-step-title">${me(st.title || firstLine(st.excerpt, 80))}</span>
    ${extra ? `<span class="uso-step-extra">${extra}</span>` : ''}
    ${st.excerpt ? `<span class="uso-step-excerpt">${me(capExcerpt(st.excerpt, USO_LIMITS.excerpt))}</span>` : ''}
  </button></li>`
}

function firstLine(text, max = 100) {
  const t = String(text || '').trim().split(/\r?\n/, 1)[0]?.trim() || ''
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}

function renderQuick(parsed, sel, rates) {
  const u = parsed.totals || emptyUsage()
  const cost = costOfParsed(parsed, rates)
  const cache = cacheRate(u)
  return `<section class="uso-quick box" aria-label="${e(T.uso.quickTitle)}">
    <h3>${e(T.uso.quickTitle)}</h3>
    <p class="uso-quick-title">${me(parsed.title || sel?.title || '')}</p>
    <dl class="uso-quick-grid">
      <div><dt>${e(T.uso.kpiTokens)}</dt><dd>${formatTokens(u.total)}</dd></div>
      <div><dt>${e(T.uso.kpiContext)}</dt><dd>${parsed.contextTokens !== null ? formatTokens(parsed.contextTokens) : '—'}${parsed.contextWindow ? ` / ${formatTokens(parsed.contextWindow)}` : ''}</dd></div>
      <div><dt>${e(T.uso.kpiCache)}</dt><dd>${formatPct(cache)}</dd></div>
      <div><dt>${e(T.uso.kpiCost)}</dt><dd>${formatUsd(cost.costUsd)}${cost.costUsd !== null ? ` <span class="muto">(${e(T.uso.estimated)})</span>` : ''}</dd></div>
      <div><dt>${e(T.uso.kpiRequests)}</dt><dd>${parsed.requests?.length || 0}</dd></div>
      <div><dt>${e(T.uso.kpiTools)}</dt><dd>${parsed.tools?.length || 0}</dd></div>
    </dl>
    <p class="muto">${e(T.uso.quickNote)}</p>
  </section>`
}

function dettaglio(sel, parsed, stato, q, ora, settings) {
  const rates = ratesOf(settings)
  const trend = stato.trend || {}
  const gran = trend.granularity || settings.granularitaTrend || 'step'
  const mode = trend.mode || settings.modalitaTrend || 'total'
  const view = trend.view || 'browser'
  const quick = stato.quick === true
  const isLocal = (sel.hostId || 'local') === 'local'
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sel.sessionId || '')
  const det = stato.detail || {}
  const sourceLabel = parsed
    ? T.uso.localSource(parsed.agent || 'log', parsed.fileLabel || parsed.folder || '')
    : sel.source === 'host'
      ? T.uso.hostSummaryLabel
      : T.uso.summaryLabel
  const actions = [
    `<button type="button" class="tasto" data-uso-indietro="1">${e(T.uso.backToList)}</button>`,
    `<button type="button" class="tasto${quick ? ' scelto' : ''}" data-uso-quick="1">${e(T.uso.quickButton)}</button>`,
    `<button type="button" class="tasto" data-uso-leggi="1"${det.stato === 'carico' || !isLocal || !uuid ? ' disabled' : ''}>${e(det.stato === 'carico' ? T.uso.readingSession : T.uso.readSession)}</button>`,
    `<button type="button" class="tasto" data-uso-apri-file="1">${e(T.uso.openLocalLogs)}</button>`
  ].join('')

  const head = `<section class="uso-dettaglio box">
    <div class="uso-dettaglio-testa">
      <div><h2>${me(sel.title || 'Untitled session')}</h2>
      <p class="muto">${me(sel.agent || '')} · ${me(sel.workspaceName || sel.matchedFolder || (sel.folder || '')) || e(T.uso.unlinked)}${sel.branch ? ` · ${me(sel.branch)}` : ''} · ${e(T.uso.sessionId)} ${me(shortId(sel.sessionId))}</p></div>
      <div class="uso-badges">${badgeSource(sel).map((b) => `<span class="uso-badge">${e(b)}</span>`).join('')}${sel.running ? `<span class="uso-badge c-lavoro">${e(T.uso.running)}</span>` : ''}</div>
    </div>
    <p class="azioni">${actions}</p>
    ${!isLocal ? `<p class="muto">${e(T.uso.localOnlyNote)}</p>` : !uuid ? `<p class="muto">${e(T.uso.noUuidNote)}</p>` : `<p class="muto">${e(T.uso.readHint)}</p>`}
    ${det.stato === 'carico' ? `<p class="muto">${e(T.uso.readingSession)}</p>` : ''}
    ${det.stato === 'errore' ? `<p class="c-errore">${e(T.uso.readFailed(det.errore || T.pannello.errorWord))}</p>` : ''}
    ${stato.feedback ? `<p class="uso-feedback">${e(stato.feedback)}</p>` : ''}
    <p class="muto uso-source">${me(sourceLabel)}</p>
  </section>`

  if (quick && parsed) return `${head}${renderQuick(parsed, sel, rates)}${fleetSection(q, stato, ora)}`

  const hostBits = `<section class="uso-host box">
    <h3>${e(T.uso.hostSummaryTitle)}</h3>
    <dl class="uso-grid">
      <div><dt>${e(T.uso.kpiTokens)}</dt><dd>${formatTokens(sel.totalTokens)}</dd></div>
      <div><dt>${e(T.uso.kpiMessages)}</dt><dd>${sel.messageCount || 0}</dd></div>
      <div><dt>${e(T.uso.updated)}</dt><dd>${e(formatAge(sel.updatedAt, ora))}</dd></div>
      <div><dt>${e(T.uso.created)}</dt><dd>${e(dateTime(sel.createdAt))}</dd></div>
      <div><dt>${e(T.uso.kpiContext)}</dt><dd>${e(ctxLabel(sel))}</dd></div>
      <div><dt>${e(T.uso.kpiCost)}</dt><dd>${formatUsd(costOfSession(sel, rates))}</dd></div>
    </dl>
    <p class="muto">${e(T.uso.hostSummaryNote)}</p>
  </section>`

  if (!parsed) {
    const note = sel.source === 'host' ? T.uso.needLocalDetail : T.uso.needLocalDetail
    return `${head}${hostBits}<p class="nota">${e(note)}</p>${fleetSection(q, stato, ora)}`
  }

  const u = parsed.totals || emptyUsage()
  const cost = costOfParsed(parsed, rates)
  const cache = cacheRate(u)
  const totalInput = billableInput(u)
  const ctxPct = parsed.contextWindow && parsed.contextTokens !== null ? Math.min(100, (100 * parsed.contextTokens) / parsed.contextWindow) : null
  const breakdown = (u.breakdownKnown
    ? [
        ['cachedInput', T.uso.cachedInput, u.cachedInput, u.total],
        ['otherInput', T.uso.otherInput, u.otherInput, u.total],
        ['cacheWrite', T.uso.cacheWrite, u.cacheWrite, u.total],
        ['output', T.uso.output, u.output, u.total],
        ['reasoning', T.uso.reasoning, u.reasoning, u.total]
      ]
    : [])
    .map(([k, label, n, tot]) => `<li><span class="uso-k">${e(label)}</span>${bar(tot > 0 ? (100 * n) / tot : 0, `k-${k}`)}<span class="uso-v">${formatTokens(n)} · ${e(formatPct(tot > 0 ? n / tot : 0))}</span></li>`)
    .join('')
  const comp = parsed.composition || { mode: 'unknown', parts: [], note: '' }
  const compParts = (comp.parts || [])
    .map((p) => `<li><span class="uso-k">${me(p.label || p.key)}</span>${bar(p.pct || 0, `k-${p.key}`)}<span class="uso-v">${formatTokens(p.tokens)} · ${e(formatPct((p.pct || 0) / 100))}</span></li>`)
    .join('')
  const points = serieTrend(parsed, gran, mode)
  const rawIdx = Number.isInteger(trend.index) ? trend.index : points.length - 1
  const idx = points.length ? Math.max(0, Math.min(points.length - 1, rawIdx)) : 0
  const point = points[idx] || null
  const compareIdx = Number.isInteger(trend.compare) && trend.compare !== idx ? Math.max(0, Math.min(points.length - 1, trend.compare)) : null
  const comparePoint = compareIdx !== null ? points[compareIdx] : null
  const cumulative = trend.cumulative === true
  const excerptCurrent = point
    ? cumulative
      ? capExcerpt(points.slice(0, idx + 1).map((p) => p.excerpt).filter(Boolean).join('\n\n'), USO_LIMITS.excerpt)
      : capExcerpt(point.excerpt || '', USO_LIMITS.excerpt)
    : ''
  const selectedStep = Number.isInteger(trend.step) ? trend.step : null
  const cat = trend.category || 'all'
  const categories = [
    ['all', T.uso.catAll],
    ['messages', T.uso.catMessages],
    ['reasoning', T.uso.catReasoning],
    ['tools', T.uso.catTools],
    ['files', T.uso.catFiles],
    ['commands', T.uso.catCommands],
    ['context', T.uso.catContext]
  ]
  const trendControls = `<div class="uso-trend-controls">
    <span class="uso-seg"><button type="button" class="tasto${gran === 'step' ? ' scelto' : ''}" data-uso-trend-gran="step">${e(T.uso.step)}</button><button type="button" class="tasto${gran === 'turn' ? ' scelto' : ''}" data-uso-trend-gran="turn">${e(T.uso.turn)}</button></span>
    <span class="uso-seg"><button type="button" class="tasto${mode === 'total' ? ' scelto' : ''}" data-uso-trend-mode="total">${e(T.uso.modeTotal)}</button><button type="button" class="tasto${mode === 'change' ? ' scelto' : ''}" data-uso-trend-mode="change">${e(T.uso.modeChange)}</button></span>
    <span class="uso-seg"><button type="button" class="tasto${view === 'browser' ? ' scelto' : ''}" data-uso-view="browser">${e(T.uso.browser)}</button><button type="button" class="tasto${view === 'dna' ? ' scelto' : ''}" data-uso-view="dna">${e(T.uso.dna)}</button></span>
    <span class="uso-seg"><button type="button" class="tasto" data-uso-nav="prev"${idx <= 0 ? ' disabled' : ''}>${e(T.uso.prev)}</button><span class="muto">${e(T.uso.pointOf(idx + 1, points.length))}</span><button type="button" class="tasto" data-uso-nav="next"${idx >= points.length - 1 ? ' disabled' : ''}>${e(T.uso.next)}</button></span>
    ${points.length > 1 ? `<label class="rev-filtro"><span>${e(T.uso.point)}</span><select data-uso-point aria-label="${e(T.uso.point)}">${points.map((p, i) => `<option value="${i}"${i === idx ? ' selected' : ''}>${e(p.label)} · ${formatTokens(p.total)}</option>`).join('')}</select></label><label class="rev-filtro"><span>${e(T.uso.compare)}</span><select data-uso-compare aria-label="${e(T.uso.compare)}"><option value="">${e(T.uso.compareNone)}</option>${points.map((p, i) => `<option value="${i}"${i === compareIdx ? ' selected' : ''}>${e(p.label)}</option>`).join('')}</select></label>` : ''}
    <button type="button" class="tasto${cumulative ? ' scelto' : ''}" data-uso-cumulative="1">${e(T.uso.cumulative)}</button>
  </div>`
  const trendBlock = `<section class="uso-trend box">
    <h3>${e(T.uso.trendTitle)}</h3>
    ${trendControls}
    ${points.length ? miniTrendChart(points, idx, compareIdx) : `<p class="muto">${e(T.uso.noSteps)}</p>`}
    ${point ? `<p class="muto">${e(point.label)}${point.timestamp ? ` · ${e(dateTime(point.timestamp))}` : ''} · ${e(mode === 'total' ? T.uso.totalCumulative(formatTokens(point.total)) : T.uso.deltaValue(formatTokens(point.delta)))}</p>` : ''}
    ${point ? `<pre class="uso-excerpt">${me(excerptCurrent) || e(T.uso.noExcerpt)}</pre>` : ''}
    ${comparePoint ? `<div class="uso-compare"><h4>${e(T.uso.compareWith(comparePoint.label))}</h4><p class="muto">${e(mode === 'total' ? T.uso.totalCumulative(formatTokens(comparePoint.total)) : T.uso.deltaValue(formatTokens(comparePoint.delta)))}</p><pre class="uso-excerpt">${me(capExcerpt(comparePoint.excerpt || '', USO_LIMITS.excerpt)) || e(T.uso.noExcerpt)}</pre></div>` : ''}
    <p class="muto">${e(T.uso.excerptLimitNote)}</p>
    ${view === 'browser' ? `<div class="uso-cats">${categories.map(([id, label]) => `<button type="button" class="tasto${cat === id ? ' scelto' : ''}" data-uso-cat="${id}">${e(label)}</button>`).join('')}</div><ol class="uso-steps">${stepsForCategory(parsed, cat).map((st) => renderStep(st, selectedStep === st.index)).join('') || `<li class="muto">${e(T.uso.noCategorySteps)}</li>`}</ol>` : `<div class="uso-dna" role="group" aria-label="${e(T.uso.dna)}">${(parsed.steps || []).map((st) => `<button type="button" class="uso-dna-cell k-${e(categoryOfStep(st))}${selectedStep === st.index || (!selectedStep && point && point.steps?.includes(st.index)) ? ' scelto' : ''}" data-uso-step="${st.index}" title="${e(T.uso.stepLabel(st.index + 1))} · ${me(st.title || st.kind)}"></button>`).join('')}</div>${selectedStep !== null ? (() => { const st = (parsed.steps || []).find((x) => x.index === selectedStep); return st ? `<div class="uso-dna-detail">${renderStep(st, true)}</div>` : '' })() : ''}`}
  </section>`

  const toolOrder = settings.ordineStrumenti || 'time'
  const toolCounts = new Map()
  for (const t of parsed.tools || []) toolCounts.set(t.name, (toolCounts.get(t.name) || 0) + 1)
  const toolsSorted = [...(parsed.tools || [])].sort((a, b) => {
    if (toolOrder === 'name') return String(a.name).localeCompare(String(b.name)) || (a.timestamp || 0) - (b.timestamp || 0)
    if (toolOrder === 'count') return (toolCounts.get(b.name) || 0) - (toolCounts.get(a.name) || 0) || String(a.name).localeCompare(String(b.name)) || (a.timestamp || 0) - (b.timestamp || 0)
    return (a.timestamp || 0) - (b.timestamp || 0)
  })
  const fileOrder = settings.ordineFile || 'recent'
  const filesSorted = [...(parsed.files || [])].sort((a, b) => {
    if (fileOrder === 'name') return String(a.path).localeCompare(String(b.path))
    if (fileOrder === 'count') return (b.count || 0) - (a.count || 0) || String(a.path).localeCompare(String(b.path))
    return (b.lastAt || 0) - (a.lastAt || 0) || (b.count || 0) - (a.count || 0)
  })
  const toolsBlock = `<section class="uso-tools box"><h3>${e(T.uso.toolsTitle)} <small>${(parsed.tools || []).length}</small></h3>${toolsSorted.length ? `<ul class="uso-list">${toolsSorted.map((t) => `<li><b>${me(t.name)}</b> <span class="muto">${t.durationMs !== null ? e(formatDuration(t.durationMs)) : '—'} · ${e(t.status)}${t.timestamp ? ` · ${e(dateTime(t.timestamp))}` : ''}</span>${t.command ? `<div class="uso-mono">${me(t.command)}</div>` : ''}${t.file ? `<div class="muto">${me(t.file)}</div>` : ''}${t.inputExcerpt ? `<pre class="uso-excerpt corto">${me(capExcerpt(t.inputExcerpt, 600))}</pre>` : ''}${t.outputExcerpt ? `<pre class="uso-excerpt corto">${me(capExcerpt(t.outputExcerpt, 900))}</pre>` : ''}</li>`).join('')}</ul>` : `<p class="muto">${e(T.uso.noTools)}</p>`}<p class="muto">${e(T.uso.toolTime(formatDuration(parsed.toolTimeMs || 0)))}</p></section>`
  const filesBlock = `<section class="uso-files box"><h3>${e(T.uso.filesTitle)} <small>${(parsed.files || []).length}</small></h3>${filesSorted.length ? `<ul class="uso-list">${filesSorted.map((f) => `<li><span class="uso-mono">${me(f.path)}</span> <span class="muto">${f.count}× · ${e((f.operations || []).join(', '))}${f.lastAt ? ` · ${e(dateTime(f.lastAt))}` : ''}</span></li>`).join('')}</ul>` : `<p class="muto">${e(T.uso.noFiles)}</p>`}</section>`
  const commandsBlock = `<section class="uso-commands box"><h3>${e(T.uso.commandsTitle)} <small>${(parsed.commands || []).length}</small></h3>${(parsed.commands || []).length ? `<ul class="uso-list">${parsed.commands.map((c) => `<li><span class="uso-mono">${me(c.command)}</span> <span class="muto">${c.timestamp ? e(dateTime(c.timestamp)) : ''}${c.durationMs !== null ? ` · ${e(formatDuration(c.durationMs))}` : ''}${c.exitCode !== null && c.exitCode !== undefined ? ` · exit ${c.exitCode}` : ''}</span>${c.outputExcerpt ? `<pre class="uso-excerpt corto">${me(capExcerpt(c.outputExcerpt, 900))}</pre>` : ''}</li>`).join('')}</ul>` : `<p class="muto">${e(T.uso.noCommands)}</p>`}</section>`
  const contextBlock = `<section class="uso-context box"><h3>${e(T.uso.contextEventsTitle)} <small>${(parsed.contextEvents || []).length}</small></h3>${(parsed.contextEvents || []).length ? `<ul class="uso-list">${parsed.contextEvents.map((c) => `<li><b>${me(c.label)}</b> <span class="muto">${c.timestamp ? e(dateTime(c.timestamp)) : ''}${c.tokens ? ` · ${formatTokens(c.tokens)} tok` : ''}</span><div>${me(c.detail)}</div></li>`).join('')}</ul>` : `<p class="muto">${e(T.uso.noContextEvents)}</p>`}</section>`

  const breakdownBlock = `<section class="uso-break box">
    <h3>${e(T.uso.breakdownTitle)}</h3>
    <dl class="uso-grid">
      <div><dt>${e(T.uso.kpiTokens)}</dt><dd>${formatTokens(u.total)}</dd></div>
      <div><dt>${e(T.uso.kpiInput)}</dt><dd>${formatTokens(totalInput)}</dd></div>
      <div><dt>${e(T.uso.kpiOutput)}</dt><dd>${formatTokens(u.output)}</dd></div>
      <div><dt>${e(T.uso.kpiCache)}</dt><dd>${formatPct(cache)}</dd></div>
      <div><dt>${e(T.uso.kpiCost)}</dt><dd>${formatUsd(cost.costUsd)}${cost.costUsd !== null ? ` <span class="muto">(${e(cost.partial ? T.uso.estimatedPartial : T.uso.estimated)})</span>` : ''}</dd></div>
      <div><dt>${e(T.uso.kpiRequests)}</dt><dd>${parsed.requests?.length || 0}</dd></div>
      <div><dt>${e(T.uso.kpiTurns)}</dt><dd>${parsed.turns || 0}</dd></div>
      <div><dt>${e(T.uso.kpiSteps)}</dt><dd>${parsed.stepCount || 0}</dd></div>
      <div><dt>${e(T.uso.kpiToolTime)}</dt><dd>${e(formatDuration(parsed.toolTimeMs || 0))}</dd></div>
    </dl>
    <div class="uso-ctxblock"><h4>${e(T.uso.contextWindowTitle)}</h4><p>${parsed.contextTokens !== null ? `${formatTokens(parsed.contextTokens)}${parsed.contextWindow ? ` / ${formatTokens(parsed.contextWindow)}` : ''}` : '—'} <span class="muto">(${e(parsed.contextSource === 'explicit' ? T.uso.snapshotExplicit : parsed.contextSource === 'estimated' ? T.uso.snapshotEstimated : T.uso.unknown)})</span></p>${parsed.contextWindow && parsed.contextTokens !== null ? bar(ctxPct, 'k-ctx') : ''}<p class="muto">${e(T.uso.totalVsContext)}</p></div>
    <h4>${e(T.uso.usagePartsTitle)}</h4>
    ${breakdown ? `<ul class="uso-bars">${breakdown}</ul>` : `<p class="muto">${e(T.uso.unknownTokens)}</p>`}
    <h4>${e(T.uso.compositionTitle)} <span class="uso-badge">${e(comp.mode === 'snapshot' ? T.uso.snapshotExplicit : comp.mode === 'estimate' ? T.uso.snapshotEstimated : T.uso.unknown)}</span></h4>
    ${compParts ? `<ul class="uso-bars">${compParts}</ul>` : `<p class="muto">${e(comp.note || T.uso.unknownComposition)}</p>`}
    ${comp.mode === 'estimate' ? `<p class="muto">${e(T.uso.estimatedCompositionNote)}</p>` : comp.mode === 'snapshot' ? `<p class="muto">${e(T.uso.explicitCompositionNote)}</p>` : ''}
  </section>`

  return `${head}${hostBits}${breakdownBlock}${trendBlock}<div class="uso-duecol">${toolsBlock}${filesBlock}${commandsBlock}${contextBlock}</div>${fleetSection(q, stato, ora, parsed)}`
}

function shortId(id) {
  const s = String(id || '')
  return s.length > 12 ? `${s.slice(0, 8)}…` : s
}

function fleetSection(q, stato, ora, parsed = null) {
  const settings = stato.settings || DEFAULT_SETTINGS
  if (settings.fleetVisibile === false) return ''
  const agents = []
  for (const p of q?.progetti || []) for (const a of p.agenti || []) agents.push({ ...a, progetto: p.nome, chiave: `${a.terminale || a.nome}` })
  const seenAgents = new Set(agents.map((a) => String(a.terminale || a.nome || '')))
  for (const b of q?.bot || []) {
    for (const f of b.figli || []) {
      const key = String(f.apri?.terminale || f.nome || '')
      if (seenAgents.has(key)) continue
      seenAgents.add(key)
      agents.push({ nome: f.nome, stato: f.stato === 'lavoro' ? 'al lavoro' : f.stato === 'aspetta' ? 'aspetta te' : f.stato === 'errore' ? 'errore' : 'fermo', progetto: b.nome, agente: f.agente, terminale: f.apri?.terminale, chiave: f.chiave, bot: true })
    }
  }
  const liveHtml = agents.length
    ? `<ul class="uso-fleet-list">${agents.slice(0, 32).map((a) => {
        const sid = String(a.terminale || '').replace(/^(?:orca_session_id|chat):/i, '')
        const da = a.da ?? (typeof a.daSecondi === 'number' ? ora - a.daSecondi * 1000 : null)
        return `<li><button type="button" class="tasto" data-uso-fleet="${e(sid)}" data-uso-fleet-name="${e(a.nome)}">${me(a.nome)}</button> <span class="muto">${me(a.progetto || '')} · ${me(a.agente || '')} · ${e(a.stato || '')}${da ? ` · ${e(formatAge(da, ora))}` : ''}</span></li>`
      }).join('')}</ul>`
    : `<p class="muto">${e(T.uso.noLiveAgents)}</p>`
  const delegations = []
  if (parsed?.delegations?.length) for (const d of parsed.delegations) delegations.push({ ...d, sourceSession: parsed.sessionId })
  for (const imp of stato.importi || []) for (const d of imp.delegations || []) delegations.push({ ...d, sourceSession: imp.sessionId })
  const delegHtml = delegations.length
    ? `<ul class="uso-fleet-list">${delegations.slice(0, 20).map((d) => `<li>${d.childSessionId ? `<button type="button" class="tasto" data-uso-fleet="${e(d.childSessionId)}">${me(d.name)}</button>` : `<b>${me(d.name)}</b>`} <span class="muto">${e(d.agent || '')} · ${d.timestamp ? e(dateTime(d.timestamp)) : '—'}${d.status ? ` · ${e(d.status)}` : ''}${d.childSessionId ? ` · child ${e(shortId(d.childSessionId))}` : ''}</span></li>`).join('')}</ul>`
    : `<p class="muto">${e(T.uso.noDelegations)}</p>`
  return `<section class="uso-fleet box">
    <h3>${e(T.uso.fleetTitle)}</h3>
    <p class="muto">${e(T.uso.fleetNote)}</p>
    <h4>${e(T.uso.liveAgents)} <small>${agents.length}</small></h4>
    ${liveHtml}
    <h4>${e(T.uso.recordedDelegations)} <small>${delegations.length}</small></h4>
    ${delegHtml}
  </section>`
}

function settingsSection(settings, stato) {
  const s = { ...DEFAULT_SETTINGS, ...(settings || {}) }
  const opt = (v, label, sel) => `<option value="${e(v)}"${v === sel ? ' selected' : ''}>${e(label)}</option>`
  const det = stato.settingsOpen === true ? ' open' : ''
  return `<details class="uso-settings box"${det} data-uso-settings>
    <summary>${e(T.uso.settingsTitle)}</summary>
    <div class="uso-settings-grid">
      <label class="rev-filtro"><span>${e(T.uso.setRange)}</span><select data-uso-setting="usageDefaultRange">${RANGES.map(([v, l]) => opt(v, l, s.fasciaPredefinita)).join('')}</select></label>
      <label class="rev-filtro"><span>${e(T.uso.setInputRate)}</span><input type="number" min="0" step="0.01" value="${e(s.tariffaInput)}" data-uso-setting="usageInputUsdPerM"></label>
      <label class="rev-filtro"><span>${e(T.uso.setOutputRate)}</span><input type="number" min="0" step="0.01" value="${e(s.tariffaOutput)}" data-uso-setting="usageOutputUsdPerM"></label>
      <label class="rev-filtro"><span>${e(T.uso.setTrendGran)}</span><select data-uso-setting="usageTrendGranularity">${opt('step', T.uso.step, s.granularitaTrend)}${opt('turn', T.uso.turn, s.granularitaTrend)}</select></label>
      <label class="rev-filtro"><span>${e(T.uso.setTrendMode)}</span><select data-uso-setting="usageTrendMode">${opt('total', T.uso.modeTotal, s.modalitaTrend)}${opt('change', T.uso.modeChange, s.modalitaTrend)}</select></label>
      <label class="rev-filtro"><span>${e(T.uso.setToolOrder)}</span><select data-uso-setting="usageToolOrder">${opt('time', T.uso.orderTime, s.ordineStrumenti)}${opt('name', T.uso.orderName, s.ordineStrumenti)}${opt('count', T.uso.orderCount, s.ordineStrumenti)}</select></label>
      <label class="rev-filtro"><span>${e(T.uso.setFileOrder)}</span><select data-uso-setting="usageFileOrder">${opt('recent', T.uso.orderRecent, s.ordineFile)}${opt('name', T.uso.orderName, s.ordineFile)}${opt('count', T.uso.orderCount, s.ordineFile)}</select></label>
      <label class="uso-check"><input type="checkbox"${s.fleetVisibile !== false ? ' checked' : ''} data-uso-setting="usageFleetVisible"><span>${e(T.uso.setFleet)}</span></label>
    </div>
    <p class="muto">${e(T.uso.settingsNote)}</p>
    <p class="azioni"><button type="button" class="tasto" data-uso-pulisci-import="1">${e(T.uso.clearImports)}</button></p>
  </details>`
}

// ---------- main view ----------
export function uso(q, ora, stato = {}) {
  const dati = stato.dati || null
  if (!dati) return `<p class="scheletro">${e(T.uso.loading)}</p>`
  const settings = { ...DEFAULT_SETTINGS, ...(dati.settings || {}) }
  const rates = ratesOf(settings)
  const range = stato.range || settings.fasciaPredefinita || '7d'
  const filtro = { workspace: '__all__', agent: '__all__', day: '', search: '', sort: 'usage', ...(stato.filtro || {}) }
  const imports = Array.isArray(stato.importi) ? stato.importi : []
  const localParsed = [...imports]
  if (stato.letto && !localParsed.some((p) => p.sessionId === stato.letto.sessionId)) localParsed.push(stato.letto)
  const local = localParsed.map((p) => sessioneDaParsed(p, rates))
  const tutte = unioneSessioni(dati.sessions || [], local, stato.matches || null)

  const base = tutte.filter((s) => {
    if (filtro.workspace !== '__all__' && (s.workspaceName || '__unlinked__') !== filtro.workspace) return false
    if (filtro.agent !== '__all__' && String(s.agent || 'unknown').toLowerCase() !== String(filtro.agent).toLowerCase()) return false
    const needle = String(filtro.search || '').trim().toLowerCase()
    if (needle) {
      const hay = `${s.title} ${s.agent} ${s.workspaceName} ${s.branch || ''} ${s.sessionId} ${s.matchedFolder || ''}`.toLowerCase()
      if (!hay.includes(needle)) return false
    }
    return true
  })
  const visibili = filtraSessioni(base, { ...filtro, range }, ora)
  const selected = stato.selected ? tutte.find((s) => s.key === stato.selected || s.sessionId === stato.selected) || null : null
  const selectedParsed = selected
    ? stato.letto && stato.letto.sessionId === selected.sessionId
      ? stato.letto
      : (selected.parsed || localParsed.find((p) => p.sessionId === selected.sessionId) || null)
    : null

  const wsNames = [...new Set(tutte.map((s) => s.workspaceName).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const agents = [...new Set(tutte.map((s) => s.agent).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const kpiCost = sessionCostInfo(visibili, rates)
  const kpiCache = cacheInfo(visibili)
  const kpiTokens = visibili.reduce((n, s) => n + (s.totalTokens || 0), 0)
  const kpiRequests = visibili.reduce((n, s) => n + (s.requests || 0), 0)
  const kpiTools = visibili.reduce((n, s) => n + (s.tools || 0), 0)
  const kpiRunning = visibili.filter((s) => s.running).length

  const titleBar = `<section class="uso-testa box">
    <div class="uso-testa-top">
      <h2>${e(T.uso.title)}</h2>
      <p class="muto">${e(T.uso.intro)}</p>
    </div>
    <div class="rev-filtri uso-filtri">
      <span class="uso-seg">${RANGES.map(([id, label]) => `<button type="button" class="tasto${range === id ? ' scelto' : ''}" data-uso-range="${id}">${e(label)}</button>`).join('')}</span>
      <label class="rev-filtro"><span>${e(T.uso.workspace)}</span><select data-uso-workspace aria-label="${e(T.uso.workspace)}"><option value="__all__"${filtro.workspace === '__all__' ? ' selected' : ''}>${e(T.uso.allWorkspaces)}</option>${wsNames.map((w) => `<option value="${e(w)}"${filtro.workspace === w ? ' selected' : ''}>${me(w)}</option>`).join('')}<option value="__unlinked__"${filtro.workspace === '__unlinked__' ? ' selected' : ''}>${e(T.uso.unlinked)}</option></select></label>
      <label class="rev-filtro"><span>${e(T.uso.agent)}</span><select data-uso-agent aria-label="${e(T.uso.agent)}"><option value="__all__"${filtro.agent === '__all__' ? ' selected' : ''}>${e(T.uso.allAgents)}</option>${agents.map((a) => `<option value="${e(a)}"${filtro.agent === a ? ' selected' : ''}>${me(a)}</option>`).join('')}</select></label>
      <label class="rev-filtro rev-cerca"><span>${e(T.uso.search)}</span><input type="search" data-uso-search value="${e(filtro.search)}" placeholder="${e(T.uso.searchPlaceholder)}" aria-label="${e(T.uso.search)}"></label>
      <label class="rev-filtro"><span>${e(T.uso.sort)}</span><select data-uso-sort aria-label="${e(T.uso.sort)}"><option value="usage"${filtro.sort === 'usage' ? ' selected' : ''}>${e(T.uso.sortUsage)}</option><option value="context"${filtro.sort === 'context' ? ' selected' : ''}>${e(T.uso.sortContext)}</option><option value="recent"${filtro.sort === 'recent' ? ' selected' : ''}>${e(T.uso.sortRecent)}</option></select></label>
      <button type="button" class="tasto" data-uso-apri-file="1">${e(T.uso.openLocalLogs)}</button>
      <button type="button" class="tasto" data-uso-pulisci-import="1"${imports.length ? '' : ' disabled'}>${e(T.uso.clearImports)}</button>
    </div>
    <p class="muto uso-status">${e(T.uso.attributionNote)} ${dati.history ? (dati.history.available === false ? ` ${dati.history.error || T.uso.historyUnavailable}` : ` ${T.uso.historyStatus(dati.history.rawCount || 0, dati.history.updatedAt, dati.history.scannedWorkspaces || 0)}`) : ''}${dati.refreshing ? ` ${T.uso.refreshing}` : ''}</p>
    ${dati.history?.truncated ? `<p class="c-aspetta">${e(T.uso.truncatedNote(dati.history.scannedWorkspaces || 0))}</p>` : ''}
    ${(dati.warnings || []).map((w) => `<p class="muto">${e(w)}</p>`).join('')}
    ${(stato.importErrors || []).length ? `<p class="c-errore">${e(T.uso.importFailed((stato.importErrors || []).join('; ')))}</p>` : ''}
    ${stato.importInfo ? `<p class="muto">${e(T.uso.imported(stato.importInfo.files || 0, stato.importInfo.events || 0))}</p>` : ''}
    <p class="muto">${e(T.uso.privacyNote)}</p>
    <input type="file" data-uso-file multiple accept=".json,.jsonl,.log,.txt" hidden>
  </section>`

  const kpis = `<section class="uso-kpis" aria-label="${e(T.uso.kpiTitle)}">
    <div class="uso-kpi box"><b>${formatTokens(kpiTokens)}</b><span>${e(T.uso.kpiTokens)}</span></div>
    <div class="uso-kpi box"><b>${formatUsd(kpiCost.value)}</b><span>${e(T.uso.kpiCost)}${kpiCost.value !== null ? ` · ${e(kpiCost.partial ? T.uso.estimatedPartial : T.uso.estimated)}` : ''}</span></div>
    <div class="uso-kpi box"><b>${formatPct(kpiCache)}</b><span>${e(T.uso.kpiCache)}</span></div>
    <div class="uso-kpi box"><b>${visibili.length}</b><span>${e(T.uso.kpiSessions)}${kpiRunning ? ` · ${kpiRunning} ${e(T.uso.running)}` : ''}</span></div>
    <div class="uso-kpi box"><b>${kpiRequests}</b><span>${e(T.uso.kpiRequests)}</span></div>
    <div class="uso-kpi box"><b>${kpiTools}</b><span>${e(T.uso.kpiTools)}</span></div>
  </section>`

  const charts = `<section class="uso-charts">
    <div class="uso-chart box"><h3>${e(T.uso.chart7Title)}</h3>${grafico7(base, ora, rates)}<p class="muto">${e(T.uso.chart7Note)}</p></div>
    <div class="uso-chart box"><h3>${e(T.uso.heatTitle)}</h3>${heatmapHtml(base, ora, filtro.day)}</div>
  </section>`

  const groups = (() => {
    const map = new Map()
    for (const s of base) {
      if (s.workspaceId || s.workspaceName) continue
      const folder = (s.matchedFolder || '').trim()
      const key = folder ? s.matchKey || `folder:${folder.toLowerCase()}` : `agent:${String(s.agent || 'unknown').toLowerCase()}`
      const g = map.get(key) || { key, label: folder || s.agent || T.uso.unlinked, kind: folder ? 'folder' : 'agent', sessions: [] }
      g.sessions.push(s)
      map.set(key, g)
    }
    return [...map.values()].sort((a, b) => b.sessions.length - a.sessions.length || a.label.localeCompare(b.label))
  })()
  const unlinkedOffline = localParsed.filter((p) => p.agent && /codex/i.test(p.agent)).length
  const matchedCount = Object.keys(stato.matches || {}).length
  const unlinkedSection = groups.length
    ? `<section class="uso-unlinked box">
        <h3>${e(T.uso.unlinkedTitle)} <small>${e(T.uso.unlinkedGroups(groups.length))}</small></h3>
        <p class="azioni"><button type="button" class="tasto" data-uso-match-apri="1">${e(T.uso.findUnlinked)}</button>${stato.matchOpen ? `<button type="button" class="tasto" data-uso-match="1">${e(T.uso.matchFolders)}</button>` : ''}${matchedCount ? `<button type="button" class="tasto" data-uso-match-pulisci="1">${e(T.uso.clearMatches)}</button>` : ''}</p>
        ${stato.matchOpen ? `<p class="muto">${e(T.uso.matchExplain)}</p>` : ''}
        ${(stato.matchWarnings || []).map((w) => `<p class="muto">${e(w)}</p>`).join('')}
        <ul class="uso-groups">${groups.map((g) => `<li><b>${e(g.kind === 'folder' ? T.uso.folderGroup(g.label) : T.uso.agentGroup(g.label))}</b> <span class="muto">${g.sessions.length} session(s)</span></li>`).join('')}</ul>
        ${unlinkedOffline ? '' : `<p class="muto">${e(T.uso.matchNoLocalCodex)}</p>`}
      </section>`
    : ''

  let main
  if (selected) {
    main = dettaglio(selected, selectedParsed, { ...stato, settings }, q, ora, settings)
  } else {
    const rows = visibili
      .map((s) => {
        const cost = costOfSession(s, rates)
        return `<li><button type="button" class="uso-row${s.running ? ' lavora' : ''}" data-uso-sessione="${e(s.key)}">
          <span class="uso-row-main"><b>${me(maskTitle(s))}</b><span class="uso-row-meta">${me(s.agent || '')}${s.workspaceName || s.matchedFolder ? ` · ${me(s.workspaceName || s.matchedFolder)}` : ` · ${e(T.uso.unlinked)}`}${s.branch ? ` · ${me(s.branch)}` : ''} · ${e(formatAge(s.updatedAt, ora))}${s.running ? ` · ${e(T.uso.running)}` : ''}</span></span>
          <span class="uso-row-badges">${badgeSource(s).map((b) => `<span class="uso-badge">${e(b)}</span>`).join('')}</span>
          <span class="uso-row-nums"><span><b>${formatTokens(s.totalTokens)}</b> ${e(T.uso.tok)}</span><span>${e(T.uso.ctxShort)} ${e(ctxLabel(s))}</span><span>${cost !== null ? formatUsd(cost) : '—'}${cost !== null ? ` ${e(T.uso.estimated)}` : ''}</span></span>
        </button></li>`
      })
      .join('')
    main = `<section class="uso-lista box"><h3>${e(T.uso.sessionsTitle)} <small>${visibili.length}</small></h3><ul class="uso-rows">${rows || `<li class="niente">${e(T.uso.noSessions)}</li>`}</ul></section>`
  }

  const fleet = selected ? '' : fleetSection(q, { ...stato, settings }, ora)
  const settingsBlock = settingsSection(settings, stato)
  return `${titleBar}${kpis}${charts}${unlinkedSection}${main}${fleet}${settingsBlock}`
}
