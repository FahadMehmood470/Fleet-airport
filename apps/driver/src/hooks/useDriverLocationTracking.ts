import * as Location from "expo-location";
import { useEffect, useRef } from "react";
import { supabase } from "../supabase";

type Args = {
  legId: string | undefined;
  enabled: boolean;
  onPosition?: (pos: { lat: number; lng: number }) => void;
};

/**
 * Streams GPS to `driver_positions` while `enabled` (active leg / passenger on board).
 */
export function useDriverLocationTracking({ legId, enabled, onPosition }: Args) {
  const throttleRef = useRef(0);

  useEffect(() => {
    if (!enabled || !legId) return;

    let subscription: Location.LocationSubscription | undefined;
    let cancelled = false;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (cancelled || status !== "granted") return;

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || cancelled) return;

      subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          distanceInterval: 40,
          timeInterval: 12_000,
        },
        async (loc) => {
          onPosition?.({
            lat: loc.coords.latitude,
            lng: loc.coords.longitude,
          });
          const now = Date.now();
          if (now - throttleRef.current < 6000) return;
          throttleRef.current = now;
          await supabase.from("driver_positions").upsert(
            {
              user_id: user.id,
              leg_id: legId,
              lat: loc.coords.latitude,
              lng: loc.coords.longitude,
              accuracy_meters: loc.coords.accuracy ?? null,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" },
          );
        },
      );
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [enabled, legId, onPosition]);
}
