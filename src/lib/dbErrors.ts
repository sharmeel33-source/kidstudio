/** Turns a Supabase error into words the shop owner can act on. */
export function dbErrorMessage(error: unknown, fallback: string): string {
  const message = (error as { message?: string } | null)?.message ?? ''
  if (/column|schema cache|relation .* does not exist|permission denied/i.test(message)) {
    return `The database needs updating first: run the newest SQL file from the supabase folder in the Supabase SQL Editor. (${message})`
  }
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(message)) {
    return 'Cannot reach the server. Check your internet connection and try again.'
  }
  if (/jwt expired|invalid jwt/i.test(message)) return 'You were signed out. Please sign in again.'
  return message || fallback
}
