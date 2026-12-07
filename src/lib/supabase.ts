import { createClient } from '@supabase/supabase-js'

// Strip /rest/v1/ suffix if the URL was copied from the Supabase API docs page
const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string) ?? ''
const supabaseUrl = rawUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')

const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) ?? ''

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
