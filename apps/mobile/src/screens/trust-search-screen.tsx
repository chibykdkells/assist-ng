import React, { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { theme, nativeShadow } from "../theme";

interface TrustSearchScreenProps {
  onProfileFound: (assistId: string) => void;
  isLoading: boolean;
  onGoBack: () => void;
}

export function TrustSearchScreen({ onProfileFound, isLoading, onGoBack }: TrustSearchScreenProps) {
  const [searchQuery, setSearchQuery] = useState("");

  function handleSearch() {
    const query = searchQuery.trim().toUpperCase();
    if (!query) {
      Alert.alert("Search", "Please enter an Assist ID");
      return;
    }

    // Format the ID - add AST- prefix if not present
    const assistId = query.startsWith("AST-") ? query : `AST-${query}`;
    onProfileFound(assistId);
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={onGoBack} style={styles.backButton}>
          <Text style={styles.backButtonText}>← Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Search Profiles</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.searchContainer}>
          <Text style={styles.searchTitle}>Find a Trust Profile</Text>
          <Text style={styles.searchSubtitle}>Enter an Assist ID to view someone's trust profile</Text>

          <View style={styles.searchInputContainer}>
            <TextInput
              style={styles.searchInput}
              placeholder="e.g., AST-XAGMGCEW"
              placeholderTextColor={theme.onSurfaceVariant}
              value={searchQuery}
              onChangeText={setSearchQuery}
              editable={!isLoading}
            />
            {searchQuery ? (
              <Pressable onPress={() => setSearchQuery("")} style={styles.clearButton}>
                <Text style={styles.clearButtonText}>✕</Text>
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={handleSearch}
            disabled={isLoading || !searchQuery.trim()}
            style={[styles.searchButton, (isLoading || !searchQuery.trim()) && styles.searchButtonDisabled]}
          >
            {isLoading ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={styles.searchButtonText}>Search</Text>
            )}
          </Pressable>

          <View style={styles.examplesContainer}>
            <Text style={styles.examplesTitle}>How to find an Assist ID:</Text>
            <View style={styles.exampleItem}>
              <Text style={styles.exampleBullet}>•</Text>
              <Text style={styles.exampleText}>Ask the person for their Assist ID</Text>
            </View>
            <View style={styles.exampleItem}>
              <Text style={styles.exampleBullet}>•</Text>
              <Text style={styles.exampleText}>Visit their shared profile link</Text>
            </View>
            <View style={styles.exampleItem}>
              <Text style={styles.exampleBullet}>•</Text>
              <Text style={styles.exampleText}>Look for "AST-" followed by 8 characters</Text>
            </View>
          </View>

          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>Public Profiles</Text>
            <Text style={styles.infoText}>
              Trust profiles are public information. Anyone with an Assist ID can view a verified profile to learn about someone's trust history and financial capacity.
            </Text>
          </View>
        </View>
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
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 24
  },
  searchContainer: {
    marginBottom: 24
  },
  searchTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: theme.onSurface,
    marginBottom: 8
  },
  searchSubtitle: {
    fontSize: 14,
    color: theme.onSurfaceVariant,
    marginBottom: 24,
    lineHeight: 20
  },
  searchInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "white",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.outline,
    marginBottom: 16,
    paddingHorizontal: 12,
    ...nativeShadow
  },
  searchInput: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 16,
    color: theme.onSurface
  },
  clearButton: {
    padding: 8
  },
  clearButtonText: {
    fontSize: 18,
    color: theme.onSurfaceVariant
  },
  searchButton: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 24
  },
  searchButtonDisabled: {
    backgroundColor: theme.surfaceContainer,
    opacity: 0.5
  },
  searchButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600"
  },
  examplesContainer: {
    backgroundColor: theme.surfaceContainer,
    borderRadius: 12,
    padding: 16,
    marginBottom: 24
  },
  examplesTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: theme.onSurface,
    marginBottom: 12
  },
  exampleItem: {
    flexDirection: "row",
    marginBottom: 12,
    alignItems: "flex-start"
  },
  exampleBullet: {
    marginRight: 8,
    color: theme.onSurfaceVariant,
    fontSize: 14
  },
  exampleText: {
    flex: 1,
    fontSize: 13,
    color: theme.onSurfaceVariant,
    lineHeight: 18
  },
  infoBox: {
    backgroundColor: "#d7e9ff",
    borderRadius: 12,
    borderLeftWidth: 3,
    borderLeftColor: theme.primary,
    padding: 16
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: theme.primary,
    marginBottom: 8
  },
  infoText: {
    fontSize: 13,
    color: "#003087",
    lineHeight: 18
  }
});
