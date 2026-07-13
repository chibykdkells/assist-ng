import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { UserRole } from "@assist/shared";
import { theme } from "./theme";

export type MobileTab =
  | "home"
  | "account"
  | "wallet"
  | "invoice"
  | "tradecredit"
  | "debtors"
  | "customers"
  | "documents"
  | "personal-lending"
  | "trust"
  | "groups"
  | "branches"
  | "cooperatives"
  | "governance"
  | "reports";

export type CatTone =
  | "transport"
  | "software"
  | "food"
  | "office"
  | "health"
  | "utilities"
  | "deposit"
  | "withdrawal"
  | "lending"
  | "trade"
  | "payout"
  | "recovery"
  | "neutral";

export type MobileTabAction = MobileTab | "more";
export type MobileTabDef = { id: MobileTabAction; label: string; icon: string; tone: CatTone };
export type MobileOverflowTabDef = { id: MobileTab; label: string; icon: string; tone: CatTone };

export function catBadgeStyle(tone: CatTone): { backgroundColor: string; color: string } {
  switch (tone) {
    case "transport":
    case "recovery":
      return { backgroundColor: theme.catTransportBg, color: theme.catTransportFg };
    case "software":
    case "deposit":
      return { backgroundColor: theme.catSoftwareBg, color: theme.catSoftwareFg };
    case "food":
      return { backgroundColor: theme.catFoodBg, color: theme.catFoodFg };
    case "office":
    case "lending":
    case "trade":
      return { backgroundColor: theme.catOfficeBg, color: theme.catOfficeFg };
    case "health":
    case "payout":
      return { backgroundColor: theme.catHealthBg, color: theme.catHealthFg };
    case "utilities":
    case "withdrawal":
      return { backgroundColor: theme.catUtilitiesBg, color: theme.catUtilitiesFg };
    default:
      return { backgroundColor: theme.neutralContainer, color: theme.onNeutralContainer };
  }
}

export function mobileTabsForRole(role: UserRole): MobileTabDef[] {
  if (role === "GROUP_ADMIN" || role === "BUSINESS_STAFF") {
    // Business traders run on their own bank account (Mono link), so the
    // debtor book replaces Wallet in the footer: Home | Debtors | Trade |
    // Send Invoice | Account. Wallet stays reachable from the overflow menu.
    return [
      { id: "home", label: "Home", icon: "🏠", tone: "software" },
      { id: "debtors", label: "Debtors", icon: "💸", tone: "transport" },
      { id: "tradecredit", label: "Trade", icon: "🤝", tone: "utilities" },
      { id: "invoice", label: "Send Invoice", icon: "📄", tone: "software" },
      { id: "account", label: "Account", icon: "👤", tone: "neutral" }
    ];
  }

  if (role === "COOPERATIVE_ADMIN") {
    // Cooperative managers: Home | Cooperatives | Governance | Wallet | Account
    return [
      { id: "home", label: "Home", icon: "🏠", tone: "software" },
      { id: "cooperatives", label: "Cooperatives", icon: "🏛️", tone: "office" },
      { id: "governance", label: "Governance", icon: "🗳️", tone: "food" },
      { id: "wallet", label: "Wallet", icon: "💰", tone: "health" },
      { id: "account", label: "Account", icon: "👤", tone: "neutral" }
    ];
  }

  // INDIVIDUAL users: Home | Wallet | Group Contribution | Trust Score | Account.
  // Group contribution (esusu) is the most-used feature for individuals, so it
  // takes a primary tab; Personal Lending moves to the overflow menu.
  return [
    { id: "home", label: "Home", icon: "🏠", tone: "software" },
    { id: "wallet", label: "Wallet", icon: "💰", tone: "health" },
    { id: "groups", label: "Group Contribution", icon: "👥", tone: "food" },
    { id: "trust", label: "Trust Score", icon: "⭐", tone: "office" },
    { id: "account", label: "Account", icon: "👤", tone: "neutral" }
  ];
}

export function mobileOverflowFor(role: UserRole): MobileOverflowTabDef[] {
  if (role === "GROUP_ADMIN" || role === "BUSINESS_STAFF") {
    // Business traders: Customers and Reports in the overflow menu. No Wallet —
    // businesses collect into their own bank account (Mono link), so there is
    // no dedicated Assist wallet for this role.
    return [
      { id: "branches", label: "Branches", icon: "◫", tone: "utilities" },
      { id: "customers", label: "Customers", icon: "👥", tone: "food" },
      { id: "trust", label: "Trust Score", icon: "★", tone: "office" },
      { id: "documents", label: "Documents", icon: "D", tone: "office" },
      { id: "reports", label: "Reports", icon: "📋", tone: "transport" }
    ];
  }

  if (role === "COOPERATIVE_ADMIN") {
    // Cooperative managers: Groups, Reports
    return [
      { id: "groups", label: "Groups", icon: "👥", tone: "food" },
      { id: "reports", label: "Reports", icon: "📋", tone: "transport" }
    ];
  }

  // INDIVIDUAL users: Personal Lending, Cooperatives, Reports.
  // Group Contribution is now a primary tab, so it leaves the overflow; Personal
  // Lending takes its place here.
  return [
    { id: "personal-lending", label: "Personal Lending", icon: "💳", tone: "office" },
    { id: "cooperatives", label: "Cooperatives", icon: "🏛️", tone: "office" },
    { id: "reports", label: "Reports", icon: "📋", tone: "transport" }
  ];
}

export function MobileOverflowMenu({
  activeTab,
  onSelectTab,
  tabs
}: {
  activeTab: MobileTab;
  onSelectTab: (tab: MobileTab) => void;
  tabs: MobileOverflowTabDef[];
}) {
  return (
    <View style={styles.overflowMenu}>
      <Text style={styles.overflowTitle}>More</Text>
      {tabs.map((tab) => {
        const badge = catBadgeStyle(tab.tone);
        const active = activeTab === tab.id;
        return (
          <Pressable
            accessibilityRole="button"
            key={tab.label}
            onPress={() => onSelectTab(tab.id)}
            style={[styles.overflowItem, active && styles.overflowItemActive]}
          >
            <View style={[styles.badge, { backgroundColor: badge.backgroundColor }]}>
              <Text style={[styles.badgeText, { color: badge.color }]}>{tab.icon}</Text>
            </View>
            <Text style={[styles.overflowText, active && styles.activeText]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function MobileTabBar({
  activeTab,
  overflowOpen = false,
  onSelectTab,
  tabs,
  bottomInset = 0
}: {
  activeTab: MobileTab;
  overflowOpen?: boolean;
  onSelectTab: (tab: MobileTabAction) => void;
  tabs: MobileTabDef[];
  bottomInset?: number;
}) {
  // Android needs full safe area padding for nav bar; iOS doesn't
  const paddingBottom = Platform.OS === "android" ? bottomInset : 8;
  return (
    <View style={[styles.tabBar, { paddingBottom }]}>
      {tabs.map((tab) => {
        const active = tab.id === "more" ? overflowOpen : activeTab === tab.id;
        const badge = catBadgeStyle(tab.tone);
        return (
          <Pressable
            accessibilityRole="button"
            key={tab.id}
            onPress={() => onSelectTab(tab.id)}
            style={styles.tabButton}
          >
            <View style={[styles.tabBadge, { backgroundColor: active ? theme.primary : badge.backgroundColor }]}>
              <Text style={[styles.badgeText, { color: active ? theme.onPrimary : badge.color }]}>{tab.icon}</Text>
            </View>
            <Text style={[styles.tabText, active && styles.activeText]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  activeText: {
    color: theme.primary
  },
  badge: {
    alignItems: "center",
    borderRadius: 10,
    height: 30,
    justifyContent: "center",
    width: 30
  },
  badgeText: {
    fontSize: 14,
    fontWeight: "800"
  },
  overflowItem: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 14,
    flexDirection: "row",
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  overflowItemActive: {
    backgroundColor: theme.primaryContainer
  },
  overflowMenu: {
    gap: 8
  },
  overflowText: {
    color: theme.onSurface,
    fontSize: 15,
    fontWeight: "900"
  },
  overflowTitle: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.6,
    marginBottom: 4,
    textTransform: "uppercase"
  },
  tabBadge: {
    alignItems: "center",
    borderRadius: 8,
    height: 28,
    justifyContent: "center",
    marginBottom: 4,
    width: 28
  },
  tabBar: {
    backgroundColor: theme.surfaceContainerLowest,
    borderTopColor: theme.outlineVariant,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 0,
    paddingHorizontal: 0,
    paddingTop: 8,
    paddingLeft: 0,
    paddingRight: 0
  },
  tabButton: {
    alignItems: "center",
    flex: 1,
    gap: 1,
    justifyContent: "center",
    paddingVertical: 6,
    paddingHorizontal: 2,
    borderRightColor: theme.outlineVariant,
    borderRightWidth: 1
  },
  tabText: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 2,
    maxWidth: "90%"
  }
});
