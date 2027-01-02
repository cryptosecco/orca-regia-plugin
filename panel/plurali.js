// Quale forma di una parola va con un numero. La regola la dice la lista stessa, perché ogni tabella (testi*.js) scrive
// le forme della sua lingua:
//   due forme  `[una, tante]`          inglese; in cinese sono uguali
//   tre forme  `[una, poche, tante]`   russo: 1, 21, 101 · 2-4, 22-24 · 0, 5-20, 25-30, 111-114
// Una parola che non cambia col numero si può dare da sola.

/** La forma di `forme` che va con `n`, senza il numero: `forma(5, 'agent', 'agents')` è «agents». */
export function forma(n, ...forme) {
  if (forme.length < 3) return n === 1 ? forme[0] : (forme[1] ?? forme[0])
  const decine = n % 100, unita = n % 10
  if (decine > 10 && decine < 20) return forme[2]
  return unita === 1 ? forme[0] : unita > 1 && unita < 5 ? forme[1] : forme[2]
}
/** Il numero con la sua parola: «1 agent», «5 agents», «2 агента». Si usa così: `plurale(n, ...T.n.agent)`. */
export const plurale = (n, ...forme) => `${n} ${forma(n, ...forme)}`
