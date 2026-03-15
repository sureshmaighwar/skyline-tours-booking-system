/**
 * Stayline Luxury Booking – entry point.
 * Registers the app with Expo Router (file-based routing) and handles web mounting.
 * Note: global.css is NOT loaded on web here to avoid Metro 500 and "MIME type application/json"
 * caused by @import/Constructable Stylesheets. Use StyleSheet/Paper for web styling.
 */
import { Platform } from 'react-native';

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window._frameTimestamp = null;
}

import "expo-router/entry";
