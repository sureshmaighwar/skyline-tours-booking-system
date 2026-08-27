/**
 * Error boundary for navigation/layout. Catches render errors and shows a fallback.
 */
import React, { Component, type ErrorInfo, type ReactNode } from "react";

import { View, Text, StyleSheet, Button } from "react-native";
import { useIncidentStore } from "@/store/incidentStore";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

function isLikelyExtensionOrDevToolsError(error: Error): boolean {
  const m = `${error.message} ${error.stack ?? ""}`;
  return (
    m.includes("disconnected port") ||
    m.includes("proxy.js") ||
    m.includes("react_devtools_backend") ||
    m.includes("Extension context invalidated")
  );
}

export class NavigationErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isLikelyExtensionOrDevToolsError(error)) return;
    try {
      useIncidentStore.getState().addIncident({
        type: "API",
        endpoint: "ui/navigation",
        status: null,
        message: error.message || "Navigation render error",
        timestamp: new Date().toISOString(),
        resolved: false,
      });
    } catch {
      /* ignore monitoring failures */
    }
    if (__DEV__) {
      console.error("NavigationErrorBoundary:", error, info.componentStack);
    }
  }

  render() {
    if (this.state.hasError && this.state.error) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <View style={styles.container}>
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.message}>{this.state.error.message}</Text>
          <Button
            title="Try again"
            onPress={() => this.setState({ hasError: false, error: null })}
          />
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  title: { fontSize: 18, fontWeight: "600", marginBottom: 8 },
  message: { fontSize: 14, color: "#666", textAlign: "center", marginBottom: 16 },
});
