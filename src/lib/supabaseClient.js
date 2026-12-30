import { createClient } from '@supabase/supabase-js'

// Configuration: first public/config.js (read at start-up, replaceable without rebuilding,
// for instance by a Kubernetes ConfigMap), then the .env file.
const CFG = globalThis.APP_CONFIG || {}
const URL_ = CFG.SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL
const KEY = CFG.SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY

export const DEMO = !URL_ || !KEY
// Kill switch: false brings the version 1 screens back, without a new deployment.
export const REMITTANCES_ENABLED = CFG.FEATURES?.remittances !== false
export const ENVIRONMENT = CFG.ENVIRONMENT || (DEMO ? 'demo' : 'production')
// One client for the whole app: two would fight over the same session.
export const supabase = DEMO ? null : createClient(URL_, KEY)
