import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@fleet/shared";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
} catch {
  // Expo Go / incomplete native module — ignore
}

/**
 * Request permission and upsert the device push token into `device_push_tokens`.
 * Safe to call from Expo Go — returns null when push is unavailable.
 */
export async function registerDevicePushToken(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<string | null> {
  try {
    // Expo Go has limited/no FCM push on many setups — skip quietly
    if (Constants.appOwnership === "expo") {
      return null;
    }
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
      token = typeof device.data === "string" ? device.data : null;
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
  } catch (e) {
    console.warn("registerDevicePushToken failed:", e);
    return null;
  }
}
