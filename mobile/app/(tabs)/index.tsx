import React, { useEffect } from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

const PROPERTY_CODE = "W4oos4";
const CLOUDBEDS_RESERVATION_URL = `https://us2.cloudbeds.com/reservation/${PROPERTY_CODE}`;
const fullViewportHeight = Platform.OS === "web" ? ("100vh" as any) : "100%";

export default function ExploreScreen() {
  useEffect(() => {
    if (Platform.OS === "web") {
      window.location.replace(CLOUDBEDS_RESERVATION_URL);
    }
  }, []);

  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" />
      <Text style={styles.messageText}>Opening secure booking page...</Text>
      <BookingLink />
    </View>
  );
}

function BookingLink() {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => {
        void Linking.openURL(CLOUDBEDS_RESERVATION_URL);
      }}
      style={styles.linkButton}
    >
      <Text style={styles.linkButtonText}>Open booking page</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    minHeight: fullViewportHeight,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
  },
  messageText: {
    marginTop: 12,
    fontSize: 16,
    color: "#111827",
    textAlign: "center",
  },
  linkButton: {
    marginTop: 16,
    borderRadius: 8,
    backgroundColor: "#1e40af",
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  linkButtonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "700",
  },
});
