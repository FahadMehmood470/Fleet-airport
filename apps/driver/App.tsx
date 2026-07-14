import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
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

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session: s } }) => {
      if (s?.user) {
        const role = await resolveUserRole(supabase, s.user);
        if (role !== "driver") {
          await supabase.auth.signOut();
          setSession(null);
          return;
        }
        void registerDevicePushToken(supabase, s.user.id);
      }
      setSession(s ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      if (s?.user) {
        void registerDevicePushToken(supabase, s.user.id);
      }
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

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
  boot: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#0f172a" },
});
