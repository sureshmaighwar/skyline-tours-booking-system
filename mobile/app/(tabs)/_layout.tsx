import React from "react";

import { useWindowDimensions, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router";

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const isNarrow = width < 400;
  const iconsOnly = width < 400;
  const tabBarStyle: any = {
    borderTopWidth: 1,
    borderTopColor: "#f3f4f6",
    elevation: 0,
    shadowOpacity: 0,
    backgroundColor: "#ffffff",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 -1px 3px rgba(0,0,0,0.06)" }
      : {}),
  };
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#1e40af",
        tabBarInactiveTintColor: "#9ca3af",
        tabBarShowLabel: !iconsOnly,
        tabBarLabelStyle: {
          fontSize: isNarrow ? 10 : 12,
          fontWeight: "500",
        },
        tabBarItemStyle: {
          minWidth: iconsOnly ? 44 : 64,
          paddingHorizontal: 4,
        },
        tabBarStyle,
        tabBarAllowFontScaling: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Explore",
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="compass-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="rooms"
        options={{
          title: "Rooms",
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="bed-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: "Bookings",
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="calendar-check-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="account-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="about"
        options={{
          title: "About",
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="information-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="contact"
        options={{
          title: "Contact",
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="email-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
