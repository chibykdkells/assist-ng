import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "../theme";

type ChecklistItem = {
  key: string;
  label: string;
  done: boolean;
  actionLabel?: string;
  onAction?: () => void;
  pendingLabel?: string;
};

/**
 * Tappable verification journey shown under the Trust Score. Each incomplete
 * step is the user's clearest path to raising their score, so this doubles
 * as the engagement loop for identity (KYC) and, once Mono lands, bank
 * linking.
 */
export function VerificationChecklist({
  emailVerified,
  phoneVerified,
  identityVerified,
  bankLinked,
  isVerifyingIdentity,
  onVerifyIdentity
}: {
  emailVerified: boolean;
  phoneVerified: boolean;
  identityVerified: boolean;
  bankLinked: boolean;
  isVerifyingIdentity: boolean;
  onVerifyIdentity: () => void;
}) {
  const items: ChecklistItem[] = [
    { key: "email", label: "Email verified", done: emailVerified },
    { key: "phone", label: "Phone verified", done: phoneVerified },
    {
      key: "identity",
      label: "Identity verified (NIN/BVN)",
      done: identityVerified,
      actionLabel: "Verify now",
      onAction: onVerifyIdentity
    },
    {
      key: "bank",
      label: "Bank account linked",
      done: bankLinked,
      pendingLabel: "Coming soon"
    }
  ];
  const doneCount = items.filter((item) => item.done).length;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Verification checklist</Text>
        <Text style={styles.progress}>
          {doneCount}/{items.length}
        </Text>
      </View>
      {items.map((item) => {
        const showAction = !item.done && Boolean(item.onAction);
        const showPending = !item.done && !item.onAction;
        return (
          <View key={item.key} style={styles.row}>
            <View style={[styles.statusDot, item.done ? styles.statusDotDone : styles.statusDotTodo]}>
              <Text style={[styles.statusDotText, item.done ? styles.statusDotTextDone : styles.statusDotTextTodo]}>
                {item.done ? "✓" : "○"}
              </Text>
            </View>
            <Text style={[styles.rowLabel, item.done && styles.rowLabelDone]}>{item.label}</Text>
            {showAction ? (
              <Pressable
                accessibilityRole="button"
                disabled={isVerifyingIdentity}
                onPress={item.onAction}
                style={styles.actionButton}
              >
                {isVerifyingIdentity && item.key === "identity" ? (
                  <ActivityIndicator color={theme.onPrimary} size="small" />
                ) : (
                  <Text style={styles.actionButtonText}>{item.actionLabel}</Text>
                )}
              </Pressable>
            ) : null}
            {showPending ? <Text style={styles.pendingText}>{item.pendingLabel}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  actionButton: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 8,
    justifyContent: "center",
    minHeight: 32,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  actionButtonText: {
    color: theme.onPrimary,
    fontSize: 12,
    fontWeight: "800"
  },
  card: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 12,
    padding: 16
  },
  headerRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8
  },
  pendingText: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700"
  },
  progress: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "900"
  },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    minHeight: 44,
    paddingVertical: 6
  },
  rowLabel: {
    color: theme.onSurface,
    flex: 1,
    fontSize: 14,
    fontWeight: "600"
  },
  rowLabelDone: {
    color: theme.onSurfaceVariant
  },
  statusDot: {
    alignItems: "center",
    borderRadius: 11,
    height: 22,
    justifyContent: "center",
    width: 22
  },
  statusDotDone: {
    backgroundColor: theme.successContainer
  },
  statusDotText: {
    fontSize: 12,
    fontWeight: "900"
  },
  statusDotTextDone: {
    color: theme.onSuccessContainer
  },
  statusDotTextTodo: {
    color: theme.onSurfaceVariant
  },
  statusDotTodo: {
    backgroundColor: theme.neutralContainer
  },
  title: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: "900"
  }
});
