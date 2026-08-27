import React, { useEffect, useState } from "react";
import {
  View,
  Platform,
  StyleSheet,
  Text,
  ActivityIndicator,
} from "react-native";

const CLOUDBEDS_SCRIPT =
  "https://static1.cloudbeds.com/booking-engine/latest/static/js/immersive-experience/cb-immersive-experience.js";

const PROPERTY_CODE = "W4oos4";

export default function ExploreScreen() {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    // Cloudbeds Immersive Experience only works in the browser
    if (Platform.OS !== "web") {
      return;
    }

    const scriptId = "cloudbeds-immersive-experience";

    const existingScript = document.getElementById(
      scriptId
    ) as HTMLScriptElement | null;

    const checkLoaded = () => {
      if (customElements.get("cb-immersive-experience")) {
        setLoaded(true);
      }
    };

    if (existingScript) {
      checkLoaded();

      if (!customElements.get("cb-immersive-experience")) {
        existingScript.addEventListener("load", checkLoaded);
        existingScript.addEventListener("error", () => setError(true));
      }

      return;
    }

    const script = document.createElement("script");

    script.id = scriptId;
    script.src = CLOUDBEDS_SCRIPT;
    script.async = true;

    script.onload = () => {
      checkLoaded();
    };

    script.onerror = () => {
      setError(true);
    };

    document.head.appendChild(script);
  }, []);

  if (Platform.OS !== "web") {
    return (
      <View style={styles.center}>
        <Text>Online booking is available at staylinebooking.com</Text>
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

const styles = StyleSheet.create({
  page: {
    flex: 1,
    width: "100%",
    minHeight: "100vh",
    backgroundColor: "#ffffff",
  },
  center: {
    flex: 1,
    minHeight: "100vh",
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
  },
  errorText: {
    fontSize: 16,
    color: "#b91c1c",
  },
});