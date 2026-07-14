import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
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
  LEG_STATUS_LABELS,
  LEG_TYPE_LABELS,
} from "@fleet/shared";
import type { Enums } from "@fleet/shared";

const LIVE_MAP_STATUSES: Enums<"leg_status">[] = [
  "driver_assigned",
  "en_route_to_pickup",
  "arrived",
  "passenger_on_board",
];

type LegRow = {
  id: string;
  sequence: number;
  leg_type: keyof typeof LEG_TYPE_LABELS;
  status: Enums<"leg_status">;
  scheduled_at: string;
  pickup_address: string;
  dropoff_address: string;
  pickup_lat: number | null;
  pickup_lng: number | null;
  dropoff_lat: number | null;
  dropoff_lng: number | null;
  leg_assignments: Array<{
    driver_id: string;
    profiles: { full_name: string } | null;
    vehicles: { registration: string; make_model: string } | null;
  }> | null;
};

function canOpenLiveMap(leg: LegRow): boolean {
  const d = leg.leg_assignments?.[0]?.driver_id;
  return Boolean(d && LIVE_MAP_STATUSES.includes(leg.status));
}

export function JourneyDetailScreen({
  navigation,
  route,
}: CustomerScreenProps<"JourneyDetail">) {
  const { journeyId } = route.params;
  const [loading, setLoading] = useState(true);
  const [referenceCode, setReferenceCode] = useState<string | null>(null);
  const [status, setStatus] = useState<keyof typeof JOURNEY_STATUS_LABELS>("draft");
  const [country, setCountry] = useState<keyof typeof COUNTRY_LABELS>("GB");
  const [flight, setFlight] = useState<{
    flight_number: string;
    airline: string | null;
    arrival_airport: string | null;
    departure_airport: string | null;
    scheduled_arrival: string | null;
  } | null>(null);
  const [legs, setLegs] = useState<LegRow[]>([]);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("journeys")
      .select(
        `
        reference_code,
        status,
        country,
        flights (
          flight_number,
          airline,
          arrival_airport,
          departure_airport,
          scheduled_arrival
        ),
        legs (
          id,
          sequence,
          leg_type,
          status,
          scheduled_at,
          pickup_address,
          dropoff_address,
          pickup_lat,
          pickup_lng,
          dropoff_lat,
          dropoff_lng,
          leg_assignments (
            driver_id,
            profiles!leg_assignments_driver_id_fkey ( full_name ),
            vehicles ( registration, make_model )
          )
        )
      `,
      )
      .eq("id", journeyId)
      .single();

    if (!error && data) {
      setReferenceCode(data.reference_code);
      setStatus(data.status as keyof typeof JOURNEY_STATUS_LABELS);
      setCountry(data.country as keyof typeof COUNTRY_LABELS);
      const rawFlights = data.flights as unknown;
      let flightRow: {
        flight_number: string;
        airline: string | null;
        arrival_airport: string | null;
        departure_airport: string | null;
        scheduled_arrival: string | null;
      } | null = null;
      if (Array.isArray(rawFlights) && rawFlights[0]) {
        flightRow = rawFlights[0] as typeof flightRow;
      } else if (rawFlights && !Array.isArray(rawFlights)) {
        flightRow = rawFlights as typeof flightRow;
      }
      setFlight(flightRow);
      const legList = (data.legs as LegRow[] | null) ?? [];
      setLegs([...legList].sort((a, b) => a.sequence - b.sequence));
    }
    setLoading(false);
  }, [journeyId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load]),
  );

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable onPress={() => navigation.goBack()}>
        <Text style={styles.back}>← Back</Text>
      </Pressable>
      <Text style={styles.title}>{referenceCode ?? "Journey"}</Text>
      <Text style={styles.subtitle}>
        {JOURNEY_STATUS_LABELS[status]} · {COUNTRY_LABELS[country]}
      </Text>

      <Pressable
        style={styles.cta}
        onPress={() =>
          navigation.navigate("NewRequest", {
            journeyId,
            referenceCode,
          })
        }
      >
        <Text style={styles.ctaText}>Request a change or extra trip</Text>
      </Pressable>

      {flight && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Flight</Text>
          <Text style={styles.body}>
            {flight.flight_number}
            {flight.airline ? ` · ${flight.airline}` : ""}
          </Text>
          <Text style={styles.bodyMuted}>
            {flight.departure_airport ?? "?"} → {flight.arrival_airport ?? "?"}
          </Text>
          {flight.scheduled_arrival && (
            <Text style={styles.bodyMuted}>
              Arrives: {new Date(flight.scheduled_arrival).toLocaleString()}
            </Text>
          )}
        </View>
      )}

      <Text style={styles.sectionTitle}>Your legs</Text>
      {legs.map((leg) => {
        const assign = leg.leg_assignments?.[0];
        const driverName = assign?.profiles?.full_name;
        const vehicle = assign?.vehicles;
        return (
          <View key={leg.id} style={styles.legCard}>
            <Text style={styles.legTitle}>
              Leg {leg.sequence}: {LEG_TYPE_LABELS[leg.leg_type]}
            </Text>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{LEG_STATUS_LABELS[leg.status]}</Text>
            </View>
            <Text style={styles.bodyMuted}>
              {new Date(leg.scheduled_at).toLocaleString()}
            </Text>
            <Text style={styles.body}>{leg.pickup_address}</Text>
            <Text style={styles.arrow}>↓</Text>
            <Text style={styles.body}>{leg.dropoff_address}</Text>
            {driverName ? (
              <Text style={styles.driver}>
                Driver: {driverName}
                {vehicle ? ` · ${vehicle.registration}` : ""}
              </Text>
            ) : (
              <Text style={styles.bodyMuted}>Driver not assigned yet</Text>
            )}
            {canOpenLiveMap(leg) && (
              <Pressable
                style={styles.trackBtn}
                onPress={() => navigation.navigate("TrackDriver", { legId: leg.id })}
              >
                <Text style={styles.trackBtnText}>Live map & ETA</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  content: { padding: 20, paddingBottom: 40 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  back: { color: "#2563eb", marginBottom: 16, fontSize: 16 },
  title: { fontSize: 26, fontWeight: "700", color: "#0f172a" },
  subtitle: { fontSize: 15, color: "#64748b", marginTop: 4 },
  cta: {
    backgroundColor: "#1e293b",
    padding: 14,
    borderRadius: 12,
    marginTop: 20,
    alignItems: "center",
  },
  ctaText: { color: "#fff", fontWeight: "600", fontSize: 15 },
  section: { marginTop: 28 },
  sectionTitle: { fontSize: 18, fontWeight: "600", color: "#0f172a", marginTop: 24 },
  body: { marginTop: 8, fontSize: 15, color: "#334155", lineHeight: 22 },
  bodyMuted: { marginTop: 6, fontSize: 14, color: "#64748b" },
  legCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  legTitle: { fontSize: 16, fontWeight: "600", color: "#1e293b" },
  badge: {
    alignSelf: "flex-start",
    marginTop: 8,
    backgroundColor: "#e0e7ff",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: { fontSize: 12, fontWeight: "600", color: "#3730a3" },
  arrow: { textAlign: "center", color: "#94a3b8", marginVertical: 4 },
  driver: { marginTop: 12, fontSize: 14, color: "#2563eb", fontWeight: "500" },
  trackBtn: {
    marginTop: 14,
    backgroundColor: "#2563eb",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignSelf: "flex-start",
  },
  trackBtnText: { color: "#fff", fontWeight: "600", fontSize: 14 },
});
