// Writes the public configuration of the site. Used by .github/workflows/deploy.yml.
//   SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/write-config.mjs dist/config.js
import { writeFileSync } from 'node:fs'

const { SUPABASE_URL, SUPABASE_ANON_KEY, REMITTANCES_ENABLED, TASKS_REFRESH_MINUTES } = process.env
// Without them the site would silently start in demo mode.
if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY are required')

// Everyone can read this file: refuse the keys that bypass the access rules.
const jwtRole = () => {
  try { return JSON.parse(Buffer.from(SUPABASE_ANON_KEY.split('.')[1], 'base64url')).role } catch { return null }
}
if (SUPABASE_ANON_KEY.startsWith('sb_secret_') || jwtRole() === 'service_role') {
  throw new Error('This is a secret key. Use the anon or publishable key.')
}

writeFileSync(process.argv[2], `window.APP_CONFIG = ${JSON.stringify({
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  ENVIRONMENT: 'production',
  TASKS_REFRESH_MINUTES: TASKS_REFRESH_MINUTES || undefined, // left out: the app uses its default
  FEATURES: { remittances: REMITTANCES_ENABLED !== 'false' },
}, null, 2)}\n`)
