import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { WalletTransactionsListResponse } from "@assist/shared";
import { catBadgeStyle, type CatTone } from "../navigation";
import { theme } from "../theme";

type WalletAction = "deposit" | "withdraw";

export function WalletScreen({
  balance,
  depositAmount,
  hasWallet,
  isCreating,
  isDepositing,
  isWithdrawing,
  onCreateWallet,
  onDeposit,
  onWithdraw,
  setDepositAmount,
  setWithdrawAmount,
  transactions,
  withdrawAmount
}: {
  balance: number;
  depositAmount: string;
  hasWallet: boolean;
  isCreating: boolean;
  isDepositing: boolean;
  isWithdrawing: boolean;
  onCreateWallet: () => void;
  onDeposit: () => void;
  onWithdraw: () => void;
  setDepositAmount: (value: string) => void;
  setWithdrawAmount: (value: string) => void;
  transactions: WalletTransactionsListResponse["transactions"];
  withdrawAmount: string;
}) {
  const [action, setAction] = useState<WalletAction | null>(null);

  const groupedTransactions = groupTransactionsByTime(transactions);

  if (!hasWallet) {
    return (
      <View style={styles.emptyHero}>
        <Text style={styles.emptyEyebrow}>Wallet</Text>
        <Text style={styles.emptyTitle}>Create your Assist wallet</Text>
        <Text style={styles.emptyBody}>
          Your wallet powers contributions, lending repayments, and payouts. Setup takes a minute.
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={isCreating}
          onPress={onCreateWallet}
          style={[styles.primaryButton, styles.alignStart, isCreating && styles.buttonDisabled]}
        >
          {isCreating ? (
            <ActivityIndicator color={theme.onPrimary} />
          ) : (
            <Text style={styles.primaryButtonText}>Create wallet</Text>
          )}
        </Pressable>
      </View>
    );
  }

  return (
    <View>
      <View style={styles.hero}>
        <Text style={styles.heroEyebrow}>Available balance</Text>
        <Text style={styles.heroAmount}>NGN {balance.toLocaleString()}</Text>


        <View style={styles.actions}>
          <WalletActionButton
            active={action === "deposit"}
            label="Fund wallet"
            mode="primary"
            onPress={() => setAction(action === "deposit" ? null : "deposit")}
            symbol="v"
          />
          <WalletActionButton
            active={action === "withdraw"}
            label="Withdraw"
            mode="ghost"
            onPress={() => setAction(action === "withdraw" ? null : "withdraw")}
            symbol="^"
          />
        </View>
      </View>

      {action ? (
        <View style={styles.actionPanel}>
          <View style={styles.panelHead}>
            <Text style={styles.panelTitle}>{action === "deposit" ? "Fund your wallet" : "Withdraw to your bank"}</Text>
            <Pressable accessibilityRole="button" onPress={() => setAction(null)} style={styles.closeButton}>
              <Text style={styles.closeButtonText}>x</Text>
            </Pressable>
          </View>
          <Text style={styles.actionHint}>
            {action === "deposit"
              ? "Funds will reflect immediately in your wallet."
              : "Withdrawals settle to the bank account linked to your Assist wallet."}
          </Text>
          <Text style={styles.amountLabel}>Amount</Text>
          <View style={styles.amountInput}>
            <Text style={styles.amountCurrency}>NGN</Text>
            <TextInput
              keyboardType="numeric"
              onChangeText={action === "deposit" ? setDepositAmount : setWithdrawAmount}
              style={styles.amountField}
              value={action === "deposit" ? depositAmount : withdrawAmount}
            />
          </View>
          <View style={styles.quickAmounts}>
            {[1000, 5000, 10000, 20000].map((amount) => (
              <Pressable
                accessibilityRole="button"
                key={amount}
                onPress={() => {
                  if (action === "deposit") setDepositAmount(String(amount));
                  else setWithdrawAmount(String(amount));
                }}
                style={styles.quickAmountPill}
              >
                <Text style={styles.quickAmountText}>NGN {amount.toLocaleString()}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={
              (action === "deposit" && isDepositing) ||
              (action === "withdraw" && (isWithdrawing || balance < Number(withdrawAmount || 0)))
            }
            onPress={action === "deposit" ? onDeposit : onWithdraw}
            style={[
              styles.primaryButton,
              styles.panelSubmit,
              ((action === "deposit" && isDepositing) ||
                (action === "withdraw" && (isWithdrawing || balance < Number(withdrawAmount || 0)))) &&
                styles.buttonDisabled
            ]}
          >
            {(action === "deposit" && isDepositing) || (action === "withdraw" && isWithdrawing) ? (
              <ActivityIndicator color={theme.onPrimary} />
            ) : (
              <Text style={styles.primaryButtonText}>
                {action === "deposit" ? "Confirm deposit" : "Confirm withdrawal"}
              </Text>
            )}
          </Pressable>
        </View>
      ) : null}

      {transactions.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={styles.emptyStateIcon}>
            <Text style={styles.emptyStateIconText}>D</Text>
          </View>
          <Text style={styles.emptyStateTitle}>No transactions yet</Text>
          <Text style={styles.emptyStateBody}>Once you fund or use your wallet, the ledger will populate here.</Text>
        </View>
      ) : (
        Object.entries(groupedTransactions).map(([period, txs]) => (
          <View key={period}>
            <Text style={styles.periodHeading}>{period}</Text>
            {txs.map((tx) => {
              const label = describeTransaction(tx);
              const badge = catBadgeStyle(transactionTone(label));
              const isCredit = tx.type === "CREDIT";
              return (
                <View key={tx.id} style={styles.historyRow}>
                  <View style={[styles.badge, { backgroundColor: badge.backgroundColor }]}>
                    <Text style={[styles.badgeText, { color: badge.color }]}>{transactionGlyph(label)}</Text>
                  </View>
                  <View style={styles.historyText}>
                    <Text style={styles.historyTitle}>{label}</Text>
                    <Text style={styles.historyMeta}>
                      {new Date(tx.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} • {tx.status}
                    </Text>
                  </View>
                  <Text style={[styles.historyAmount, isCredit && styles.historyAmountCredit]}>
                    {isCredit ? "+" : "-"}NGN {tx.amount.toLocaleString()}
                  </Text>
                </View>
              );
            })}
          </View>
        ))
      )}
    </View>
  );
}

function WalletActionButton({
  active,
  label,
  mode,
  onPress,
  symbol
}: {
  active: boolean;
  label: string;
  mode: "primary" | "ghost";
  onPress: () => void;
  symbol: string;
}) {
  const primary = mode === "primary";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[primary ? styles.actionPrimary : styles.actionGhost, active && styles.actionActive]}
    >
      <View style={primary ? styles.actionIconPrimary : styles.actionIconGhost}>
        <Text style={primary ? styles.actionIconPrimaryText : styles.actionIconGhostText}>{symbol}</Text>
      </View>
      <Text style={primary ? styles.actionPrimaryText : styles.actionGhostText}>{label}</Text>
    </Pressable>
  );
}

function describeTransaction(transaction: { type: string; label?: string; providerReference: string | null }) {
  if (transaction.label) return transaction.label;
  const reference = transaction.providerReference ?? "";
  if (reference.startsWith("mock-deposit")) return "Deposit";
  if (reference.startsWith("mock-withdrawal")) return "Withdrawal";
  if (reference.startsWith("mock-payout")) return "Payout";
  if (reference.startsWith("mock-recovery")) return "Recovery debit";
  if (reference.startsWith("p2p-loan")) return transaction.type === "CREDIT" ? "Lending payback received" : "Lending payback";
  if (reference.startsWith("trade-credit")) return transaction.type === "CREDIT" ? "Trade credit payment received" : "Trade credit payback";
  return transaction.type === "CREDIT" ? "Credit" : "Debit";
}

function transactionTone(label: string): CatTone {
  if (label.startsWith("Deposit") || label.includes("funding")) return "deposit";
  if (label.startsWith("Withdrawal")) return "withdrawal";
  if (label.includes("Payout")) return "payout";
  if (label.includes("Recovery")) return "recovery";
  if (label.includes("Rent") || label.includes("Installment") || label.includes("Salary") || label.includes("Service") || label.includes("Agreement")) return "trade";
  if (label.includes("P2P") || label.includes("Lending") || label.includes("Loan")) return "lending";
  if (label.includes("Trade")) return "trade";
  return "neutral";
}

function transactionGlyph(label: string) {
  if (label.startsWith("Deposit") || label.includes("funding")) return "v";
  if (label.startsWith("Withdrawal")) return "^";
  if (label.includes("Payout")) return "*";
  if (label.includes("Recovery")) return "R";
  if (label.includes("Rent")) return "⌂";
  if (label.includes("Installment")) return "▤";
  if (label.includes("Salary")) return "₦";
  if (label.includes("Service")) return "◫";
  if (label.includes("Agreement")) return "↔";
  if (label.includes("P2P") || label.includes("Lending") || label.includes("Loan")) return "L";
  if (label.includes("Trade")) return "T";
  return ".";
}

function groupTransactionsByTime(transactions: WalletTransactionsListResponse["transactions"]) {
  const groups: Record<string, typeof transactions> = {};
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);

  for (const tx of transactions) {
    const txDate = new Date(tx.createdAt);
    const txDateOnly = new Date(txDate.getFullYear(), txDate.getMonth(), txDate.getDate());
    let period: string;

    if (txDateOnly.getTime() === today.getTime()) {
      period = "Today";
    } else if (txDateOnly.getTime() === yesterday.getTime()) {
      period = "Yesterday";
    } else if (txDate > weekAgo) {
      period = "This Week";
    } else {
      period = "Older";
    }

    if (!groups[period]) groups[period] = [];
    groups[period].push(tx);
  }

  return groups;
}

const styles = StyleSheet.create({
  actionActive: {
    borderColor: "rgba(255,255,255,0.6)",
    borderWidth: 2
  },
  actionGhost: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 999,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 46,
    paddingHorizontal: 16
  },
  actionGhostText: {
    color: theme.onPrimary,
    fontSize: 13,
    fontWeight: "800"
  },
  actionIconGhost: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.22)",
    borderRadius: 999,
    height: 22,
    justifyContent: "center",
    width: 22
  },
  actionIconGhostText: {
    color: theme.onPrimary,
    fontWeight: "800"
  },
  actionIconPrimary: {
    alignItems: "center",
    backgroundColor: theme.primaryContainer,
    borderRadius: 999,
    height: 22,
    justifyContent: "center",
    width: 22
  },
  actionIconPrimaryText: {
    color: theme.primary,
    fontWeight: "800"
  },
  actionHint: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12
  },
  actionPanel: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 20,
    elevation: 2,
    marginBottom: 18,
    padding: 20,
    shadowColor: "#001c64",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16
  },
  actionPrimary: {
    alignItems: "center",
    backgroundColor: theme.onPrimary,
    borderRadius: 999,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 46,
    paddingHorizontal: 16
  },
  actionPrimaryText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "800"
  },
  actions: {
    flexDirection: "row",
    gap: 10
  },
  alignStart: {
    alignSelf: "flex-start",
    marginTop: 8
  },
  amountCurrency: {
    color: theme.onSurfaceVariant,
    fontSize: 14,
    fontWeight: "900"
  },
  amountField: {
    color: theme.onSurface,
    flex: 1,
    fontSize: 22,
    fontWeight: "800",
    paddingVertical: 12
  },
  amountInput: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14
  },
  amountLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
    marginBottom: 6,
    textTransform: "uppercase"
  },
  badge: {
    alignItems: "center",
    borderRadius: 10,
    height: 40,
    justifyContent: "center",
    width: 40
  },
  badgeText: {
    fontSize: 16,
    fontWeight: "800"
  },
  buttonDisabled: {
    opacity: 0.55
  },
  closeButton: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 999,
    height: 30,
    justifyContent: "center",
    width: 30
  },
  closeButtonText: {
    color: theme.onSurface,
    fontSize: 12,
    fontWeight: "800"
  },
  emptyBody: {
    color: theme.onSurfaceVariant,
    fontSize: 14,
    lineHeight: 20
  },
  emptyEyebrow: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase"
  },
  emptyHero: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 20,
    elevation: 1,
    gap: 6,
    marginBottom: 18,
    padding: 22,
    shadowColor: "#001c64",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12
  },
  emptyState: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 16,
    borderStyle: "dashed",
    borderWidth: 1,
    marginBottom: 10,
    padding: 24
  },
  emptyStateBody: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center"
  },
  emptyStateIcon: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 14,
    height: 48,
    justifyContent: "center",
    marginBottom: 12,
    width: 48
  },
  emptyStateIconText: {
    color: theme.primary,
    fontSize: 22,
    fontWeight: "800"
  },
  emptyStateTitle: {
    color: theme.onSurface,
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 4
  },
  emptyTitle: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.2
  },
  hero: {
    backgroundColor: theme.primary,
    borderRadius: 24,
    elevation: 6,
    marginBottom: 16,
    padding: 24,
    shadowColor: "#001c64",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 24
  },
  heroAmount: {
    color: theme.onPrimary,
    fontSize: 40,
    fontWeight: "800",
    letterSpacing: -1.2,
    marginBottom: 18,
    marginTop: 6
  },
  heroEyebrow: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase"
  },
  historyAmount: {
    color: theme.onSurface,
    fontSize: 15,
    fontWeight: "800"
  },
  historyAmountCredit: {
    color: theme.primary
  },
  historyHeading: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
    marginBottom: 10,
    marginTop: 8
  },
  periodHeading: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.4,
    marginBottom: 8,
    marginTop: 16,
    textTransform: "uppercase"
  },
  historyMeta: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2
  },
  historyRow: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 16,
    elevation: 1,
    flexDirection: "row",
    gap: 12,
    marginBottom: 8,
    padding: 14,
    shadowColor: "#001c64",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8
  },
  historyText: {
    flex: 1
  },
  historyTitle: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "700"
  },
  panelHead: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10
  },
  panelSubmit: {
    marginTop: 12
  },
  panelTitle: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 999,
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: 24
  },
  primaryButtonText: {
    color: theme.onPrimary,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.2
  },
  quickAmountPill: {
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6
  },
  quickAmountText: {
    color: theme.onSurface,
    fontSize: 12,
    fontWeight: "700"
  },
  quickAmounts: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12
  }
});
