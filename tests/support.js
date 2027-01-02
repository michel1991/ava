import { AppError } from '../src/modules/shared/errors.js'
import { DEFAULT_ROLES } from '../src/modules/access/domain/permissions.js'
import { webCrypto } from '../src/modules/shared/runtime.js'
import { makeRemittanceUseCases } from '../src/modules/remittances/application/index.js'

export const NOW = new Date('2027-01-10T12:00:00Z')
export const ID = '11111111-1111-4111-8111-111111111111'
export const jpeg = (n = 1) => new Blob([new Uint8Array([0xff, 0xd8, 0xff, n])], { type: 'image/jpeg' })
export const png = () => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1])], { type: 'image/png' })
export const person = (id, role, extra = {}) => ({ id, name: id, isActive: true, permissions: DEFAULT_ROLES[role], ...extra })

export function world({ people = [person('sup', 'SUPERVISOR'), person('tre', 'TREASURER'), person('adm', 'ADMIN'), person('dri', 'DRIVER')], failOn = {} } = {}) {
  const rows = new Map()
  const files = new Map()
  const drivers = new Map([
    ['d1', { id: 'd1', fullName: 'Jean', supervisorId: 'sup', userId: 'dri', isActive: true }],
    ['d2', { id: 'd2', fullName: 'Off', supervisorId: 'sup', userId: null, isActive: false }],
    ['d3', { id: 'd3', fullName: 'Other', supervisorId: 'sup2', userId: null, isActive: true }],
  ])
  const ports = {
    clock: { now: () => NOW },
    crypto: webCrypto,
    directory: { actor: async (id) => people.find((p) => p.id === id) ?? null, driver: async (id) => drivers.get(id) ?? null },
    evidence: {
      put: async (p, f) => void files.set(p, f),
      remove: async (ps) => ps.forEach((p) => files.delete(p)),
    },
    repository: {
      findById: async (id) => rows.get(id) ?? null,
      async insert(r) {
        if (failOn.insertBefore) throw new Error('db down')
        if (rows.has(r.id)) throw new AppError('CONFLICT')
        rows.set(r.id, r)
        if (failOn.insertAfter) throw new Error('answer lost')
        return r
      },
      async saveIf(status, r) {
        if (rows.get(r.id)?.status !== status) return null
        rows.set(r.id, r)
        return r
      },
    },
  }
  return { rows, files, ports, ...makeRemittanceUseCases(ports) }
}
export const sendCommand = (extra = {}) => ({
  id: ID, driverId: 'd1', businessDate: '2027-01-10', declaredAmount: 25000, consent: true, photo: jpeg(), signature: png(), ...extra,
})
