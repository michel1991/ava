import { VERSION } from '../../version.js'
import { uuid } from '../../lib/uuid.js'
import { AppError, fail } from '../shared/errors.js'
import { openTables, renameKeys, toCamel } from '../shared/database.js'
import { insertOnce, photoSender } from '../shared/resend.js'
import { BUCKETS } from '../shared/schema.js'
import { can } from '../access/domain/permissions.js'
import { settlesExpenses, tasksFor } from '../tasks/domain/tasks.js'

// PostgREST says "I do not know this table", or this column: the site is newer than the database.
const MISSING = ['PGRST205', '42P01', 'PGRST204', '42703']

const ok = ({ data, error }) => {
  if (!error) return data
  // Triggers raise business codes such as LAST_ADMIN as the message.
  const code = /^[A-Z_]{4,40}$/.test(error.message ?? '') ? error.message
    : error.code === '42501' ? 'FORBIDDEN'
    : error.code === '23505' ? 'CONFLICT'
    : MISSING.includes(error.code) ? 'NOT_INSTALLED'
    : /fetch|network|load failed/i.test(error.message ?? '') ? 'NETWORK'
    : 'INTERNAL'
  throw new AppError(code, error.message, { dbCode: error.code })
}

/** The script of supabase/updates has not been run yet: nothing to show, and the rest of the page stays readable. */
const beforeScript = (e) => (e.code === 'NOT_INSTALLED' ? [] : Promise.reject(e))

/** @template {keyof import('../shared/database.js').Tables} T @typedef {Partial<import('../shared/database.js').Row<T>>} Data */

/** Reads go straight to the tables, filtered by row level security. Sensitive writes go to the server function. */
export function supabaseBackend(sb) {
  const tables = openTables(sb, ok)
  const uid = async () => (await sb.auth.getSession()).data.session?.user.id

  async function call(route, command, files = {}) {
    const requestId = uuid()
    const form = new FormData()
    form.append('data', JSON.stringify(command))
    for (const [name, file] of Object.entries(files)) form.append(name, file, name)
    const { data, error } = await sb.functions.invoke(`api/${route}`, { body: form, headers: { 'x-request-id': requestId } })
    if (!error) return data.data
    if (!error.context?.json) throw new AppError('NETWORK', error.message, { requestId, route })
    const body = await error.context.json().catch(() => null)
    const code = body?.error?.code ?? (error.context.status === 404 ? 'FUNCTION_MISSING' : 'INTERNAL')
    throw new AppError(code, `${route}: ${code}`, { ...body?.error?.details, requestId, route, status: error.context.status })
  }

  const signedUrls = (bucket) => async (paths) => {
    const list = [...new Set(paths.filter(Boolean))]
    if (!list.length) return {}
    const rows = ok(await sb.storage.from(bucket).createSignedUrls(list, 3600))
    return Object.fromEntries(rows.filter((r) => r.signedUrl).map((r) => [r.path, r.signedUrl]))
  }

  const sendIncidentPhoto = photoSender(async (path, blob) =>
    ok(await sb.storage.from(BUCKETS.incidents).upload(path, blob, { contentType: 'image/jpeg' })))

  return {
    async me() {
      const id = await uid()
      const profile = await tables.profiles.get({ userId: id })
      const granted = profile?.roleKey ? await tables.rolePermissions.list({ fields: ['permission'], where: { roleKey: profile.roleKey } }) : []
      return {
        id, name: profile?.fullName || profile?.email || '', roleKey: profile?.roleKey ?? null,
        isActive: profile?.isActive ?? false, permissions: granted.map((g) => g.permission),
      }
    },

    access: {
      async overview() {
        const [roles, granted, profiles] = await Promise.all([
          tables.roles.list({ orderBy: ['createdAt', 'key'] }),
          tables.rolePermissions.list(),
          tables.profiles.list({ orderBy: ['fullName'] }),
        ])
        return { roles, granted, profiles }
      },
      grant: (roleKey, permissions) =>
        tables.rolePermissions.upsert(permissions.map((permission) => ({ roleKey, permission })), { ignoreDuplicates: true }),
      revoke: (roleKey, permission) => tables.rolePermissions.remove({ roleKey, permission }),
      createRole: (key, label) => tables.roles.insert({ key, label }),
      deleteRole: (key) => tables.roles.remove({ key }),
      /** @param {string} userId @param {Data<'profiles'>} patch */
      updateProfile: (userId, patch) => tables.profiles.update({ userId }, patch),
      createAccount: (command) => call('accounts/create', command),
      setPassword: (userId, password) => call('accounts/set-password', { userId, password }),
    },

    activity: {
      /** @param {{ action?: string, before?: number, limit?: number }} [options] `before`: the last id already shown */
      async list({ action, before, limit = 100 } = {}) {
        const rows = await tables.activityLog.list({ where: action ? { action } : {}, newestBy: 'id', before, limit })
        // `record` and `previous` hold columns of other tables.
        return rows.map((r) => ({ ...r, record: renameKeys(r.record, toCamel), previous: renameKeys(r.previous, toCamel) }))
      },
    },

    drivers: {
      list: () => tables.drivers.list({ orderBy: ['fullName'] }),
      /** @param {Data<'drivers'>} driver */
      save: ({ id, ...driver }) => (id ? tables.drivers.update({ id }, driver) : tables.drivers.insert(driver)),
    },

    remittances: {
      /** @param {{ status?: string[], limit?: number }} [options] */
      list: ({ status, limit = 100 } = {}) =>
        tables.remittances.list({ where: status ? { status } : {}, newestBy: 'signedAt', limit }),
      get: (id) => tables.remittances.get({ id }),
      events: (remittanceId) => tables.remittanceEvents.list({ where: { remittanceId }, orderBy: ['id'] }),
      fileUrls: signedUrls(BUCKETS.remittances),
      send: ({ photo, signature, ...command }) => call('remittances/send', command, { photo, signature }),
      receive: ({ photo, ...command }) => call('remittances/receive', command, { photo }),
      cancel: (command) => call('remittances/cancel', command),
    },

    tasks: {
      // Asked again and again (TASKS_REFRESH_MINUTES): only the rows that can matter to this person. tasksFor() then decides.
      /** @param {import('../tasks/domain/tasks.js').Actor} me */
      async list(me) {
        const driver = await tables.drivers.get({ userId: me.id })
        const [waiting, sent, driven, cancelled, open, reported, expenses] = await Promise.all([
          can(me, 'remittance.receive') || can(me, 'remittance.cancel') ? tables.remittances.list({ where: { status: 'SENT' }, orderBy: ['signedAt'], limit: 200 }) : [],
          tables.remittances.list({ where: { supervisorId: me.id, status: 'RECEIVED' }, newestBy: 'signedAt', limit: 50 }),
          driver ? tables.remittances.list({ where: { driverId: driver.id, status: 'RECEIVED' }, newestBy: 'signedAt', limit: 50 }) : [],
          // By date of cancellation: a remittance can be cancelled long after it was signed.
          tables.remittances.list({ where: { status: 'CANCELLED' }, newestBy: 'cancelledAt', limit: 50 }),
          can(me, 'incident.handle') ? tables.incidents.list({ where: { status: 'OPEN' }, orderBy: ['createdAt'], limit: 200 }) : [],
          tables.incidents.list({ where: { reporterId: me.id }, newestBy: 'createdAt', limit: 50 }),
          settlesExpenses(me) ? tables.incidentEvents.list({ where: { toRefund: true, settledAt: null }, orderBy: ['createdAt'], limit: 200 }).catch(beforeScript) : [],
        ])
        return tasksFor({ ...me, driverId: driver?.id }, [...waiting, ...sent, ...driven, ...cancelled], [...open, ...reported], expenses)
      },
    },

    incidents: {
      list: () => tables.incidents.list({ newestBy: 'createdAt', limit: 200 }),
      get: (id) => tables.incidents.get({ id }),
      /** @param {Data<'incidents'>} incident @param {Blob[]} blobs */
      async report({ id, ...incident }, blobs) {
        const me = await uid()
        const photos = []
        for (const [i, blob] of blobs.entries()) photos.push(await sendIncidentPhoto(`${me}/${id}`, i + 1, blob))
        await insertOnce({ id, ...incident, photos }, ['kind', 'vehicleId', 'description', 'photos'], {
          insert: (row) => tables.incidents.insert(row),
          find: (key) => tables.incidents.get({ id: key }),
        })
      },
      events: (incidentId) => tables.incidentEvents.list({ where: { incidentId }, orderBy: ['createdAt'] })
        .catch(beforeScript),
      /** `handlerId`: who had it on the screen. Two people who tap at the same time do not both get it. @param {Data<'incidents'>} incident */
      async take({ id, handlerId }) {
        const me = await uid()
        const taken = await tables.incidents.update({ id, status: 'OPEN', handlerId: handlerId ?? null }, { handlerId: me }, 'maybeSingle')
        // Nothing changed, but it is already mine: the first try went through and only its answer was lost.
        if (!taken && (await tables.incidents.get({ id }))?.handlerId !== me) fail('ALREADY_TAKEN')
      },
      /** @param {Data<'incidentEvents'>} note @param {Blob|null} [blob] */
      async addNote({ id, incidentId, body, amount = null, toRefund = false }, blob) {
        const photo = blob ? await sendIncidentPhoto(`${await uid()}/${incidentId}`, 'note', blob) : null
        await insertOnce({ id, incidentId, body, amount, toRefund, photo }, ['incidentId', 'body', 'amount', 'toRefund', 'photo'], {
          insert: (row) => tables.incidentEvents.insert(row),
          find: (key) => tables.incidentEvents.get({ id: key }),
        })
      },
      /** An expense of someone else. The database writes who and when, and refuses a second time. @param {string} id @param {string} comment */
      async settle(id, comment) {
        if (!(await tables.incidentEvents.update({ id }, { settledComment: comment }, 'maybeSingle'))) fail('FORBIDDEN')
      },
      resolve: (id, resolution) => tables.incidents.update({ id }, { status: 'RESOLVED', resolution }),
      photoUrls: signedUrls(BUCKETS.incidents),
    },

    errors: {
      list: () => tables.errorLogs.list({ newestBy: 'createdAt', limit: 200 }),
      resolve: (ids) => tables.errorLogs.update({ id: ids }, { resolvedAt: new Date().toISOString() }),
      /** @param {Data<'errorLogs'>} entry */
      async report(entry) {
        if (!(await uid())) throw new Error('signed out')
        // An error kept on the phone by an older version still says `user_agent`.
        await tables.errorLogs.insert({ ...renameKeys(entry, toCamel), appVersion: VERSION })
      },
    },
  }
}
