import { test } from 'node:test'
import assert from 'node:assert/strict'
import { firstLetters, overlap } from './lib/text.mjs'
import { draftKeyword, leakedWords } from './lib/hints.mjs'

test('firstLetters keeps the first letter of each word', () => {
  assert.equal(firstLetters('Power Supply Unit.'), 'P____ S_____ U___')
  assert.equal(firstLetters('VGA (Video Graphics Array).'), 'V__')
  assert.equal(firstLetters('A copper (metal) line on the board'), 'A c_____')
})

test('leakedWords finds answer words in a nudge', () => {
  const q = { q: 'What does P.S.U. stand for?', points: [{ text: 'Power Supply Unit', marks: 1 }] }
  assert.deepEqual(leakedWords('Think about the power cable', q), ['power'])
  assert.deepEqual(leakedWords('Each letter stands for one word.', q), [])
})

test('draftKeyword uses a new label, or the first content words', () => {
  assert.equal(draftKeyword('Data bus: carries data', 'Name the three buses'), 'Data bus')
  assert.equal(draftKeyword('Fetch: the next instruction is copied', 'Describe the fetch stage'), 'next instruction copied')
})

test('overlap: one-word questions only match short paper questions', () => {
  assert.equal(overlap('What does P.S.U. stand for?', 'What does the term P.S.U. refer to?'), 1)
  assert.equal(overlap('What is a bus?', 'Give one factor that determines the speed of data transfer of a bus.'), 0)
})
