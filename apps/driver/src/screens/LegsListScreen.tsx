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
import type { DriverScreenProps } from "../navigationTypes";
import { LEG_STATUS_LABELS, LEG_TYPE_LABELS } from "@fleet/shared";
import type { Enums } from "@fleet/shared";

type LegNested = {
  id: string;
  sequence: number;
  leg_type: keyof typeof LEG_TYPE_LABELS;
  status: Enums<"leg_status">;
  scheduled_at: string;
  pickup_address: string;
  dropoff_address: string;
  journey_id: string;
  journeys: { reference_code: string | null } | null;
};

type Row = { legs: LegNested | null };

export function LegsListScreen({ navigation }: DriverScreenProps<"Legs">) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { data, error } = await supabase
      .from("leg_assignments")
      .select(
        `
        legs (
          id,
          sequence,
          leg_type,
          status,
          scheduled_at,
          pickup_address,
          dropoff_address,
          journey_id,
          journeys ( reference_code )
        )
      `,
      )
      .eq("driver_id", user.id);

    if (error) {
      console.error("Failed to load leg assignments", error.message);
    }
    if (data) {
      const sorted = [...data].sort((a, b) => {
        const ta = a.legs?.scheduled_at ?? "";
        const tb = b.legs?.scheduled_at ?? "";
        return ta.localeCompare(tb);
      });
      setRows(sorted as Row[]);
    }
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
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>My legs</Text>
        <Pressable onPress={signOut} hitSlop={12}>
          <Text style={styles.link}>Sign out</Text>
        </Pressable>
      </View>
      <FlatList
        data={rows}
        keyExtractor={(item, index) => item.legs?.id ?? `pending-${index}`}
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
          <Text style={styles.empty}>No assignments yet. Dispatch will assign legs in the admin app.</Text>
        }
        renderItem={({ item }) => {
          const leg = item.legs;
          if (!leg) return null;
          const ref = leg.journeys?.reference_code ?? leg.journey_id.slice(0, 8);
          return (
            <Pressable
              style={styles.card}
              onPress={() => navigation.navigate("LegDetail", { legId: leg.id })}
            >
              <Text style={styles.ref}>{ref}</Text>
              <Text style={styles.meta}>
                Leg {leg.sequence} · {LEG_TYPE_LABELS[leg.leg_type]}
              </Text>
              <Text style={styles.status}>{LEG_STATUS_LABELS[leg.status]}</Text>
              <Text style={styles.time}>{new Date(leg.scheduled_at).toLocaleString()}</Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f172a" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    paddingTop: 56,
  },
  title: { fontSize: 24, fontWeight: "700", color: "#f8fafc" },
  link: { color: "#60a5fa", fontSize: 16 },
  card: {
    backgroundColor: "#1e293b",
    marginHorizontal: 20,
    marginBottom: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#334155",
  },
  ref: { fontSize: 18, fontWeight: "600", color: "#f1f5f9" },
  meta: { marginTop: 4, color: "#94a3b8", fontSize: 14 },
  status: { marginTop: 8, color: "#93c5fd", fontSize: 13, fontWeight: "600" },
  time: { marginTop: 4, color: "#64748b", fontSize: 13 },
  empty: { textAlign: "center", color: "#94a3b8", marginTop: 48, paddingHorizontal: 32 },
});
