import { fail } from '../../shared/errors.js'

// The catalogue of actions is code: each entry is enforced somewhere (use case or RLS policy).
// Which role holds which action is data: the administrator edits it in the app.
// Keep in sync with supabase/remittances.sql (tests/permissions.test.js checks it).
export const PERMISSIONS = [
  'vehicle.read',
  'vehicle.manage',
  'inspection.read',
  'inspection.create',
  'inspection.delete',
  'driver.manage',
  'driver.manage.all',
  'remittance.read.own',
  'remittance.read.all',
  'remittance.send',
  'remittance.receive',
  'remittance.cancel',
  'incident.report',
  'incident.handle',
  'incident.read.all',
  'event.read',
  'error.read',
  'access.manage',
]

// Holding the key is pointless without the listed ones: the UI ticks them together.
export const REQUIRES = {
  'vehicle.manage': ['vehicle.read', 'inspection.read'],
  'inspection.read': ['vehicle.read'],
  'inspection.create': ['inspection.read', 'vehicle.read'],
  'inspection.delete': ['inspection.read', 'vehicle.read'],
  'remittance.send': ['remittance.read.own'],
  'remittance.receive': ['remittance.read.all'],
  'remittance.cancel': ['remittance.read.all'],
  'event.read': ['remittance.read.all'],
}

// Starting point only. Once installed, the database is the source of truth.
export const DEFAULT_ROLES = {
  ADMIN: /* @__PURE__ */ PERMISSIONS.filter((p) => !['remittance.send', 'remittance.receive'].includes(p)),
  SUPERVISOR: [
    'vehicle.read', 'vehicle.manage', 'inspection.read', 'inspection.create', 'inspection.delete',
    'driver.manage', 'remittance.read.own', 'remittance.send', 'incident.report', 'incident.handle',
  ],
  TREASURER: ['remittance.read.own', 'remittance.read.all', 'remittance.receive', 'incident.handle', 'incident.read.all'],
  DRIVER: ['vehicle.read', 'remittance.read.own', 'incident.report', 'incident.handle'],
}

export const can = (actor, permission) => Boolean(actor?.isActive && actor.permissions?.includes(permission))

export function assertCan(actor, permission) {
  if (!can(actor, permission)) fail('FORBIDDEN', `Missing permission: ${permission}`, { permission })
}
