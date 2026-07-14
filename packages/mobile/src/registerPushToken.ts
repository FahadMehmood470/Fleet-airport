import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@fleet/shared";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/**
 * Request permission and upsert the device push token into `device_push_tokens`.
 * Returns null when running on a simulator or when permission is denied.
 */
export async function registerDevicePushToken(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<string | null> {
  if (!Device.isDevice) {
    return null;
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== "granted") {
    return null;
  }

  let token: string | null = null;
  try {
    const device = await Notifications.getDevicePushTokenAsync();
    token = device.data;
  } catch {
    return null;
  }

  if (!token) return null;

  const platform =
    Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web";

  const { error } = await supabase.from("device_push_tokens").upsert(
    {
      user_id: userId,
      fcm_token: token,
      platform,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,fcm_token" },
  );

  if (error) {
    console.warn("registerDevicePushToken:", error.message);
    return null;
  }

  return token;
}
