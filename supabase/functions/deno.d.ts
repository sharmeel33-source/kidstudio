// Only for type-checking on this computer: Supabase provides these itself.
declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (request: Request) => Response | Promise<Response>): void
}

declare module 'npm:@supabase/supabase-js@2' {
  export * from '@supabase/supabase-js'
}
