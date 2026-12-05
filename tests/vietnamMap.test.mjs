import assert from 'node:assert/strict'
import test from 'node:test'
import { VIETNAM_MAP_BOUNDS, VIETNAM_MAP_CENTER, withinVietnamMap } from '../src/utils/vietnamMap.ts'

test('Vietnam viewport includes domestic mainland and offshore delivery locations', () => {
  for (const point of [[21.03, 105.85], [16.05, 108.20], [10.78, 106.70], [10.22, 103.96], [8.65, 106.60], [10.8, 114.0]]) {
    assert.equal(withinVietnamMap(...point), true)
  }
  assert.equal(withinVietnamMap(...VIETNAM_MAP_CENTER), true)
  assert.deepEqual(VIETNAM_MAP_BOUNDS, [[6, 101], [24, 118]])
})
test('Worldwide locations and invalid coordinates cannot move the delivery map', () => {
  for (const point of [[48.85, 2.35], [35.68, 139.69], [1.35, 103.82], [90, 0], [NaN, 106], [16, Infinity]]) {
    assert.equal(withinVietnamMap(...point), false)
  }
})
