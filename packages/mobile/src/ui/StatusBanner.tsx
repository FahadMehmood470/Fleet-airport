import { StyleSheet, Text, View } from "react-native";

type Tone = "info" | "success" | "warning" | "error";

const TONES: Record<
  Tone,
  { bg: string; border: string; title: string; body: string }
> = {
  info: {
    bg: "#eff6ff",
    border: "#bfdbfe",
    title: "#1e3a8a",
    body: "#475569",
  },
  success: {
    bg: "#ecfdf5",
    border: "#a7f3d0",
    title: "#065f46",
    body: "#047857",
  },
  warning: {
    bg: "#fffbeb",
    border: "#fde68a",
    title: "#92400e",
    body: "#b45309",
  },
  error: {
    bg: "#fef2f2",
    border: "#fecaca",
    title: "#991b1b",
    body: "#b91c1c",
  },
};

export function StatusBanner({
  title,
  subtitle,
  tone = "info",
}: {
  title: string;
  subtitle?: string;
  tone?: Tone;
}) {
  const colors = TONES[tone];
  return (
    <View style={[styles.banner, { backgroundColor: colors.bg, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.title }]}>{title}</Text>
      {subtitle ? <Text style={[styles.subtitle, { color: colors.body }]}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 20,
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  title: { fontSize: 16, fontWeight: "600" },
  subtitle: { fontSize: 12, marginTop: 4, lineHeight: 18 },
});
