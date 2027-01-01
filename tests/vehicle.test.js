import { expect, test } from 'vitest'
import { cleanVehicle } from '../src/lib/vehicle.js'

test('a vehicle is saved with its plate in capitals and no stray spaces', () => {
  expect(cleanVehicle({ plate: ' lt 123 ab ', model: ' Corolla ', color: '' })).toEqual({ plate: 'LT 123 AB', model: 'Corolla', color: '' })
})
test('a vehicle without model or color can be edited', () => {
  expect(cleanVehicle({ plate: 'A', model: null })).toEqual({ plate: 'A', model: '', color: '' })
})
test('a vehicle without a plate is refused', () => expect(cleanVehicle({ plate: '  ', model: 'Corolla' })).toBeNull())
