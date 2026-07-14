import "dotenv/config";

export default {
  expo: {
    experiments: {
      autolinkingModuleResolution: true,
    },
    name: "Fleet Airport Customer",
    slug: "fleet-airport-customer",
    scheme: "fleet-airport-customer",
    version: "1.0.0",
    orientation: "portrait",
    userInterfaceStyle: "light",
    ios: { supportsTablet: true, bundleIdentifier: "com.fleetairport.customer" },
    android: {
      package: "com.fleetairport.customer",
      config: {
        googleMaps: {
          apiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY ?? "",
        },
      },
    },
    plugins: [
      [
        "expo-location",
        {
          locationWhenInUsePermission:
            "Fleet Airport uses your location for geocoding and to show you on the map next to your driver.",
        },
      ],
    ],
    extra: {
      supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
      supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "",
    },
  },
};
