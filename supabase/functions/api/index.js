// Composition root of the server: the only place that knows both the use cases and Supabase.
import { createClient } from '@supabase/supabase-js'
import { makeRemittanceUseCases } from '../../../src/modules/remittances/application/index.js'
import { makeCreateAccount, makeSetPassword } from '../../../src/modules/access/application/accounts.js'
import { createHttpHandler } from '../../../src/modules/shared/http.js'
import { openTables } from '../../../src/modules/shared/database.js'
import { systemClock, webCrypto } from '../../../src/modules/shared/runtime.js'
import { unwrap } from '../../../src/modules/shared/supabase.js'
import { supabaseEvidence, supabaseRepository } from '../../../src/modules/remittances/adapters/supabase.js'
import { makeNotificationUseCases } from '../../../src/modules/notifications/application/index.js'
import { supabasePerson, supabaseQueue, supabaseSubscriptions } from '../../../src/modules/notifications/adapters/supabase.js'
import { webPush } from '../../../src/modules/notifications/adapters/webPush.js'
import { supabaseDirectory, supabaseIdentity } from '../../../src/modules/access/adapters/supabase.js'
import { VERSION } from '../../../src/version.js'

const env = (name) => Deno.env.get(name)
// Hosted projects may only have the new secret keys; self-hosted ones have the service_role key.
const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default
const db = createClient(env('SUPABASE_URL'), serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

const directory = supabaseDirectory(db)
const remittances = makeRemittanceUseCases({
  repository: supabaseRepository(db), evidence: supabaseEvidence(db), directory, clock: systemClock, crypto: webCrypto,
})
const accounts = { directory, identity: supabaseIdentity(db) }
const report = openTables(db, unwrap).errorLogs.insert
const notifications = makeNotificationUseCases({
  subscriptions: supabaseSubscriptions(db), queue: supabaseQueue(db), person: supabasePerson(db, directory), clock: systemClock,
  push: webPush({ publicKey: env('VAPID_PUBLIC_KEY'), privateKey: env('VAPID_PRIVATE_KEY'), subject: env('VAPID_SUBJECT') }),
  report: (entry) => report({ ...entry, appVersion: VERSION }),
})

Deno.serve(createHttpHandler({
  version: VERSION,
  routes: {
    'remittances/send': remittances.send,
    'remittances/receive': remittances.receive,
    'remittances/cancel': remittances.cancel,
    'accounts/create': makeCreateAccount(accounts),
    'accounts/set-password': makeSetPassword(accounts),
    'push/key': notifications.key,
    'push/subscribe': notifications.subscribe,
    'push/unsubscribe': notifications.unsubscribe,
  },
  internal: { 'push/dispatch': notifications.dispatch },
  async authenticate(request) {
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    if (!token) return null
    const { data, error } = await db.auth.getUser(token)
    return error ? null : data.user
  },
  report,
}))
