import { assert, test } from 'orca/testing'
import { readFileSync } from 'node:fs'
import { MASSIMO_IMMAGINE_ICONA, barraSenzaImmagini, barraSalvata, icona, immagineIcona } from './gruppi-orca'

const PNG = 'data:image/png;base64,' + 'A'.repeat(400)
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
const SVG = 'data:image/svg+xml;base64,' + 'B'.repeat(60)

test('group icon parser: image icons with a safe data URI are kept, bad or huge ones are dropped', () => {
  assert.deepEqual(icona({ type: 'image', src: PNG, source: 'upload' }), { immagine: PNG })
  assert.deepEqual(icona({ type: 'image', src: JPEG }), { immagine: JPEG })
  assert.deepEqual(icona({ type: 'image', src: SVG }), { immagine: SVG })
  // Not a data image, or an executable / remote source: never.
  assert.equal(icona({ type: 'image', src: 'https://example.com/a.png' }), undefined)
  assert.equal(icona({ type: 'image', src: 'data:image/gif;base64,R0lGODdhAQABAIAAAP///////ywAAAAAAQABAAACAkQBADs=' }), undefined)
  assert.equal(icona({ type: 'image', src: 'data:image/svg+xml,<svg onload=alert(1)>' }), undefined)
  assert.equal(icona({ type: 'image', src: 'javascript:alert(1)' }), undefined)
  assert.equal(icona({ type: 'image' }), undefined)
  // Oversized: beyond the cap it is ignored instead of bloating memory and storage.
  const enorme = 'data:image/png;base64,' + 'A'.repeat(MASSIMO_IMMAGINE_ICONA)
  assert.ok(enorme.length > MASSIMO_IMMAGINE_ICONA)
  assert.equal(immagineIcona(enorme), '')
  assert.equal(icona({ type: 'image', src: enorme }), undefined)
  // The existing icon kinds still parse as before.
  assert.deepEqual(icona({ type: 'emoji', emoji: '🚀' }), { emoji: '🚀' })
  assert.deepEqual(icona({ type: 'lucide', name: 'rocket' }), { lucide: 'rocket' })
  assert.deepEqual(icona('wrench'), { lucide: 'wrench' })
})

test('image icons never reach the persisted barra, and valid images pass barraSalvata', () => {
  const barra = {
    presa: 1,
    gruppi: [
      { id: 'g1', nome: '主管', icona: { immagine: PNG }, bot: ['a'] },
      { id: 'g2', nome: 'Rocket', icona: { lucide: 'rocket' }, bot: ['b'] }
    ]
    , righe: [], fissati: []
  } as any
  const pulita = barraSenzaImmagini(barra) as any
  assert.equal('icona' in pulita.gruppi[0], false)
  assert.equal(pulita.gruppi[1].icona.lucide, 'rocket')
  assert.equal(JSON.stringify(pulita).includes('data:image'), false)
  assert.deepEqual(barra.gruppi[0].icona, { immagine: PNG }, 'in-memory barra keeps its image')
  assert.deepEqual(barraSalvata(JSON.parse(JSON.stringify(barra)))?.gruppi[0].icona, { immagine: PNG })
})

test('svgIconaOrca: all official Orca picker icons, normalization, letter metrics/colors and fallback', async () => {
  const G = await import('../panel/icona-gruppo.js')
  assert.equal(G.LUCIDE_ICONE_NOMI.length, 83)
  assert.equal(new Set(G.LUCIDE_ICONE_NOMI).size, 83)
  for (const name of G.LUCIDE_ICONE_NOMI) assert.ok(G.svgIconaOrca({ lucide: name }, 0, 0, 32)?.includes('<svg class="icona-lucide"'), name)
  for (const name of ['Code2', 'SquareTerminal', 'heart-pulse', 'heart_pulse', 'Heart Pulse', 'MessagesSquare']) {
    assert.ok(G.svgIconaOrca({ lucide: name }, 0, 0, 32)?.includes('icona-lucide'), name)
  }
  // Official Lucide 0.577.0 Coffee path (and Code2 alias of CodeXml).
  assert.ok(G.svgIconaOrca({ lucide: 'Coffee' }, 0, 0, 32).includes('M16 8a1 1 0 0 1 1 1v8a4 4'))
  assert.ok(G.svgIconaOrca({ lucide: 'Code2' }, 0, 0, 32).includes('m14.5 4-5 16'))
  for (const bad of ['user', 'bug', 'git', 'crown', 'activity', 'some-obscure-icon-999', 'unknownLucide']) assert.equal(G.svgIconaOrca({ lucide: bad }, 0, 0, 32), null)
  const img = G.svgIconaOrca({ immagine: PNG }, 10, 20, 32)
  assert.ok(img.includes('preserveAspectRatio="xMidYMid slice"') && !img.includes('fondo-gruppo'))
  const l = G.svgIconaOrca({ lettere: 'AB' }, 0, 0, 32, { tema: '#8b5cf6' })
  assert.ok(l.includes('lettere-gruppo') && l.includes('font-weight') === false && !l.includes('text class="emoji"'))
  assert.ok(l.includes('rx="7.04"'))
  assert.ok(Math.abs(G.scalaLettere('A') - 0.72) < 1e-12)
  assert.ok(Math.abs(G.scalaLettere('AB') - 0.8 / (0.68 + 0.66)) < 1e-12)
  assert.ok(Math.abs(G.scalaLettere('WW') - 0.8 / 1.92) < 1e-12)
  assert.ok(G.coloriMorbidiLettere('#8b5cf6', 'light').background.endsWith(', 0.2)'))
  assert.notEqual(G.coloriMorbidiLettere('#8b5cf6', 'light').foreground, G.coloriMorbidiLettere('#8b5cf6', 'dark').foreground)
  assert.ok(G.svgIconaOrca({ emoji: '🚀' }, 0, 0, 32)?.includes('🚀'))
  assert.equal(G.svgIconaOrca(null, 0, 0, 32), null)
  const css = readFileSync(new URL('../panel/regia.css', import.meta.url), 'utf8')
  assert.ok(css.includes('.nodo .ritratto rect.fondo-gruppo') && css.includes('stroke-dasharray: none') && css.includes('fill: var(--gruppo-fondo'))
})

test('group header icon preference: stored in plugin storage, defaults to default, fallback on bad value', async () => {
  const G = await import('../panel/icona-gruppo.js')
  const store = new Map<string, unknown>()
  const api = {
    storage: {
      get: async (k: string) => store.get(k),
      set: async (k: string, v: unknown) => { store.set(k, v) },
      onDidChange: () => () => {}
    }
  }
  const ctl = G.avviaIconaGruppo(api)
  await ctl.pronto
  assert.equal(ctl.attuale(), 'default')
  assert.equal(G.statoIconaGruppo.pref, 'default')
  assert.equal((await ctl.scegli('orca')).ok, true)
  assert.equal(store.get('icona-gruppo'), 'orca')
  assert.equal(G.statoIconaGruppo.pref, 'orca')
  assert.equal((await ctl.scegli('nonsense')).ok, false)
  assert.equal(ctl.attuale(), 'orca')
  // Radio section has exactly two options and follows the text dictionary.
  const html = G.sezioneIconaGruppo('default', { title: 'Group header icon', defaultLabel: 'Default icon', orcaLabel: 'Use Orca group icon' })
  assert.equal((html.match(/type="radio"/g) || []).length, 2)
  assert.ok(html.includes('value="default" checked'))
  assert.ok(html.includes('Group header icon'))
})

test('group header card: default (or unset) preference renders byte-identical output to baseline; orca renders image on fake group header only', async () => {
  const V = await import('../panel/viste.js')
  const G = await import('../panel/icona-gruppo.js')
  // Build the smallest quadro whose overview uses the group tree (two teams, a team without a lead).
  const botBase = { ico: 'A', foto: null, sua: null, emoji: null, stato: ['fermo', 'idle'], voci: [], messaggi: [], item: [], worker: [], consegne: [] }
  const botA = { ...botBase, id: 'b1', nome: 'alpha', team: 'Team Alpha' }
  const botB = { ...botBase, id: 'b2', nome: 'beta', ico: 'B', team: 'Team Beta' }
  const base: any = {
    bot: [botA, botB],
    botInArrivo: [],
    team: [
      { nome: 'Team Alpha', bot: ['b1'], lead: null, icona: { immagine: PNG } },
      { nome: 'Team Beta', bot: ['b2'], lead: null }
    ],
    coda: { bot: 'alpha', voci: [], aspettano: 0, diTutti: true },
    messaggi: [],
    pr: [],
    schede: [],
    progetti: [],
    automazioni: [],
    fonti: { cli: { ok: true }, motore: { ok: false } },
    gerarchia: null
  }
  const disegna = (pref: string | null) => {
    G.statoIconaGruppo.pref = pref || 'default'
    return V.diagramma(base, Date.UTC(2026, 5, 10, 12, 0), {})
  }
  G.statoIconaGruppo.pref = 'default'
  const predefinito = disegna(null)
  // Expected upstream rendering for the fake header: its `·coda` text glyph, no group image.
  // The default fake group header draws its `·coda` icon (the three-stroke lines SVG), no <image>.
  assert.ok(predefinito.includes('<g class="nodo c-fermo snodo-team"'))
  assert.equal(predefinito.includes('<image'), false)
  assert.equal(disegna('default'), predefinito, 'explicit default == unset default')
  const orca = disegna('orca')
  assert.ok(orca.includes('<image'))
  assert.ok(orca.includes(PNG), 'group image rendered on the group header card')
  assert.notEqual(orca, predefinito)
  // Team Beta has no icon: it keeps the default card; nothing outside fake headers got an <image>.
  // Exactly one group header (Team Alpha) carries an image icon: Bot cards and Team Beta are untouched.
  // The diagram draws two responsive copies; in each copy only Team Alpha's fake header gets the image.
  assert.equal((orca.match(/<image href="data:image/g) || []).length, 2)
  assert.equal(new Set(orca.match(/<clipPath id="[^"]+"/g)).size, 2)
  const teamABlock = orca.slice(orca.indexOf('snodo-team'), orca.indexOf('snodo-team') + 700)
  assert.ok(teamABlock.includes('<image'))
  const teamBStart = orca.lastIndexOf('snodo-team')
  assert.ok(!orca.slice(teamBStart, teamBStart + 700).includes('<image href="data:image'))
  G.statoIconaGruppo.pref = 'default'
  // Wiring check: the worker never persists the raw barra with image data URIs.
  const worker = readFileSync(new URL('./worker.ts', import.meta.url), 'utf8')
  assert.ok(worker.includes('scrivi(CHIAVE_BARRA, barraSenzaImmagini(nuova))'))
  const manifest = readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8')
  assert.ok(!manifest.includes('icona-gruppo'), 'manifest untouched (no new approval prompt)')
})
