/**
 * Profile hub: hero, customer dashboard CTA, stats, quick actions, grouped menus, logout.
 * Used by (tabs)/profile and (account)/profile.
 */
import React, { useMemo, useState } from "react";

import {
  View,
  Text,
  ScrollView,
  Pressable,
  Image,
  I18nManager,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Header } from "@/components/layout/Header";
import { ConfirmDialog } from "@/components/ui";
import {
  FadeInView,
  FadeInViewDelayed,
  SlideUpViewDelayed,
  AnimatedButton,
} from "@/components/ui/Animated";
import { colors, spacing, radius, shadows, typography } from "@/components/ui/theme";
import {
  getAuthenticatedHomeRoute,
  getRedirectPath,
  isAdminOperationalUser,
  isStaffPortalUser,
  resolveRoleFromUser,
} from "@/config/dashboard.config";
import { logoutSession } from "@/services/auth.service";
import { reservationsService } from "@/services/reservations.service";
import { getProfile, type ProfileResponse } from "@/services/profile.service";
import { useAuthStore } from "@/store/authStore";
import { clearRoomsFilters } from "@/store/roomsStore";
import { useWishlistStore } from "@/store/wishlistStore";
import { formatCurrency } from "@/utils/currency";

const STAGGER = 72;

type Section = { titleKey: string; items: readonly { key: string; route: string; icon: string; labelKey: string }[] };

const MENU_SECTIONS: Section[] = [
  {
    titleKey: "profile.section_account",
    items: [
      { key: "edit", route: "/(account)/edit-profile", icon: "account-edit-outline", labelKey: "profile.edit_profile" },
      { key: "password", route: "/(account)/change-password", icon: "lock-outline", labelKey: "profile.change_password" },
      { key: "security", route: "/(account)/settings", icon: "shield-account-outline", labelKey: "profile.security" },
    ],
  },
  {
    titleKey: "profile.section_bookings",
    items: [
      { key: "bookings", route: "/(account)/bookings", icon: "calendar-check-outline", labelKey: "profile.my_bookings" },
      { key: "wishlist", route: "/(account)/wishlist", icon: "heart-multiple-outline", labelKey: "profile.favorites" },
    ],
  },
  {
    titleKey: "profile.section_preferences",
    items: [
      { key: "notif", route: "/(account)/settings", icon: "bell-outline", labelKey: "profile.notifications" },
      { key: "lang", route: "/(account)/settings", icon: "translate", labelKey: "profile.language_currency" },
    ],
  },
  {
    titleKey: "profile.section_support",
    items: [
      { key: "help", route: "/(tabs)/about", icon: "help-circle-outline", labelKey: "profile.help_center_link" },
      { key: "contact", route: "/(tabs)/contact", icon: "email-outline", labelKey: "nav.contact" },
    ],
  },
];

const QUICK_ACTIONS = [
  { key: "home", route: "/(tabs)/", icon: "home-variant-outline" as const, labelKey: "profile.customer_dashboard" },
  { key: "bookings", route: "/(account)/bookings", icon: "calendar-star" as const, labelKey: "profile.my_bookings" },
  { key: "wishlist", route: "/(account)/wishlist", icon: "heart-outline" as const, labelKey: "profile.wishlist" },
  { key: "settings", route: "/(account)/settings", icon: "cog-outline" as const, labelKey: "profile.settings" },
];

export type ProfileHomeVariant = "tab" | "stack";

export function ProfileHomeScreen({ variant }: { variant: ProfileHomeVariant }) {
  const { user, token, logout } = useAuthStore();
  const router = useRouter();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [logoutDialogVisible, setLogoutDialogVisible] = useState(false);
  const wishlistCount = useWishlistStore((s) => s.roomIds.length);

  const contentW = Math.min(720, width - 32);

  const {
    data: profileApi,
    isError: profileError,
    refetch: refetchProfile,
  } = useQuery({
    queryKey: ["profile", "me"],
    queryFn: () => getProfile(),
    enabled: !!token,
    staleTime: 60_000,
  });

  const {
    data: reservationsPage,
    isError: reservationsError,
    refetch: refetchReservations,
  } = useQuery({
    queryKey: ["reservations", "stats"],
    queryFn: () => reservationsService.getAll({ page: 1, page_size: 100, reservation_status: "all" }),
    enabled: !!token,
    staleTime: 60_000,
  });

  const profile = profileApi as ProfileResponse | null | undefined;

  const stats = useMemo(() => {
    const results = reservationsPage?.results ?? [];
    const count = reservationsPage?.count ?? results.length;
    let spent = 0;
    for (const r of results) {
      const n = parseFloat(String(r.total_payment ?? "0"));
      if (!Number.isNaN(n)) spent += n;
    }
    return { reservationCount: count, totalSpent: spent };
  }, [reservationsPage]);

  if (!token) {
    return (
      <View style={s.page}>
        {variant === "tab" ? <Header title={t("profile.title")} /> : null}
        <ScrollView
          style={s.scrollView}
          contentContainerStyle={s.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <FadeInView style={s.guestCard}>
            <View style={s.guestIconWrap}>
              <MaterialCommunityIcons name="account-lock-outline" size={72} color={colors.primary} />
            </View>
            <Text style={s.guestTitle}>{t("profile.sign_in_to_view")}</Text>
            <Text style={s.guestSubtitle}>{t("profile.sign_in_to_view_sub")}</Text>
            <View style={s.guestActions}>
              <AnimatedButton onPress={() => router.push("/(auth)/login")} style={s.guestPrimaryWrap}>
                <View style={s.guestPrimaryInner}>
                  <Text style={s.guestPrimaryText}>{t("auth.sign_in")}</Text>
                </View>
              </AnimatedButton>
              <Pressable
                onPress={() => router.push("/(tabs)/rooms")}
                style={s.guestBrowse}
                accessibilityRole="button"
                accessibilityLabel={t("nav.rooms")}
              >
                <Text style={s.guestBrowseText}>{t("profile.browse_rooms_guest")}</Text>
              </Pressable>
            </View>
          </FadeInView>
        </ScrollView>
      </View>
    );
  }

  const nameFromParts = [
    profile?.firstname ??
      profile?.first_name ??
      (user as { firstname?: string; first_name?: string })?.firstname ??
      (user as { first_name?: string })?.first_name ??
      "",
    profile?.lastname ??
      profile?.last_name ??
      (user as { lastname?: string; last_name?: string })?.lastname ??
      (user as { last_name?: string })?.last_name ??
      "",
  ]
    .filter(Boolean)
    .join(" ")
    .trim();

  const displayName =
    (profile?.name ?? (user as { name?: string })?.name ?? nameFromParts) || user?.email?.split("@")[0] || "—";

  const email = profile?.email ?? user?.email ?? "";
  const memberSince =
    (profile as { date_joined?: string })?.date_joined ??
    (profile as { created_at?: string })?.created_at ??
    (user as { date_joined?: string })?.date_joined;
  const emailVerified = profile?.email_verified ?? (user as { is_verified?: boolean })?.is_verified ?? false;
  const phoneVerified = profile?.phone_verified ?? false;
  const avatarUri = profile?.avatar ?? (user as { avatar?: string })?.avatar;

  const performLogout = async () => {
    setLogoutDialogVisible(false);
    await logoutSession();
    clearRoomsFilters();
    logout();
    router.replace("/(tabs)");
  };

  const isRTL = I18nManager.isRTL;
  const iconMargin = isRTL ? { marginLeft: spacing[3] } : { marginRight: spacing[3] };
  const showAdminPortal = isAdminOperationalUser(user);
  const showStaffPortal = isStaffPortalUser(user);

  let delayIndex = 0;
  const nextDelay = () => {
    const d = 100 + delayIndex * STAGGER;
    delayIndex += 1;
    return d;
  };

  const statsBroken = reservationsError;

  return (
    <View style={s.container}>
      {variant === "tab" ? <Header title={t("profile.title")} /> : null}
      <ScrollView
        style={s.scrollView}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {profileError ? (
          <Pressable
            onPress={() => refetchProfile()}
            style={({ pressed }) => [s.warnBanner, pressed && { opacity: 0.92 }]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="cloud-off-outline" size={22} color={colors.warning} />
            <View style={{ flex: 1 }}>
              <Text style={s.warnBannerTitle}>{t("common.error")}</Text>
              <Text style={s.warnBannerSub}>{t("profile.stats_unavailable")} · {t("common.retry")}</Text>
            </View>
            <MaterialCommunityIcons name="refresh" size={22} color={colors.primary} />
          </Pressable>
        ) : null}

        <View style={s.heroOuter}>
          <View style={s.heroBg}>
            <View style={[s.heroBlob, { right: width >= 600 ? "12%" : -20, top: -30 }]} />
            <View style={[s.heroBlob2, { left: -40, bottom: -20 }]} />
            <View style={[s.heroInner, { maxWidth: contentW + 32, alignSelf: "center", width: "100%" }]}>
              <Text style={s.heroEyebrow}>{t("profile.hub_tagline")}</Text>
              <Text style={s.heroGreeting} numberOfLines={2}>
                {displayName}
              </Text>
              <Pressable
                onPress={() => router.push("/(tabs)/" as any)}
                style={({ pressed }) => [s.dashboardCta, pressed && { opacity: 0.96, transform: [{ scale: 0.99 }] }]}
                accessibilityRole="button"
                accessibilityLabel={t("profile.customer_dashboard")}
              >
                <View style={s.dashboardCtaIconWrap}>
                  <MaterialCommunityIcons name="view-dashboard-variant" size={26} color={colors.primary} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.dashboardCtaTitle}>{t("profile.customer_dashboard")}</Text>
                  <Text style={s.dashboardCtaSub} numberOfLines={2}>
                    {t("profile.customer_dashboard_sub")}
                  </Text>
                </View>
                <MaterialCommunityIcons name={isRTL ? "chevron-left" : "chevron-right"} size={26} color={colors.gray400} />
              </Pressable>
            </View>
          </View>
        </View>

        <FadeInViewDelayed delayMs={0}>
          <View style={[s.headerCard, { width: contentW, alignSelf: "center", marginTop: -36 }]}>
            <View style={s.avatarRow}>
              <View style={s.avatarLarge}>
                {avatarUri ? (
                  <Image source={{ uri: avatarUri }} style={s.avatarImage as any} accessibilityIgnoresInvertColors />
                ) : (
                  <View style={s.avatarCircle}>
                    <Text style={s.avatarInitials}>
                      {displayName
                        .split(/\s+/)
                        .map((p) => p[0])
                        .join("")
                        .toUpperCase()
                        .slice(0, 2) || "?"}
                    </Text>
                  </View>
                )}
              </View>
              <Pressable
                style={[s.editFab, isRTL && s.editFabRTL]}
                onPress={() => router.push("/(account)/edit-profile")}
                accessibilityRole="button"
                accessibilityLabel={t("profile.edit_profile")}
              >
                <MaterialCommunityIcons name="camera-outline" size={18} color={colors.white} />
              </Pressable>
            </View>
            <Text style={[s.userName, isRTL && s.rtlText]}>{displayName}</Text>
            <Text style={[s.userEmail, isRTL && s.rtlText]}>{email}</Text>
            {memberSince ? (
              <View style={[s.memberBadge, isRTL && s.rowReverse]}>
                <MaterialCommunityIcons name="calendar-star" size={16} color={colors.primary} />
                <Text style={s.memberBadgeText}>
                  {t("profile.member_since")} {String(memberSince).slice(0, 10)}
                </Text>
              </View>
            ) : null}
            <View style={[s.badges, isRTL && s.rowReverse]}>
              {emailVerified ? (
                <View style={s.verifyBadge}>
                  <MaterialCommunityIcons name="email-check-outline" size={16} color={colors.white} />
                  <Text style={s.verifyBadgeText}>{t("profile.email_verified")}</Text>
                </View>
              ) : (
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: "/(auth)/verify-email",
                      params: email ? { email: String(email) } : undefined,
                    } as any)
                  }
                  style={({ pressed }) => [s.verifyBadge, s.verifyBadgeMuted, s.verifyCta, pressed && { opacity: 0.88 }]}
                  accessibilityRole="button"
                  accessibilityLabel={t("profile.verify_email_cta")}
                >
                  <MaterialCommunityIcons name="email-outline" size={16} color={colors.primary} />
                  <Text style={[s.verifyBadgeTextDark, { fontWeight: "800" }]}>{t("profile.verify_email_cta")}</Text>
                  <MaterialCommunityIcons name="arrow-right" size={16} color={colors.primary} />
                </Pressable>
              )}
              {phoneVerified ? (
                <View style={s.verifyBadge}>
                  <MaterialCommunityIcons name="phone-check-outline" size={16} color={colors.white} />
                  <Text style={s.verifyBadgeText}>{t("profile.phone_verified")}</Text>
                </View>
              ) : (
                <Pressable
                  onPress={() => router.push("/(account)/edit-profile")}
                  style={({ pressed }) => [s.verifyBadge, s.verifyBadgeMuted, s.verifyCta, pressed && { opacity: 0.88 }]}
                  accessibilityRole="button"
                >
                  <MaterialCommunityIcons name="phone-outline" size={16} color={colors.gray700} />
                  <Text style={[s.verifyBadgeTextDark, { fontWeight: "700" }]}>{t("profile.verify_phone_cta")}</Text>
                </Pressable>
              )}
            </View>
          </View>
        </FadeInViewDelayed>

        <SlideUpViewDelayed delayMs={nextDelay()}>
          {statsBroken ? (
            <Pressable
              onPress={() => refetchReservations()}
              style={({ pressed }) => [s.statsErrorCard, { width: contentW, alignSelf: "center" }, pressed && { opacity: 0.95 }]}
            >
              <MaterialCommunityIcons name="chart-line-variant" size={28} color={colors.error} />
              <View style={{ flex: 1 }}>
                <Text style={s.statsErrorTitle}>{t("profile.stats_unavailable")}</Text>
                <Text style={s.statsErrorSub}>{t("common.retry")}</Text>
              </View>
              <MaterialCommunityIcons name="refresh" size={24} color={colors.primary} />
            </Pressable>
          ) : (
            <View style={[s.statsRow, isRTL && s.rowReverse, { width: contentW, alignSelf: "center" }]}>
              <View style={s.statCell}>
                <View style={s.statIconCircle}>
                  <MaterialCommunityIcons name="calendar-check" size={20} color={colors.primary} />
                </View>
                <Text style={s.statValue}>{stats.reservationCount}</Text>
                <Text style={s.statLabel}>{t("profile.stat_bookings")}</Text>
              </View>
              <View style={s.statDivider} />
              <View style={s.statCell}>
                <View style={s.statIconCircle}>
                  <MaterialCommunityIcons name="cash-multiple" size={20} color={colors.primary} />
                </View>
                <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                  {formatCurrency(Math.round(stats.totalSpent))}
                </Text>
                <Text style={s.statLabel}>{t("profile.stat_spent")}</Text>
              </View>
              <View style={s.statDivider} />
              <View style={s.statCell}>
                <View style={s.statIconCircle}>
                  <MaterialCommunityIcons name="heart-outline" size={20} color={colors.primary} />
                </View>
                <Text style={s.statValue}>{wishlistCount}</Text>
                <Text style={s.statLabel}>{t("profile.stat_wishlist")}</Text>
              </View>
            </View>
          )}
        </SlideUpViewDelayed>

        <SlideUpViewDelayed delayMs={nextDelay()}>
          <Text style={[s.quickSectionLabel, { width: contentW, alignSelf: "center" }]}>{t("profile.quick_actions")}</Text>
          <View style={[s.quickGrid, { width: contentW, alignSelf: "center" }]}>
            {QUICK_ACTIONS.map((qa) => (
              <Pressable
                key={qa.key}
                onPress={() => router.push(qa.route as any)}
                style={({ pressed }) => [s.quickTile, pressed && { opacity: 0.92, transform: [{ scale: 0.98 }] }]}
                accessibilityRole="button"
                accessibilityLabel={t(qa.labelKey)}
              >
                <View style={s.quickTileIcon}>
                  <MaterialCommunityIcons name={qa.icon} size={26} color={colors.primary} />
                </View>
                <Text style={s.quickTileLabel} numberOfLines={2}>
                  {t(qa.labelKey)}
                </Text>
              </Pressable>
            ))}
          </View>
        </SlideUpViewDelayed>

        {variant === "tab" && token ? (
          <SlideUpViewDelayed delayMs={nextDelay()}>
            <Pressable
              onPress={() => router.push("/(account)/profile")}
              style={({ pressed }) => [s.stackLink, { width: contentW, alignSelf: "center" }, isRTL && s.rowReverse, pressed && { opacity: 0.88 }]}
              accessibilityRole="button"
              accessibilityLabel={t("profile.open_full_profile")}
            >
              <View style={s.stackLinkIcon}>
                <MaterialCommunityIcons name="card-account-details-star-outline" size={22} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.stackLinkText}>{t("profile.open_full_profile")}</Text>
                <Text style={s.stackLinkHint}>{t("profile.open_full_profile_hint")}</Text>
              </View>
              <MaterialCommunityIcons name={isRTL ? "chevron-left" : "chevron-right"} size={22} color={colors.primary} />
            </Pressable>
          </SlideUpViewDelayed>
        ) : null}

        <View style={[s.sectionsWrap, { maxWidth: contentW + 32, alignSelf: "center", width: "100%" }]}>
          {MENU_SECTIONS.map((section) => (
            <SlideUpViewDelayed key={section.titleKey} delayMs={nextDelay()}>
              <Text style={[s.sectionTitle, isRTL && s.rtlText]}>{t(section.titleKey)}</Text>
              <View style={[s.menuCard, Platform.OS === "web" && s.menuCardWeb]}>
                {section.items.map((item, index) => (
                  <Pressable
                    key={`${section.titleKey}-${item.key}`}
                    style={({ pressed }) => [
                      s.menuRow,
                      index < section.items.length - 1 && s.menuRowBorder,
                      { opacity: pressed ? 0.88 : 1 },
                    ]}
                    onPress={() => router.push(item.route as any)}
                    accessibilityRole="button"
                    accessibilityLabel={t(item.labelKey)}
                  >
                    <View style={s.menuIconBubble}>
                      <MaterialCommunityIcons
                        name={item.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                        size={20}
                        color={colors.primary}
                      />
                    </View>
                    <Text style={[s.menuLabel, isRTL && s.menuLabelRTL]}>{t(item.labelKey)}</Text>
                    <MaterialCommunityIcons name={isRTL ? "chevron-left" : "chevron-right"} size={22} color={colors.gray400} />
                  </Pressable>
                ))}
              </View>
            </SlideUpViewDelayed>
          ))}

          {showAdminPortal ? (
            <SlideUpViewDelayed delayMs={nextDelay()}>
              <View style={[s.menuCard, Platform.OS === "web" && s.menuCardWeb]}>
                <Pressable
                  style={({ pressed }) => [s.menuRow, { opacity: pressed ? 0.88 : 1 }]}
                  onPress={() => router.push(getAuthenticatedHomeRoute(user) as any)}
                  accessibilityRole="button"
                >
                  <View style={s.menuIconBubble}>
                    <MaterialCommunityIcons name="shield-crown-outline" size={20} color={colors.warning} />
                  </View>
                  <Text style={[s.menuLabel, isRTL && s.menuLabelRTL]}>{t("admin.dashboard")}</Text>
                  <MaterialCommunityIcons name="chevron-right" size={22} color={colors.gray400} />
                </Pressable>
              </View>
            </SlideUpViewDelayed>
          ) : null}
          {showStaffPortal ? (
            <SlideUpViewDelayed delayMs={nextDelay()}>
              <View style={[s.menuCard, Platform.OS === "web" && s.menuCardWeb]}>
                <Pressable
                  style={({ pressed }) => [s.menuRow, { opacity: pressed ? 0.88 : 1 }]}
                  onPress={() => router.push(getRedirectPath(resolveRoleFromUser(user)) as any)}
                  accessibilityRole="button"
                >
                  <View style={s.menuIconBubble}>
                    <MaterialCommunityIcons name="account-cog-outline" size={20} color={colors.primary} />
                  </View>
                  <Text style={[s.menuLabel, isRTL && s.menuLabelRTL]}>
                    {t("profile.staff_portal", { defaultValue: "Staff portal" })}
                  </Text>
                  <MaterialCommunityIcons name="chevron-right" size={22} color={colors.gray400} />
                </Pressable>
              </View>
            </SlideUpViewDelayed>
          ) : null}

          <SlideUpViewDelayed delayMs={nextDelay()}>
            <AnimatedButton onPress={() => setLogoutDialogVisible(true)} style={s.logoutWrap}>
              <View style={[s.logoutInner, isRTL && s.rowReverse]}>
                <MaterialCommunityIcons name="logout" size={22} color={colors.white} style={isRTL ? { marginLeft: 8 } : { marginRight: 8 }} />
                <Text style={s.logoutText}>{t("auth.logout")}</Text>
              </View>
            </AnimatedButton>
          </SlideUpViewDelayed>
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={logoutDialogVisible}
        title={t("auth.logout")}
        message={t("profile.logout_confirm")}
        confirmLabel={t("auth.logout")}
        cancelLabel={t("common.cancel")}
        onConfirm={performLogout}
        onCancel={() => setLogoutDialogVisible(false)}
        variant="danger"
      />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.gray100 },
  page: { flex: 1, backgroundColor: colors.gray50 },
  scrollView: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: spacing[10] },
  warnBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: spacing[4],
    marginTop: spacing[2],
    marginBottom: spacing[1],
    padding: spacing[3],
    backgroundColor: colors.warningLight + "33",
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.warning + "44",
  },
  warnBannerTitle: { ...typography.sm, fontWeight: "800", color: colors.gray900 },
  warnBannerSub: { ...typography.xs, color: colors.gray700, marginTop: 2 },
  heroOuter: { width: "100%" },
  heroBg: {
    paddingBottom: spacing[10],
    paddingTop: spacing[4],
    backgroundColor: colors.primaryDark,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: "hidden",
  },
  heroBlob: {
    position: "absolute",
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: colors.primaryLight + "33",
  },
  heroBlob2: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.white + "18",
  },
  heroInner: { paddingHorizontal: spacing[4], zIndex: 1 },
  heroEyebrow: {
    ...typography.xs,
    fontWeight: "800",
    color: colors.white + "CC",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  heroGreeting: {
    fontSize: 24,
    fontWeight: "900",
    color: colors.white,
    marginBottom: spacing[3],
    ...Platform.select({
      web: {
        textShadow: "0 1px 4px rgba(0,0,0,0.15)",
      },
      default: {
        textShadowColor: "rgba(0,0,0,0.15)",
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 4,
      },
    }),
  },
  dashboardCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing[4],
    ...shadows.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dashboardCtaIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primaryLight + "22",
    alignItems: "center",
    justifyContent: "center",
  },
  dashboardCtaTitle: { fontSize: 17, fontWeight: "800", color: colors.gray900 },
  dashboardCtaSub: { fontSize: 13, color: colors.gray600, marginTop: 2, lineHeight: 18 },
  headerCard: {
    backgroundColor: colors.white,
    marginHorizontal: spacing[4],
    paddingVertical: spacing[6],
    paddingHorizontal: spacing[5],
    alignItems: "center",
    borderRadius: radius["2xl"],
    ...shadows.lg,
    borderWidth: 1,
    borderColor: colors.border,
    zIndex: 2,
  },
  avatarRow: { position: "relative", marginBottom: spacing[3], width: 88, height: 88 },
  avatarLarge: { width: 88, height: 88, position: "relative" },
  avatarImage: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 4,
    borderColor: colors.white,
    backgroundColor: colors.gray200,
    ...shadows.md,
  },
  avatarCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.primaryLight + "33",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: colors.white,
    ...shadows.md,
  },
  avatarInitials: { fontSize: 30, fontWeight: "800", color: colors.primary },
  editFab: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.white,
    ...shadows.sm,
  },
  editFabRTL: { right: undefined, left: -2 },
  userName: { fontSize: 24, fontWeight: "800", color: colors.gray900, marginBottom: 4 },
  userEmail: { fontSize: 15, color: colors.gray600 },
  memberBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: spacing[3],
    paddingHorizontal: spacing[3],
    paddingVertical: 6,
    backgroundColor: colors.gray100,
    borderRadius: radius.full,
  },
  memberBadgeText: { fontSize: 12, fontWeight: "600", color: colors.gray700 },
  badges: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", marginTop: spacing[3], gap: spacing[2] },
  verifyBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.success,
    borderRadius: radius.full,
    paddingHorizontal: spacing[3],
    paddingVertical: 8,
    gap: 6,
  },
  verifyBadgeMuted: { backgroundColor: colors.gray200 },
  verifyCta: { borderWidth: 1, borderColor: colors.primary + "44" },
  verifyBadgeText: { color: colors.white, fontSize: 12, fontWeight: "600" },
  verifyBadgeTextDark: { color: colors.gray800 },
  stackLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: spacing[4],
    marginTop: spacing[4],
    paddingVertical: 14,
    paddingHorizontal: spacing[4],
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.primaryLight + "55",
    ...shadows.md,
  },
  stackLinkIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primaryLight + "18",
    alignItems: "center",
    justifyContent: "center",
  },
  stackLinkText: { fontSize: 16, fontWeight: "800", color: colors.primary },
  stackLinkHint: { fontSize: 12, color: colors.gray600, marginTop: 2 },
  statsErrorCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: spacing[4],
    marginTop: spacing[4],
    padding: spacing[4],
    backgroundColor: colors.errorLight + "18",
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.error + "44",
  },
  statsErrorTitle: { fontSize: 15, fontWeight: "800", color: colors.gray900 },
  statsErrorSub: { fontSize: 13, color: colors.gray600, marginTop: 2 },
  statsRow: {
    flexDirection: "row",
    marginHorizontal: spacing[4],
    marginTop: spacing[4],
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    paddingVertical: spacing[4],
    paddingHorizontal: spacing[2],
    ...shadows.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statCell: { flex: 1, alignItems: "center" },
  statIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryLight + "18",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  statValue: { fontSize: 20, fontWeight: "800", color: colors.primary },
  statLabel: { fontSize: 11, color: colors.gray600, marginTop: 4, fontWeight: "600", textAlign: "center" },
  statDivider: { width: 1, backgroundColor: colors.border, alignSelf: "stretch" },
  quickSectionLabel: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.gray600,
    letterSpacing: 0.4,
    marginTop: spacing[5],
    marginBottom: spacing[2],
    paddingHorizontal: spacing[1],
    textTransform: "uppercase",
  },
  quickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginHorizontal: spacing[4],
    justifyContent: "space-between",
  },
  quickTile: {
    width: "47%",
    minWidth: 140,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    paddingVertical: spacing[4],
    paddingHorizontal: spacing[3],
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  quickTileIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.primaryLight + "14",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  quickTileLabel: { fontSize: 13, fontWeight: "700", color: colors.gray900, textAlign: "center", lineHeight: 18 },
  sectionsWrap: { paddingHorizontal: spacing[4], marginTop: spacing[4] },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.gray500,
    letterSpacing: 0.6,
    marginBottom: spacing[2],
    marginTop: spacing[2],
    textTransform: "uppercase",
  },
  menuCard: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    marginBottom: spacing[2],
    ...shadows.sm,
  },
  menuCardWeb: {
    // @ts-expect-error web
    boxShadow: "0 4px 20px rgba(15,23,42,0.07)",
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  menuRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  menuIconBubble: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primaryLight + "14",
    alignItems: "center",
    justifyContent: "center",
  },
  menuLabel: { flex: 1, fontSize: 16, fontWeight: "600", color: colors.gray900, textAlign: "left" },
  menuLabelRTL: { textAlign: "right" },
  logoutWrap: { marginTop: spacing[5], width: "100%" },
  logoutInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.error,
    minHeight: 52,
    borderRadius: radius.xl,
    paddingVertical: 14,
    ...shadows.sm,
  },
  logoutText: { color: colors.white, fontSize: 16, fontWeight: "800" },
  guestCard: {
    marginHorizontal: spacing[5],
    marginTop: spacing[6],
    backgroundColor: colors.white,
    borderRadius: radius["2xl"],
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing[10],
    paddingHorizontal: spacing[6],
    alignItems: "center",
    ...shadows.lg,
  },
  guestIconWrap: { marginBottom: spacing[5] },
  guestTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.gray900,
    marginBottom: spacing[2],
    textAlign: "center",
  },
  guestSubtitle: {
    fontSize: 15,
    color: colors.gray600,
    textAlign: "center",
    marginBottom: spacing[6],
    paddingHorizontal: spacing[2],
    lineHeight: 22,
  },
  guestActions: { width: "100%", maxWidth: 320, gap: spacing[3] },
  guestPrimaryWrap: { width: "100%" },
  guestPrimaryInner: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    paddingVertical: 14,
    alignItems: "center",
    minHeight: 48,
    justifyContent: "center",
  },
  guestPrimaryText: { color: colors.white, fontWeight: "800", fontSize: 16 },
  guestBrowse: { paddingVertical: 12, alignItems: "center" },
  guestBrowseText: { color: colors.primary, fontWeight: "700", fontSize: 15 },
  rtlText: { writingDirection: "rtl" },
  rowReverse: { flexDirection: "row-reverse" },
});
