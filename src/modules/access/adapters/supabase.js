import { AppError, fail } from '../../shared/errors.js'
import { openTables } from '../../shared/database.js'
import { unwrap } from '../../shared/supabase.js'

// Server-side adapters: `db` holds the service key.

/** @returns {import('../../remittances/application/ports.js').Directory} */
export const supabaseDirectory = (db, tables = openTables(db, unwrap)) => ({
  async actor(userId) {
    const p = await tables.profiles.get({ userId })
    if (!p) return null
    const granted = p.roleKey ? await tables.rolePermissions.list({ fields: ['permission'], where: { roleKey: p.roleKey } }) : []
    return { id: p.userId, name: p.fullName || p.email || '', isActive: p.isActive, permissions: granted.map((g) => g.permission) }
  },
  async driver(id) {
    return /^[0-9a-f-]{36}$/i.test(id ?? '') ? tables.drivers.get({ id }) : null
  },
})

/** @returns {import('../application/accounts.js').IdentityProvider} */
export const supabaseIdentity = (db, tables = openTables(db, unwrap)) => ({
  async createAccount({ email, password, fullName, roleKey }) {
    // Checked first: an account created without a valid role would block its own e-mail address.
    if (!(await tables.roles.get({ key: roleKey }))) fail('ROLE_REQUIRED', 'Unknown role')
    const { data, error } = await db.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { full_name: fullName }, // not a column: read by handle_new_user() in the SQL
    })
    if (error?.code === 'email_exists') fail('EMAIL_TAKEN')
    if (error?.code === 'weak_password') fail('WEAK_PASSWORD')
    if (error) throw new AppError('INTERNAL', error.message)
    await tables.profiles.upsert([{ userId: data.user.id, email, fullName, roleKey }])
    return data.user.id
  },
  async setPassword(userId, password) {
    const { error } = await db.auth.admin.updateUserById(userId, { password })
    if (error?.code === 'weak_password') fail('WEAK_PASSWORD')
    if (error) throw new AppError('INTERNAL', error.message)
  },
})
