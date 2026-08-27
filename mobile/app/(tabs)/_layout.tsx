import React from "react";

import { Tabs } from "expo-router";

/**
 * Tab routes remain the main marketing shell (home, rooms, bookings, …) but the
 * bottom tab bar is hidden — navigation uses the top Header + MobileNavDrawer only.
 */
export default function TabsLayout() {
  return (
    <Tabs
      tabBar={() => null}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Explore" }} />
      <Tabs.Screen name="rooms" options={{ title: "Rooms" }} />
      <Tabs.Screen name="bookings" options={{ title: "Bookings" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
      <Tabs.Screen name="about" options={{ title: "About" }} />
      <Tabs.Screen name="contact" options={{ title: "Contact" }} />
      <Tabs.Screen name="policies" options={{ title: "Policies" }} />
    </Tabs>
  );
}
