import Constants from "expo-constants";
import { createMobileSupabaseClient } from "@fleet/mobile";

const url =
  process.env.EXPO_PUBLIC_SUPABASE_URL ||
  (Constants.expoConfig?.extra?.supabaseUrl as string) ||
  "";
const key =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  (Constants.expoConfig?.extra?.supabaseAnonKey as string) ||
  "";

export const supabase = createMobileSupabaseClient(url, key);
