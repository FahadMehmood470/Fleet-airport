import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import type { Session } from "@supabase/supabase-js";
import { resolveUserRole } from "@fleet/mobile";
import { supabase } from "./src/supabase";
import type { CustomerStackParamList } from "./src/navigationTypes";
import { LoginScreen } from "./src/screens/LoginScreen";
import { JourneysListScreen } from "./src/screens/JourneysListScreen";
import { JourneyDetailScreen } from "./src/screens/JourneyDetailScreen";
import { NewRequestScreen } from "./src/screens/NewRequestScreen";
import { TrackDriverScreen } from "./src/screens/TrackDriverScreen";

import { SafeAreaProvider } from "react-native-safe-area-context";

const Stack = createNativeStackNavigator<CustomerStackParamList>();

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session: s } }) => {
      if (s?.user) {
        const role = await resolveUserRole(supabase, s.user);
        if (role !== "customer") {
          await supabase.auth.signOut();
          setSession(null);
          return;
        }
      }
      setSession(s ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      void (async () => {
        if (s?.user) {
          const role = await resolveUserRole(supabase, s.user);
          if (role !== "customer") {
            await supabase.auth.signOut();
            setSession(null);
            return;
          }
        }
        setSession(s);
      })();
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (session === undefined) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <StatusBar style="dark" />
        <Stack.Navigator
          screenOptions={{ headerShown: false }}
          initialRouteName={session ? "Journeys" : "Login"}
        >
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Journeys" component={JourneysListScreen} />
          <Stack.Screen name="JourneyDetail" component={JourneyDetailScreen} />
          <Stack.Screen name="TrackDriver" component={TrackDriverScreen} />
          <Stack.Screen
            name="NewRequest"
            component={NewRequestScreen}
            options={{ headerShown: false }}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  boot: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#f8fafc" },
});
