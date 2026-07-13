import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { theme } from "../theme";

import type { MobileTab } from "../navigation";

export function AccountScreen({
  user,
  onSignOut,
  identityVerified = false,
  onNavigateTab,
  businessProfile,
  onSubmitCac,
}: {
  user?: { firstName: string; lastName: string; email: string; phone: string; verificationLevel?: string } | null;
  onSignOut: () => void;
  identityVerified?: boolean;
  onNavigateTab?: (tab: MobileTab) => void;
  businessProfile?: { businessName: string; cacNumber: string | null; verified: boolean } | null;
  onSubmitCac?: (cacNumber: string) => Promise<void>;
}) {
  const [cacInput, setCacInput] = useState("");
  const [cacSubmitting, setCacSubmitting] = useState(false);

  async function submitCac() {
    if (!onSubmitCac || !cacInput.trim()) {
      return;
    }
    setCacSubmitting(true);
    try {
      await onSubmitCac(cacInput.trim());
      setCacInput("");
    } finally {
      setCacSubmitting(false);
    }
  }
  return (
    // No own ScrollView/padding — this renders inside the app's main scroll
    // view, which already provides the page scroll and side padding. A nested
    // padded ScrollView here double-padded the cards (narrower than other pages).
    <View>
      {/* Profile Section */}
      <View style={styles.card}>
        <Text style={styles.cardKicker}>Profile</Text>
        <Text style={styles.cardTitle}>
          {user?.firstName} {user?.lastName}
        </Text>
        <View style={styles.row}>
          <Text style={styles.label}>Email</Text>
          <Text style={styles.value}>{user?.email}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Phone</Text>
          <Text style={styles.value}>{user?.phone}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Verification</Text>
          <Text style={styles.value}>{user?.verificationLevel || "Unverified"}</Text>
        </View>
      </View>

      {/* KYC Section */}
      <View style={styles.card}>
        <Text style={styles.cardKicker}>Identity</Text>
        <Text style={styles.cardTitle}>KYC Verification</Text>
        <Text style={styles.body}>
          {identityVerified
            ? "Your identity is verified. See your trust profile for the full verification checklist."
            : "Complete your NIN, BVN, and identity verification to unlock higher trade limits."}
        </Text>
        <Pressable onPress={() => onNavigateTab?.("trust")} style={styles.link}>
          <Text style={styles.linkText}>{identityVerified ? "View trust profile ›" : "Complete KYC ›"}</Text>
        </Pressable>
      </View>

      {/* Business Verification (business accounts only) */}
      {businessProfile ? (
        <View style={styles.card}>
          <Text style={styles.cardKicker}>Business</Text>
          <Text style={styles.cardTitle}>{businessProfile.businessName}</Text>
          {businessProfile.verified ? (
            <View style={styles.verifiedRow}>
              <View style={styles.verifiedBadge}>
                <Text style={styles.verifiedBadgeText}>✓ VERIFIED BUSINESS</Text>
              </View>
              <Text style={styles.body}>
                Your badge now appears on every invoice, reminder, and agreement your customers see.
              </Text>
            </View>
          ) : (
            <>
              <Text style={styles.body}>
                Add your CAC registration number (RC or BN) to earn the ✓ Verified Business badge — it appears on
                every invoice, reminder, and agreement your customers receive.
              </Text>
              <View style={styles.cacRow}>
                <TextInput
                  accessibilityLabel="CAC registration number"
                  autoCapitalize="characters"
                  onChangeText={setCacInput}
                  placeholder="e.g. RC1234567 or BN2345678"
                  placeholderTextColor={theme.onSurfaceVariant}
                  style={styles.cacInput}
                  value={cacInput}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={cacSubmitting || !cacInput.trim()}
                  onPress={submitCac}
                  style={[styles.cacButton, (cacSubmitting || !cacInput.trim()) && { opacity: 0.5 }]}
                >
                  {cacSubmitting ? (
                    <ActivityIndicator color={theme.onPrimary} size="small" />
                  ) : (
                    <Text style={styles.cacButtonText}>Verify</Text>
                  )}
                </Pressable>
              </View>
              <Text style={styles.cacHint}>
                Not registered with CAC yet? You can keep using Assist as a sole trader — the badge unlocks when you
                register.
              </Text>
            </>
          )}
        </View>
      ) : null}

      {/* Support Section */}
      <View style={styles.card}>
        <Text style={styles.cardKicker}>Support</Text>
        <Text style={styles.cardTitle}>We're here to help</Text>
        <View style={styles.row}>
          <Text style={styles.label}>Email</Text>
          <Text style={styles.value}>support@assist.ng</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>WhatsApp</Text>
          <Text style={styles.value}>+234 800 ASSIST</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Hours</Text>
          <Text style={styles.value}>Mon–Sat, 8am–8pm WAT</Text>
        </View>
      </View>

      {/* Sign Out */}
      <Pressable onPress={onSignOut} style={styles.signOut}>
        <Text style={styles.signOutText}>Sign Out</Text>
      </Pressable>

      <View style={{ height: 40 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  cacButton: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 8,
    height: 44,
    justifyContent: "center",
    paddingHorizontal: 16
  },
  cacButtonText: {
    color: theme.onPrimary,
    fontSize: 13,
    fontWeight: "900"
  },
  cacHint: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 10
  },
  cacInput: {
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    color: theme.onSurface,
    flex: 1,
    fontSize: 14,
    fontWeight: "700",
    height: 44,
    paddingHorizontal: 12
  },
  cacRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8
  },
  verifiedBadge: {
    alignSelf: "flex-start",
    backgroundColor: theme.successContainer,
    borderRadius: 12,
    marginBottom: 8,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  verifiedBadgeText: {
    color: theme.onSuccessContainer,
    fontSize: 11,
    fontWeight: "900"
  },
  verifiedRow: {},
  body: {
    color: theme.onSurfaceVariant,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12
  },
  card: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
    padding: 16
  },
  cardKicker: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "900",
    marginBottom: 4,
    textTransform: "uppercase"
  },
  cardTitle: {
    color: theme.onSurface,
    fontSize: 18,
    fontWeight: "900",
    marginBottom: 12
  },
  container: {
    flex: 1,
    padding: 16
  },
  label: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase"
  },
  link: {
    paddingVertical: 8
  },
  linkText: {
    color: theme.primary,
    fontSize: 14,
    fontWeight: "700"
  },
  row: {
    borderBottomColor: theme.outlineVariant,
    borderBottomWidth: 1,
    paddingVertical: 10
  },
  signOut: {
    alignItems: "center",
    backgroundColor: theme.danger,
    borderRadius: 8,
    paddingVertical: 14
  },
  signOutText: {
    color: theme.onPrimary,
    fontSize: 16,
    fontWeight: "900"
  },
  value: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "600",
    marginTop: 4
  }
});
