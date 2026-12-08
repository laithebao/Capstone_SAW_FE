import test from 'node:test'
import assert from 'node:assert/strict'
import { validQuantity, purchaseTotal, initialQuantity } from '../src/features/distributor-orders/weightPurchase.ts'

test('MOQ and MAX preserve a decimal tail without forcing it onto a 100kg purchase', () => {
  assert.equal(initialQuantity(312.375),100)
  for (const quantity of [100,200,300,312.375]) assert.equal(validQuantity(quantity,312.375),true)
  for (const quantity of [0,50,112,312,400,100.0001,NaN,Infinity]) assert.equal(validQuantity(quantity,312.375),false)
  assert.equal(validQuantity(12.375,12.375),true)
  assert.equal(validQuantity(12,12.375),false)
  assert.equal(validQuantity(0.001,0.001),true)
})
test('line totals use a price per 100kg and round only after calculating decimal weight', () => {
  assert.equal(purchaseTotal(100,1000000),1000000)
  assert.equal(purchaseTotal(12.375,1000000),123750)
  assert.equal(purchaseTotal(0.001,500),0.01)
  assert.equal(purchaseTotal(85.005,1000.05),850.09)
  assert.equal(purchaseTotal(50.001,1000000),500010)
})
