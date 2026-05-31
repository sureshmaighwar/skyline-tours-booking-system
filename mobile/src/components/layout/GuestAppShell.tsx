import React from "react";

import {
  View,
  ScrollView,
  StyleSheet,
  Platform,
  type ViewStyle,
  type ScrollViewProps,
} from "react-native";

import { GuestBreadcrumbBar, type GuestBreadcrumbItem } from "@/components/guest/GuestBreadcrumbBar";
import { guestPageStyles } from "@/components/guest/guestStyles";
import { guestLayout, surfaces, spacing } from "@/components/ui/theme";

import { Footer, type FooterVariant } from "./Footer";
import { Header } from "./Header";

export type GuestScrollMode = "shell" | "child";

export interface GuestAppShellProps {
  children: React.ReactNode;
  breadcrumbs?: GuestBreadcrumbItem[];
  showBack?: boolean;
  backLabel?: string;
  backHref?: string;
  hideFooter?: boolean;
  headerTitle?: string;
  /** @deprecated Use scrollMode — true maps to shell, false to child */
  scrollable?: boolean;
  scrollMode?: GuestScrollMode;
  footerVariant?: FooterVariant;
  contentStyle?: ViewStyle;
  /** Full-bleed body (no max-width wrapper) for immersive room detail */
  fullBleed?: boolean;
  /** Pull-to-refresh when scrollMode is shell */
  refreshControl?: ScrollViewProps["refreshControl"];
  /** Shell scroll ref (e.g. room detail anchor navigation) */
  scrollRef?: React.RefObject<ScrollView | null>;
  /** Shell scroll offset callback */
  onScroll?: (offsetY: number) => void;
}

function resolveScrollMode(
  scrollMode: GuestScrollMode | undefined,
  scrollable: boolean | undefined
): GuestScrollMode {
  if (scrollMode) return scrollMode;
  if (scrollable === false) return "child";
  return "shell";
}

export function GuestAppShell({
  children,
  breadcrumbs = [],
  showBack = false,
  backLabel,
  backHref,
  hideFooter = false,
  headerTitle,
  scrollable,
  scrollMode: scrollModeProp,
  footerVariant = "full",
  contentStyle,
  fullBleed = false,
  refreshControl,
  scrollRef,
  onScroll,
}: GuestAppShellProps) {
  const scrollMode = resolveScrollMode(scrollModeProp, scrollable);
  const hasCrumbs = breadcrumbs.length > 0 || showBack;
  const isShellScroll = scrollMode === "shell";

  const contentWrapperStyle = [
    fullBleed
      ? isShellScroll
        ? styles.fullBleedShell
        : styles.fullBleed
      : guestPageStyles.content,
    isShellScroll ? null : styles.childContent,
    contentStyle,
  ];

  const footerNode = !hideFooter ? <Footer variant={footerVariant} /> : null;

  const crumbsNode = hasCrumbs ? (
    <GuestBreadcrumbBar
      items={breadcrumbs}
      showBack={showBack}
      backLabel={backLabel}
      backHref={backHref}
    />
  ) : null;

  if (isShellScroll) {
    return (
      <View style={styles.root}>
        <Header title={headerTitle} showBack={false} />
        <ScrollView
          ref={scrollRef}
          style={styles.scrollHost}
          contentContainerStyle={styles.shellScrollContent}
          showsVerticalScrollIndicator={Platform.OS === "web"}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
          onScroll={(e) => onScroll?.(e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
        >
          {crumbsNode}
          <View style={contentWrapperStyle}>{children}</View>
          {footerNode}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Header title={headerTitle} showBack={false} />
      <View style={styles.childBody}>
        {crumbsNode}
        <View style={[styles.childMain, fullBleed && styles.childMainBleed]}>
          <View style={contentWrapperStyle}>{children}</View>
        </View>
        {footerNode}
      </View>
    </View>
  );
}

const webFlexChild = Platform.OS === "web" ? ({ minHeight: 0 } as ViewStyle) : null;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: surfaces.page,
    ...(Platform.OS === "web" ? { minHeight: "100vh" as unknown as number } : {}),
  },
  scrollHost: {
    flex: 1,
    ...webFlexChild,
  },
  shellScrollContent: {
    flexGrow: 1,
    paddingBottom: spacingBottom(),
  },
  childBody: {
    flex: 1,
    ...webFlexChild,
    ...(Platform.OS === "web" ? { overflow: "hidden" as const } : {}),
  },
  childMain: {
    flex: 1,
    ...webFlexChild,
  },
  childMainBleed: {
    width: "100%",
  },
  childContent: {
    flex: 1,
    ...webFlexChild,
  },
  fullBleed: {
    flex: 1,
    width: "100%",
    maxWidth: guestLayout.maxWidth,
    alignSelf: "center",
    ...webFlexChild,
  },
  fullBleedShell: {
    width: "100%",
    maxWidth: guestLayout.maxWidth,
    alignSelf: "center",
  },
});

function spacingBottom(): number {
  return Platform.OS === "web" ? spacing[8] : spacing[6];
}
