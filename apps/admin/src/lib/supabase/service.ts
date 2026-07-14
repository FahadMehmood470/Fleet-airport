import { createClient } from "@supabase/supabase-js";
import type { Database } from "@fleet/shared";
import type { DbClient } from "./db";

/** Service-role client for cron and server jobs (bypasses RLS). Never expose to the browser. */
export function createServiceClient(): DbClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY for service client.",
    );
  }
  return createClient<Database, "public", never>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  }) as DbClient;
}
