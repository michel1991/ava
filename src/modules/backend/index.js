import { DEMO, supabase } from '../../lib/supabaseClient.js'
import { demoBackend } from './demoBackend.js'
import { supabaseBackend } from './supabaseBackend.js'

/** The demo must offer what the real one offers: the screens are checked against the real one.
 * @type {ReturnType<typeof supabaseBackend> & Partial<Pick<ReturnType<typeof demoBackend>, 'demoUsers' | 'switchUser'>>} */
export const backend = DEMO ? demoBackend() : supabaseBackend(supabase)
