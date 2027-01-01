import { expect, it } from 'vitest'
import { describe as inWords } from '../src/modules/activity/ui/describe.js'

const names = { vehicles: { v1: 'LT 123 AA' }, roles: { DRIVER: 'Chauffeur', SUPERVISOR: 'Superviseur' } }

it('a deleted record is recognisable', () => {
  expect(inWords({ tableName: 'inspections', record: { id: 'i', vehicleId: 'v1', driver: 'Jean', km: null, newCount: 0 }, previous: null }, names))
    .toEqual({ title: 'Contrôle : LT 123 AA', details: ['Chauffeur : Jean', 'Nouveaux dégâts : 0'] })
})
it('a change shows the old and the new value, and only what changed', () => {
  const record = { userId: 'u', fullName: 'Paul', roleKey: 'SUPERVISOR', isActive: true }
  expect(inWords({ tableName: 'profiles', record, previous: { roleKey: 'DRIVER' } }, names)).toEqual({ title: 'Compte : Paul', details: ['Rôle : Chauffeur → Superviseur'] })
  expect(inWords({ tableName: 'profiles', record, previous: { roleKey: null } }, names).details).toEqual(['Rôle : aucun → Superviseur'])
})
it('a table without a name on screen is still shown', () => {
  expect(inWords({ tableName: 'trips', record: { id: 't', city: 'Douala' }, previous: null }, names)).toEqual({ title: 'trips', details: ['city : Douala'] })
})
