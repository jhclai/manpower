import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Service-role client for ADMIN actions only (creating logins). Server-only:
 * the secret key is read from SUPABASE_SECRET_KEY and never sent to the browser.
 * Every caller must first check the signed-in user is an admin.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set on the server");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
