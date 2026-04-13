/**
 * Stayline Luxury Booking – entry point.
 * Registers the app with Expo Router (file-based routing) and handles web mounting.
 * Note: global.css is NOT loaded on web here to avoid Metro 500 and "MIME type application/json"
 * caused by @import/Constructable Stylesheets. Use StyleSheet/Paper for web styling.
 *
 * webConsoleDevFilter must run before expo-router so DevTools/extension errors can be suppressed
 * before React schedules updates (see file header there).
 */
import './webConsoleDevFilter';

import 'expo-router/entry';
