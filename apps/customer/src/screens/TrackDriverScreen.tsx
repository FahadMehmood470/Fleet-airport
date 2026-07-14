import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import MapView, { Marker, Polyline } from "react-native-maps";
import * as Location from "expo-location";
import { useFocusEffect } from "@react-navigation/native";
import { supabase } from "../supabase";
import type { CustomerScreenProps } from "../navigationTypes";
import {
  haversineKm,
  LEG_STATUS_LABELS,
  roughEtaMinutes,
} from "@fleet/shared";
import type { Enums } from "@fleet/shared";

type LegData = {
  id: string;
  status: Enums<"leg_status">;
  pickup_address: string;
  dropoff_address: string;
  pickup_lat: number | null;
  pickup_lng: number | null;
  dropoff_lat: number | null;
  dropoff_lng: number | null;
  leg_assignments: { driver_id: string }[] | null;
};

export function TrackDriverScreen({
  navigation,
  route,
}: CustomerScreenProps<"TrackDriver">) {
  const { legId } = route.params;
  const mapRef = useRef<MapView | null>(null);
  const [leg, setLeg] = useState<LegData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [driverPos, setDriverPos] = useState<{
    lat: number;
    lng: number;
    updated_at: string;
  } | null>(null);
  const [geocodedPickup, setGeocodedPickup] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [geocodedDropoff, setGeocodedDropoff] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [roadRoute, setRoadRoute] = useState<{
    distanceKm: number;
    durationMinutes: number;
    polyline: Array<{ latitude: number; longitude: number }>;
  } | null>(null);

  const loadLeg = useCallback(async () => {
    setLoadError(null);
    const { data, error } = await supabase
      .from("legs")
      .select(
        `
        id,
        status,
        pickup_address,
        dropoff_address,
        pickup_lat,
        pickup_lng,
        dropoff_lat,
        dropoff_lng,
        leg_assignments ( driver_id )
      `,
      )
      .eq("id", legId)
      .single();

    if (error || !data) {
      setLoadError(error?.message ?? "Could not load this leg.");
      setLeg(null);
      return;
    }

    const row = data as LegData;
    setLeg(row);

    const perm = await Location.requestForegroundPermissionsAsync();

    const driverId = row.leg_assignments?.[0]?.driver_id;
    if (driverId) {
      const { data: pos } = await supabase
        .from("driver_positions")
        .select("lat, lng, updated_at")
        .eq("user_id", driverId)
        .maybeSingle();
      if (pos) setDriverPos(pos);
    }

    if (perm.status === "granted") {
      if (row.pickup_lat == null || row.pickup_lng == null) {
        try {
          const r = await Location.geocodeAsync(row.pickup_address);
          if (r[0]) setGeocodedPickup({ lat: r[0].latitude, lng: r[0].longitude });
        } catch {
          setGeocodedPickup(null);
        }
      } else {
        setGeocodedPickup({ lat: row.pickup_lat, lng: row.pickup_lng });
      }

      if (row.dropoff_lat == null || row.dropoff_lng == null) {
        try {
          const r = await Location.geocodeAsync(row.dropoff_address);
          if (r[0]) setGeocodedDropoff({ lat: r[0].latitude, lng: r[0].longitude });
        } catch {
          setGeocodedDropoff(null);
        }
      } else {
        setGeocodedDropoff({ lat: row.dropoff_lat, lng: row.dropoff_lng });
      }
    } else {
      if (row.pickup_lat != null && row.pickup_lng != null) {
        setGeocodedPickup({ lat: row.pickup_lat, lng: row.pickup_lng });
      }
      if (row.dropoff_lat != null && row.dropoff_lng != null) {
        setGeocodedDropoff({ lat: row.dropoff_lat, lng: row.dropoff_lng });
      }
    }
  }, [legId]);

  useFocusEffect(
    useCallback(() => {
      loadLeg();
    }, [loadLeg]),
  );

  const driverId = leg?.leg_assignments?.[0]?.driver_id;

  useEffect(() => {
    if (!driverId) return;

    const channel = supabase
      .channel(`driver-pos-${driverId}-${legId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "driver_positions",
          filter: `user_id=eq.${driverId}`,
        },
        (payload) => {
          const next = payload.new as {
            lat?: number;
            lng?: number;
            updated_at?: string;
            leg_id?: string | null;
          } | null;
          if (next == null || next.lat == null || next.lng == null) return;
          if (next.leg_id != null && next.leg_id !== legId) return;
          setDriverPos({
            lat: next.lat,
            lng: next.lng,
            updated_at: next.updated_at ?? new Date().toISOString(),
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [driverId, legId]);

  const target = useMemo(() => {
    if (!leg) return null;
    if (leg.status === "passenger_on_board") {
      if (leg.dropoff_lat != null && leg.dropoff_lng != null) {
        return { lat: leg.dropoff_lat, lng: leg.dropoff_lng, label: "Dropoff" };
      }
      if (geocodedDropoff) return { ...geocodedDropoff, label: "Dropoff" };
      return null;
    }
    if (leg.pickup_lat != null && leg.pickup_lng != null) {
      return { lat: leg.pickup_lat, lng: leg.pickup_lng, label: "Pickup" };
    }
    if (geocodedPickup) return { ...geocodedPickup, label: "Pickup" };
    return null;
  }, [leg, geocodedPickup, geocodedDropoff]);

  const distanceEta = useMemo(() => {
    if (!driverPos || !target) return null;
    if (roadRoute) {
      return { km: roadRoute.distanceKm, mins: roadRoute.durationMinutes, source: "road" as const };
    }
    const km = haversineKm(driverPos.lat, driverPos.lng, target.lat, target.lng);
    const mins = roughEtaMinutes(km);
    return { km, mins, source: "straight" as const };
  }, [driverPos, target, roadRoute]);

  useEffect(() => {
    const adminBase = process.env.EXPO_PUBLIC_ADMIN_API_URL?.replace(/\/$/, "");
    if (!adminBase || !driverPos || !target || !legId) {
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
        originLat: String(driverPos.lat),
        originLng: String(driverPos.lng),
        destLat: String(target.lat),
        destLng: String(target.lng),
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
  }, [driverPos, target, legId]);

  const stale = useMemo(() => {
    if (!driverPos?.updated_at) return false;
    return Date.now() - new Date(driverPos.updated_at).getTime() > 180_000;
  }, [driverPos]);

  useEffect(() => {
    if (!driverPos || !target) return;
    mapRef.current?.fitToCoordinates(
      [
        { latitude: driverPos.lat, longitude: driverPos.lng },
        { latitude: target.lat, longitude: target.lng },
      ],
      { edgePadding: { top: 100, right: 60, bottom: 120, left: 60 }, animated: true },
    );
  }, [driverPos, target]);

  if (loadError) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{loadError}</Text>
        <Pressable onPress={() => navigation.goBack()}>
          <Text style={styles.link}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  if (!leg) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!driverId) {
    return (
      <View style={styles.centered}>
        <Text style={styles.body}>No driver assigned to this leg yet.</Text>
        <Pressable onPress={() => navigation.goBack()}>
          <Text style={styles.link}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const initialRegion = driverPos
    ? {
        latitude: driverPos.lat,
        longitude: driverPos.lng,
        latitudeDelta: 0.08,
        longitudeDelta: 0.08,
      }
    : target
      ? {
          latitude: target.lat,
          longitude: target.lng,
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
    <View style={styles.container}>
      <Pressable style={styles.backRow} onPress={() => navigation.goBack()}>
        <Text style={styles.back}>← Back</Text>
      </Pressable>
      <Text style={styles.title}>Live tracking</Text>
      <Text style={styles.meta}>
        {LEG_STATUS_LABELS[leg.status]} · {target ? `Heading to ${target.label}` : "Map targets loading…"}
      </Text>

      {distanceEta && (
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>
            ~{distanceEta.km.toFixed(1)} km · ~{distanceEta.mins} min
          </Text>
          <Text style={styles.bannerSub}>
            {distanceEta.source === "road"
              ? "Driving estimate via Google Directions."
              : "Straight-line estimate; set EXPO_PUBLIC_ADMIN_API_URL for road ETA."}
          </Text>
        </View>
      )}
      {stale && driverPos && (
        <Text style={styles.stale}>Last location update may be stale.</Text>
      )}

      <MapView ref={mapRef} style={styles.map} initialRegion={initialRegion}>
        {driverPos && (
          <Marker
            coordinate={{ latitude: driverPos.lat, longitude: driverPos.lng }}
            title="Driver"
            pinColor="#2563eb"
          />
        )}
        {target && (
          <Marker
            coordinate={{ latitude: target.lat, longitude: target.lng }}
            title={target.label}
            pinColor="#16a34a"
          />
        )}
        {roadRoute && roadRoute.polyline.length > 1 && (
          <Polyline
            coordinates={roadRoute.polyline}
            strokeColor="#2563eb"
            strokeWidth={4}
          />
        )}
      </MapView>

      {!driverPos && (
        <Text style={styles.hint}>
          Waiting for the driver&apos;s GPS… They share location while the trip is active.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  backRow: { paddingTop: 48, paddingHorizontal: 20 },
  back: { color: "#2563eb", fontSize: 16 },
  title: { fontSize: 22, fontWeight: "700", color: "#0f172a", paddingHorizontal: 20, marginTop: 8 },
  meta: { fontSize: 14, color: "#64748b", paddingHorizontal: 20, marginTop: 4 },
  banner: {
    marginHorizontal: 20,
    marginTop: 12,
    padding: 12,
    backgroundColor: "#eff6ff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#bfdbfe",
  },
  bannerTitle: { fontSize: 17, fontWeight: "600", color: "#1e3a8a" },
  bannerSub: { fontSize: 12, color: "#475569", marginTop: 4 },
  stale: { color: "#b45309", fontSize: 13, paddingHorizontal: 20, marginTop: 8 },
  map: { flex: 1, margin: 16, borderRadius: 12, overflow: "hidden" },
  hint: { padding: 16, fontSize: 13, color: "#64748b", textAlign: "center" },
  errorText: { color: "#b91c1c", textAlign: "center", marginBottom: 16 },
  body: { fontSize: 16, color: "#334155", marginBottom: 16 },
  link: { color: "#2563eb", fontSize: 16 },
});
