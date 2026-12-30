import { AppError, fail } from '../../shared/errors.js'
import { unwrap } from '../../shared/supabase.js'

// Server-side adapters: `db` holds the service key.

/** @returns {import('../../remittances/application/ports.js').Directory} */
export const supabaseDirectory = (db) => ({
  async actor(userId) {
    const p = unwrap(await db.from('profiles').select('user_id, full_name, email, is_active, role_key').eq('user_id', userId).maybeSingle())
    if (!p) return null
    const granted = p.role_key ? unwrap(await db.from('role_permissions').select('permission').eq('role_key', p.role_key)) : []
    return { id: p.user_id, name: p.full_name || p.email || '', isActive: p.is_active, permissions: granted.map((g) => g.permission) }
  },
  async driver(id) {
    if (!/^[0-9a-f-]{36}$/i.test(id ?? '')) return null
    const d = unwrap(await db.from('drivers').select('*').eq('id', id).maybeSingle())
    return d && { id: d.id, fullName: d.full_name, supervisorId: d.supervisor_id, userId: d.user_id, isActive: d.is_active }
  },
})

/** @returns {import('../application/accounts.js').IdentityProvider} */
export const supabaseIdentity = (db) => ({
  async createAccount({ email, password, fullName, roleKey }) {
    // Checked first: an account created without a valid role would block its own e-mail address.
    if (!unwrap(await db.from('roles').select('key').eq('key', roleKey).maybeSingle())) fail('ROLE_REQUIRED', 'Unknown role')
    const { data, error } = await db.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name: fullName },
    })
    if (error?.code === 'email_exists') fail('EMAIL_TAKEN')
    if (error?.code === 'weak_password') fail('WEAK_PASSWORD')
    if (error) throw new AppError('INTERNAL', error.message)
    unwrap(await db.from('profiles').upsert({ user_id: data.user.id, email, full_name: fullName, role_key: roleKey }))
    return data.user.id
  },
  async setPassword(userId, password) {
    const { error } = await db.auth.admin.updateUserById(userId, { password })
    if (error?.code === 'weak_password') fail('WEAK_PASSWORD')
    if (error) throw new AppError('INTERNAL', error.message)
  },
})
