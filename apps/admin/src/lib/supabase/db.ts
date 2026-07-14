import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@fleet/shared";

type Tables = Database["public"]["Tables"];

/** Matches `createServerClient` / `createClient` return type from @supabase/ssr. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DbClient = SupabaseClient<Database, "public", any>;

/**
 * Typed inserts/updates for Supabase. Generated `database.types` has empty
 * Relationships, which makes PostgREST infer `never` for writes without a cast.
 */
export function dbInsert<T extends keyof Tables>(
  client: DbClient,
  table: T,
  values: Tables[T]["Insert"] | Tables[T]["Insert"][],
) {
  const rows = Array.isArray(values) ? values : [values];
  return client.from(table).insert(rows as never);
}

export function dbUpdate<T extends keyof Tables>(
  client: DbClient,
  table: T,
  values: Tables[T]["Update"],
) {
  return client.from(table).update(values as never);
}

export function dbUpsert<T extends keyof Tables>(
  client: DbClient,
  table: T,
  values: Tables[T]["Insert"] | Tables[T]["Insert"][],
  options?: { onConflict?: string },
) {
  const rows = Array.isArray(values) ? values : [values];
  return client.from(table).upsert(rows as never, options);
}
