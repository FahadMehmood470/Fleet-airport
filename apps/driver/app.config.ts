import "dotenv/config";

export default {
  expo: {
    experiments: {
      autolinkingModuleResolution: true,
    },
    name: "Fleet Airport Driver",
    slug: "fleet-airport-driver",
    scheme: "fleet-airport-driver",
    version: "1.0.0",
    orientation: "portrait",
    userInterfaceStyle: "light",
    platforms: ["ios", "android"],
    ios: { supportsTablet: true, bundleIdentifier: "com.fleetairport.driver" },
    android: {
      package: "com.fleetairport.driver",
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
            "Fleet Airport shares your live location with the passenger while a leg is active.",
        },
      ],
      "expo-notifications",
    ],
    extra: {
      supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
      supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "",
    },
  },
};
