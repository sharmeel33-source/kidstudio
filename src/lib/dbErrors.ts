/** Turns a Supabase error into words the shop owner can act on. */
export function dbErrorMessage(error: unknown, fallback: string): string {
  const message = (error as { message?: string } | null)?.message ?? ''
  if (/column|schema cache|relation .* does not exist|permission denied/i.test(message)) {
    return 'The database needs updating first: run section 9 of supabase/schema.sql in Supabase.'
  }
  return message || fallback
}
