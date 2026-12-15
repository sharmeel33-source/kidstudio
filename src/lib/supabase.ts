import { createClient } from '@supabase/supabase-js'

// Strip /rest/v1/ suffix if the URL was copied from the Supabase API docs page
const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string) ?? ''
const supabaseUrl = rawUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')

const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) ?? ''

// Stay signed in for the long term: the session is kept in this browser's (or installed app's) own
// storage and its short-lived access token is renewed automatically, also when the app comes back
// to the foreground. An installed iPhone app has storage of its own, separate from Safari, so a person
// signs in once per device, with an emailed code (see features/auth/codeSignIn.ts).
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
})
