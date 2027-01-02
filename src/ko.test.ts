// The Korean table (panel/testi.ko.js): a missing key falls back to English without a word, so
// what is missing, or of another shape, has to be told here.
import { assert, test } from 'orca/testing'
import { KO } from '../panel/testi.ko.js'
import { LINGUE, TABELLE, impostaLingua, linguaDiSistema, linguaValida, T } from '../panel/testi.js'
import { ZH } from '../panel/testi.zh.js'
import { plurale } from '../panel/viste.js'
import { linguaSceltaDa } from './norma'

const EN = (TABELLE as Record<string, any>).en
type Foglia = { dove: string; en: any; ko: any }
/** Every leaf of the two tables side by side. An array is walked too, so its length and its items are compared. */
function foglie(en: any, ko: any, dove = ''): Foglia[] {
  if (!en || typeof en !== 'object') return [{ dove, en, ko }]
  return [...new Set([...Object.keys(en), ...Object.keys(ko && typeof ko === 'object' ? ko : {})])].flatMap((k) => foglie(en[k], ko?.[k], dove ? `${dove}.${k}` : k))
}
const TUTTE = foglie(EN, KO)
// What a function is called with in the checks below: marks that cannot come from the table itself.
const SEGNI = ['@A@', '@B@', '@C@', '@D@', '@E@', '@F@']
const chiama = (f: (...a: any[]) => unknown, segni: unknown[] = SEGNI) => { try { return f(...segni.slice(0, Math.max(f.length, 1))) } catch { return undefined } }
const testi = TUTTE.flatMap(({ dove, en, ko }) => {
  const a = typeof en === 'function' ? chiama(en) : en
  const b = typeof ko === 'function' ? chiama(ko) : ko
  return typeof b === 'string' ? [{ dove, en: typeof a === 'string' ? a : '', ko: b }] : []
})

test('the Korean table has every key of the English one and no other, with the same kind of value', () => {
  assert.ok(TUTTE.length > 500, String(TUTTE.length))
  const diversi = TUTTE.filter(({ en, ko }) => typeof en !== typeof ko || (typeof en === 'function' && en.length !== ko.length) || Array.isArray(en) !== Array.isArray(ko))
  assert.deepEqual(diversi.map((x) => x.dove), [])
  // The arrays as such: a list walked by index would hide one that became an object.
  const liste = (x: any, dove = ''): string[] => (x && typeof x === 'object' ? [...(Array.isArray(x) ? [`${dove}:${x.length}`] : []), ...Object.keys(x).flatMap((k) => liste(x[k], `${dove}.${k}`))] : [])
  assert.deepEqual(liste(KO).sort(), liste(EN).sort())
  // A function gives back the same kind of thing.
  assert.deepEqual(TUTTE.filter(({ en, ko }) => typeof en === 'function' && typeof chiama(en) !== typeof chiama(ko)).map((x) => x.dove), [])
})

test('the Korean texts keep the tags and every value of the English ones', () => {
  const tag = (s: string) => (s.match(/<\/?[a-z][^>]*>/gi) ?? []).sort()
  assert.deepEqual(testi.filter((x) => x.en && JSON.stringify(tag(x.en)) !== JSON.stringify(tag(x.ko))).map((x) => x.dove), [])
  const valori = (s: string) => SEGNI.filter((m) => s.includes(m))
  // A month is a number, and the marks are not: the date is checked with real ones.
  assert.equal((KO as any).tempo.date(3, 5, 2026), '2026년 6월 3일')
  assert.equal((KO as any).tempo.date(3, 5), '6월 3일')
  assert.deepEqual(testi.filter((x) => x.en && x.dove !== 'tempo.date' && JSON.stringify(valori(x.en)) !== JSON.stringify(valori(x.ko))).map((x) => `${x.dove}: ${x.ko}`), [])
})

test('no Korean text has a particle that depends on the value, a middle dot of its own, or «undefined»', () => {
  assert.deepEqual(testi.filter((x) => /[을를이가은는와과]\((?:을|를|이|가|은|는|와|과)\)|\(으\)로/.test(x.ko)).map((x) => x.dove), [])
  // Right after a value: 을/를, 은/는, 이/가, 과/와, 으로/로 would be wrong for half of the names.
  assert.deepEqual(testi.filter((x) => /@[A-F]@(?:<\/b>)?(?:을|를|은|는|이|가|과|와|으로|로)(?=[\s,.]|$)/.test(x.ko)).map((x) => `${x.dove}: ${x.ko}`), [])
  assert.deepEqual(testi.filter((x) => /undefined|NaN|\[object/.test(x.ko)).map((x) => x.dove), [])
  assert.deepEqual(testi.filter((x) => x.ko.includes('·') && !x.en.includes('·')).map((x) => x.dove), [])
})

// Left as in English on purpose: names, and the texts that leave the panel (they are saved, sent to a bot, or pasted in its chat).
const IN_INGLESE = new Set<string>(['gerarchia.levelOwner', 'gerarchia.levelLead', 'gerarchia.levelWorker', 'gerarchia.newLevelName', 'gerarchia.newTeamName', 'coda.answerText'])
test('no Korean text was left in English, but names and what goes to the bots', () => {
  for (const k of IN_INGLESE) {
    const x = testi.find((y) => y.dove === k)
    assert.ok(x && x.ko === x.en, k)
  }
  // The name of a setting is written as Orca shows it, from orca-plugin.json, which stays in English.
  const pulito = (s: string) => s.replaceAll('Bot that holds the queue', ' ').replace(/<[^>]*>/g, ' ').replace(/@[A-F]@/g, ' ')
  const uguali = testi.filter((x) => !IN_INGLESE.has(x.dove) && /[a-z]{3}/i.test(pulito(x.ko)) && !/[가-힣]/.test(x.ko))
  const NOMI = /^(?:regia|orca|claude|codex|home|pr|mr|cli|ctx|k|m|shell|github|git|worktree|docker|sandbox|json|opus|sonnet|haiku|fable|gpt|gemini|[^a-z]+)$/i
  assert.deepEqual(uguali.filter((x) => !pulito(x.ko).split(/[^a-z]+/i).filter(Boolean).every((p) => NOMI.test(p))).map((x) => `${x.dove}: ${x.ko}`), [])
  // No English sentence inside a Korean one: three lower-case words in a row.
  assert.deepEqual(testi.filter((x) => !IN_INGLESE.has(x.dove) && /\b[a-z]{2,} [a-z]{2,} [a-z]{2,}\b/.test(pulito(x.ko))).map((x) => `${x.dove}: ${x.ko}`), [])
  // And no Chinese.
  assert.deepEqual(testi.filter((x) => x.dove !== 'lingua.names.zh-CN' && x.dove !== 'lingua.head' && /[\u4e00-\u9fff]/.test(x.ko)).map((x) => x.dove), [])
})

test('Korean is a language of the panel: in the list, started from the system, kept by the worker', () => {
  assert.deepEqual([...LINGUE], ['en', 'zh-CN', 'ko'])
  for (const t of [EN, ZH, KO] as any[]) assert.deepEqual(Object.keys(t.lingua.names).sort(), [...LINGUE].sort())
  assert.ok(linguaValida('ko') && !linguaValida('kok'))
  for (const s of ['ko', 'ko-KR', 'ko_KR']) assert.equal(linguaDiSistema([s, 'en-US']), 'ko', s)
  assert.equal(linguaDiSistema(['en-US', 'ko-KR']), 'en')
  // Konkani starts with the same letters, and is another language.
  assert.equal(linguaDiSistema(['kok-IN']), 'en')
  assert.equal(linguaDiSistema(['zh-CN', 'ko']), 'zh-CN')
  assert.deepEqual(linguaSceltaDa({ lingua: 'ko', quando: 5 }), { lingua: 'ko', quando: 5 })
  assert.equal(linguaSceltaDa({ lingua: 'kok', quando: 5 }), null)
})

test('a count stands where the word says, and as before where it says nothing', () => {
  assert.equal(plurale(3, '에이전트 {n}개', '에이전트 {n}개'), '에이전트 3개')
  assert.equal(plurale(1, 'agent', 'agents'), '1 agent')
  assert.equal(plurale(2, 'agent', 'agents'), '2 agents')
  try {
    impostaLingua('ko')
    assert.equal((T as any).gerarchia.confirm(plurale(3, ...((T as any).n.message as [string, string]))), '메시지 3통 보내기')
  } finally {
    impostaLingua('en')
  }
})
