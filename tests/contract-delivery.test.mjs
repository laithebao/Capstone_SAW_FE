import test from 'node:test'
import assert from 'node:assert/strict'
import { declarationQuantityError } from '../src/features/supply-contracts/contractDelivery.ts'
import { declareBatchSchema } from '../src/features/supplier/schemas/supplierBatchSchema.ts'

const contract={contractMode:'PREHARVEST_V2',deliveryQuantityKg:1000,remainingQuantityKg:1000,quantityTolerancePercent:10}
test('below tolerance needs approved evidence; an approval changes the target to the exact approved quantity',()=>{
 assert.equal(declarationQuantityError(contract,900),null)
 assert.match(declarationQuantityError(contract,899.999),/chấp thuận/)
 const approved={...contract,approvedDeliveryQuantityKg:500,remainingQuantityKg:500}
 assert.equal(declarationQuantityError(approved,500),null)
 assert.match(declarationQuantityError(approved,499),/500/)
 assert.match(declarationQuantityError(approved,501),/500/)
 assert.equal(declarationQuantityError({...contract,quantityTolerancePercent:15},850),null)
 assert.match(declarationQuantityError({...contract,quantityTolerancePercent:15},849.999),/chấp thuận/)
})
test('empty/NaN declared quantity produces a Vietnamese validation message rather than Zod internals',()=>{
 const result=declareBatchSchema.safeParse({declaredQuantity:NaN})
 assert.equal(result.success,false)
 const message=result.error.issues.find(issue=>issue.path[0]==='declaredQuantity').message
 assert.match(message,/Vui lòng nhập/)
 assert.doesNotMatch(message,/NaN|Invalid input|expected number/)
})
