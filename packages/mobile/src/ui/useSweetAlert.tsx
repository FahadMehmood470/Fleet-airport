import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

export type SweetTone = "success" | "error" | "warning" | "info" | "confirm";

type SweetState = {
  visible: boolean;
  tone: SweetTone;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm?: () => void | Promise<void>;
  onCancel?: () => void;
};

const ICONS: Record<SweetTone, string> = {
  success: "✓",
  error: "!",
  warning: "!",
  info: "i",
  confirm: "?",
};

const ICON_BG: Record<SweetTone, string> = {
  success: "#d1fae5",
  error: "#fee2e2",
  warning: "#fef3c7",
  info: "#dbeafe",
  confirm: "#e0e7ff",
};

const ICON_FG: Record<SweetTone, string> = {
  success: "#047857",
  error: "#b91c1c",
  warning: "#b45309",
  info: "#1d4ed8",
  confirm: "#4338ca",
};

const initial: SweetState = {
  visible: false,
  tone: "info",
  title: "",
};

export function useSweetAlert() {
  const [state, setState] = useState<SweetState>(initial);

  const hide = useCallback(() => setState(initial), []);

  const show = useCallback((next: Omit<SweetState, "visible">) => {
    setState({ ...next, visible: true });
  }, []);

  const success = useCallback(
    (title: string, message?: string) => show({ tone: "success", title, message }),
    [show],
  );
  const error = useCallback(
    (title: string, message?: string) => show({ tone: "error", title, message }),
    [show],
  );
  const info = useCallback(
    (title: string, message?: string) => show({ tone: "info", title, message }),
    [show],
  );

  const confirm = useCallback(
    (opts: {
      title: string;
      message?: string;
      confirmLabel?: string;
      cancelLabel?: string;
      onConfirm: () => void | Promise<void>;
    }) =>
      show({
        tone: "confirm",
        title: opts.title,
        message: opts.message,
        confirmLabel: opts.confirmLabel ?? "Confirm",
        cancelLabel: opts.cancelLabel ?? "Cancel",
        onConfirm: opts.onConfirm,
      }),
    [show],
  );

  const node = useMemo(
    () => (
      <SweetAlertModal
        state={state}
        onClose={hide}
        onBusy={(loading) => setState((s) => ({ ...s, loading }))}
      />
    ),
    [state, hide],
  );

  return { success, error, info, confirm, hide, SweetHost: node };
}

function SweetAlertModal({
  state,
  onClose,
  onBusy,
}: {
  state: SweetState;
  onClose: () => void;
  onBusy: (loading: boolean) => void;
}) {
  async function handleConfirm() {
    if (!state.onConfirm) {
      onClose();
      return;
    }
    try {
      onBusy(true);
      await state.onConfirm();
      onClose();
    } catch (e) {
      onBusy(false);
      // Keep dialog open; caller can show error separately
      console.error(e);
    }
  }

  return (
    <Modal transparent visible={state.visible} animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={[styles.iconWrap, { backgroundColor: ICON_BG[state.tone] }]}>
            <Text style={[styles.icon, { color: ICON_FG[state.tone] }]}>
              {ICONS[state.tone]}
            </Text>
          </View>
          <Text style={styles.title}>{state.title}</Text>
          {state.message ? <Text style={styles.message}>{state.message}</Text> : null}

          <View style={styles.actions}>
            {state.tone === "confirm" ? (
              <>
                <Pressable
                  style={styles.cancelBtn}
                  onPress={() => {
                    state.onCancel?.();
                    onClose();
                  }}
                  disabled={state.loading}
                >
                  <Text style={styles.cancelText}>{state.cancelLabel ?? "Cancel"}</Text>
                </Pressable>
                <Pressable
                  style={[styles.confirmBtn, state.loading && styles.disabled]}
                  onPress={handleConfirm}
                  disabled={state.loading}
                >
                  {state.loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.confirmText}>{state.confirmLabel ?? "Confirm"}</Text>
                  )}
                </Pressable>
              </>
            ) : (
              <Pressable style={styles.confirmBtn} onPress={onClose}>
                <Text style={styles.confirmText}>OK</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    padding: 28,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  icon: { fontSize: 26, fontWeight: "800" },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0f172a",
    textAlign: "center",
  },
  message: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    color: "#64748b",
    textAlign: "center",
  },
  actions: {
    marginTop: 20,
    flexDirection: "row",
    width: "100%",
  },
  confirmBtn: {
    flex: 1,
    marginLeft: 5,
    backgroundColor: "#2563eb",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  cancelBtn: {
    flex: 1,
    marginRight: 5,
    backgroundColor: "#f1f5f9",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  confirmText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  cancelText: { color: "#334155", fontWeight: "600", fontSize: 15 },
  disabled: { opacity: 0.7 },
});
