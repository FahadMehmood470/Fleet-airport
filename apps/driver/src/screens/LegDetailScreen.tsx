import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { supabase } from "../supabase";
import type { DriverScreenProps } from "../navigationTypes";
import { LEG_STATUS_LABELS, LEG_TYPE_LABELS } from "@fleet/shared";
import type { Enums } from "@fleet/shared";

import { useDriverLocationTracking } from "../hooks/useDriverLocationTracking";

type LegDetailRow = {
  id: string;
  sequence: number;
  leg_type: keyof typeof LEG_TYPE_LABELS;
  status: Enums<"leg_status">;
  scheduled_at: string;
  pickup_address: string;
  dropoff_address: string;
  journeys: { reference_code: string | null } | null;
};

const ADVANCE: Partial<
  Record<Enums<"leg_status">, { next: Enums<"leg_status">; label: string }>
> = {
  driver_assigned: { next: "en_route_to_pickup", label: "Start route to pickup" },
  en_route_to_pickup: { next: "arrived", label: "Mark arrived at pickup" },
  arrived: { next: "passenger_on_board", label: "Passenger on board" },
  passenger_on_board: { next: "completed", label: "Complete leg" },
};

export function LegDetailScreen({ navigation, route }: DriverScreenProps<"LegDetail">) {
  const { legId } = route.params;
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [leg, setLeg] = useState<LegDetailRow | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("legs")
      .select(
        `
        id,
        sequence,
        leg_type,
        status,
        scheduled_at,
        pickup_address,
        dropoff_address,
        journeys ( reference_code )
      `,
      )
      .eq("id", legId)
      .single();

    if (error) {
      console.error("Failed to load leg", error.message);
    }
    if (data) setLeg(data as LegDetailRow);
    else setLeg(null);
    setLoading(false);
  }, [legId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load]),
  );

  const trackingEnabled =
    leg?.status === "en_route_to_pickup" || leg?.status === "passenger_on_board";

  useDriverLocationTracking({
    legId: leg?.id,
    enabled: Boolean(leg?.id && trackingEnabled),
  });

  useEffect(() => {
    if (!leg) return;
    if (leg.status !== "completed" && leg.status !== "cancelled") return;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) await supabase.from("driver_positions").delete().eq("user_id", user.id);
    })();
  }, [leg?.id, leg?.status]);

  async function advance() {
    if (!leg) return;
    const step = ADVANCE[leg.status];
    if (!step) return;
    setBusy(true);
    const { error } = await supabase.rpc("driver_update_leg_status", {
      p_leg_id: leg.id,
      p_status: step.next,
    });
    setBusy(false);
    if (error) {
      Alert.alert("Update failed", error.message);
      return;
    }
    await load();
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  if (!leg) {
    return (
      <View style={styles.centered}>
        <Text style={styles.empty}>Could not load this leg. Pull back and try again.</Text>
        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.back}>← Back</Text>
        </Pressable>
      </View>
    );
  }

  const step = ADVANCE[leg.status];
  const ref = leg.journeys?.reference_code ?? "";

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable onPress={() => navigation.goBack()}>
        <Text style={styles.back}>← Back</Text>
      </Pressable>
      <Text style={styles.ref}>{ref}</Text>
      <Text style={styles.title}>
        Leg {leg.sequence}: {LEG_TYPE_LABELS[leg.leg_type]}
      </Text>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{LEG_STATUS_LABELS[leg.status]}</Text>
      </View>
      <Text style={styles.time}>{new Date(leg.scheduled_at).toLocaleString()}</Text>

      <Text style={styles.section}>Pickup</Text>
      <Text style={styles.body}>{leg.pickup_address}</Text>
      <Text style={styles.section}>Dropoff</Text>
      <Text style={styles.body}>{leg.dropoff_address}</Text>

      {trackingEnabled && (
        <Text style={styles.tracking}>Live location sharing is on for this leg.</Text>
      )}

      {leg.status === "scheduled" && (
        <Text style={styles.hint}>Waiting for dispatch to assign this leg to you.</Text>
      )}

      {step && (
        <Pressable
          style={[styles.cta, busy && styles.ctaDisabled]}
          onPress={advance}
          disabled={busy}
        >
          <Text style={styles.ctaText}>{busy ? "Updating…" : step.label}</Text>
        </Pressable>
      )}

      {leg.status === "completed" && (
        <Text style={styles.done}>Leg completed. Great job.</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f172a" },
  content: { padding: 20, paddingBottom: 40 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#0f172a" },
  empty: { color: "#94a3b8", textAlign: "center", paddingHorizontal: 32, fontSize: 16 },
  backButton: { marginTop: 16 },
  back: { color: "#60a5fa", marginBottom: 16, fontSize: 16 },
  ref: { fontSize: 14, color: "#94a3b8" },
  title: { fontSize: 22, fontWeight: "700", color: "#f8fafc", marginTop: 4 },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: "#312e81",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 12,
  },
  badgeText: { color: "#c7d2fe", fontWeight: "600", fontSize: 13 },
  time: { marginTop: 12, color: "#64748b", fontSize: 14 },
  section: { marginTop: 24, fontSize: 13, fontWeight: "600", color: "#64748b", textTransform: "uppercase" },
  body: { marginTop: 8, fontSize: 16, color: "#e2e8f0", lineHeight: 24 },
  hint: { marginTop: 24, fontSize: 14, color: "#94a3b8", fontStyle: "italic" },
  tracking: {
    marginTop: 16,
    fontSize: 13,
    color: "#4ade80",
    fontWeight: "500",
  },
  cta: {
    marginTop: 32,
    backgroundColor: "#2563eb",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  ctaDisabled: { opacity: 0.7 },
  ctaText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  done: { marginTop: 24, fontSize: 16, color: "#4ade80" },
});
