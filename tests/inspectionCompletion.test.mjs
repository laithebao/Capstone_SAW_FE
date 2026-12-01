import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getInspectionCompletionIssues, isCriterionResultFilled, validateInspectionMeasurements } from '../src/utils/inspectionCompletion.ts'

const image = { fileUrl: 'https://example.invalid/evidence.jpg' }
const measurement = { temperatureC: 4.5, humidityPct: 85 }
const issues = (images = [], environmentLogs = [], criteriaResults = []) => getInspectionCompletionIssues({ images, environmentLogs, criteriaResults })

const criterion = (overrides = {}) => ({
  criterionCode: 'QC_TEST', criterionName: 'Tiêu chí kiểm định', criterionGroup: 'SENSORY',
  dataType: 'NUMBER', isRequired: false, numericValue: null, textValue: null, booleanValue: null,
  ...overrides,
})

test('every criterion in all groups blocks completion until saved, including optional criteria', () => {
  for (const isRequired of [true, false]) {
    const criteria = ['SENSORY', 'LAB', 'ENVIRONMENT'].map(criterionGroup => criterion({ criterionGroup, isRequired }))
    assert.deepEqual(issues([image], [measurement], criteria).map(issue => issue.tab), ['sensory', 'lab', 'environment'])
    criteria[0].numericValue = 0
    assert.deepEqual(issues([image], [measurement], criteria).map(issue => issue.tab), ['lab', 'environment'])
    for (const c of criteria) c.numericValue = -1.5
    assert.deepEqual(issues([image], [measurement], criteria), [])
    criteria[0].numericValue = null
    assert.deepEqual(issues([image], [measurement], criteria).map(issue => issue.tab), ['sensory'])
  }
})

test('criteria must contain a valid value of their own type; zero and false count as entered', () => {
  for (const c of [
    criterion(), criterion({ numericValue: NaN }), criterion({ numericValue: Infinity }),
    criterion({ textValue: 'wrong type' }), criterion({ numericValue: '0' }),
    criterion({ dataType: 'TEXT', textValue: '' }), criterion({ dataType: 'TEXT', textValue: '  ' }),
    criterion({ dataType: 'TEXT', numericValue: 1 }), criterion({ dataType: 'BOOLEAN', numericValue: 1 }),
    criterion({ dataType: 'BOOLEAN', booleanValue: 'false' }),
  ]) {
    assert.equal(isCriterionResultFilled(c), false)
    assert.equal(issues([image], [measurement], [c]).length, 1)
  }
  const filled = [
    criterion({ numericValue: 0 }), criterion({ dataType: 'TEXT', textValue: ' Có kết quả ' }),
    criterion({ dataType: 'BOOLEAN', booleanValue: false }), criterion({ dataType: 'BOOLEAN', booleanValue: true }),
  ]
  for (const c of filled) assert.equal(isCriterionResultFilled(c), true)
  assert.deepEqual(issues([image], [measurement], filled), [])
})

test('missing criteria identify the input tab and names, while evidence and measurements remain required', () => {
  const missing = [criterion({ criterionCode: 'CQ_01', criterionName: 'Màu sắc' }), criterion({ criterionCode: 'CQ_02', criterionName: 'Kích thước' })]
  const result = issues([], [], missing)
  assert.deepEqual(result.map(issue => issue.tab), ['sensory', 'images', 'temp_log'])
  assert.match(result[0].message, /2 tiêu chí cảm quan/)
  assert.match(result[0].message, /CQ_01 – Màu sắc/)
  assert.match(result[0].message, /CQ_02 – Kích thước/)
})

test('completion requires both saved evidence and a complete temperature/humidity log', () => {
  assert.deepEqual(issues().map(issue => issue.tab), ['images', 'temp_log'])
  assert.deepEqual(issues([image]).map(issue => issue.tab), ['temp_log'])
  assert.deepEqual(issues([], [measurement]).map(issue => issue.tab), ['images'])
  assert.deepEqual(issues([image], [measurement]), [])
  assert.deepEqual(issues([{ fileUrl: ' ' }], [measurement]).map(issue => issue.tab), ['images'])
  // Removing the final uploaded image must block completion again.
  assert.equal(issues([], [measurement]).length, 1)
})

test('partial or invalid logs cannot satisfy completion; zero and negative temperature remain valid', () => {
  for (const log of [
    { temperatureC: 4, humidityPct: null },
    { temperatureC: null, humidityPct: 85 },
    { temperatureC: NaN, humidityPct: 85 },
    { temperatureC: Infinity, humidityPct: 85 },
    { temperatureC: 4, humidityPct: NaN },
    { temperatureC: 4, humidityPct: Infinity },
    { temperatureC: 4, humidityPct: -1 },
    { temperatureC: 4, humidityPct: 101 },
  ]) assert.equal(issues([image], [log])[0]?.tab, 'temp_log')
  assert.equal(issues([image], [{ temperatureC: 4, humidityPct: null }, { temperatureC: null, humidityPct: 85 }]).length, 1)
  for (const temperatureC of [0, -4.5]) {
    for (const humidityPct of [0, 100]) {
      assert.deepEqual(issues([image], [{ temperatureC, humidityPct }]), [])
    }
  }
  assert.deepEqual(issues([image], [{ temperatureC: 4, humidityPct: null }, measurement]), [])
})

test('measurement entry requires both finite numbers and humidity from zero through one hundred', () => {
  for (const [temperature, humidity] of [['', '85'], [' ', '85'], ['4', ''], ['4', ' '], ['invalid', '85'], ['Infinity', '85'], ['4', 'NaN'], ['4', 'Infinity'], ['4', '-0.1'], ['4', '100.1']]) {
    assert.ok(validateInspectionMeasurements(temperature, humidity))
  }
  for (const [temperature, humidity] of [['0', '0'], ['-4.5', '100'], ['4.123', '85.456']]) {
    assert.equal(validateInspectionMeasurements(temperature, humidity), null)
  }
})
