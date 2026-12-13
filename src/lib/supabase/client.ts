"use client";

import { createBrowserClient } from "@supabase/ssr";

// The publishable key is meant to be public; row-level security in the database protects the data.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://akftqxtjuoviqqmzieqo.supabase.co";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_d02FUHmzv1fkGv0M8bqhEw__GCLBjBL";

let client: ReturnType<typeof createBrowserClient> | null = null;
export function supabase() {
  client ??= createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
  return client;
}
