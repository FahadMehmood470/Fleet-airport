import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@fleet/shared";

export { registerDevicePushToken } from "./registerPushToken";
export { resolveUserRole, roleFromAppMetadata, type AppRole } from "./auth";
export { CUSTOMER_PASSWORD_RESET_REDIRECT_URL } from "./customer-auth";

export function createMobileSupabaseClient(
  supabaseUrl: string,
  supabaseAnonKey: string,
): SupabaseClient<Database> {
  return createClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
}
