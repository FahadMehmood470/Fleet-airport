import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Location from "expo-location";
import { useFocusEffect } from "@react-navigation/native";
import { ActionCard, StatusBanner, useSweetAlert } from "@fleet/mobile";
import { supabase } from "../supabase";
import type { DriverScreenProps } from "../navigationTypes";
import {
  haversineKm,
  LEG_STATUS_LABELS,
  LEG_TYPE_LABELS,
  roughEtaMinutes,
} from "@fleet/shared";
import type { Enums } from "@fleet/shared";
import { useDriverLocationTracking } from "../hooks/useDriverLocationTracking";
import { DriverMapView, DriverMarker, DriverPolyline } from "../components/DriverMap";

type LegDetailRow = {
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
  journeys: { reference_code: string | null } | null;
};

type LatLng = { lat: number; lng: number };

const ADVANCE: Partial<
  Record<Enums<"leg_status">, { next: Enums<"leg_status">; label: string }>
> = {
  driver_assigned: { next: "en_route_to_pickup", label: "Start route to pickup" },
  en_route_to_pickup: { next: "arrived", label: "Mark arrived at pickup" },
  arrived: { next: "passenger_on_board", label: "Passenger on board" },
  passenger_on_board: { next: "completed", label: "Complete leg" },
};

function mapsUrl(dest: LatLng, label: string): string {
  const q = encodeURIComponent(`${dest.lat},${dest.lng} (${label})`);
  if (Platform.OS === "ios") {
    return `http://maps.apple.com/?daddr=${dest.lat},${dest.lng}&q=${q}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}&travelmode=driving`;
}

export function LegDetailScreen({ navigation, route }: DriverScreenProps<"LegDetail">) {
  const { legId } = route.params;
  const mapRef = useRef<{
    animateToRegion: (region: {
      latitude: number;
      longitude: number;
      latitudeDelta: number;
      longitudeDelta: number;
    }) => void;
    fitToCoordinates: (
      coords: Array<{ latitude: number; longitude: number }>,
      options?: {
        edgePadding?: { top: number; right: number; bottom: number; left: number };
        animated?: boolean;
      },
    ) => void;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [leg, setLeg] = useState<LegDetailRow | null>(null);
  const [selfPos, setSelfPos] = useState<LatLng | null>(null);
  const [roadRoute, setRoadRoute] = useState<{
    distanceKm: number;
    durationMinutes: number;
    polyline: Array<{ latitude: number; longitude: number }>;
  } | null>(null);
  const sweet = useSweetAlert();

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
        pickup_lat,
        pickup_lng,
        dropoff_lat,
        dropoff_lng,
        journeys ( reference_code )
      `,
      )
      .eq("id", legId)
      .single();

    if (error) {
      console.error("Failed to load leg", error.message);
    }
    if (data) setLeg(data as unknown as LegDetailRow);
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
    onPosition: setSelfPos,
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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (cancelled || status !== "granted") return;
      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      if (!cancelled) {
        setSelfPos({
          lat: current.coords.latitude,
          lng: current.coords.longitude,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [legId]);

  const pickup = useMemo<LatLng | null>(() => {
    if (!leg) return null;
    if (leg.pickup_lat != null && leg.pickup_lng != null) {
      return { lat: leg.pickup_lat, lng: leg.pickup_lng };
    }
    return null;
  }, [leg]);

  const dropoff = useMemo<LatLng | null>(() => {
    if (!leg) return null;
    if (leg.dropoff_lat != null && leg.dropoff_lng != null) {
      return { lat: leg.dropoff_lat, lng: leg.dropoff_lng };
    }
    return null;
  }, [leg]);

  const navTarget = useMemo(() => {
    if (!leg) return null;
    if (leg.status === "passenger_on_board") {
      return dropoff ? { ...dropoff, label: "Dropoff" } : null;
    }
    return pickup ? { ...pickup, label: "Pickup" } : null;
  }, [leg, pickup, dropoff]);

  const distanceEta = useMemo(() => {
    if (!selfPos || !navTarget) return null;
    if (roadRoute) {
      return {
        km: roadRoute.distanceKm,
        mins: roadRoute.durationMinutes,
        source: "road" as const,
      };
    }
    const km = haversineKm(selfPos.lat, selfPos.lng, navTarget.lat, navTarget.lng);
    return { km, mins: roughEtaMinutes(km), source: "straight" as const };
  }, [selfPos, navTarget, roadRoute]);

  useEffect(() => {
    const adminBase = process.env.EXPO_PUBLIC_ADMIN_API_URL?.replace(/\/$/, "");
    if (!adminBase || !selfPos || !navTarget || !legId) {
      setRoadRoute(null);
      return;
    }

    let cancelled = false;
    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token || cancelled) return;
      const q = new URLSearchParams({
        originLat: String(selfPos.lat),
        originLng: String(selfPos.lng),
      });
      try {
        const res = await fetch(
          `${adminBase}/api/legs/${legId}/directions?${q.toString()}`,
          { headers: { Authorization: `Bearer ${session.access_token}` } },
        );
        if (!res.ok) {
          if (!cancelled) setRoadRoute(null);
          return;
        }
        const data = (await res.json()) as {
          distanceKm: number;
          durationMinutes: number;
          polyline: Array<{ latitude: number; longitude: number }>;
        };
        if (!cancelled) setRoadRoute(data);
      } catch {
        if (!cancelled) setRoadRoute(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selfPos, navTarget, legId]);

  useEffect(() => {
    const points: Array<{ latitude: number; longitude: number }> = [];
    if (selfPos) points.push({ latitude: selfPos.lat, longitude: selfPos.lng });
    if (pickup) points.push({ latitude: pickup.lat, longitude: pickup.lng });
    if (dropoff) points.push({ latitude: dropoff.lat, longitude: dropoff.lng });
    if (points.length < 1) return;
    if (points.length === 1) {
      mapRef.current?.animateToRegion({
        ...points[0],
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      });
      return;
    }
    mapRef.current?.fitToCoordinates(points, {
      edgePadding: { top: 40, right: 40, bottom: 40, left: 40 },
      animated: true,
    });
  }, [selfPos, pickup, dropoff]);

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
      sweet.error("Update failed", error.message);
      return;
    }
    sweet.success("Status updated", step.label);
    await load();
  }

  async function openExternalNav() {
    if (!navTarget) {
      sweet.info(
        "Coordinates missing",
        "Ask dispatch to geocode this leg in the admin app first.",
      );
      return;
    }
    const url = mapsUrl(navTarget, navTarget.label);
    const can = await Linking.canOpenURL(url);
    if (!can) {
      sweet.error("Cannot open maps", "No maps app is available on this device.");
      return;
    }
    await Linking.openURL(url);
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
        <ActionCard
          title="Could not load this leg"
          body="Pull back and try again."
          actionLabel="Go back"
          onPress={() => navigation.goBack()}
        />
      </View>
    );
  }

  const step = ADVANCE[leg.status];
  const ref = leg.journeys?.reference_code ?? "";
  const initialRegion = selfPos
    ? {
        latitude: selfPos.lat,
        longitude: selfPos.lng,
        latitudeDelta: 0.08,
        longitudeDelta: 0.08,
      }
    : pickup
      ? {
          latitude: pickup.lat,
          longitude: pickup.lng,
          latitudeDelta: 0.08,
          longitudeDelta: 0.08,
        }
      : {
          latitude: 51.47,
          longitude: -0.45,
          latitudeDelta: 0.2,
          longitudeDelta: 0.2,
        };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {sweet.SweetHost}
      <Pressable onPress={() => navigation.goBack()}>
        <Text style={styles.back}>← Back</Text>
      </Pressable>
      <Text style={styles.ref}>{ref || "Journey"}</Text>
      <Text style={styles.title}>
        Leg {leg.sequence}: {LEG_TYPE_LABELS[leg.leg_type]}
      </Text>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{LEG_STATUS_LABELS[leg.status]}</Text>
      </View>
      <Text style={styles.time}>{new Date(leg.scheduled_at).toLocaleString()}</Text>

      {trackingEnabled && (
        <StatusBanner
          tone="success"
          title="Live location sharing is on"
          subtitle="The customer can see your position on their map."
        />
      )}

      {distanceEta && (
        <StatusBanner
          tone="info"
          title={`~${distanceEta.km.toFixed(1)} km · ~${distanceEta.mins} min to ${navTarget?.label ?? "destination"}`}
          subtitle={
            distanceEta.source === "road"
              ? "Driving estimate via Google Directions."
              : "Straight-line estimate until road ETA is configured."
          }
        />
      )}

      <View style={styles.mapCard}>
        <DriverMapView
          ref={mapRef as never}
          style={styles.map}
          initialRegion={initialRegion}
        >
          {selfPos && (
            <DriverMarker
              coordinate={{ latitude: selfPos.lat, longitude: selfPos.lng }}
              title="You"
              pinColor="#2563eb"
            />
          )}
          {pickup && (
            <DriverMarker
              coordinate={{ latitude: pickup.lat, longitude: pickup.lng }}
              title="Pickup"
              pinColor="#16a34a"
            />
          )}
          {dropoff && (
            <DriverMarker
              coordinate={{ latitude: dropoff.lat, longitude: dropoff.lng }}
              title="Dropoff"
              pinColor="#dc2626"
            />
          )}
          {roadRoute && roadRoute.polyline.length > 1 && (
            <DriverPolyline
              coordinates={roadRoute.polyline}
              strokeColor="#60a5fa"
              strokeWidth={4}
            />
          )}
        </DriverMapView>
        {!pickup && !dropoff && (
          <Text style={styles.mapHint}>
            No saved coordinates yet. Dispatch can geocode this leg in admin.
          </Text>
        )}
      </View>

      <Text style={styles.section}>Pickup</Text>
      <Text style={styles.body}>{leg.pickup_address}</Text>
      <Text style={styles.section}>Dropoff</Text>
      <Text style={styles.body}>{leg.dropoff_address}</Text>

      {leg.status === "scheduled" && (
        <StatusBanner
          tone="warning"
          title="Waiting for dispatch"
          subtitle="This leg is not assigned to you yet."
        />
      )}

      <Pressable style={styles.secondaryCta} onPress={openExternalNav}>
        <Text style={styles.secondaryCtaText}>
          Open in {Platform.OS === "ios" ? "Apple Maps" : "Google Maps"}
        </Text>
      </Pressable>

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
        <StatusBanner tone="success" title="Leg completed. Great job." />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f172a" },
  content: { padding: 20, paddingBottom: 40 },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#0f172a",
  },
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
  mapCard: {
    marginTop: 16,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#1e293b",
    backgroundColor: "#1e293b",
  },
  map: { height: 260, width: "100%" },
  mapHint: {
    padding: 12,
    color: "#94a3b8",
    fontSize: 13,
    textAlign: "center",
  },
  section: {
    marginTop: 24,
    fontSize: 13,
    fontWeight: "600",
    color: "#64748b",
    textTransform: "uppercase",
  },
  body: { marginTop: 8, fontSize: 16, color: "#e2e8f0", lineHeight: 24 },
  secondaryCta: {
    marginTop: 20,
    borderWidth: 1,
    borderColor: "#334155",
    backgroundColor: "#1e293b",
    padding: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  secondaryCtaText: { color: "#e2e8f0", fontSize: 15, fontWeight: "600" },
  cta: {
    marginTop: 12,
    backgroundColor: "#2563eb",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  ctaDisabled: { opacity: 0.7 },
  ctaText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
