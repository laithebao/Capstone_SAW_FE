import assert from 'node:assert/strict'
import test from 'node:test'
import { validProposedPrice } from '../src/features/warehouse-orders/weightLossPricing.ts'

test('manager price must be positive money with at most two decimal places', () => {
  for (const value of ['900000', '2900000', '0.01', '123.45']) assert.equal(validProposedPrice(value), true, value)
  for (const value of ['', '0', '-1', '1e3', 'NaN', 'Infinity', '0.001', '10000000000000000', '1,000']) assert.equal(validProposedPrice(value), false, value)
})
