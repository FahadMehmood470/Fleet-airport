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
import { supabase } from "../supabase";
import type { CustomerScreenProps } from "../navigationTypes";

const REQUEST_TYPES = [
  { value: "extra_trip", label: "Extra trip / additional transfer" },
  { value: "change_schedule", label: "Change time or addresses" },
  { value: "other", label: "Other" },
] as const;

export function NewRequestScreen({
  navigation,
  route,
}: CustomerScreenProps<"NewRequest">) {
  const { journeyId, referenceCode } = route.params;
  const [typeIndex, setTypeIndex] = useState(0);
  const [details, setDetails] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!details.trim()) {
      Alert.alert("Add details", "Describe what you need so the team can help.");
      return;
    }
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }
    const requestType = REQUEST_TYPES[typeIndex].value;
    const { error } = await supabase.from("customer_requests").insert({
      journey_id: journeyId,
      requested_by: user.id,
      request_type: requestType,
      payload: {
        details: details.trim(),
        reference_code: referenceCode,
      },
    });
    setLoading(false);
    if (error) {
      Alert.alert("Could not send", error.message);
      return;
    }
    Alert.alert("Request sent", "Operations will review and get back to you.", [
      { text: "OK", onPress: () => navigation.goBack() },
    ]);
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Text style={styles.title}>New request</Text>
      <Text style={styles.sub}>
        {referenceCode ?? "Journey"} — staff will approve pricing where needed.
      </Text>

      <Text style={styles.label}>Type</Text>
      {REQUEST_TYPES.map((t, i) => (
        <Pressable
          key={t.value}
          style={[styles.option, i === typeIndex && styles.optionOn]}
          onPress={() => setTypeIndex(i)}
        >
          <Text style={[styles.optionText, i === typeIndex && styles.optionTextOn]}>
            {t.label}
          </Text>
        </Pressable>
      ))}

      <Text style={styles.label}>Details</Text>
      <TextInput
        style={styles.textarea}
        placeholder="Dates, places, passenger count…"
        multiline
        numberOfLines={5}
        value={details}
        onChangeText={setDetails}
        textAlignVertical="top"
      />

      <View style={styles.row}>
        <Pressable style={styles.secondary} onPress={() => navigation.goBack()}>
          <Text style={styles.secondaryText}>Cancel</Text>
        </Pressable>
        <Pressable
          style={[styles.primary, loading && styles.primaryDisabled]}
          onPress={submit}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryText}>Submit</Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, paddingTop: 56, backgroundColor: "#f8fafc" },
  title: { fontSize: 22, fontWeight: "700", color: "#0f172a" },
  sub: { fontSize: 14, color: "#64748b", marginTop: 8, marginBottom: 24 },
  label: { fontSize: 14, fontWeight: "600", color: "#334155", marginBottom: 8, marginTop: 12 },
  option: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    backgroundColor: "#fff",
  },
  optionOn: { borderColor: "#2563eb", backgroundColor: "#eff6ff" },
  optionText: { fontSize: 15, color: "#475569" },
  optionTextOn: { color: "#1d4ed8", fontWeight: "600" },
  textarea: {
    minHeight: 120,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    backgroundColor: "#fff",
  },
  row: { flexDirection: "row", gap: 12, marginTop: 24 },
  secondary: {
    flex: 1,
    padding: 14,
    borderRadius: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  secondaryText: { fontWeight: "600", color: "#475569" },
  primary: {
    flex: 1,
    padding: 14,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: "#2563eb",
  },
  primaryDisabled: { opacity: 0.7 },
  primaryText: { fontWeight: "600", color: "#fff", fontSize: 16 },
});
