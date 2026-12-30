import { VERSION } from '../../version.js'
import { uuid } from '../../lib/uuid.js'
import { AppError } from '../shared/errors.js'
import { fromRow } from '../remittances/adapters/mapping.js'

// PostgREST says "I do not know this table": the site is newer than the database.
const MISSING_TABLE = ['PGRST205', '42P01']

const ok = ({ data, error }) => {
  if (!error) return data
  // Triggers raise business codes such as LAST_ADMIN as the message.
  const code = /^[A-Z_]{4,40}$/.test(error.message ?? '') ? error.message
    : error.code === '42501' ? 'FORBIDDEN'
    : error.code === '23505' ? 'CONFLICT'
    : MISSING_TABLE.includes(error.code) ? 'NOT_INSTALLED'
    : /fetch|network|load failed/i.test(error.message ?? '') ? 'NETWORK'
    : 'INTERNAL'
  throw new AppError(code, error.message, { dbCode: error.code })
}

/** Reads go straight to the tables, filtered by row level security. Sensitive writes go to the server function. */
export function supabaseBackend(sb) {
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

  return {
    async me() {
      const id = await uid()
      const profile = ok(await sb.from('profiles').select('*').eq('user_id', id).maybeSingle())
      const granted = profile?.role_key ? ok(await sb.from('role_permissions').select('permission').eq('role_key', profile.role_key)) : []
      return {
        id, name: profile?.full_name || profile?.email || '', roleKey: profile?.role_key ?? null,
        isActive: profile?.is_active ?? false, permissions: granted.map((g) => g.permission),
      }
    },

    access: {
      async overview() {
        const [roles, granted, profiles] = await Promise.all([
          sb.from('roles').select('*').order('created_at').order('key').then(ok),
          sb.from('role_permissions').select('*').then(ok),
          sb.from('profiles').select('*').order('full_name').then(ok),
        ])
        return { roles, granted, profiles }
      },
      grant: (role, permissions) =>
        sb.from('role_permissions').upsert(permissions.map((permission) => ({ role_key: role, permission })), { ignoreDuplicates: true }).then(ok),
      revoke: (role, permission) => sb.from('role_permissions').delete().match({ role_key: role, permission }).then(ok),
      createRole: (key, label) => sb.from('roles').insert({ key, label }).then(ok),
      deleteRole: (key) => sb.from('roles').delete().eq('key', key).then(ok),
      updateProfile: (id, patch) => sb.from('profiles').update(patch).eq('user_id', id).then(ok),
      createAccount: (command) => call('accounts/create', command),
      setPassword: (userId, password) => call('accounts/set-password', { userId, password }),
    },

    drivers: {
      list: () => sb.from('drivers').select('*').order('full_name').then(ok),
      save: ({ id, ...row }) => (id ? sb.from('drivers').update(row).eq('id', id) : sb.from('drivers').insert(row)).then(ok),
    },

    remittances: {
      async list({ status, limit = 100 } = {}) {
        let q = sb.from('remittances').select('*').order('signed_at', { ascending: false }).limit(limit)
        if (status) q = q.eq('status', status)
        return ok(await q).map(fromRow)
      },
      get: async (id) => fromRow(ok(await sb.from('remittances').select('*').eq('id', id).maybeSingle())),
      events: (id) => sb.from('remittance_events').select('*').eq('remittance_id', id).order('id').then(ok),
      fileUrls: signedUrls('remittances'),
      send: ({ photo, signature, ...command }) => call('remittances/send', command, { photo, signature }),
      receive: ({ photo, ...command }) => call('remittances/receive', command, { photo }),
      cancel: (command) => call('remittances/cancel', command),
    },

    incidents: {
      list: () => sb.from('incidents').select('*').order('created_at', { ascending: false }).limit(200).then(ok),
      async report({ id, ...row }, blobs) {
        const me = await uid()
        const photos = blobs.map((_, i) => `${me}/${id}/${i + 1}.jpg`)
        for (const [i, blob] of blobs.entries()) {
          const { error } = await sb.storage.from('incidents').upload(photos[i], blob, { contentType: 'image/jpeg' })
          // Already there: an earlier attempt was cut after the upload.
          if (error && String(error.statusCode) !== '409') ok({ error })
        }
        ok(await sb.from('incidents').insert({ id, ...row, photos }))
      },
      resolve: (id, resolution) => sb.from('incidents').update({ status: 'RESOLVED', resolution }).eq('id', id).then(ok),
      photoUrls: signedUrls('incidents'),
    },

    errors: {
      list: () => sb.from('error_logs').select('*').order('created_at', { ascending: false }).limit(200).then(ok),
      resolve: (ids) => sb.from('error_logs').update({ resolved_at: new Date().toISOString() }).in('id', ids).then(ok),
      report: async (entry) => ((await uid()) ? ok(await sb.from('error_logs').insert({ ...entry, app_version: VERSION })) : Promise.reject(new Error('signed out'))),
    },
  }
}
