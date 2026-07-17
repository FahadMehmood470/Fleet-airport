import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  CUSTOMER_PASSWORD_RESET_REDIRECT_URL,
  resolveUserRole,
  useSweetAlert,
} from "@fleet/mobile";
import { supabase } from "../supabase";
import type { CustomerScreenProps } from "../navigationTypes";

export function LoginScreen({ navigation }: CustomerScreenProps<"Login">) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const sweet = useSweetAlert();

  async function signIn() {
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      sweet.error("Sign in failed", error.message);
      setLoading(false);
      return;
    }
    const user = data.user;
    if (!user) {
      setLoading(false);
      return;
    }
    const role = await resolveUserRole(supabase, user);
    if (role !== "customer") {
      await supabase.auth.signOut();
      sweet.error("Wrong account", "This app is for travelers only. Use the driver app instead.");
      setLoading(false);
      return;
    }
    navigation.replace("Journeys");
    setLoading(false);
  }

  async function forgotPassword() {
    const trimmed = email.trim();
    if (!trimmed) {
      sweet.info("Email required", "Enter your email above, then tap Forgot password.");
      return;
    }
    setResetting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
      redirectTo: CUSTOMER_PASSWORD_RESET_REDIRECT_URL,
    });
    setResetting(false);
    if (error) {
      sweet.error("Could not send email", error.message);
      return;
    }
    sweet.success(
      "Check your email",
      "We sent a link to set your password. Open it, choose a password, then return here to sign in.",
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.container}
    >
      {sweet.SweetHost}
      <View style={styles.heroGlow} />
      <Text style={styles.kicker}>Traveler</Text>
      <Text style={styles.title}>Fleet Airport</Text>
      <Text style={styles.subtitle}>Your trips, live tracking, and requests</Text>
      <TextInput
        style={styles.input}
        placeholder="Email"
        placeholderTextColor="#94a3b8"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="Password"
        placeholderTextColor="#94a3b8"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      <Pressable
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={signIn}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Sign in</Text>
        )}
      </Pressable>
      <Pressable
        style={styles.linkButton}
        onPress={forgotPassword}
        disabled={resetting || loading}
      >
        <Text style={styles.linkText}>
          {resetting ? "Sending email…" : "Forgot password?"}
        </Text>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    padding: 28,
    backgroundColor: "#07111f",
  },
  heroGlow: {
    position: "absolute",
    top: 80,
    alignSelf: "center",
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: "rgba(37, 99, 235, 0.22)",
  },
  kicker: {
    color: "#93c5fd",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.4,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  title: { fontSize: 34, fontWeight: "800", color: "#f8fafc" },
  subtitle: { fontSize: 15, color: "#94a3b8", marginBottom: 28, marginTop: 8, lineHeight: 22 },
  input: {
    backgroundColor: "#122033",
    borderWidth: 1,
    borderColor: "#243447",
    borderRadius: 14,
    padding: 15,
    marginBottom: 12,
    fontSize: 16,
    color: "#f1f5f9",
  },
  button: {
    backgroundColor: "#2563eb",
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
    marginTop: 8,
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  linkButton: { marginTop: 18, alignItems: "center", padding: 8 },
  linkText: { color: "#93c5fd", fontSize: 14, fontWeight: "600" },
});
