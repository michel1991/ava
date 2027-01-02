import { createClient } from '@supabase/supabase-js'
import { patientFetch } from './patientFetch.js'

// Configuration: first public/config.js (read at start-up, replaceable without rebuilding,
// for instance by a Kubernetes ConfigMap), then the .env file.
const CFG = globalThis.APP_CONFIG || {}
const URL_ = CFG.SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL
const KEY = CFG.SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY

export const DEMO = !URL_ || !KEY
// Kill switch: false brings the version 1 screens back, without a new deployment.
export const REMITTANCES_ENABLED = CFG.FEATURES?.remittances !== false
// Minutes between two updates of "À faire" while the app is on screen. 0 = only when the app or the page is opened.
// Anything else than 0 or 1 to 1440 is a typing mistake: 5.
const minutes = Number(CFG.TASKS_REFRESH_MINUTES ?? 5)
export const TASKS_REFRESH_MINUTES = minutes === 0 || (minutes >= 1 && minutes <= 1440) ? minutes : 5
export const ENVIRONMENT = CFG.ENVIRONMENT || (DEMO ? 'demo' : 'production')
// One client for the whole app: two would fight over the same session.
export const supabase = DEMO ? null : createClient(URL_, KEY, { global: { fetch: patientFetch } })
