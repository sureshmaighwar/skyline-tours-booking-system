/**
 * Entry: loading while AppNavigator redirects to (auth)/login or (tabs) (Home).
 */
import { View, ActivityIndicator, Text, StyleSheet } from "react-native";

export default function Index() {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" />
      <Text style={styles.text}>Loading…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  text: {
    fontSize: 14,
    color: "#666",
  },
});
