import { createServiceClient } from "@/lib/supabase/service";
import { createClient } from "@/lib/supabase/server";
import type { DbClient } from "@/lib/supabase/db";

/**
 * Server-side reads/writes for authenticated admin routes.
 * Uses the service role when configured so admin pages can list customers,
 * drivers, and journeys without RLS/session edge cases on Vercel.
 */
export async function createAdminDataClient(): Promise<DbClient> {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return createServiceClient();
  }
  return createClient() as unknown as DbClient;
}
