import { assert, test } from 'orca/testing'

const NOW = Date.UTC(2026, 5, 10, 12, 0, 0)

function quadro(nomeTeam = '项目主管') {
  const bot = (id: string, nome: string) => ({ id, nome, item: [], worker: [], figli: [], sessioni: [] })
  return {
    bot: [bot('1', 'Alpha'), bot('2', 'Beta'), bot('3', 'Gamma')],
    team: [{ id: 't1', nome: nomeTeam, bot: ['1', '2', '3'] }],
    barra: { righe: [{ team: 't1' }] },
    messaggi: [],
    schede: [],
    botInArrivo: [],
    progetti: [],
    coda: { diTutti: true, voci: [], aspettano: 0 },
  } as any
}

type Card = { attrs: Record<string, string>; inner: string }
function cards(html: string): Card[] {
  return [...html.matchAll(/<g class="nodo[^"]*"[^>]*>([\s\S]*?)<\/g>/g)].map((m) => {
    const attrs: Record<string, string> = {}
    for (const a of m[0].match(/<g [^>]*>/)[0].matchAll(/([\w-]+)="([^"]*)"/g)) attrs[a[1]] = a[2]
    return { attrs, inner: m[1] }
  })
}
const num = (s: string) => Number(s)
function rect(c: Card) {
  const r = c.inner.match(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/)!
  return { x: num(r[1]), y: num(r[2]), w: num(r[3]), h: num(r[4]) }
}
function texts(c: Card) {
  return [...c.inner.matchAll(/<text class="([^"]+)" x="([^"]+)" y="([^"]+)"[^>]*>([^<]*)<\/text>/g)].map((m) => ({ cls: m[1], x: num(m[2]), y: num(m[3]), t: m[4] }))
}
// The two tree drawings (narrow and wide): each runs from its opening tag to its closing viewBox="0 0 ..." svg.
function trees(html: string): string[] {
  const starts = [...html.matchAll(/<svg class="(?:stretto|largo) albero"[^>]*>/g)].map((m) => m.index!)
  return starts.map((s, i) => html.slice(s, i + 1 < starts.length ? starts[i + 1] : html.indexOf('</figure>', s)))
}

test('group header without a boss is a compact horizontal card: icon left, name and count stacked right', async () => {
  const V = await import('../panel/viste.js')
  const html = V.diagramma(quadro(), NOW, {}) as string
  const heads = cards(html).filter((c) => c.attrs.class.includes('snodo-team'))
  assert.equal(heads.length, 2)
  for (const c of heads) {
    const r = rect(c)
    assert.ok(r.h < 74 && r.h >= 44 && r.h <= 50, `compact height, got ${r.h}`)
    const icon = c.inner.match(/<svg class="ico"[^>]*x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/)!
    const ix = num(icon[1]), iy = num(icon[2]), iw = num(icon[3]), ih = num(icon[4])
    const ts = texts(c)
    assert.equal(ts.length, 2, 'name and bot count on two lines')
    assert.ok(ix >= r.x && ix + iw < ts[0].x, 'icon sits on the left of the name text')
    assert.ok(Math.abs(iy + ih / 2 - (r.y + r.h / 2)) < 0.5, 'icon vertically centred')
    assert.ok(ts[1].y - ts[0].y >= 10, 'two lines do not overlap')
    assert.ok(ts[0].y > r.y + 4 && ts[1].y < r.y + r.h - 2, 'both lines inside the card')
    assert.equal(ts[0].t, '项目主管')
    assert.ok(ts[1].t.includes('3'), 'bot count text kept')
  }
  const ws = heads.map((h) => rect(h).w).sort((a, b) => a - b)
  assert.deepEqual(ws, [100, 132], 'card widths unchanged (100 narrow tree, 132 wide tree)')
})

test('bot cards below keep their height and move up, wires meet the header bottom and bot tops', async () => {
  const V = await import('../panel/viste.js')
  const html = V.diagramma(quadro('Team Alpha'), NOW, {}) as string
  const ts = trees(html)
  assert.equal(ts.length, 2)
  for (const svg of ts) {
    const cs = cards(svg)
    const head = cs.find((c) => c.attrs.class.includes('snodo-team'))!
    const bots = cs.filter((c) => (c.attrs['data-vai'] || '').startsWith('bot:'))
    assert.equal(bots.length, 3)
    const hr = rect(head)
    for (const b of bots) {
      const br = rect(b)
      assert.equal(br.h, 74, 'bot card height unchanged')
      assert.ok(br.y > hr.y + hr.h, 'bot cards sit below the header')
      assert.equal(br.y - (hr.y + hr.h), 36, `default 36px gap below header unchanged from upstream`)
    }
    const topBot = Math.min(...bots.map((b) => rect(b).y))
    const bottomHead = hr.y + hr.h
    const cx = hr.x + hr.w / 2
    const paths = [...svg.matchAll(/<path class="tocco" d="([^"]+)"/g)].map((m) => m[1])
    const wires = paths.filter((d) => d.startsWith(`M${cx} ${bottomHead} `))
    assert.equal(wires.length, 3, 'three wires leave from header bottom midpoint')
    for (const d of wires) assert.ok(d.endsWith(` ${topBot - 2}`), `wire ends 2px above bot card top: ${d}`)
  }
})

test('non-header cards unchanged: a group with a queue-holding boss keeps its 74px vertical card', async () => {
  const V = await import('../panel/viste.js')
  const q = quadro('Team Beta')
  q.coda = { diTutti: false, bot: 'Alpha', voci: [], aspettano: 0 }
  const html = V.diagramma(q, NOW, {}) as string
  const cs = cards(html)
  assert.equal(cs.filter((c) => c.attrs.class.includes('snodo-team')).length, 0)
  const boss = cs.find((c) => c.attrs['data-vai'] === 'bot:Alpha')!
  for (const c of cs.filter((c) => (c.attrs['data-vai'] || '').startsWith('bot:'))) {
    assert.equal(rect(c).h, 74, 'bot cards keep their original height')
    const icon = c.inner.match(/<svg class="ico"[^>]*y="([^"]+)"[^>]*height="([^"]+)"/)!
    const name = texts(c)[0]
    assert.ok(num(icon[1]) + num(icon[2]) < name.y, 'icon stays above the name')
    assert.ok(c.inner.includes('text-anchor="middle"'), 'name stays centred (vertical layout)')
  }
  // Boss card is vertical: its icon is above its centred name, like before.
  const icon = boss.inner.match(/<svg class="ico"[^>]*x="([^"]+)" y="([^"]+)"/)!
  const name = texts(boss).find((t) => t.t === 'Alpha')!
  assert.ok(num(icon[2]) < name.y)
})
