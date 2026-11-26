// The real Supabase client. Loaded on first use through src/lib/supabaseClient.ts (the deferred stand-in), so it is
// not part of the first download. Import `supabase` from supabaseClient, never from here.
import { createClient } from "@supabase/supabase-js";

export const realSupabase = createClient(
  import.meta.env.VITE_SUPABASE_URL as string,
  import.meta.env.VITE_SUPABASE_ANON_KEY as string,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);
