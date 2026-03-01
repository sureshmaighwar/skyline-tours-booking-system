/**
 * Main bottom tab navigator: Home, Rooms, Bookings, Profile.
 * Header with logo and notifications.
 */
import React from "react";
import { Tabs } from "expo-router";
import { useTheme } from "react-native-paper";
import { View, StyleSheet } from "react-native";
import { Text } from "react-native-paper";

function TabIcon({ name, focused }: { name: string; focused: boolean }) {
  const theme = useTheme();
  const iconMap: Record<string, string> = {
    Home: "🏠",
    Rooms: "🛏️",
    Bookings: "📅",
    Profile: "👤",
  };
  return (
    <View style={styles.iconWrap}>
      <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.6 }}>
        {iconMap[name] ?? "•"}
      </Text>
    </View>
  );
}

export function MainNavigator() {
  const theme = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.primaryContainer },
        headerTitleStyle: { fontWeight: "600" },
        headerRight: () => (
          <View style={styles.headerRight}>
            <Text variant="titleMedium">Skyline Tours</Text>
            <View style={styles.notifBadge} />
          </View>
        ),
        tabBarStyle: { backgroundColor: theme.colors.surface },
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.onSurfaceVariant,
        tabBarShowLabel: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ focused }) => <TabIcon name="Home" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="rooms"
        options={{
          title: "Rooms",
          tabBarIcon: ({ focused }) => <TabIcon name="Rooms" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: "Bookings",
          tabBarIcon: ({ focused }) => <TabIcon name="Bookings" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ focused }) => <TabIcon name="Profile" focused={focused} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconWrap: { alignItems: "center", justifyContent: "center" },
  headerRight: { flexDirection: "row", alignItems: "center", marginRight: 12, gap: 8 },
  notifBadge: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#f44336" },
});

export default MainNavigator;
