import { StyleSheet, Text, View } from "react-native";
import { theme } from "../theme";

export function SettingsScreen() {
  return (
    <View style={styles.screenCard}>
      <Text style={styles.eyebrow}>Settings</Text>
      <Text style={styles.title}>Account controls</Text>
      <Text style={styles.body}>Notification preferences, security, and account settings will live here.</Text>
    </View>
  );
}

export function SupportScreen() {
  return (
    <View style={styles.screenCard}>
      <Text style={styles.eyebrow}>Support</Text>
      <Text style={styles.title}>Help and contact</Text>
      <Text style={styles.body}>Help articles and contact channels will live here.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    color: theme.onSurfaceVariant,
    fontSize: 14,
    lineHeight: 20
  },
  eyebrow: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "900",
    marginBottom: 6,
    textTransform: "uppercase"
  },
  screenCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
    padding: 16
  },
  title: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "900",
    marginBottom: 6
  }
});
