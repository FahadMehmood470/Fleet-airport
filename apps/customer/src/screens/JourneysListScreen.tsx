import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { supabase } from "../supabase";
import type { CustomerScreenProps } from "../navigationTypes";
import {
  COUNTRY_LABELS,
  JOURNEY_STATUS_LABELS,
} from "@fleet/shared";

type JourneyRow = {
  id: string;
  reference_code: string | null;
  status: keyof typeof JOURNEY_STATUS_LABELS;
  country: keyof typeof COUNTRY_LABELS;
  trip_start: string | null;
  trip_end: string | null;
};

export function JourneysListScreen({ navigation }: CustomerScreenProps<"Journeys">) {
  const [rows, setRows] = useState<JourneyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { data, error } = await supabase
      .from("journeys")
      .select("id, reference_code, status, country, trip_start, trip_end")
      .eq("customer_id", user.id)
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Failed to load journeys", error.message);
    }
    if (data) setRows(data as JourneyRow[]);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load]),
  );

  async function signOut() {
    await supabase.auth.signOut();
    navigation.replace("Login");
  }

  if (loading && !rows.length) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>My journeys</Text>
        <Pressable onPress={signOut} hitSlop={12}>
          <Text style={styles.link}>Sign out</Text>
        </Pressable>
      </View>
      <FlatList
        data={rows}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
        ListEmptyComponent={
          <Text style={styles.empty}>No journeys yet. Your coordinator will add one for you.</Text>
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.card}
            onPress={() =>
              navigation.navigate("JourneyDetail", { journeyId: item.id })
            }
          >
            <Text style={styles.ref}>{item.reference_code ?? item.id.slice(0, 8)}</Text>
            <Text style={styles.meta}>
              {JOURNEY_STATUS_LABELS[item.status]} ·{" "}
              {COUNTRY_LABELS[item.country]}
            </Text>
            {(item.trip_start || item.trip_end) && (
              <Text style={styles.dates}>
                {[item.trip_start, item.trip_end].filter(Boolean).join(" → ")}
              </Text>
            )}
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    paddingTop: 56,
  },
  title: { fontSize: 24, fontWeight: "700", color: "#0f172a" },
  link: { color: "#2563eb", fontSize: 16 },
  card: {
    backgroundColor: "#fff",
    marginHorizontal: 20,
    marginBottom: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  ref: { fontSize: 18, fontWeight: "600", color: "#1e293b" },
  meta: { marginTop: 4, color: "#64748b", fontSize: 14 },
  dates: { marginTop: 4, color: "#94a3b8", fontSize: 13 },
  empty: { textAlign: "center", color: "#64748b", marginTop: 48, paddingHorizontal: 32 },
});
