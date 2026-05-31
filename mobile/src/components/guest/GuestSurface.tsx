import React from "react";

import { View, StyleSheet, type StyleProp, type ViewStyle } from "react-native";

import { spacing } from "@/components/ui/theme";

import { guestPageStyles } from "./guestStyles";

export interface GuestSurfaceProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padding?: keyof typeof spacing;
  noPadding?: boolean;
}

export function GuestSurface({ children, style, padding = 5, noPadding }: GuestSurfaceProps) {
  return (
    <View
      style={[
        guestPageStyles.card,
        !noPadding && { padding: spacing[padding] },
        style,
      ]}
    >
      {children}
    </View>
  );
}
