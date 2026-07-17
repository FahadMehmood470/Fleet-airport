"use client";

import { useEffect, useRef, useState } from "react";

type LatLng = { lat: number; lng: number };
type ActivePoint = "pickup" | "dropoff";

type GoogleMapsApi = {
  Map: new (
    el: HTMLElement,
    opts: {
      center: LatLng;
      zoom: number;
      mapTypeControl?: boolean;
      streetViewControl?: boolean;
      fullscreenControl?: boolean;
    },
  ) => GoogleMap;
  Marker: new (opts: {
    position: LatLng;
    map: GoogleMap | null;
    title?: string;
    label?: string;
    draggable?: boolean;
  }) => GoogleMarker;
  LatLngBounds: new () => {
    extend: (c: LatLng) => void;
    isEmpty: () => boolean;
  };
  event: { clearInstanceListeners: (obj: object) => void };
};

type GoogleMap = {
  setCenter: (c: LatLng) => void;
  setZoom: (z: number) => void;
  fitBounds: (b: object, padding?: number) => void;
  addListener: (
    event: string,
    handler: (e: { latLng?: { lat: () => number; lng: () => number } | null }) => void,
  ) => void;
};

type GoogleMarker = {
  setPosition: (c: LatLng) => void;
  setMap: (m: GoogleMap | null) => void;
  addListener: (event: string, handler: () => void) => void;
  getPosition: () => { lat: () => number; lng: () => number } | null;
};

declare global {
  interface Window {
    google?: { maps: GoogleMapsApi };
    __fleetMapsReady?: () => void;
  }
}

function loadGoogleMaps(apiKey: string): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.google?.maps) return Promise.resolve();

  const existing = document.querySelector<HTMLScriptElement>("script[data-fleet-maps]");
  if (existing) {
    return new Promise((resolve, reject) => {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Maps script failed")));
    });
  }

  return new Promise((resolve, reject) => {
    window.__fleetMapsReady = () => resolve();
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&callback=__fleetMapsReady`;
    script.async = true;
    script.defer = true;
    script.dataset.fleetMaps = "1";
    script.onerror = () => reject(new Error("Failed to load Google Maps"));
    document.head.appendChild(script);
  });
}

export function LegMapPicker({
  pickup,
  dropoff,
  activePoint,
  onActivePointChange,
  onPointChange,
}: {
  pickup: LatLng | null;
  dropoff: LatLng | null;
  activePoint: ActivePoint;
  onActivePointChange: (point: ActivePoint) => void;
  onPointChange: (point: ActivePoint, coords: LatLng) => void;
}) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY?.trim() ?? "";
  const mapEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<GoogleMap | null>(null);
  const pickupMarker = useRef<GoogleMarker | null>(null);
  const dropoffMarker = useRef<GoogleMarker | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeRef = useRef(activePoint);
  activeRef.current = activePoint;

  useEffect(() => {
    if (!apiKey || !mapEl.current) return;
    let cancelled = false;

    loadGoogleMaps(apiKey)
      .then(() => {
        if (cancelled || !mapEl.current || !window.google?.maps) return;
        const center = pickup ?? dropoff ?? { lat: 51.5074, lng: -0.1278 };
        const map = new window.google.maps.Map(mapEl.current, {
          center,
          zoom: 11,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });
        mapRef.current = map;
        map.addListener("click", (e) => {
          const ll = e.latLng;
          if (!ll) return;
          onPointChange(activeRef.current, { lat: ll.lat(), lng: ll.lng() });
        });
        setReady(true);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Map failed to load");
      });

    return () => {
      cancelled = true;
      if (window.google?.maps) {
        if (pickupMarker.current) {
          window.google.maps.event.clearInstanceListeners(pickupMarker.current);
        }
        if (dropoffMarker.current) {
          window.google.maps.event.clearInstanceListeners(dropoffMarker.current);
        }
        if (mapRef.current) {
          window.google.maps.event.clearInstanceListeners(mapRef.current);
        }
      }
      pickupMarker.current = null;
      dropoffMarker.current = null;
      mapRef.current = null;
    };
    // Intentionally mount once per API key; markers update in the next effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey, onPointChange]);

  useEffect(() => {
    if (!ready || !mapRef.current || !window.google?.maps) return;
    const map = mapRef.current;
    const g = window.google.maps;

    function ensureMarker(
      current: GoogleMarker | null,
      point: LatLng | null,
      title: string,
      label: string,
      which: ActivePoint,
    ): GoogleMarker | null {
      if (!point) {
        current?.setMap(null);
        return null;
      }
      if (!current) {
        const marker = new g.Marker({
          position: point,
          map,
          title,
          label,
          draggable: true,
        });
        marker.addListener("dragend", () => {
          const pos = marker.getPosition();
          if (!pos) return;
          onPointChange(which, { lat: pos.lat(), lng: pos.lng() });
        });
        return marker;
      }
      current.setPosition(point);
      current.setMap(map);
      return current;
    }

    pickupMarker.current = ensureMarker(pickupMarker.current, pickup, "Pickup", "P", "pickup");
    dropoffMarker.current = ensureMarker(
      dropoffMarker.current,
      dropoff,
      "Dropoff",
      "D",
      "dropoff",
    );

    const bounds = new g.LatLngBounds();
    if (pickup) bounds.extend(pickup);
    if (dropoff) bounds.extend(dropoff);
    if (!bounds.isEmpty()) {
      if (pickup && dropoff) map.fitBounds(bounds, 48);
      else {
        map.setCenter(pickup ?? dropoff!);
        map.setZoom(13);
      }
    }
  }, [ready, pickup, dropoff, onPointChange]);

  if (!apiKey) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-4 text-xs text-slate-600">
        <p className="font-medium text-slate-800">Map picker unavailable</p>
        <p className="mt-1">
          Set <code className="rounded bg-slate-100 px-1">NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY</code>{" "}
          (Maps JavaScript API) to click the map and place pickup/dropoff pins. You can still
          geocode or type coordinates below.
        </p>
        {(pickup || dropoff) && (
          <p className="mt-2 text-slate-500">
            Current:{" "}
            {pickup
              ? `Pickup ${pickup.lat.toFixed(5)}, ${pickup.lng.toFixed(5)}`
              : "Pickup unset"}
            {" · "}
            {dropoff
              ? `Dropoff ${dropoff.lat.toFixed(5)}, ${dropoff.lng.toFixed(5)}`
              : "Dropoff unset"}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-medium text-slate-700">Click map to set:</span>
        <button
          type="button"
          onClick={() => onActivePointChange("pickup")}
          className={`rounded-full px-2.5 py-1 font-medium ${
            activePoint === "pickup"
              ? "bg-emerald-600 text-white"
              : "bg-emerald-50 text-emerald-800"
          }`}
        >
          Pickup
        </button>
        <button
          type="button"
          onClick={() => onActivePointChange("dropoff")}
          className={`rounded-full px-2.5 py-1 font-medium ${
            activePoint === "dropoff" ? "bg-red-600 text-white" : "bg-red-50 text-red-800"
          }`}
        >
          Dropoff
        </button>
        <span className="text-slate-500">Drag pins to fine-tune.</span>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div
        ref={mapEl}
        className="h-64 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
      />
    </div>
  );
}
