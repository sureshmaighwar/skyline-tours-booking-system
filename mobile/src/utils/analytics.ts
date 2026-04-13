type AnalyticsPayload = Record<string, unknown>;

/**
 * Lightweight analytics hook. Replace internals with your analytics SDK.
 */
export function trackEvent(event: string, payload: AnalyticsPayload = {}): void {
  if (__DEV__) {
    // Dev visibility without affecting production behavior.
    // eslint-disable-next-line no-console
    console.log("[analytics]", event, payload);
  }
}
