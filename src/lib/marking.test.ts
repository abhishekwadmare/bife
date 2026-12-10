import { test } from 'node:test'
import assert from 'node:assert/strict'
import { highlight, keyWords, spotted } from './marking.ts'

test('keyWords keeps numbers and acronyms, drops filler', () => {
  assert.deepEqual(keyWords('HDD has moving parts (platters, arm), SSD has none'), ['hdd', 'moving', 'parts', 'platters', 'arm', 'ssd', 'none'])
  assert.ok(keyWords('Kilobyte: 1,024 bytes').includes('024'))
})

test('spotted matches word forms but not unrelated words', () => {
  assert.deepEqual(spotted('Converts AC mains power into DC', 'it converted the mains to dc'), ['converts', 'mains', 'dc'])
  assert.deepEqual(spotted('Copper line that carries signals', 'a wire'), [])
})

test('spotted needs numbers to match exactly', () => {
  assert.deepEqual(spotted('Cat 6 reaches 100 m', 'up to 100 metres'), ['100'])
  assert.deepEqual(spotted('Cat 6 reaches 100 m', 'up to 1000 metres'), [])
})

test('highlight marks matching words in the answer', () => {
  const parts = highlight('The PSU powers the board', ['P.S.U. supplies power'])
  assert.deepEqual(
    parts.filter((p) => p.hit).map((p) => p.text),
    ['PSU', 'powers'],
  )
})

test('number words match digits', () => {
  assert.deepEqual(spotted('The CPU has four cores in one chip', 'it has 4 cores'), ['4', 'cores'])
  assert.deepEqual(spotted('Uses 8 bits', 'eight bits'), ['8', 'bits'])
})
