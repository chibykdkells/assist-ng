import { Pressable, StyleSheet, Text, View } from "react-native";
import type { UserRole } from "@assist/shared";
import { theme } from "./theme";

export type MobileTab =
  | "home"
  | "trust"
  | "groups"
  | "profile"
  | "settings"
  | "support"
  | "lending"
  | "reports"
  | "wallet"
  | "tradecredit"
  | "invoice";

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
    // Business account: Invoice is primary feature (most frequent use)
    return [
      { id: "invoice", label: "Send Invoice", icon: "📄", tone: "software" },
      { id: "wallet", label: "Wallet", icon: "💰", tone: "health" },
      { id: "tradecredit", label: "Trade", icon: "🤝", tone: "utilities" },
      { id: "home", label: "Home", icon: "🏠", tone: "software" }
    ];
  }

  const groupsLabel = role === "COOPERATIVE_ADMIN" ? "Circles" : "Groups";
  return [
    { id: "home", label: "Home", icon: "🏠", tone: "software" },
    { id: "wallet", label: "Wallet", icon: "💰", tone: "health" },
    { id: "trust", label: "Trust", icon: "⭐", tone: "office" },
    { id: "groups", label: groupsLabel, icon: "👥", tone: "food" }
  ];
}

export function mobileOverflowFor(role: UserRole): MobileTabDef[] {
  const lendingLabel = role === "GROUP_ADMIN" ? "Personal Lending" : "Personal Lending";
  const base: MobileTabDef[] = [
    { id: "profile", label: "Account", icon: "👤", tone: "neutral" },
    { id: "lending", label: lendingLabel, icon: "💳", tone: "office" },
    { id: "reports", label: "My Reports", icon: "📋", tone: "transport" },
    { id: "settings", label: "Settings", icon: "⚙️", tone: "software" },
    { id: "support", label: "Support", icon: "❓", tone: "health" }
  ];

  // Invoice now in primary nav for GROUP_ADMIN, so removed from overflow
  // Trade credit in primary nav for GROUP_ADMIN, so not needed here

  if (role !== "GROUP_ADMIN") {
    base.splice(2, 0, { id: "tradecredit", label: "Trade Credit", icon: "🤝", tone: "utilities" });
  }

  return base;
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
  tabs
}: {
  activeTab: MobileTab;
  onSelectTab: (tab: MobileTab) => void;
  tabs: MobileTabDef[];
}) {
  return (
    <View style={styles.tabBar}>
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
    borderRadius: 10,
    height: 30,
    justifyContent: "center",
    marginBottom: 2,
    width: 30
  },
  tabBar: {
    backgroundColor: theme.surfaceContainerLowest,
    borderTopColor: theme.outlineVariant,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingBottom: 10,
    paddingHorizontal: 10,
    paddingTop: 8
  },
  tabButton: {
    alignItems: "center",
    flex: 1,
    gap: 2,
    justifyContent: "center",
    paddingVertical: 6
  },
  tabText: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "800"
  }
});
