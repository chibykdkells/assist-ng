import { useMemo, useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { TradeCreditAgreementsMineListResponse } from "@assist/shared";
import { theme } from "../theme";

type Agreement = TradeCreditAgreementsMineListResponse["agreements"][number];

export type Debtor = {
  buyerId: string;
  name: string;
  phone: string | null;
  outstanding: number;
  overdueAmount: number;
  daysOverdue: number;
  agreementCount: number;
  agreements: Agreement[];
  goodsSummary: string;
  nextDueAt: Date;
  lastReminderAt: Date | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Normalises a Nigerian phone number into wa.me digit format. */
function toWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

function buildReminderMessage(debtor: Debtor, businessName: string, businessVerified: boolean): string {
  const amount = `NGN ${debtor.outstanding.toLocaleString()}`;
  const dueText =
    debtor.daysOverdue > 0
      ? `is now ${debtor.daysOverdue} day${debtor.daysOverdue === 1 ? "" : "s"} overdue`
      : `is due on ${debtor.nextDueAt.toLocaleDateString()}`;
  const firstName = debtor.name.split(" ")[0] || debtor.name;
  return (
    `Hello ${firstName}, this is a friendly payment reminder from ${businessName}. ` +
    `Your outstanding balance of ${amount} for ${debtor.goodsSummary} ${dueText}. ` +
    `Kindly settle it at your earliest convenience. Thank you.\n\n` +
    `Sent via Assist${businessVerified ? " · ✓ Verified Business" : ""} — https://assist.africa`
  );
}

export function groupIntoDebtors(agreements: Agreement[], currentUserId: string): Debtor[] {
  const now = Date.now();
  const byBuyer = new Map<string, Agreement[]>();

  for (const agreement of agreements) {
    const owed = agreement.creditAmount - agreement.repaidTotal;
    // PROPOSED counts: invited debtors rarely tap "accept", but the goods
    // left the shop — the debt is real to the business from day one.
    const isOpenDebt =
      agreement.supplierId === currentUserId &&
      (agreement.status === "ACTIVE" || agreement.status === "DEFAULTED" || agreement.status === "PROPOSED") &&
      owed > 0;
    if (!isOpenDebt) {
      continue;
    }
    const existing = byBuyer.get(agreement.buyerId);
    if (existing) {
      existing.push(agreement);
    } else {
      byBuyer.set(agreement.buyerId, [agreement]);
    }
  }

  const debtors: Debtor[] = [];
  for (const [buyerId, buyerAgreements] of byBuyer) {
    let outstanding = 0;
    let overdueAmount = 0;
    let daysOverdue = 0;
    let nextDueAt = new Date(buyerAgreements[0].dueAt);
    let lastReminderAt: Date | null = null;
    let phone: string | null = null;
    const goods: string[] = [];

    for (const agreement of buyerAgreements) {
      const owed = agreement.creditAmount - agreement.repaidTotal;
      outstanding += owed;
      const dueAt = new Date(agreement.dueAt);
      if (dueAt.getTime() < now) {
        overdueAmount += owed;
        daysOverdue = Math.max(daysOverdue, Math.floor((now - dueAt.getTime()) / DAY_MS));
      }
      if (dueAt < nextDueAt) {
        nextDueAt = dueAt;
      }
      if (agreement.reminderSentAt) {
        const remindedAt = new Date(agreement.reminderSentAt);
        if (!lastReminderAt || remindedAt > lastReminderAt) {
          lastReminderAt = remindedAt;
        }
      }
      if (agreement.buyerPhone) {
        phone = agreement.buyerPhone;
      }
      if (agreement.goodsDescription) {
        goods.push(agreement.goodsDescription);
      }
    }

    debtors.push({
      buyerId,
      // Defensive: buyerName arrived with the debtor-book API change — an
      // older API (or stale cache) must degrade to a label, never crash.
      name: buyerAgreements[0].buyerName?.trim() || "Customer",
      phone,
      outstanding,
      overdueAmount,
      daysOverdue,
      agreementCount: buyerAgreements.length,
      agreements: buyerAgreements,
      goodsSummary:
        goods.length === 0
          ? "goods/services on credit"
          : goods.length === 1
            ? goods[0]
            : `${goods[0]} +${goods.length - 1} more`,
      nextDueAt,
      lastReminderAt
    });
  }

  // Most urgent first: overdue amounts, then largest balances.
  return debtors.sort((a, b) =>
    b.overdueAmount !== a.overdueAmount ? b.overdueAmount - a.overdueAmount : b.outstanding - a.outstanding
  );
}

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
 * The debtor book: everyone who owes the business, most urgent first, with a
 * one-tap WhatsApp reminder. This is the core screen for the business model —
 * documenting debts and getting debtors to pay.
 */
export function DebtorsScreen({
  agreements,
  currentUserId,
  businessName,
  businessVerified = false,
  onCreateAgreement,
  onReminderSent,
  onRecordPayment
}: {
  agreements: Agreement[];
  currentUserId: string;
  businessName: string;
  businessVerified?: boolean;
  onCreateAgreement: () => void;
  onReminderSent?: (agreementIds: string[]) => void;
  onRecordPayment?: (agreementId: string, amount: number) => Promise<void>;
}) {
  const [filter, setFilter] = useState<"all" | "overdue">("all");
  const [expandedBuyerId, setExpandedBuyerId] = useState<string | null>(null);
  const [recordingAgreementId, setRecordingAgreementId] = useState<string | null>(null);
  const [recordAmount, setRecordAmount] = useState("");
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const debtors = useMemo(() => groupIntoDebtors(agreements, currentUserId), [agreements, currentUserId]);

  const totals = debtors.reduce(
    (acc, debtor) => {
      acc.outstanding += debtor.outstanding;
      acc.overdue += debtor.overdueAmount;
      return acc;
    },
    { outstanding: 0, overdue: 0 }
  );
  const overdueCount = debtors.filter((debtor) => debtor.daysOverdue > 0).length;
  const visible = filter === "overdue" ? debtors.filter((debtor) => debtor.daysOverdue > 0) : debtors;

  async function onRemind(debtor: Debtor) {
    if (!debtor.phone) {
      return;
    }
    const url = `https://wa.me/${toWhatsAppNumber(debtor.phone)}?text=${encodeURIComponent(
      buildReminderMessage(debtor, businessName, businessVerified)
    )}`;
    try {
      await Linking.openURL(url);
      // Record the nudge so "last reminded" stays honest and the reminder
      // becomes part of the debtor's on-platform payment history.
      onReminderSent?.(debtor.agreements.map((agreement) => agreement.id));
    } catch {
      // WhatsApp not installed — nothing further to do on this path.
    }
  }

  async function onSubmitRecordPayment(debtor: Debtor, agreement: Agreement) {
    const amount = Number(recordAmount);
    if (!onRecordPayment || !Number.isFinite(amount) || amount <= 0) {
      return;
    }
    setIsSubmittingPayment(true);
    try {
      await onRecordPayment(agreement.id, amount);
      setRecordingAgreementId(null);
      setRecordAmount("");
      // The receipt is the conversion moment: the debtor just did the right
      // thing, so this is when a quiet "claim your record" line lands as a
      // benefit, not a pitch. WhatsApp still requires the supplier to press
      // send, so nothing goes out without their say-so.
      if (debtor.phone) {
        const owedBefore = agreement.creditAmount - agreement.repaidTotal;
        const remaining = Math.max(0, owedBefore - amount);
        const firstName = debtor.name.split(" ")[0] || debtor.name;
        const receipt =
          `Payment received — thank you, ${firstName}! ${businessName} has recorded your payment of NGN ${amount.toLocaleString()} for ${agreement.goodsDescription || "goods/services on credit"}.` +
          (remaining > 0
            ? ` Remaining balance: NGN ${remaining.toLocaleString()}.`
            : ` This debt is now fully settled. Thank you for paying on record.`) +
          `\n\nYour payment record is kept safely on Assist${businessVerified ? " · ✓ Verified Business" : ""}. Whenever you like, you can claim it — a good payment history builds a trust score that helps you access credit: https://assist.africa/signup`;
        const url = `https://wa.me/${toWhatsAppNumber(debtor.phone)}?text=${encodeURIComponent(receipt)}`;
        try {
          await Linking.openURL(url);
        } catch {
          // WhatsApp not available — the payment is recorded either way.
        }
      }
    } finally {
      setIsSubmittingPayment(false);
    }
  }

  return (
    <View>
      {/* Hero: how much is out there */}
      <View style={styles.hero}>
        <Text style={styles.heroKicker}>OWED TO YOU</Text>
        <Text style={styles.heroValue}>₦{totals.outstanding.toLocaleString()}</Text>
        <View style={styles.heroMetaRow}>
          <Text style={styles.heroMeta}>
            {debtors.length} debtor{debtors.length === 1 ? "" : "s"}
          </Text>
          {totals.overdue > 0 ? (
            <View style={styles.heroOverduePill}>
              <Text style={styles.heroOverduePillText}>₦{totals.overdue.toLocaleString()} overdue</Text>
            </View>
          ) : (
            <View style={styles.heroOkPill}>
              <Text style={styles.heroOkPillText}>Nothing overdue</Text>
            </View>
          )}
        </View>
      </View>

      {/* Filter pills */}
      <View style={styles.filterRow}>
        {(
          [
            ["all", `All (${debtors.length})`],
            ["overdue", `Overdue (${overdueCount})`]
          ] as const
        ).map(([key, label]) => {
          const active = filter === key;
          return (
            <Pressable
              accessibilityRole="button"
              key={key}
              onPress={() => setFilter(key)}
              style={[styles.filterPill, active && styles.filterPillActive]}
            >
              <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {visible.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Text style={styles.emptyIconText}>💸</Text>
          </View>
          <Text style={styles.emptyTitle}>
            {debtors.length === 0 ? "No open debts" : "Nothing overdue"}
          </Text>
          <Text style={styles.emptyBody}>
            {debtors.length === 0
              ? "When you supply goods on credit, everyone who owes you appears here — with one-tap payment reminders."
              : "All your debtors are within their due dates. Well managed."}
          </Text>
          {debtors.length === 0 ? (
            <Pressable accessibilityRole="button" onPress={onCreateAgreement} style={styles.emptyButton}>
              <Text style={styles.emptyButtonText}>Create a trade agreement</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        visible.map((debtor) => {
          const overdue = debtor.daysOverdue > 0;
          const expanded = expandedBuyerId === debtor.buyerId;
          return (
            <View key={debtor.buyerId} style={styles.debtorCard}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setExpandedBuyerId(expanded ? null : debtor.buyerId);
                  setRecordingAgreementId(null);
                  setRecordAmount("");
                }}
                style={styles.debtorHead}
              >
                <View style={[styles.avatar, overdue && styles.avatarOverdue]}>
                  <Text style={[styles.avatarText, overdue && styles.avatarTextOverdue]}>
                    {initialsFor(debtor.name)}
                  </Text>
                </View>
                <View style={styles.debtorIdentity}>
                  <Text numberOfLines={1} style={styles.debtorName}>
                    {debtor.name}
                  </Text>
                  <Text numberOfLines={1} style={styles.debtorGoods}>
                    {debtor.agreementCount} agreement{debtor.agreementCount === 1 ? "" : "s"} · {debtor.goodsSummary}
                  </Text>
                </View>
                <View style={styles.debtorAmountBlock}>
                  <Text style={styles.debtorAmount}>₦{debtor.outstanding.toLocaleString()}</Text>
                  {overdue ? (
                    <Text style={styles.debtorOverdueText}>
                      {debtor.daysOverdue}d overdue
                    </Text>
                  ) : (
                    <Text style={styles.debtorDueText}>due {debtor.nextDueAt.toLocaleDateString()}</Text>
                  )}
                </View>
              </Pressable>

              {expanded ? (
                <View style={styles.agreementList}>
                  {debtor.agreements.map((agreement) => {
                    const owed = agreement.creditAmount - agreement.repaidTotal;
                    const agreementDue = new Date(agreement.dueAt);
                    const agreementOverdue = agreementDue.getTime() < Date.now();
                    const isRecording = recordingAgreementId === agreement.id;
                    return (
                      <View key={agreement.id} style={styles.agreementRow}>
                        <View style={styles.agreementTopRow}>
                          <View style={styles.agreementInfo}>
                            <Text numberOfLines={1} style={styles.agreementGoods}>
                              {agreement.goodsDescription || "Goods on credit"}
                            </Text>
                            <Text style={[styles.agreementMeta, agreementOverdue && { color: theme.danger }]}>
                              Due {agreementDue.toLocaleDateString()}
                              {agreement.repaidTotal > 0
                                ? ` · ₦${agreement.repaidTotal.toLocaleString()} paid`
                                : ""}
                            </Text>
                          </View>
                          <Text style={styles.agreementOutstanding}>₦{owed.toLocaleString()}</Text>
                        </View>

                        {onRecordPayment && !isRecording ? (
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => {
                              setRecordingAgreementId(agreement.id);
                              setRecordAmount(String(owed));
                            }}
                            style={styles.recordButton}
                          >
                            <Text style={styles.recordButtonText}>Record payment received</Text>
                          </Pressable>
                        ) : null}

                        {isRecording ? (
                          <View style={styles.recordForm}>
                            <TextInput
                              accessibilityLabel="Amount received"
                              keyboardType="numeric"
                              onChangeText={setRecordAmount}
                              placeholder="Amount received (NGN)"
                              placeholderTextColor={theme.onSurfaceVariant}
                              style={styles.recordInput}
                              value={recordAmount}
                            />
                            <Pressable
                              accessibilityRole="button"
                              disabled={isSubmittingPayment}
                              onPress={() => onSubmitRecordPayment(debtor, agreement)}
                              style={styles.recordConfirm}
                            >
                              {isSubmittingPayment ? (
                                <ActivityIndicator color={theme.onPrimary} size="small" />
                              ) : (
                                <Text style={styles.recordConfirmText}>Confirm</Text>
                              )}
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              disabled={isSubmittingPayment}
                              onPress={() => {
                                setRecordingAgreementId(null);
                                setRecordAmount("");
                              }}
                              style={styles.recordCancel}
                            >
                              <Text style={styles.recordCancelText}>✕</Text>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.debtorFoot}>
                <Text style={styles.debtorReminderMeta}>
                  {debtor.lastReminderAt
                    ? `Last reminded ${debtor.lastReminderAt.toLocaleDateString()}`
                    : "No reminder sent yet"}
                </Text>
                {debtor.phone ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onRemind(debtor)}
                    style={[styles.remindButton, overdue && styles.remindButtonUrgent]}
                  >
                    <Text style={styles.remindButtonText}>Remind on WhatsApp</Text>
                  </Pressable>
                ) : (
                  <Text style={styles.noPhoneText}>No phone on file</Text>
                )}
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

/**
 * Mono bank-link panel for business accounts. Businesses keep collecting into
 * the bank account they already use — linking it lets Assist match incoming
 * payments to the debtor book automatically.
 */
export function BankLinkCard({ linked, onLink }: { linked: boolean; onLink: () => void }) {
  if (linked) {
    return (
      <View style={[styles.bankCard, styles.bankCardLinked]}>
        <View style={styles.bankLinkedDot}>
          <Text style={styles.bankLinkedDotText}>✓</Text>
        </View>
        <View style={styles.bankCopy}>
          <Text style={styles.bankTitle}>Bank account linked</Text>
          <Text style={styles.bankBody}>Incoming payments are matched to your debtor book automatically.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.bankCard}>
      <View style={styles.bankCopy}>
        <Text style={styles.bankKicker}>GET PAID FASTER</Text>
        <Text style={styles.bankTitle}>Connect your business bank account</Text>
        <Text style={styles.bankBody}>
          Link the account your customers already pay into. Assist matches incoming transfers to invoices and updates
          your debtor book for you.
        </Text>
        <Pressable accessibilityRole="button" onPress={onLink} style={styles.bankButton}>
          <Text style={styles.bankButtonText}>Link with Mono</Text>
        </Pressable>
        <Text style={styles.bankFootnote}>Secured by Mono · Read-only access · You stay in control</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  agreementGoods: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "700"
  },
  agreementInfo: {
    flex: 1,
    paddingRight: 10
  },
  agreementList: {
    borderTopColor: theme.outlineVariant,
    borderTopWidth: 1,
    gap: 10,
    marginTop: 12,
    paddingTop: 12
  },
  agreementMeta: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "600",
    marginTop: 2
  },
  agreementOutstanding: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "900"
  },
  agreementRow: {
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 10,
    padding: 12
  },
  agreementTopRow: {
    alignItems: "center",
    flexDirection: "row"
  },
  avatar: {
    alignItems: "center",
    backgroundColor: theme.primaryContainer,
    borderRadius: 22,
    height: 44,
    justifyContent: "center",
    width: 44
  },
  avatarOverdue: {
    backgroundColor: theme.dangerContainer
  },
  avatarText: {
    color: theme.onPrimaryContainer,
    fontSize: 15,
    fontWeight: "900"
  },
  avatarTextOverdue: {
    color: theme.onDangerContainer
  },
  bankBody: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12
  },
  bankButton: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 10,
    minHeight: 44,
    justifyContent: "center",
    paddingVertical: 12
  },
  bankButtonText: {
    color: theme.onPrimary,
    fontSize: 14,
    fontWeight: "900"
  },
  bankCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
    padding: 16
  },
  bankCardLinked: {
    alignItems: "center",
    backgroundColor: theme.successContainer,
    borderColor: theme.success
  },
  bankCopy: {
    flex: 1
  },
  bankFootnote: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "600",
    marginTop: 8,
    textAlign: "center"
  },
  bankKicker: {
    color: theme.secondary,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.8,
    marginBottom: 4
  },
  bankLinkedDot: {
    alignItems: "center",
    backgroundColor: theme.success,
    borderRadius: 14,
    height: 28,
    justifyContent: "center",
    width: 28
  },
  bankLinkedDotText: {
    color: theme.onSuccess,
    fontSize: 14,
    fontWeight: "900"
  },
  bankTitle: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: "900",
    marginBottom: 4
  },
  debtorAmount: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: "900"
  },
  debtorAmountBlock: {
    alignItems: "flex-end"
  },
  debtorCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
    padding: 14
  },
  debtorDueText: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "700",
    marginTop: 2
  },
  debtorFoot: {
    alignItems: "center",
    borderTopColor: theme.outlineVariant,
    borderTopWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 10
  },
  debtorGoods: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2
  },
  debtorHead: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12
  },
  debtorIdentity: {
    flex: 1
  },
  debtorName: {
    color: theme.onSurface,
    fontSize: 15,
    fontWeight: "800"
  },
  debtorOverdueText: {
    color: theme.danger,
    fontSize: 11,
    fontWeight: "900",
    marginTop: 2
  },
  debtorReminderMeta: {
    color: theme.onSurfaceVariant,
    flex: 1,
    fontSize: 11,
    fontWeight: "600"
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
  emptyButton: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 10,
    marginTop: 14,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 12
  },
  emptyButtonText: {
    color: theme.onPrimary,
    fontSize: 14,
    fontWeight: "900"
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
    marginBottom: 6
  },
  filterPill: {
    backgroundColor: theme.surfaceContainer,
    borderRadius: 20,
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 8
  },
  filterPillActive: {
    backgroundColor: theme.primary
  },
  filterPillText: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "800"
  },
  filterPillTextActive: {
    color: theme.onPrimary
  },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14
  },
  hero: {
    backgroundColor: theme.primary,
    borderRadius: 20,
    marginBottom: 14,
    padding: 20
  },
  heroKicker: {
    color: theme.primaryContainer,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1
  },
  heroMeta: {
    color: theme.primaryContainer,
    fontSize: 13,
    fontWeight: "700"
  },
  heroMetaRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginTop: 8
  },
  heroOkPill: {
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3
  },
  heroOkPillText: {
    color: theme.onPrimary,
    fontSize: 11,
    fontWeight: "800"
  },
  heroOverduePill: {
    backgroundColor: theme.danger,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3
  },
  heroOverduePillText: {
    color: theme.onPrimary,
    fontSize: 11,
    fontWeight: "900"
  },
  heroValue: {
    color: theme.onPrimary,
    fontSize: 34,
    fontWeight: "900",
    marginTop: 6
  },
  noPhoneText: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontStyle: "italic",
    fontWeight: "600"
  },
  recordButton: {
    alignItems: "center",
    backgroundColor: theme.primaryContainer,
    borderRadius: 8,
    marginTop: 10,
    minHeight: 36,
    justifyContent: "center",
    paddingVertical: 8
  },
  recordButtonText: {
    color: theme.onPrimaryContainer,
    fontSize: 12,
    fontWeight: "900"
  },
  recordCancel: {
    alignItems: "center",
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40
  },
  recordCancelText: {
    color: theme.onSurfaceVariant,
    fontSize: 14,
    fontWeight: "800"
  },
  recordConfirm: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 8,
    height: 40,
    justifyContent: "center",
    paddingHorizontal: 14
  },
  recordConfirmText: {
    color: theme.onPrimary,
    fontSize: 13,
    fontWeight: "900"
  },
  recordForm: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 10
  },
  recordInput: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    color: theme.onSurface,
    flex: 1,
    fontSize: 14,
    fontWeight: "700",
    height: 40,
    paddingHorizontal: 10
  },
  remindButton: {
    alignItems: "center",
    backgroundColor: theme.success,
    borderRadius: 8,
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 8
  },
  remindButtonText: {
    color: theme.onSuccess,
    fontSize: 12,
    fontWeight: "900"
  },
  remindButtonUrgent: {
    backgroundColor: theme.danger
  }
});
