import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { theme } from "../theme";

import type { MobileTab } from "../navigation";

export function AccountScreen({
  user,
  onSignOut,
  identity,
  onNavigateTab,
}: {
  user?: { firstName: string; lastName: string; email: string; phone: string; verificationLevel?: string } | null;
  onSignOut: () => void;
  identity?: any;
  onNavigateTab?: (tab: MobileTab) => void;
}) {
  return (
    <ScrollView style={styles.container}>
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
        <Text style={styles.body}>Complete your NIN, BVN, address, and identity verification to unlock higher trade limits.</Text>
        <Pressable onPress={() => onNavigateTab?.("account")} style={styles.link}>
          <Text style={styles.linkText}>Complete KYC ›</Text>
        </Pressable>
      </View>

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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
