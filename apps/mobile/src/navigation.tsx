import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { UserRole } from "@assist/shared";
import { theme } from "./theme";

export type MobileTab =
  | "home"
  | "account"
  | "wallet"
  | "invoice"
  | "tradecredit"
  | "personal-lending"
  | "trust"
  | "groups"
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

export type MobileTabDef = { id: MobileTab; label: string; icon: string; tone: CatTone };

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
  if (role === "GROUP_ADMIN") {
    // Business traders: Home | Wallet | Trade | Send Invoice | Account
    return [
      { id: "home", label: "Home", icon: "🏠", tone: "software" },
      { id: "wallet", label: "Wallet", icon: "💰", tone: "health" },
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

  // INDIVIDUAL users: Home | Wallet | Personal Lending | Trust | Account
  return [
    { id: "home", label: "Home", icon: "🏠", tone: "software" },
    { id: "wallet", label: "Wallet", icon: "💰", tone: "health" },
    { id: "personal-lending", label: "Personal Lending", icon: "💳", tone: "office" },
    { id: "trust", label: "Trust", icon: "⭐", tone: "office" },
    { id: "account", label: "Account", icon: "👤", tone: "neutral" }
  ];
}

export function mobileOverflowFor(role: UserRole): MobileTabDef[] {
  if (role === "GROUP_ADMIN") {
    // Business traders: No overflow (all features in footer)
    return [];
  }

  if (role === "COOPERATIVE_ADMIN") {
    // Cooperative managers: Groups, Reports
    return [
      { id: "groups", label: "Groups", icon: "👥", tone: "food" },
      { id: "reports", label: "Reports", icon: "📋", tone: "transport" }
    ];
  }

  // INDIVIDUAL users: Groups, Cooperatives, Reports
  return [
    { id: "groups", label: "Groups", icon: "👥", tone: "food" },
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
  tabs: MobileTabDef[];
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
  onSelectTab,
  tabs,
  bottomInset = 0
}: {
  activeTab: MobileTab;
  onSelectTab: (tab: MobileTab) => void;
  tabs: MobileTabDef[];
  bottomInset?: number;
}) {
  // Android needs full safe area padding for nav bar; iOS doesn't
  const paddingBottom = Platform.OS === "android" ? bottomInset : 8;
  return (
    <View style={[styles.tabBar, { paddingBottom }]}>
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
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
    borderRadius: 8,
    flexDirection: "row",
    gap: 12,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  overflowItemActive: {
    backgroundColor: theme.primaryContainer
  },
  overflowMenu: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
    marginBottom: 10,
    padding: 12
  },
  overflowText: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "800"
  },
  overflowTitle: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "900",
    marginBottom: 2,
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
