// The colour templates of the panel (panel/colors.css, panel/colors.js): every template sets every token
// Classic sets, its text is readable (WCAG AA, measured on the values written in colors.css), the colors section
// of the preferences and the list agree, and the choice is read, saved and followed without a reload.
import { assert, test } from 'orca/testing'
import { readFileSync } from 'node:fs'

const leggi = (file: string): string => readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const dichiarazioni = (corpo: string): Record<string, string> =>
  Object.fromEntries(
    corpo
      .split(';')
      .map((d) => d.trim().match(/^--([\w-]+)\s*:\s*([\s\S]+)$/))
      .filter((m): m is RegExpMatchArray => Boolean(m))
      .map((m) => [m[1], m[2].trim()])
  )
const blocco = (css: string, selettore: string): Record<string, string> => {
  const i = css.indexOf(selettore + ' {')
  assert.ok(i >= 0, `no block ${selettore}`)
  return dichiarazioni(css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i)))
}
const REGIA = leggi('../panel/regia.css')
const COLORI_CSS = leggi('../panel/colors.css')
const CLASSIC = blocco(REGIA, ':root')
const CLASSIC_CHIARO = blocco(REGIA, 'html.light')
/** Each template as the page sees it: the template's block, and for a variant the base block under it. */
const TEMPLATE: Record<string, Record<string, string>> = {
  'orca dark': blocco(COLORI_CSS, ':root[data-colori="orca"]'),
  'orca light': { ...blocco(COLORI_CSS, ':root[data-colori="orca"]'), ...blocco(COLORI_CSS, ':root[data-colori="orca"].light') },
  terminal: blocco(COLORI_CSS, ':root[data-colori="terminal"]'),
  'contrast light': blocco(COLORI_CSS, ':root[data-colori="contrast"]'),
  'contrast dark': { ...blocco(COLORI_CSS, ':root[data-colori="contrast"]'), ...blocco(COLORI_CSS, ':root[data-colori="contrast"].dark') }
}

// A colour as written in colors.css: hex, `transparent`, `var(--x, fallback)` (an --orca-* variable is read
// as its fallback, the value of Orca's default theme) and `color-mix(in srgb, a p%, b)`.
type Rgba = [number, number, number, number]
const virgole = (s: string): string[] => {
  const parti: string[] = []
  let livello = 0
  let da = 0
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') livello++
    else if (s[i] === ')') livello--
    else if (s[i] === ',' && livello === 0) {
      parti.push(s.slice(da, i).trim())
      da = i + 1
    }
  }
  parti.push(s.slice(da).trim())
  return parti
}
function colore(v: string, t: Record<string, string>, profondita = 0): Rgba {
  assert.ok(profondita < 10, `loop in ${v}`)
  v = v.trim()
  if (v === 'transparent') return [0, 0, 0, 0]
  let m = v.match(/^#([0-9a-f]{3,8})$/i)
  if (m) {
    let h = m[1]
    if (h.length <= 4) h = [...h].map((c) => c + c).join('')
    const n = (i: number): number => parseInt(h.slice(i, i + 2), 16)
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1]
  }
  m = v.match(/^var\((--[\w-]+)\s*(?:,([\s\S]*))?\)$/)
  if (m) {
    const nome = m[1].slice(2)
    if (t[nome] !== undefined) return colore(t[nome], t, profondita + 1)
    assert.ok(m[2] !== undefined, `${v} has no fallback`)
    return colore(m[2], t, profondita + 1)
  }
  m = v.match(/^color-mix\(in srgb,([\s\S]*)\)$/)
  if (m) {
    const [a, b] = virgole(m[1])
    const pa = a.match(/^([\s\S]*?)\s+([\d.]+)%$/)
    assert.ok(pa, `color-mix without a percentage: ${v}`)
    const p = Number(pa[2]) / 100
    const ca = colore(pa[1], t, profondita + 1)
    const cb = colore(b, t, profondita + 1)
    const alfa = ca[3] * p + cb[3] * (1 - p)
    if (alfa === 0) return [0, 0, 0, 0]
    const canale = (i: number): number => (ca[i] * ca[3] * p + cb[i] * cb[3] * (1 - p)) / alfa
    return [canale(0), canale(1), canale(2), alfa]
  }
  throw new Error(`a colour this test cannot read: ${v}`)
}
const sopra = (c: Rgba, f: Rgba): Rgba => [c[0] * c[3] + f[0] * (1 - c[3]), c[1] * c[3] + f[1] * (1 - c[3]), c[2] * c[3] + f[2] * (1 - c[3]), 1]
const lineare = (v: number): number => {
  v /= 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}
const luce = (c: Rgba): number => 0.2126 * lineare(c[0]) + 0.7152 * lineare(c[1]) + 0.0722 * lineare(c[2])
const contrasto = (a: Rgba, b: Rgba): number => {
  const x = luce(a)
  const y = luce(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

const TESTI = ['testo', 'testo2', 'tenue', 'spento', 'menta', 'menta2', 'ambra', 'blu', 'rosso', 'verde', 'p0', 'p1', 'p2']
const SUPERFICI = ['bg', 'fondo', 'pan', 'pan2', 'sup', 'carta', 'velo', 'fumetto', 'testata', 'sopra', 'riga-piede']
const PIENI = ['menta', 'menta2', 'ambra', 'blu', 'rosso', 'verde', 'p0']
const STATI = ['ambra', 'blu', 'rosso', 'verde', 'p0', 'p1']

test('every colour template sets every token Classic sets, so nothing of Classic shows through', () => {
  const nomi = [...new Set([...Object.keys(CLASSIC), ...Object.keys(CLASSIC_CHIARO)])].filter((n) => n !== 'mono')
  for (const [nome, t] of Object.entries(TEMPLATE)) {
    for (const n of nomi) assert.ok(t[n] !== undefined, `${nome} does not set --${n}`)
    for (const n of ['ombra', 'scansione', 'tinta', 'sem1', 'sem2', 'sem3']) assert.ok(t[n] !== undefined, `${nome} does not set --${n}`)
  }
})

test('colour templates: text is at least 4.5:1 on every surface, fills under --inchiostro too, and status colours on their own tint', () => {
  for (const [nome, t] of Object.entries(TEMPLATE)) {
    const fondo = sopra(colore(t.fondo, t), [255, 255, 255, 1])
    const superficie = (s: string): Rgba => sopra(colore(t[s], t), fondo)
    for (const x of TESTI) {
      for (const s of SUPERFICI) {
        const r = contrasto(sopra(colore(t[x], t), superficie(s)), superficie(s))
        assert.ok(r >= 4.5, `${nome}: --${x} on --${s} is ${r.toFixed(2)}:1`)
      }
    }
    for (const x of PIENI) {
      const r = contrasto(colore(t.inchiostro, t), sopra(colore(t[x], t), fondo))
      assert.ok(r >= 4.5, `${nome}: --inchiostro on --${x} is ${r.toFixed(2)}:1`)
    }
    // A chosen filter or a warning: the status colour on a 12% tint of itself (.tab-n.filtra, --avviso-f).
    const bg = superficie('bg')
    for (const x of STATI) {
      const c = colore(t[x], t)
      const r = contrasto(c, sopra([c[0], c[1], c[2], 0.12], bg))
      assert.ok(r >= 4.5, `${nome}: --${x} on its tint is ${r.toFixed(2)}:1`)
    }
  }
  // High contrast: the text tokens at 7:1 on the page.
  for (const nome of ['contrast light', 'contrast dark']) {
    const t = TEMPLATE[nome]
    for (const x of ['testo', 'testo2', 'tenue', 'spento', 'menta', 'menta2']) {
      const r = contrasto(colore(t[x], t), colore(t.bg, t))
      assert.ok(r >= 7, `${nome}: --${x} is ${r.toFixed(2)}:1`)
    }
  }
})

test('the switches of the preferences: on is green in every template, and on, off and the box behind stay 3:1 apart', () => {
  // A customised Orca theme: a slate background and a yellow accent. The green does not follow the accent.
  const ardesia = { ...TEMPLATE['orca dark'], 'orca-background': '#1e293b', 'orca-card': '#273449', 'orca-popover': '#273449', 'orca-foreground': '#e2e8f0', 'orca-primary': '#facc15', 'orca-muted-foreground': '#a8b3c4' }
  const tutti: Record<string, Record<string, string>> = { ...TEMPLATE, 'orca, slate with a yellow accent': ardesia, 'classic dark': CLASSIC, 'classic light': { ...CLASSIC, ...CLASSIC_CHIARO } }
  for (const [nome, t] of Object.entries(tutti)) {
    const riquadro = sopra(colore(t.fumetto, t), sopra(colore(t.fondo, t), [255, 255, 255, 1]))
    const c = (x: string): Rgba => sopra(colore(t[x], t), riquadro)
    const [r, g, b] = c('acceso')
    assert.ok(g > r * 1.5 && g > b * 1.3, `${nome}: on is not green (${[r, g, b].map(Math.round)})`)
    const [lr, lg, lb] = c('leva')
    assert.ok(Math.max(lr, lg, lb) - Math.min(lr, lg, lb) < 24, `${nome}: off is not grey`)
    for (const [x, y, dice] of [['acceso', 'riquadro', 'on and the box'], ['leva', 'riquadro', 'the edge and the knob of off, and the box'], ['acceso', 'leva-f', 'on and off'], ['leva', 'leva-f', 'the knob of off and its track'], ['acceso-i', 'acceso', 'the knob of on and its track']]) {
      const k = contrasto(c(x), y === 'riquadro' ? riquadro : c(y))
      assert.ok(k >= 3, `${nome}: ${dice}, ${k.toFixed(2)}:1`)
    }
  }
})

test('the preferences box: every option is drawn as a slide switch, a yes or no is role=switch, and motion can be turned off', async () => {
  const { T } = await import('../panel/testi.js')
  const [P, M, C, L] = await Promise.all([import('../panel/prefs.js'), import('../panel/models.js'), import('../panel/colors.js'), import('../panel/lingua.js')])
  const html = [L.sezioneLingua('en', T.lingua), M.pannelloPref({}), C.sezioneColori('orca', T.colori), P.sezioneGruppi(true), P.sezioneSposta(false)].join('')
  const input = html.match(/<input [^>]*>/g) ?? []
  assert.equal(input.length, 3 + 3 + 4 + 1 + 1)
  // The whole row is the label, so a click anywhere on it works; prefs.css draws the input inside it.
  assert.equal(html.match(/<label class="pref-r"[^>]*><input /g)?.length, input.length)
  for (const x of input) assert.ok(/type="radio" name=/.test(x) || /type="checkbox" role="switch"/.test(x), x)
  const css = leggi('../panel/prefs.css')
  assert.ok(/\.pref-r > input \{[^}]*appearance: none/.test(css) && /input:checked::before \{[^}]*transform: translateX/.test(css), 'on is told by the position too')
  const mosse = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference)'))
  assert.ok(mosse.includes('transition:') && !css.slice(0, css.length - mosse.length).includes('transition'), 'motion only where it is welcome')
  assert.ok(!/accent-color|--menta\)[^}]*border-radius: 9px/.test(css))
})

test('the colors section of the preferences lists every template, Orca first and picked by default, with names in testi.js', async () => {
  const C = await import('../panel/colors.js')
  const { T } = await import('../panel/testi.js')
  const { ZH } = await import('../panel/testi.zh.js')
  const { RU } = await import('../panel/testi.ru.js')
  const { riquadroPrefs } = await import('../panel/prefs.js')
  assert.equal(C.COLORI_PREDEFINITI, 'orca')
  assert.equal(C.COLORI[0], C.COLORI_PREDEFINITI)
  // The words next to a name say which one is the default, in every language, and only there.
  for (const [brevi, parola] of [[T.colori.brevi, /default/], [ZH.colori.brevi, /默认/], [RU.colori.brevi, /по умолчанию/]] as const)
    assert.deepEqual(C.COLORI.filter((v: string) => parola.test(brevi[v])), [C.COLORI_PREDEFINITI])
  for (const v of C.COLORI) {
    assert.ok(T.colori.nomi[v], `no name for ${v}`)
    assert.ok(T.colori.brevi[v], `no short text for ${v}`)
    if (v !== 'classic') assert.ok(COLORI_CSS.includes(`:root[data-colori="${v}"]`), `no CSS for ${v}`)
  }
  const sezione = C.sezioneColori(undefined, T.colori)
  assert.equal(sezione.match(/<input type="radio" name="pref-colori"/g)?.length, C.COLORI.length)
  assert.equal(sezione.match(/ checked/g)?.length, 1, sezione)
  assert.ok(sezione.includes('value="orca" checked data-pref="colori"'), sezione)
  assert.ok(sezione.includes(`<legend class="pref-t">${T.colori.head}</legend>`), sezione)
  assert.ok(C.sezioneColori('terminal', T.colori).includes('value="terminal" checked'))
  assert.ok(C.sezioneColori('<x>', T.colori).includes('value="orca" checked'))
  const strani = C.sezioneColori('classic', { ...T.colori, head: '<b>"', hint: '"><script>', brevi: { classic: '<i>' } })
  assert.ok(!strani.includes('<b>') && !strani.includes('<script>') && !strani.includes('<i>'), strani)
  // In the box, next to «platform and model»: its own container, so the box sends it only its own inputs.
  const riquadro = riquadroPrefs([
    { id: 'modelli', disegna: () => '<fieldset class="pref">m</fieldset>' },
    { id: 'colori', disegna: () => C.sezioneColori('orca', T.colori) }
  ])
  assert.ok(riquadro.indexOf('data-sezione="modelli"') < riquadro.indexOf('data-sezione="colori"'), riquadro)
  assert.ok(riquadro.includes('value="orca" checked'), riquadro)
})

test('the Overview no longer carries a colours menu: the pick lives in the preferences only', async () => {
  const viste = readFileSync(new URL('../panel/viste.js', import.meta.url), 'utf8')
  const regia = readFileSync(new URL('../panel/regia.js', import.meta.url), 'utf8')
  const C = await import('../panel/colors.js')
  assert.ok(!('menuColori' in C), 'menuColori is still exported')
  assert.ok(!/menuColori|data-colori-scelti/.test(viste), 'viste.js still draws a colours menu')
  assert.ok(!/menuColori|coloriScelti/.test(regia), 'regia.js still listens to a colours menu')
  assert.ok(/sezioni: \[linguaPref, sezModelli\.sezione, coloriPref\b/.test(regia), 'the colors section is not in the preferences')
})

test('the manifest, if it declares a colours setting, offers the same templates and the same default', () => {
  const m = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8'))
  const s = (m.contributes.settings ?? []).find((x: any) => x.key === 'colors')
  if (!s) return
  return import('../panel/colors.js').then((C) => {
    assert.deepEqual(s.enum, C.COLORI)
    assert.equal(s.default, C.COLORI_PREDEFINITI)
  })
})

/** A frame's `orca` with storage and settings in memory, and the change events Orca sends to a panel. */
function finto({ dichiarata = false, salvato, impostato, rotto = false }: { dichiarata?: boolean; salvato?: string; impostato?: string; rotto?: boolean } = {}) {
  const storage = new Map<string, unknown>(salvato ? [['colori', salvato]] : [])
  const settings = new Map<string, unknown>(dichiarata ? [['colors', impostato ?? 'orca']] : [])
  const ascolta: Record<string, ((c: { key: string }) => void)[]> = { storage: [], settings: [] }
  const scritti: string[] = []
  const api = {
    storage: {
      get: async (k: string) => storage.get(k) ?? null,
      set: async (k: string, v: unknown) => {
        if (rotto) throw new Error('disk full')
        scritti.push(`storage ${k}=${v}`)
        storage.set(k, v)
        for (const fn of ascolta.storage) fn({ key: k })
      },
      onDidChange: (fn: (c: { key: string }) => void) => void ascolta.storage.push(fn)
    },
    settings: {
      get: async (k: string) => settings.get(k),
      set: async (k: string, v: unknown) => {
        if (!settings.has(k)) throw new Error(`the plugin declares no setting ${k}`)
        scritti.push(`settings ${k}=${v}`)
        settings.set(k, v)
        for (const fn of ascolta.settings) fn({ key: k })
      },
      onDidChange: (fn: (c: { key: string }) => void) => void ascolta.settings.push(fn)
    }
  }
  // As Settings → Plugins does: the value changes outside the panel, and the panel is told.
  const daFuori = (area: 'storage' | 'settings', k: string, v: unknown): void => {
    ;(area === 'storage' ? storage : settings).set(k, v)
    for (const fn of ascolta[area]) fn({ key: k })
  }
  return { api, scritti, daFuori }
}
const radice = () => ({ dataset: {} as Record<string, string> })
const attesa = () => new Promise((r) => setTimeout(r, 5))

test('colours: who never chose sees Orca, and opening the panel saves nothing', async () => {
  const C = await import('../panel/colors.js')
  const { api, scritti } = finto()
  // The page as it is before any script runs, and what the panel makes of it.
  const html = { dataset: { colori: C.COLORI_PREDEFINITI } as Record<string, string> }
  const visti: string[] = []
  const colori = C.avviaColori(api, { radice: html, cambiato: (v: string) => visti.push(v) })
  assert.equal(html.dataset.colori, 'orca', 'before the storage answers')
  await colori.pronto
  assert.equal(html.dataset.colori, 'orca')
  assert.equal(colori.attuale(), 'orca')
  assert.deepEqual(visti, [], 'nothing changed under the panel')
  assert.deepEqual(scritti, [], 'the default is never written as if it had been picked')
})

test('colours: who picked Classic keeps Classic, whatever the default is', async () => {
  const C = await import('../panel/colors.js')
  const { api, scritti } = finto({ salvato: 'classic' })
  const html = { dataset: { colori: C.COLORI_PREDEFINITI } as Record<string, string> }
  const colori = C.avviaColori(api, { radice: html })
  await colori.pronto
  assert.equal(html.dataset.colori, 'classic')
  assert.ok(C.sezioneColori(colori.attuale(), (await import('../panel/testi.js')).T.colori).includes('value="classic" checked'))
  assert.deepEqual(scritti, [])
  // Back to Classic from the default: it is saved, so the next panel opens with it.
  const nuovo = finto()
  const prima = C.avviaColori(nuovo.api, { radice: radice() })
  await prima.pronto
  assert.deepEqual(await prima.scegli('classic'), { ok: true })
  assert.deepEqual(nuovo.scritti, ['storage colori=classic'])
  const dopo = radice()
  await C.avviaColori(nuovo.api, { radice: dopo }).pronto
  assert.equal(dopo.dataset.colori, 'classic')
})

test('colours: a choice is put on <html> at once and kept in the plugin storage', async () => {
  const C = await import('../panel/colors.js')
  const { api, scritti } = finto()
  const html = radice()
  const colori = C.avviaColori(api, { radice: html })
  await colori.pronto
  const r = await colori.scegli('contrast')
  assert.deepEqual(r, { ok: true })
  assert.equal(html.dataset.colori, 'contrast')
  assert.deepEqual(scritti, ['storage colori=contrast'])
  // The next panel opens with it.
  const dopo = radice()
  await C.avviaColori(api, { radice: dopo }).pronto
  assert.equal(dopo.dataset.colori, 'contrast')
})

test('colours: with the setting declared, the setting is read and written, and a change made in Settings shows without a reload', async () => {
  const C = await import('../panel/colors.js')
  const { api, scritti, daFuori } = finto({ dichiarata: true, impostato: 'classic', salvato: 'terminal' })
  const html = radice()
  const visti: string[] = []
  const colori = C.avviaColori(api, { radice: html, cambiato: (v: string) => visti.push(v) })
  await colori.pronto
  assert.equal(html.dataset.colori, 'classic', 'the setting wins over what the storage holds')
  assert.deepEqual(visti, ['classic'], 'the first read is told too: it can come after the first drawing')
  await colori.scegli('terminal')
  assert.deepEqual(scritti, ['settings colors=terminal'])
  daFuori('settings', 'colors', 'contrast')
  await attesa()
  assert.equal(html.dataset.colori, 'contrast')
  assert.equal(colori.attuale(), 'contrast')
  assert.deepEqual(visti, ['classic', 'contrast'], 'a choice made in the panel is not told back')
  // Another key changing does not touch the colours.
  daFuori('settings', 'animations', 'off')
  await attesa()
  assert.deepEqual(visti, ['classic', 'contrast'])
})

test('colours: a choice that cannot be saved goes back to the one before, and an odd value is never applied', async () => {
  const C = await import('../panel/colors.js')
  const { api } = finto({ salvato: 'terminal', rotto: true })
  const html = radice()
  const colori = C.avviaColori(api, { radice: html })
  await colori.pronto
  assert.equal(html.dataset.colori, 'terminal')
  const r = await colori.scegli('orca')
  assert.equal(r.ok, false)
  assert.equal(r.errore, 'disk full')
  assert.equal(html.dataset.colori, 'terminal')
  // Two quick choices that both fail: back to the last one saved, not to the first of the two.
  await Promise.all([colori.scegli('orca'), colori.scegli('contrast')])
  assert.equal(html.dataset.colori, 'terminal')
  assert.equal((await colori.scegli('pink')).ok, false)
  assert.equal(html.dataset.colori, 'terminal')
  // A value in storage that is not a template: the default.
  const { api: altro } = finto({ salvato: 'pink' })
  const h2 = radice()
  await C.avviaColori(altro, { radice: h2 }).pronto
  assert.equal(h2.dataset.colori, 'orca')
  // No storage and no settings at all (an old Orca): the default, and nothing breaks.
  const h3 = radice()
  const nulla = C.avviaColori(undefined, { radice: h3 })
  await nulla.pronto
  assert.equal(h3.dataset.colori, 'orca')
})

test('colours: the page carries the default template from its first drawing, and no rule hides it while the choice is read', async () => {
  // Written in the page and not only by colors.js: the first drawing comes before any module runs, and without it
  // the bar would flash in Classic, whose tokens are the bare :root of regia.css.
  const { COLORI_PREDEFINITI } = await import('../panel/colors.js')
  const html = readFileSync(new URL('../panel/index.html', import.meta.url), 'utf8')
  assert.equal(html.match(/<html[^>]*\sdata-colori="([^"]*)"/)?.[1], COLORI_PREDEFINITI)
  const css = readFileSync(new URL('../panel/colors.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.equal(/visibility\s*:\s*hidden/.test(css), false)
  assert.equal(css.includes(':not([data-colori])'), false)
})
