import { useMemo, useState } from "react";
import { Linking, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { BusinessDocumentKind, PublicBusinessDocument } from "@assist/shared";
import { groupBusinessDocuments, type PublicBusinessDocumentGroup } from "../document-groups";
import { theme } from "../theme";

type Filter = "ALL" | BusinessDocumentKind;

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "INVOICE", label: "Invoices" },
  { value: "RECEIPT", label: "Receipts" }
];

function itemAmount(item: PublicBusinessDocument["items"][number]) {
  return (Number(item.quantity) || 1) * (Number(item.unitCost) || 0);
}

export function DocumentsScreen({
  documents,
  onDuplicate
}: {
  documents: PublicBusinessDocument[];
  onDuplicate: (document: PublicBusinessDocument) => void;
}) {
  const [filter, setFilter] = useState<Filter>("ALL");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<PublicBusinessDocumentGroup | null>(null);

  const groupedDocuments = useMemo(() => groupBusinessDocuments(documents), [documents]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groupedDocuments.filter((group) => {
      const doc = group.document;
      if (filter !== "ALL" && doc.kind !== filter) return false;
      if (!q) return true;
      return doc.customerName.toLowerCase().includes(q) || (doc.customerPhone ?? "").includes(q);
    });
  }, [filter, groupedDocuments, query]);
  const selectedDocument = selected?.document ?? null;
  const selectedDeliveries = selected?.deliveries ?? [];

  return (
    <View>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Documents</Text>
        <Text style={styles.count}>{groupedDocuments.length}</Text>
      </View>

      <View style={styles.filters}>
        {FILTERS.map((option) => {
          const active = filter === option.value;
          return (
            <Pressable
              accessibilityRole="button"
              key={option.value}
              onPress={() => setFilter(option.value)}
              style={[styles.filterPill, active && styles.filterPillActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <TextInput
        accessibilityLabel="Search documents"
        onChangeText={setQuery}
        placeholder="Search customer name or phone"
        placeholderTextColor={theme.onSurfaceVariant}
        style={styles.search}
        value={query}
      />

      {visible.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{documents.length === 0 ? "No sent documents yet" : "No document matches"}</Text>
          <Text style={styles.emptyBody}>
            {documents.length === 0
              ? "Invoices and receipts you send will appear here for review and resend."
              : "Try a shorter customer name or phone number."}
          </Text>
        </View>
      ) : (
        visible.map((group) => {
          const doc = group.document;
          const channels = [...new Set(group.deliveries.map((delivery) => delivery.channel))]
            .map((channel) => (channel === "WHATSAPP" ? "WhatsApp" : "PDF"))
            .join(" + ");
          return (
          <Pressable
            accessibilityRole="button"
            key={group.id}
            onPress={() => setSelected(group)}
            style={styles.row}
          >
            <View style={styles.icon}>
              <Text style={styles.iconText}>{doc.kind === "INVOICE" ? "I" : "R"}</Text>
            </View>
            <View style={styles.rowBody}>
              <Text numberOfLines={1} style={styles.rowTitle}>{doc.customerName}</Text>
              <Text style={styles.rowMeta}>
                {doc.kind === "INVOICE" ? "Invoice" : "Receipt"} · {new Date(group.firstSentAt).toLocaleDateString()} ·{" "}
                {channels}
                {group.deliveries.length > 1 ? ` · ${group.deliveries.length} sends` : ""}
              </Text>
            </View>
            <View style={styles.amountCol}>
              <Text style={styles.amount}>₦{doc.totalSold.toLocaleString()}</Text>
              <Text style={[styles.rowMeta, { color: doc.balance > 0 ? theme.danger : theme.success }]}>
                {doc.balance > 0 ? `₦${doc.balance.toLocaleString()} owing` : "Paid"}
              </Text>
            </View>
          </Pressable>
          );
        })
      )}

      <Modal animationType="slide" onRequestClose={() => setSelected(null)} transparent visible={Boolean(selectedDocument)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalPanel}>
            {selectedDocument ? (
              <>
                <View style={styles.modalHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.kicker}>{selectedDocument.kind}</Text>
                    <Text style={styles.modalTitle}>{selectedDocument.customerName}</Text>
                    <Text style={styles.rowMeta}>
                      {selectedDeliveries.length} delivery{selectedDeliveries.length === 1 ? "" : "ies"}
                    </Text>
                  </View>
                  <Pressable accessibilityRole="button" onPress={() => setSelected(null)} style={styles.closeButton}>
                    <Text style={styles.closeText}>×</Text>
                  </Pressable>
                </View>

                <View style={styles.summaryGrid}>
                  <Summary label="Phone" value={selectedDocument.customerPhone || "Not captured"} />
                  <Summary label="Paid" value={`₦${selectedDocument.amountPaid.toLocaleString()}`} />
                  <Summary label="Total" value={`₦${selectedDocument.totalSold.toLocaleString()}`} />
                  <Summary label="Balance" value={`₦${selectedDocument.balance.toLocaleString()}`} />
                </View>

                <View style={styles.deliveryBox}>
                  <Text style={styles.deliveryTitle}>Sent history</Text>
                  {selectedDeliveries.map((delivery) => (
                    <View key={delivery.id} style={styles.deliveryRow}>
                      <Text style={styles.deliveryChannel}>
                        {delivery.channel === "WHATSAPP" ? "WhatsApp message" : "PDF"}
                      </Text>
                      <Text style={styles.deliveryDate}>{new Date(delivery.createdAt).toLocaleString()}</Text>
                    </View>
                  ))}
                </View>

                <Text style={styles.immutableNote}>
                  Sent copies are locked for trust. Duplicate this document to create and send a corrected version.
                </Text>

                <View style={styles.itemsBox}>
                  {(selectedDocument.items.length ? selectedDocument.items : [{ description: "Document total", quantity: "1", unitCost: String(selectedDocument.totalSold) }]).map(
                    (item, index) => (
                      <View key={`${item.description}-${index}`} style={styles.itemRow}>
                        <Text style={styles.itemName}>{item.description || "Item"}</Text>
                        <Text style={styles.itemAmount}>₦{itemAmount(item).toLocaleString()}</Text>
                      </View>
                    )
                  )}
                </View>

                <View style={styles.modalActions}>
                  {selectedDocument.customerPhone ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => Linking.openURL(`https://wa.me/${selectedDocument.customerPhone?.replace(/\D/g, "")}`)}
                      style={styles.ghostAction}
                    >
                      <Text style={styles.ghostActionText}>WhatsApp</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      onDuplicate(selectedDocument);
                      setSelected(null);
                    }}
                    style={styles.primaryAction}
                  >
                    <Text style={styles.primaryActionText}>Duplicate as new</Text>
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text numberOfLines={1} style={styles.summaryValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  amount: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "900"
  },
  amountCol: {
    alignItems: "flex-end"
  },
  closeButton: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36
  },
  closeText: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "900"
  },
  count: {
    color: theme.primary,
    fontSize: 15,
    fontWeight: "900"
  },
  deliveryBox: {
    borderColor: theme.outlineVariant,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
    marginTop: 12,
    padding: 12
  },
  deliveryChannel: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "900"
  },
  deliveryDate: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700"
  },
  deliveryRow: {
    borderTopColor: theme.outlineVariant,
    borderTopWidth: 1,
    gap: 2,
    paddingTop: 8
  },
  deliveryTitle: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "900"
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
  emptyTitle: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: "900",
    marginBottom: 6
  },
  filterPill: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7
  },
  filterPillActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary
  },
  filterText: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "800"
  },
  filterTextActive: {
    color: theme.onPrimary
  },
  filters: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10
  },
  ghostAction: {
    alignItems: "center",
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    minHeight: 44,
    justifyContent: "center"
  },
  ghostActionText: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "900"
  },
  headerRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10
  },
  icon: {
    alignItems: "center",
    backgroundColor: theme.primaryContainer,
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36
  },
  iconText: {
    color: theme.onPrimaryContainer,
    fontSize: 14,
    fontWeight: "900"
  },
  immutableNote: {
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 10,
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 17,
    marginTop: 12,
    padding: 10
  },
  itemAmount: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "900"
  },
  itemName: {
    color: theme.onSurface,
    flex: 1,
    fontSize: 13,
    fontWeight: "700"
  },
  itemRow: {
    alignItems: "center",
    borderBottomColor: theme.outlineVariant,
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: 10,
    paddingVertical: 10
  },
  itemsBox: {
    borderColor: theme.outlineVariant,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 12,
    paddingHorizontal: 12
  },
  kicker: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: "900",
    marginBottom: 4
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14
  },
  modalBackdrop: {
    backgroundColor: "rgba(11,31,51,0.45)",
    flex: 1,
    justifyContent: "flex-end"
  },
  modalHead: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10
  },
  modalPanel: {
    backgroundColor: theme.surfaceContainerLowest,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    maxHeight: "86%",
    padding: 18
  },
  modalTitle: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "900"
  },
  primaryAction: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 8,
    flex: 1,
    minHeight: 44,
    justifyContent: "center"
  },
  primaryActionText: {
    color: theme.onPrimary,
    fontSize: 13,
    fontWeight: "900"
  },
  row: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginBottom: 10,
    padding: 12
  },
  rowBody: {
    flex: 1,
    minWidth: 0
  },
  rowMeta: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    marginTop: 2
  },
  rowTitle: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "900"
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
  summaryCard: {
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 10,
    flex: 1,
    minWidth: "45%",
    padding: 10
  },
  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14
  },
  summaryLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "900"
  },
  summaryValue: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "900",
    marginTop: 2
  },
  title: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "900"
  }
});
