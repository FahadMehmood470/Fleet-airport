import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { CUSTOMER_PASSWORD_RESET_REDIRECT_URL, resolveUserRole } from "@fleet/mobile";
import { supabase } from "../supabase";
import type { CustomerScreenProps } from "../navigationTypes";

export function LoginScreen({ navigation }: CustomerScreenProps<"Login">) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function signIn() {
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      Alert.alert("Sign in failed", error.message);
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
      Alert.alert("Wrong account", "This app is for travelers only. Use the driver app instead.");
      setLoading(false);
      return;
    }
    navigation.replace("Journeys");
    setLoading(false);
  }

  async function forgotPassword() {
    const trimmed = email.trim();
    if (!trimmed) {
      Alert.alert("Email required", "Enter your email above, then tap Forgot password.");
      return;
    }
    setResetting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
      redirectTo: CUSTOMER_PASSWORD_RESET_REDIRECT_URL,
    });
    setResetting(false);
    if (error) {
      Alert.alert("Could not send email", error.message);
      return;
    }
    Alert.alert(
      "Check your email",
      "We sent a link to set your password. Open it, choose a password, then return here to sign in.",
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.container}
    >
      <Text style={styles.title}>Fleet Airport</Text>
      <Text style={styles.subtitle}>Your trips</Text>
      <TextInput
        style={styles.input}
        placeholder="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="Password"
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
  container: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: "#0f172a" },
  title: { fontSize: 28, fontWeight: "700", color: "#f8fafc" },
  subtitle: { fontSize: 16, color: "#94a3b8", marginBottom: 32 },
  input: {
    backgroundColor: "#1e293b",
    borderWidth: 1,
    borderColor: "#334155",
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    fontSize: 16,
    color: "#f1f5f9",
  },
  button: {
    backgroundColor: "#3b82f6",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    marginTop: 8,
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  linkButton: { marginTop: 16, alignItems: "center", padding: 8 },
  linkText: { color: "#93c5fd", fontSize: 14 },
});
