import React, { useEffect, useState } from "react";
import {
  View,
  Platform,
  StyleSheet,
  Text,
  ActivityIndicator,
  Pressable,
  Linking,
} from "react-native";

const PROPERTY_CODE = "W4oos4";
const CLOUDBEDS_RESERVATION_URL = `https://us2.cloudbeds.com/reservation/${PROPERTY_CODE}`;
const fullViewportHeight = Platform.OS === "web" ? ("100vh" as any) : "100%";

export default function ExploreScreen() {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "web") {
      return;
    }

    if (customElements.get("cb-immersive-experience")) {
      setLoaded(true);
      return;
    }

    let cancelled = false;
    const timeout = window.setTimeout(() => {
      if (!cancelled) setError(true);
    }, 12000);

    customElements
      .whenDefined("cb-immersive-experience")
      .then(() => {
        if (cancelled) return;
        window.clearTimeout(timeout);
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, []);

  if (Platform.OS !== "web") {
    return (
      <View style={styles.center}>
        <Text style={styles.messageText}>Online booking is available through Cloudbeds.</Text>
        <BookingLink />
      </View>
    );
  }

  return (
    <View style={styles.page}>
      {!loaded && !error && (
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.loadingText}>Loading booking system...</Text>
        </View>
      )}

      {error && (
        <View style={styles.center}>
          <Text style={styles.errorText}>
            Unable to load the booking system.
          </Text>
          <BookingLink />
        </View>
      )}

      {loaded &&
        React.createElement("cb-immersive-experience" as any, {
          mode: "standard",
          "property-code": PROPERTY_CODE,
          style: {
            display: "block",
            width: "100%",
            minHeight: "100vh",
          },
        })}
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
  page: {
    flex: 1,
    width: "100%",
    minHeight: fullViewportHeight,
    backgroundColor: "#ffffff",
  },
  center: {
    flex: 1,
    minHeight: fullViewportHeight,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
  },
  messageText: {
    fontSize: 16,
    color: "#111827",
    textAlign: "center",
  },
  errorText: {
    fontSize: 16,
    color: "#b91c1c",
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
