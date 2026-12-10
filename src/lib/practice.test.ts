import { test } from 'node:test'
import assert from 'node:assert/strict'
import { band } from './practice.ts'

test('bands follow the QQI cut-offs', () => {
  assert.deepEqual(band(24, 30), { pct: 80, name: 'Distinction' })
  assert.deepEqual(band(23, 30), { pct: 77, name: 'Merit' })
  assert.deepEqual(band(20, 30), { pct: 67, name: 'Merit' })
  assert.deepEqual(band(15, 30), { pct: 50, name: 'Pass' })
  assert.deepEqual(band(14, 30), { pct: 47, name: 'Not yet a pass' })
  assert.deepEqual(band(0, 0), { pct: 0, name: 'Not yet a pass' })
})
