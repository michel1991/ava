import { DEMO, supabase } from '../../lib/supabaseClient.js'
import { demoBackend } from './demoBackend.js'
import { supabaseBackend } from './supabaseBackend.js'

export const backend = DEMO ? demoBackend() : supabaseBackend(supabase)
