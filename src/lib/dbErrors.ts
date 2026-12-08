/** Turns a Supabase error into words the shop owner can act on. */
export function dbErrorMessage(error: unknown, fallback: string): string {
  const message = (error as { message?: string } | null)?.message ?? ''
  if (/column|schema cache|relation .* does not exist|permission denied/i.test(message)) {
    return `The database needs updating first: run the newest SQL file from the supabase folder in the Supabase SQL Editor. (${message})`
  }
  return message || fallback
}
