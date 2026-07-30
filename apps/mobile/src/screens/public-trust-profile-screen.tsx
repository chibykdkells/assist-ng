import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { theme, nativeShadow } from "../theme";

export interface PublicTrustProfile {
  assistId: string;
  displayName: string;
  initials: string;
  kind: "INDIVIDUAL" | "BUSINESS";
  verified: boolean;
  verificationLabel: string;
  memberSince: string;
  financialTrust: {
    score: number;
    tier: {
      key: string;
      name: string;
      min: number;
      max: number;
    };
  };
  creditCommitments: {
    level: string;
    label: string;
    description: string;
    activeCount: number;
  };
  recommendations: Array<{
    tone: string;
    text: string;
  }>;
  financialCapacity?: {
    level: string;
    label: string;
    description: string;
  };
  standingOrder: string;
}

interface PublicTrustProfileScreenProps {
  profile: PublicTrustProfile | null;
  isLoading: boolean;
  onGoBack: () => void;
  onShare?: () => void;
}

const trustTierEmoji: Record<string, string> = {
  NEW: "🌱",
  GROWING: "🌿",
  ESTABLISHED: "🤝",
  TRUSTED: "⭐",
  PREMIER: "👑"
};

const trustTierColor: Record<string, string> = {
  NEW: "#4f8aff",
  GROWING: "#0070e0",
  ESTABLISHED: "#003087",
  TRUSTED: "#0055c8",
  PREMIER: "#d97757"
};

const commitmentColor: Record<string, string> = {
  MINIMAL: "#2f9e6f",
  LOW: "#2f9e6f",
  MODERATE: "#2f6fd0",
  HIGH: "#c07d1a",
  VERY_HIGH: "#b0402a"
};

export function PublicTrustProfileScreen({
  profile,
  isLoading,
  onGoBack,
  onShare
}: PublicTrustProfileScreenProps) {
  if (isLoading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={onGoBack} style={styles.backButton}>
            <Text style={styles.backButtonText}>← Back</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Trust Profile</Text>
          <View style={{ width: 60 }} />
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={onGoBack} style={styles.backButton}>
            <Text style={styles.backButtonText}>← Back</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Trust Profile</Text>
          <View style={{ width: 60 }} />
        </View>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>Profile not found</Text>
        </View>
      </View>
    );
  }

  const getTierScore = (tier: string) => {
    const scores: Record<string, number> = { NEW: 36, GROWING: 52, ESTABLISHED: 68, TRUSTED: 84, PREMIER: 100 };
    return scores[tier] || 36;
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={onGoBack} style={styles.backButton}>
          <Text style={styles.backButtonText}>← Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Trust Profile</Text>
        {onShare ? (
          <Pressable onPress={onShare} style={styles.shareButton}>
            <Text style={styles.shareButtonText}>Share</Text>
          </Pressable>
        ) : (
          <View style={{ width: 60 }} />
        )}
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Person Card */}
        <View style={[styles.card, styles.personCard]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{profile.initials}</Text>
          </View>
          <Text style={styles.personName}>{profile.displayName}</Text>
          <View style={styles.badgeContainer}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>👤 {profile.kind === "BUSINESS" ? "Business" : "Individual"}</Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>🆔 {profile.assistId}</Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                📅 {new Date(profile.memberSince).toLocaleDateString(undefined, { month: "short", year: "numeric" })}
              </Text>
            </View>
          </View>
        </View>

        {/* Trust Score Card */}
        <View style={[styles.card, styles.scoreCard]}>
          <Text style={styles.scoreLabel}>YOUR TRUST SCORE</Text>
          <Text style={styles.scoreBig}>{profile.financialTrust.score}</Text>
          <Text style={styles.scoreTier}>
            {trustTierEmoji[profile.financialTrust.tier.key]} {profile.financialTrust.tier.name}
          </Text>

          {/* Progress Bar */}
          <View style={styles.progressBar}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${getTierScore(profile.financialTrust.tier.key)}%`,
                  backgroundColor: trustTierColor[profile.financialTrust.tier.key]
                }
              ]}
            />
          </View>

          <View style={styles.scoreExplanation}>
            <Text style={styles.scoreExplanationText}>
              <Text style={{ fontWeight: "600" }}>What this means:</Text> This person is just starting to build their
              trust history. They've done a few transactions, but don't have a long track record yet.
            </Text>
          </View>
        </View>

        {/* Info Grid */}
        <View style={styles.infoGrid}>
          {/* Verification */}
          <View style={[styles.card, styles.infoBox]}>
            <Text style={styles.infoIcon}>✓</Text>
            <Text style={styles.infoTitle}>VERIFICATION</Text>
            <Text style={[styles.infoValue, { color: "#1f8a3f" }]}>Verified</Text>
            <Text style={styles.infoDescription}>Email & phone confirmed</Text>
          </View>

          {/* Current Debts */}
          <View style={[styles.card, styles.infoBox]}>
            <Text style={styles.infoIcon}>💼</Text>
            <Text style={styles.infoTitle}>CURRENT DEBTS</Text>
            <Text style={[styles.infoValue, { color: commitmentColor[profile.creditCommitments.level] }]}>
              {profile.creditCommitments.label}
            </Text>
            <Text style={styles.infoDescription}>{profile.creditCommitments.activeCount} active. Has room.</Text>
          </View>

          {/* Auto Payments */}
          <View style={[styles.card, styles.infoBox]}>
            <Text style={styles.infoIcon}>💳</Text>
            <Text style={styles.infoTitle}>AUTO PAYMENTS</Text>
            <Text style={styles.infoValue}>{profile.standingOrder === "NOT_ENABLED" ? "Not Enabled" : profile.standingOrder}</Text>
            <Text style={styles.infoDescription}>No auto setup yet</Text>
          </View>

          {/* Financial Capacity */}
          <View style={[styles.card, styles.infoBox]}>
            <Text style={styles.infoIcon}>🏦</Text>
            <Text style={styles.infoTitle}>FINANCIAL CAPACITY</Text>
            <Text style={[styles.infoValue, { color: "#2f6fd0" }]}>
              {profile.financialCapacity?.label ?? "Not available"}
            </Text>
            <Text style={styles.infoDescription}>Can handle medium amounts</Text>
          </View>
        </View>

        {/* Recommendations */}
        <View style={[styles.card, styles.recommendations]}>
          <Text style={styles.recommendationsTitle}>What You Should Know</Text>

          <View style={styles.disclaimerBanner}>
            <Text style={styles.disclaimerText}>These are insights based on real activity, not a decision maker</Text>
          </View>

          <View style={styles.recommendationItem}>
            <Text style={styles.recommendationIcon}>⚠️</Text>
            <Text style={styles.recommendationText}>
              <Text style={{ fontWeight: "600" }}>Identity Check:</Text> Email and phone are verified, but they haven't connected a bank account yet. Completing full verification would increase confidence.
            </Text>
          </View>

          <View style={[styles.recommendationItem, styles.recommendationItemBorder]}>
            <Text style={styles.recommendationIcon}>📈</Text>
            <Text style={styles.recommendationText}>
              <Text style={{ fontWeight: "600" }}>Building Trust:</Text> This is someone early in their journey. They're new to Assist - give them a chance, but start with smaller amounts.
            </Text>
          </View>

          <View style={[styles.recommendationItem, styles.recommendationItemBorder]}>
            <Text style={styles.recommendationIcon}>✅</Text>
            <Text style={styles.recommendationText}>
              <Text style={{ fontWeight: "600" }}>Good News:</Text> They don't have a heavy debt record on Assist. They have capacity to take on new agreements.
            </Text>
          </View>

          <View style={[styles.recommendationItem, styles.recommendationItemBorder]}>
            <Text style={styles.recommendationIcon}>⚡</Text>
            <Text style={styles.recommendationText}>
              <Text style={{ fontWeight: "600" }}>Outstanding Payments:</Text> They have one or two payments that are still unpaid.
            </Text>
          </View>

          {/* Footer Disclaimer */}
          <View style={styles.footerDisclaimer}>
            <Text style={styles.footerDisclaimerText}>
              These insights are grounded in real activity; however, the decision to proceed with any agreement lies entirely with you.
            </Text>
          </View>
        </View>

        <View style={{ height: 20 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.surface
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.outlineVariant,
    backgroundColor: theme.surface
  },
  backButton: {
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  backButtonText: {
    color: theme.primary,
    fontSize: 14,
    fontWeight: "600"
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: theme.onSurface
  },
  shareButton: {
    paddingHorizontal: 12,
    paddingVertical: 4
  },
  shareButtonText: {
    color: theme.primary,
    fontSize: 14,
    fontWeight: "600"
  },
  content: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 12
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center"
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center"
  },
  errorText: {
    color: theme.onSurfaceVariant,
    fontSize: 14
  },
  card: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    ...nativeShadow
  },
  personCard: {
    alignItems: "center"
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: theme.primary,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12
  },
  avatarText: {
    fontSize: 28,
    fontWeight: "700",
    color: "white"
  },
  personName: {
    fontSize: 20,
    fontWeight: "700",
    color: theme.onSurface,
    marginBottom: 12
  },
  badgeContainer: {
    width: "100%"
  },
  badge: {
    backgroundColor: theme.surfaceContainer,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 8
  },
  badgeText: {
    fontSize: 12,
    color: theme.onSurfaceVariant
  },
  scoreCard: {
    alignItems: "center"
  },
  scoreLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: theme.onSurfaceVariant,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8
  },
  scoreBig: {
    fontSize: 48,
    fontWeight: "700",
    color: theme.primary,
    marginBottom: 4
  },
  scoreTier: {
    fontSize: 18,
    fontWeight: "600",
    color: theme.onSurface,
    marginBottom: 12
  },
  progressBar: {
    width: "100%",
    height: 8,
    backgroundColor: theme.surfaceContainer,
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 12
  },
  progressFill: {
    height: "100%"
  },
  scoreExplanation: {
    width: "100%",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 8,
    padding: 12
  },
  scoreExplanationText: {
    fontSize: 12,
    color: theme.onSurfaceVariant,
    lineHeight: 18
  },
  infoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between"
  },
  infoBox: {
    width: "48%",
    padding: 14,
    marginBottom: 8
  },
  infoIcon: {
    fontSize: 20,
    marginBottom: 8
  },
  infoTitle: {
    fontSize: 10,
    fontWeight: "600",
    color: theme.onSurfaceVariant,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 6
  },
  infoValue: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.onSurface,
    marginBottom: 6
  },
  infoDescription: {
    fontSize: 11,
    color: theme.onSurfaceVariant,
    lineHeight: 15
  },
  recommendations: {
    marginBottom: 12
  },
  recommendationsTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: theme.onSurface,
    marginBottom: 8
  },
  disclaimerBanner: {
    backgroundColor: "#d7e9ff",
    borderLeftWidth: 3,
    borderLeftColor: "#0055c8",
    borderRadius: 8,
    padding: 10,
    marginBottom: 16
  },
  disclaimerText: {
    fontSize: 11,
    color: "#0055c8",
    fontWeight: "500",
    fontStyle: "italic"
  },
  recommendationItem: {
    flexDirection: "row",
    paddingVertical: 12,
    paddingHorizontal: 8
  },
  recommendationItemBorder: {
    borderTopWidth: 1,
    borderTopColor: theme.outlineVariant
  },
  recommendationIcon: {
    fontSize: 16,
    marginRight: 8,
    width: 20
  },
  recommendationText: {
    fontSize: 13,
    color: theme.onSurface,
    lineHeight: 18,
    flex: 1
  },
  footerDisclaimer: {
    backgroundColor: "#ffe1de",
    borderWidth: 2,
    borderColor: "#c8322c",
    borderRadius: 8,
    padding: 12,
    marginTop: 12
  },
  footerDisclaimerText: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.onSurface,
    lineHeight: 18,
    textAlign: "center"
  }
});
