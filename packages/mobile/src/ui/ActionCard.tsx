import { Pressable, StyleSheet, Text, View } from "react-native";

export function ActionCard({
  title,
  body,
  actionLabel,
  onPress,
  disabled,
}: {
  title: string;
  body?: string;
  actionLabel?: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {actionLabel && onPress ? (
        <Pressable
          style={[styles.button, disabled && styles.buttonDisabled]}
          onPress={onPress}
          disabled={disabled}
        >
          <Text style={styles.buttonText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 20,
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  title: { fontSize: 15, fontWeight: "600", color: "#0f172a" },
  body: { marginTop: 6, fontSize: 13, color: "#64748b", lineHeight: 18 },
  button: {
    marginTop: 12,
    alignSelf: "flex-start",
    backgroundColor: "#2563eb",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 14 },
});
