import { test } from 'node:test'
import assert from 'node:assert/strict'
import { totalCapacityMinimum, locationCapacityMaximum, validCapacity } from '../src/features/warehouse/capacityRules.ts'
import { getVietnamTomorrowInput } from '../src/utils/vietnamTime.ts'

test('total capacity covers allocated sublocations and existing inventory', () => {
  assert.equal(totalCapacityMinimum(5500, 126000), 126000)
  assert.equal(validCapacity('50000', totalCapacityMinimum(5500, 126000)), false)
  assert.equal(validCapacity('100000', totalCapacityMinimum(5500, 50000)), true)
  assert.equal(validCapacity('50000', totalCapacityMinimum(5500, 50000)), true)
  assert.equal(validCapacity('10', totalCapacityMinimum(100, 0)), false)
})
test('location edits exclude their own old capacity and respect occupied stock', () => {
  const maximum = locationCapacityMaximum(50000, 126000, 100000)
  assert.equal(maximum, 24000)
  assert.equal(validCapacity('24000', 100, maximum), true)
  assert.equal(validCapacity('24000.001', 100, maximum), false)
  assert.equal(validCapacity('10', 100, maximum), false)
  assert.equal(locationCapacityMaximum(null, 12000), null)
  for (const invalid of ['0', '-1', '100.0001', 'NaN', 'Infinity', '1000000000000000']) assert.equal(validCapacity(invalid, 0), false)
})
test('tomorrow follows Vietnam date across UTC midnight and year boundaries', () => {
  assert.equal(getVietnamTomorrowInput(new Date('2026-12-02T16:59:59Z')), '2026-12-03')
  assert.equal(getVietnamTomorrowInput(new Date('2026-12-02T17:00:00Z')), '2026-12-04')
  assert.equal(getVietnamTomorrowInput(new Date('2026-12-31T16:59:59Z')), '2027-01-01')
})
