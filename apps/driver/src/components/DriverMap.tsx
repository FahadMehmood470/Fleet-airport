import { forwardRef, type ComponentType, type ReactNode } from "react";
import { Platform, StyleSheet, Text, View, type ViewProps } from "react-native";

// Soft typing — avoids pulling MapView class types into web/tsc edge cases
type AnyProps = Record<string, unknown> & { children?: ReactNode; style?: ViewProps["style"] };

let NativeMapView: ComponentType<AnyProps> | null = null;
let NativeMarker: ComponentType<AnyProps> | null = null;
let NativePolyline: ComponentType<AnyProps> | null = null;

if (Platform.OS !== "web") {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Maps = require("react-native-maps");
  NativeMapView = Maps.default;
  NativeMarker = Maps.Marker;
  NativePolyline = Maps.Polyline;
}

export const DriverMapView = forwardRef<unknown, AnyProps>(function DriverMapView(
  { children, ...props },
  ref,
) {
  if (!NativeMapView) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.fallbackText}>
          Maps work in Expo Go on your phone — not in the browser. Scan the QR code instead of
          pressing W.
        </Text>
      </View>
    );
  }
  return (
    <NativeMapView ref={ref} {...props}>
      {children}
    </NativeMapView>
  );
});

export function DriverMarker(props: AnyProps) {
  if (!NativeMarker) return null;
  return <NativeMarker {...props} />;
}

export function DriverPolyline(props: AnyProps) {
  if (!NativePolyline) return null;
  return <NativePolyline {...props} />;
}

const styles = StyleSheet.create({
  fallback: {
    height: 260,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    backgroundColor: "#1e293b",
  },
  fallbackText: { color: "#94a3b8", textAlign: "center", fontSize: 13, lineHeight: 18 },
});
