/**
 * Legacy route from older builds — full Terms live under (tabs)/policies/terms.
 */
import React from "react";

import { Redirect } from "expo-router";

export default function LegacyTermsRedirect() {
  return <Redirect href="/(tabs)/policies/terms" />;
}
