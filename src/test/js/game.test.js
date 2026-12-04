// Unit tests for the game breaks in src/main/resources/static/game.js (ticket #48).
// Run: node --test "src/test/js/*.test.js"  (Forge runs it in node:22-alpine, see .forge/compose.yml service "test-js")
const test = require('node:test')
const assert = require('node:assert')
const path = require('node:path')
const game = require(path.join(__dirname, '../../main/resources/static/game.js'))

const mk = n => Array.from({ length: n }, (_, i) => ({ id: i, word: 'w' + i, translation: 't' + i }))
const lower = list => list.map(s => s.toLowerCase())

test('a game break is offered every 15 words and there are several games', () => {
  assert.strictEqual(game.GAME_EVERY, 15)
  assert.deepStrictEqual(game.GAMES, ['balloon', 'memory', 'scramble', 'blitz'])
})

test('balloon rounds ask the focus words with distinct options', () => {
  const all = mk(20), focus = all.slice(0, 15)
  const rounds = game.buildGameRounds(focus, all, false)
  assert.strictEqual(rounds.length, 8)
  assert.strictEqual(new Set(rounds.map(r => r.question)).size, 8)
  rounds.forEach(r => {
    assert.strictEqual(r.options.length, 4)
    assert.ok(r.options.includes(r.answer))
    assert.strictEqual(new Set(lower(r.options)).size, 4)
    assert.ok(focus.some(w => w.word === r.question && w.translation === r.answer))
  })
})

test('balloon rounds work reversed, repeat few words and need two answers', () => {
  const rev = game.buildGameRounds(mk(5), mk(5), true)
  assert.ok(rev[0].question.startsWith('t') && rev[0].answer.startsWith('w'))
  const few = game.buildGameRounds(mk(2), mk(2), false)
  assert.strictEqual(few.length, 8)
  few.forEach(r => assert.strictEqual(r.options.length, 2))
  assert.deepStrictEqual(game.buildGameRounds(mk(1), mk(1), false), [])
  assert.deepStrictEqual(game.buildGameRounds([{ word: 'a', translation: 'X' }, { word: 'b', translation: 'x' }], [], false), [])
  assert.strictEqual(game.buildGameRounds([], mk(5), false).length, 8)
})

test('faster shots give more points', () => {
  assert.strictEqual(game.pointsFor(0), 20)
  assert.strictEqual(game.pointsFor(7000), 10)
  assert.strictEqual(game.pointsFor(99999), 10)
})

test('memory pairs have distinct card texts and prefer the focus words', () => {
  const all = mk(20), focus = all.slice(0, 8)
  const pairs = game.buildMemoryPairs(focus, all, false)
  assert.strictEqual(pairs.length, 6)
  const texts = lower(pairs.flatMap(p => [p.question, p.answer]))
  assert.strictEqual(new Set(texts).size, 12)
  pairs.forEach(p => assert.ok(focus.some(w => w.word === p.question)))
  // duplicate texts are skipped, fewer than 3 pairs means not playable
  const dup = [{ word: 'a', translation: 'b' }, { word: 'b', translation: 'c' }, { word: 'A', translation: 'd' }, { word: 'e', translation: 'e' }]
  assert.deepStrictEqual(game.buildMemoryPairs(dup, dup, false), [])
  assert.strictEqual(game.buildMemoryPairs(mk(3), mk(3), false).length, 3)
})

test('scramble letters are shuffled and keep all letters except spaces', () => {
  const letters = game.scrambleLetters('ice cream')
  assert.strictEqual(letters.length, 8)
  assert.deepStrictEqual(letters.slice().sort(), Array.from('icecream').sort())
  assert.notStrictEqual(letters.join(''), 'icecream')
  assert.deepStrictEqual(game.scrambleLetters('aa'), ['a', 'a'])
})

test('scramble rounds use short answers only', () => {
  const words = [
    { word: 'Haus', translation: 'house' },
    { word: 'Eis', translation: 'ice cream' },
    { word: 'lang', translation: 'a very very long translation' },
    { word: 'x', translation: 'y' }
  ]
  const rounds = game.buildScrambleRounds(words, words, false)
  assert.deepStrictEqual(rounds.map(r => r.answer).sort(), ['house', 'ice cream'])
  assert.strictEqual(game.buildScrambleRounds(mk(20), mk(20), false).length, 5)
  assert.deepStrictEqual(game.buildScrambleRounds([words[0]], [words[0]], false), [])
})

test('blitz cards are right or show another translation', () => {
  const rounds = game.buildBlitzRounds(mk(15), mk(20), false)
  assert.strictEqual(rounds.length, 60)
  rounds.forEach(r => {
    if (r.isTrue) assert.strictEqual(r.shown, r.answer)
    else assert.notStrictEqual(r.shown.toLowerCase(), r.answer.toLowerCase())
  })
  assert.ok(rounds.some(r => r.isTrue) && rounds.some(r => !r.isTrue))
  assert.deepStrictEqual(game.buildBlitzRounds(mk(1), mk(1), false), [])
})

test('games take turns and unsuitable games are skipped', () => {
  const words = mk(15)
  assert.strictEqual(game.pickGame(words, words, false, 0).game.id, 'balloon')
  assert.strictEqual(game.pickGame(words, words, false, 1).game.id, 'memory')
  assert.strictEqual(game.pickGame(words, words, false, 3).game.id, 'blitz')
  assert.strictEqual(game.pickGame(words, words, false, 4).game.id, 'balloon')
  // two words: no memory (needs 3 pairs) – the turn goes on to the scramble game
  const two = [{ word: 'Haus', translation: 'house' }, { word: 'Hund', translation: 'dog' }]
  assert.strictEqual(game.pickGame(two, two, false, 1).game.id, 'scramble')
  assert.strictEqual(game.pickGame(mk(1), mk(1), false, 0), null)
})
