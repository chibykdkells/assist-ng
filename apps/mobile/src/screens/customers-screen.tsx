import { useMemo, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { CustomerSource, PublicBusinessCustomer } from "@assist/shared";
import { theme } from "../theme";

const SOURCE_LABEL: Record<CustomerSource, string> = {
  MANUAL: "Added manually",
  INVOICE: "From invoice",
  INVOICE_SCAN: "From scan",
  TRADE_CREDIT: "From credit sale"
};

function initialsFor(name: string): string {
  const initials = (name ?? "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
  return initials || "?";
}

/**
 * The business's customer book. It fills itself from every touchpoint —
 * invoices, scans, credit sales — so the screen's job is retrieval: find a
 * customer fast, message them, or start their next invoice in one tap.
 */
export function CustomersScreen({
  customers,
  onNewInvoice
}: {
  customers: PublicBusinessCustomer[];
  onNewInvoice: (customer: PublicBusinessCustomer) => void;
}) {
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return customers;
    }
    return customers.filter(
      (customer) =>
        customer.name.toLowerCase().includes(q) ||
        customer.phone.includes(q) ||
        (customer.email ?? "").toLowerCase().includes(q)
    );
  }, [customers, query]);

  function openWhatsApp(customer: PublicBusinessCustomer) {
    const digits = customer.phone.replace(/\D/g, "");
    Linking.openURL(`https://wa.me/${digits}`).catch(() => {
      // WhatsApp not available — nothing to do.
    });
  }

  return (
    <View>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Customers</Text>
        <Text style={styles.count}>{customers.length}</Text>
      </View>

      <TextInput
        accessibilityLabel="Search customers"
        onChangeText={setQuery}
        placeholder="Search name, phone, or email"
        placeholderTextColor={theme.onSurfaceVariant}
        style={styles.search}
        value={query}
      />

      {visible.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Text style={styles.emptyIconText}>👥</Text>
          </View>
          <Text style={styles.emptyTitle}>
            {customers.length === 0 ? "Your customer book fills itself" : "No customer matches that search"}
          </Text>
          <Text style={styles.emptyBody}>
            {customers.length === 0
              ? "Every invoice, receipt, or credit sale you send saves the customer here automatically — name, phone, and email, ready for next time."
              : "Try a shorter name or the phone number."}
          </Text>
        </View>
      ) : (
        visible.map((customer) => (
          <View key={customer.id} style={styles.customerCard}>
            <View style={styles.customerHead}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initialsFor(customer.name)}</Text>
              </View>
              <View style={styles.identity}>
                <Text numberOfLines={1} style={styles.name}>
                  {customer.name}
                </Text>
                <Text numberOfLines={1} style={styles.meta}>
                  {customer.phone}
                  {customer.email ? ` · ${customer.email}` : ""}
                </Text>
              </View>
              <View style={styles.sourceChip}>
                <Text style={styles.sourceChipText}>{SOURCE_LABEL[customer.source]}</Text>
              </View>
            </View>
            <View style={styles.actionsRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => openWhatsApp(customer)}
                style={styles.actionGhost}
              >
                <Text style={styles.actionGhostText}>WhatsApp</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => onNewInvoice(customer)}
                style={styles.actionPrimary}
              >
                <Text style={styles.actionPrimaryText}>New invoice</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  actionGhost: {
    alignItems: "center",
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    minHeight: 38,
    justifyContent: "center",
    paddingVertical: 8
  },
  actionGhostText: {
    color: theme.onSurface,
    fontSize: 12,
    fontWeight: "800"
  },
  actionPrimary: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 8,
    flex: 1,
    minHeight: 38,
    justifyContent: "center",
    paddingVertical: 8
  },
  actionPrimaryText: {
    color: theme.onPrimary,
    fontSize: 12,
    fontWeight: "900"
  },
  actionsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12
  },
  avatar: {
    alignItems: "center",
    backgroundColor: theme.primaryContainer,
    borderRadius: 21,
    height: 42,
    justifyContent: "center",
    width: 42
  },
  avatarText: {
    color: theme.onPrimaryContainer,
    fontSize: 14,
    fontWeight: "900"
  },
  count: {
    color: theme.primary,
    fontSize: 15,
    fontWeight: "900"
  },
  customerCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 10,
    padding: 14
  },
  customerHead: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12
  },
  empty: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 16,
    borderWidth: 1,
    padding: 28
  },
  emptyBody: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center"
  },
  emptyIcon: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 28,
    height: 56,
    justifyContent: "center",
    marginBottom: 12,
    width: 56
  },
  emptyIconText: {
    fontSize: 24
  },
  emptyTitle: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: "900",
    marginBottom: 6,
    textAlign: "center"
  },
  headerRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10
  },
  identity: {
    flex: 1
  },
  meta: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2
  },
  name: {
    color: theme.onSurface,
    fontSize: 15,
    fontWeight: "800"
  },
  search: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 10,
    borderWidth: 1,
    color: theme.onSurface,
    fontSize: 14,
    height: 44,
    marginBottom: 12,
    paddingHorizontal: 12
  },
  sourceChip: {
    backgroundColor: theme.surfaceContainer,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3
  },
  sourceChipText: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "800"
  },
  title: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "900"
  }
});
