import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import MapView, { Marker, Polyline } from "react-native-maps";
import * as Location from "expo-location";
import { useFocusEffect } from "@react-navigation/native";
import { ActionCard, StatusBanner } from "@fleet/mobile";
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

type LatLng = { lat: number; lng: number };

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
  const [geocodedPickup, setGeocodedPickup] = useState<LatLng | null>(null);
  const [geocodedDropoff, setGeocodedDropoff] = useState<LatLng | null>(null);
  const [roadRoute, setRoadRoute] = useState<{
    distanceKm: number;
    durationMinutes: number;
    polyline: Array<{ latitude: number; longitude: number }>;
  } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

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

    const row = data as unknown as LegData;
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

    async function resolvePoint(
      lat: number | null,
      lng: number | null,
      address: string,
    ): Promise<LatLng | null> {
      if (lat != null && lng != null) return { lat, lng };
      if (perm.status !== "granted") return null;
      try {
        const r = await Location.geocodeAsync(address);
        if (r[0]) return { lat: r[0].latitude, lng: r[0].longitude };
      } catch {
        return null;
      }
      return null;
    }

    setGeocodedPickup(await resolvePoint(row.pickup_lat, row.pickup_lng, row.pickup_address));
    setGeocodedDropoff(
      await resolvePoint(row.dropoff_lat, row.dropoff_lng, row.dropoff_address),
    );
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
    const timer = setTimeout(() => {
      void (async () => {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.access_token || cancelled) return;

        const q = new URLSearchParams({
          originLat: String(driverPos.lat),
          originLng: String(driverPos.lng),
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
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [driverPos, target, legId]);

  const stale = useMemo(() => {
    if (!driverPos?.updated_at) return false;
    return Date.now() - new Date(driverPos.updated_at).getTime() > 180_000;
  }, [driverPos]);

  function fitMap() {
    const points: Array<{ latitude: number; longitude: number }> = [];
    if (driverPos) points.push({ latitude: driverPos.lat, longitude: driverPos.lng });
    if (target) points.push({ latitude: target.lat, longitude: target.lng });
    if (geocodedPickup && target?.label !== "Pickup") {
      points.push({ latitude: geocodedPickup.lat, longitude: geocodedPickup.lng });
    }
    if (geocodedDropoff && target?.label !== "Dropoff") {
      points.push({ latitude: geocodedDropoff.lat, longitude: geocodedDropoff.lng });
    }
    if (points.length === 0) return;
    if (points.length === 1) {
      mapRef.current?.animateToRegion({
        ...points[0],
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      });
      return;
    }
    mapRef.current?.fitToCoordinates(points, {
      edgePadding: { top: 80, right: 50, bottom: 160, left: 50 },
      animated: true,
    });
  }

  useEffect(() => {
    fitMap();
  }, [driverPos, target, geocodedPickup, geocodedDropoff]);

  async function onRefresh() {
    setRefreshing(true);
    await loadLeg();
    setRefreshing(false);
  }

  if (loadError) {
    return (
      <View style={styles.centered}>
        <StatusBanner tone="error" title="Could not load map" subtitle={loadError} />
        <Pressable onPress={() => navigation.goBack()} style={styles.linkBtn}>
          <Text style={styles.link}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  if (!leg) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={styles.loadingText}>Loading live map…</Text>
      </View>
    );
  }

  if (!driverId) {
    return (
      <View style={styles.centered}>
        <ActionCard
          title="No driver assigned yet"
          body="Once dispatch assigns a driver, you can follow their live location here."
          actionLabel="Go back"
          onPress={() => navigation.goBack()}
        />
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
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()}>
          <Text style={styles.back}>← Back</Text>
        </Pressable>
        <Text style={styles.title}>Live tracking</Text>
        <Text style={styles.meta}>
          {LEG_STATUS_LABELS[leg.status]}
          {target ? ` · Heading to ${target.label}` : ""}
        </Text>
      </View>

      {distanceEta ? (
        <StatusBanner
          tone="info"
          title={`~${distanceEta.km.toFixed(1)} km · ~${distanceEta.mins} min`}
          subtitle={
            distanceEta.source === "road"
              ? "Driving estimate via Google Directions."
              : "Straight-line estimate. Set EXPO_PUBLIC_ADMIN_API_URL for road ETA."
          }
        />
      ) : null}

      {stale && driverPos ? (
        <StatusBanner
          tone="warning"
          title="Location may be stale"
          subtitle="The driver’s last GPS update was more than 3 minutes ago."
        />
      ) : null}

      {!driverPos ? (
        <StatusBanner
          tone="info"
          title="Waiting for driver GPS"
          subtitle="Location sharing starts when the driver is en route or has you on board."
        />
      ) : null}

      <View style={styles.mapWrap}>
        <MapView
          ref={mapRef}
          style={styles.map}
          initialRegion={initialRegion}
          showsUserLocation={Platform.OS !== "web"}
          showsMyLocationButton={false}
        >
          {driverPos && (
            <Marker
              coordinate={{ latitude: driverPos.lat, longitude: driverPos.lng }}
              title="Driver"
              pinColor="#2563eb"
            />
          )}
          {geocodedPickup && (
            <Marker
              coordinate={{
                latitude: geocodedPickup.lat,
                longitude: geocodedPickup.lng,
              }}
              title="Pickup"
              pinColor="#16a34a"
            />
          )}
          {geocodedDropoff && (
            <Marker
              coordinate={{
                latitude: geocodedDropoff.lat,
                longitude: geocodedDropoff.lng,
              }}
              title="Dropoff"
              pinColor="#dc2626"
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

        <View style={styles.mapControls}>
          <Pressable style={styles.controlBtn} onPress={fitMap}>
            <Text style={styles.controlText}>Fit route</Text>
          </Pressable>
          <Pressable
            style={[styles.controlBtn, refreshing && styles.controlDisabled]}
            onPress={onRefresh}
            disabled={refreshing}
          >
            <Text style={styles.controlText}>{refreshing ? "…" : "Refresh"}</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.sheet}>
        <Text style={styles.sheetLabel}>Pickup</Text>
        <Text style={styles.sheetBody}>{leg.pickup_address}</Text>
        <Text style={[styles.sheetLabel, styles.sheetGap]}>Dropoff</Text>
        <Text style={styles.sheetBody}>{leg.dropoff_address}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: "#f8fafc",
  },
  header: { paddingTop: 48, paddingHorizontal: 20, paddingBottom: 4 },
  back: { color: "#2563eb", fontSize: 16, fontWeight: "500" },
  title: { fontSize: 24, fontWeight: "700", color: "#0f172a", marginTop: 8 },
  meta: { fontSize: 14, color: "#64748b", marginTop: 4 },
  mapWrap: { flex: 1, margin: 16, borderRadius: 16, overflow: "hidden", position: "relative" },
  map: { flex: 1 },
  mapControls: {
    position: "absolute",
    right: 12,
    top: 12,
    gap: 8,
  },
  controlBtn: {
    backgroundColor: "rgba(15, 23, 42, 0.88)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  controlDisabled: { opacity: 0.6 },
  controlText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  sheet: {
    marginHorizontal: 16,
    marginBottom: 20,
    padding: 16,
    borderRadius: 16,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  sheetLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  sheetGap: { marginTop: 12 },
  sheetBody: { marginTop: 4, fontSize: 15, color: "#0f172a", lineHeight: 22 },
  loadingText: { marginTop: 12, color: "#64748b" },
  linkBtn: { marginTop: 16 },
  link: { color: "#2563eb", fontSize: 16, fontWeight: "600" },
});
