import { useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { theme } from "../theme";

import type { MobileTab } from "../navigation";

export function AccountScreen({
  user,
  onSignOut,
  identityVerified = false,
  onNavigateTab,
  businessProfile,
  onSubmitCac,
  onUploadLogo,
  onImportProducts,
  productCount = 0,
}: {
  user?: { firstName: string; lastName: string; email: string; phone: string; verificationLevel?: string } | null;
  onSignOut: () => void;
  identityVerified?: boolean;
  onNavigateTab?: (tab: MobileTab) => void;
  businessProfile?: { businessName: string; cacNumber: string | null; logo: string | null; verified: boolean } | null;
  onSubmitCac?: (cacNumber: string) => Promise<void>;
  onUploadLogo?: () => Promise<void>;
  onImportProducts?: () => Promise<void>;
  productCount?: number;
}) {
  const [cacInput, setCacInput] = useState("");
  const [cacSubmitting, setCacSubmitting] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);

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

          {/* Logo — appears on invoices and receipts. */}
          <View style={styles.logoRow}>
            <View style={styles.logoBox}>
              {businessProfile.logo ? (
                <Image source={{ uri: businessProfile.logo }} style={styles.logoImage} />
              ) : (
                <Text style={styles.logoEmpty}>No logo</Text>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.body}>Your logo appears on invoices and receipts.</Text>
              <Pressable
                accessibilityRole="button"
                disabled={logoBusy}
                onPress={async () => {
                  if (!onUploadLogo) return;
                  setLogoBusy(true);
                  try {
                    await onUploadLogo();
                  } finally {
                    setLogoBusy(false);
                  }
                }}
                style={[styles.logoButton, logoBusy && { opacity: 0.5 }]}
              >
                <Text style={styles.logoButtonText}>
                  {logoBusy ? "Saving…" : businessProfile.logo ? "Replace logo" : "Upload logo"}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Product list — CSV import fills invoice autocomplete. */}
          <View style={styles.importRow}>
            <Text style={styles.body}>
              Import your product list from a CSV (columns: name, price) to speed up invoices.
              {productCount > 0 ? ` ${productCount} product${productCount === 1 ? "" : "s"} saved.` : ""} From Excel, use
              “Save as CSV”.
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={importBusy}
              onPress={async () => {
                if (!onImportProducts) return;
                setImportBusy(true);
                try {
                  await onImportProducts();
                } finally {
                  setImportBusy(false);
                }
              }}
              style={[styles.logoButton, importBusy && { opacity: 0.5 }]}
            >
              <Text style={styles.logoButtonText}>{importBusy ? "Importing…" : "Import products (CSV)"}</Text>
            </Pressable>
          </View>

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
          <Text style={styles.value}>support@assist.africa</Text>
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
  logoRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 14,
    marginBottom: 14,
    marginTop: 6
  },
  logoBox: {
    alignItems: "center",
    backgroundColor: theme.surface,
    borderColor: theme.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    height: 64,
    justifyContent: "center",
    overflow: "hidden",
    width: 64
  },
  logoImage: {
    height: "100%",
    resizeMode: "contain",
    width: "100%"
  },
  logoEmpty: {
    color: theme.onSurfaceVariant,
    fontSize: 11
  },
  logoButton: {
    alignSelf: "flex-start",
    backgroundColor: theme.surfaceContainerHigh,
    borderRadius: 999,
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 8
  },
  logoButtonText: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "700"
  },
  importRow: {
    borderTopColor: theme.outlineVariant,
    borderTopWidth: 1,
    gap: 4,
    marginBottom: 14,
    paddingTop: 14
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
