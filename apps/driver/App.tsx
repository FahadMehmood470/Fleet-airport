import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import type { Session } from "@supabase/supabase-js";
import { registerDevicePushToken, resolveUserRole } from "@fleet/mobile";
import { supabase } from "./src/supabase";
import type { DriverStackParamList } from "./src/navigationTypes";
import { LoginScreen } from "./src/screens/LoginScreen";
import { LegsListScreen } from "./src/screens/LegsListScreen";
import { LegDetailScreen } from "./src/screens/LegDetailScreen";

import { SafeAreaProvider } from "react-native-safe-area-context";

const Stack = createNativeStackNavigator<DriverStackParamList>();

function ErrorFallback({ message }: { message: string }) {
  return (
    <View style={styles.boot}>
      <Text style={styles.errorTitle}>Driver app error</Text>
      <Text style={styles.errorBody}>{message}</Text>
    </View>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [bootError, setBootError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    async function boot() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        const s = data.session;
        if (s?.user) {
          const role = await resolveUserRole(supabase, s.user);
          if (role !== "driver") {
            await supabase.auth.signOut();
            if (alive) setSession(null);
            return;
          }
          void registerDevicePushToken(supabase, s.user.id);
        }
        if (alive) setSession(s ?? null);
      } catch (e) {
        if (alive) {
          setBootError(e instanceof Error ? e.message : "Failed to start");
          setSession(null);
        }
      }
    }

    void boot();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      void (async () => {
        try {
          if (s?.user) {
            const role = await resolveUserRole(supabase, s.user);
            if (role !== "driver") {
              await supabase.auth.signOut();
              if (alive) setSession(null);
              return;
            }
            void registerDevicePushToken(supabase, s.user.id);
          }
          if (alive) setSession(s);
        } catch (e) {
          console.warn("auth state error", e);
          if (alive) setSession(null);
        }
      })();
    });

    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  if (bootError) {
    return <ErrorFallback message={bootError} />;
  }

  if (session === undefined) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <StatusBar style="light" />
        <Stack.Navigator
          screenOptions={{ headerShown: false }}
          initialRouteName={session ? "Legs" : "Login"}
        >
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Legs" component={LegsListScreen} />
          <Stack.Screen name="LegDetail" component={LegDetailScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#0f172a",
    padding: 24,
  },
  errorTitle: { color: "#f87171", fontSize: 18, fontWeight: "700", marginBottom: 8 },
  errorBody: { color: "#94a3b8", textAlign: "center", fontSize: 14 },
});
