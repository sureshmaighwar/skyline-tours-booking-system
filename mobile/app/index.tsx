import { Redirect } from "expo-router";

// Main entry point. Redirects to the main tab layout.
export default function Index() {
  return <Redirect href="/(tabs)" />;
}
