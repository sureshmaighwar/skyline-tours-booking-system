import React from "react";

import { View, Text, Pressable, I18nManager, StyleSheet, Platform } from "react-native";

import { colors, gradients, radius, spacing, typography } from "@/components/ui/theme";

export interface GuestHeroBreadcrumb {
  label: string;
  onPress?: () => void;
}

export interface GuestHeroProps {
  breadcrumbs?: GuestHeroBreadcrumb[];
  title: string;
  subtitle?: string;
  compact?: boolean;
}

export function GuestHero({ breadcrumbs, title, subtitle, compact }: GuestHeroProps) {
  const isRTL = I18nManager.isRTL;

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <View style={styles.gradientBase} />
      <View style={styles.gradientOverlay} />
      {Platform.OS === "web" ? <View style={styles.pattern} pointerEvents="none" /> : null}
      <View style={[styles.inner, isRTL && styles.innerRTL]}>
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <View style={[styles.breadcrumb, isRTL && styles.breadcrumbRTL]}>
            {breadcrumbs.map((crumb, i) => (
              <React.Fragment key={`${crumb.label}-${i}`}>
                {i > 0 ? <Text style={styles.breadSep}>›</Text> : null}
                {crumb.onPress ? (
                  <Pressable onPress={crumb.onPress} hitSlop={8}>
                    <Text style={styles.breadLink}>{crumb.label}</Text>
                  </Pressable>
                ) : (
                  <Text style={styles.breadCurrent}>{crumb.label}</Text>
                )}
              </React.Fragment>
            ))}
          </View>
        ) : null}
        <Text style={[styles.title, compact && styles.titleCompact]}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingVertical: spacing[10],
    paddingHorizontal: spacing[6],
    borderBottomLeftRadius: radius["2xl"],
    borderBottomRightRadius: radius["2xl"],
    overflow: "hidden",
    marginBottom: spacing[4],
    backgroundColor: gradients.heroStart,
  },
  gradientBase: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: gradients.heroStart,
  },
  gradientOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: gradients.heroEnd,
    opacity: Platform.OS === "web" ? 0.45 : 0.35,
  },
  wrapCompact: {
    paddingVertical: spacing[6],
  },
  pattern: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.08,
    backgroundImage:
      "radial-gradient(circle at 20% 50%, white 0%, transparent 50%), radial-gradient(circle at 80% 20%, white 0%, transparent 40%)",
  },
  inner: {
    maxWidth: 1280,
    alignSelf: "center",
    width: "100%",
  },
  innerRTL: {
    writingDirection: "rtl",
  },
  breadcrumb: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    marginBottom: spacing[3],
    gap: 6,
  },
  breadcrumbRTL: {
    flexDirection: "row-reverse",
  },
  breadLink: {
    ...typography.sm,
    color: "rgba(255,255,255,0.85)",
    fontWeight: "600",
  },
  breadSep: {
    color: "rgba(255,255,255,0.5)",
    fontSize: 14,
  },
  breadCurrent: {
    ...typography.sm,
    color: colors.white,
    fontWeight: "700",
  },
  title: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "800",
    color: colors.white,
    letterSpacing: -0.5,
  },
  titleCompact: {
    fontSize: 26,
    lineHeight: 32,
  },
  subtitle: {
    ...typography.base,
    color: "rgba(255,255,255,0.92)",
    marginTop: spacing[2],
    maxWidth: 560,
  },
});
