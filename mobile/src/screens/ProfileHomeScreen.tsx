/**
 * Profile hub: header card, stats, grouped menus, logout. Used by (tabs)/profile and (account)/profile.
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
import { colors, spacing, radius, shadows } from "@/components/ui/theme";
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
      { key: "wishlist", route: "/(account)/wishlist", icon: "heart-outline", labelKey: "profile.wishlist" },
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

export type ProfileHomeVariant = "tab" | "stack";

export function ProfileHomeScreen({ variant }: { variant: ProfileHomeVariant }) {
  const { user, token, logout } = useAuthStore();
  const router = useRouter();
  const { t } = useTranslation();
  const [logoutDialogVisible, setLogoutDialogVisible] = useState(false);
  const wishlistCount = useWishlistStore((s) => s.roomIds.length);

  const { data: profileApi } = useQuery({
    queryKey: ["profile", "me"],
    queryFn: () => getProfile(),
    enabled: !!token,
    staleTime: 60_000,
  });

  const { data: reservationsPage } = useQuery({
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
    (profile?.name ??
      (user as { name?: string })?.name ??
      nameFromParts) ||
    user?.email?.split("@")[0] ||
    "—";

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

  return (
    <View style={s.container}>
      {variant === "tab" ? <Header title={t("profile.title")} /> : null}
      <ScrollView
        style={s.scrollView}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <FadeInViewDelayed delayMs={0}>
          <View style={s.headerCard}>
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
                  {t("profile.member_since")}{" "}
                  {String(memberSince).slice(0, 10)}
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
                <View style={[s.verifyBadge, s.verifyBadgeMuted]}>
                  <MaterialCommunityIcons name="email-outline" size={16} color={colors.gray700} />
                  <Text style={[s.verifyBadgeText, s.verifyBadgeTextDark]}>{t("profile.email_unverified")}</Text>
                </View>
              )}
              {phoneVerified ? (
                <View style={s.verifyBadge}>
                  <MaterialCommunityIcons name="phone-check-outline" size={16} color={colors.white} />
                  <Text style={s.verifyBadgeText}>{t("profile.phone_verified")}</Text>
                </View>
              ) : (
                <View style={[s.verifyBadge, s.verifyBadgeMuted]}>
                  <MaterialCommunityIcons name="phone-outline" size={16} color={colors.gray700} />
                  <Text style={[s.verifyBadgeText, s.verifyBadgeTextDark]}>{t("profile.phone_unverified")}</Text>
                </View>
              )}
            </View>
          </View>
        </FadeInViewDelayed>

        <SlideUpViewDelayed delayMs={nextDelay()}>
          <View style={[s.statsRow, isRTL && s.rowReverse]}>
            <View style={s.statCell}>
              <Text style={s.statValue}>{stats.reservationCount}</Text>
              <Text style={s.statLabel}>{t("profile.stat_bookings")}</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.statCell}>
              <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {formatCurrency(Math.round(stats.totalSpent))}
              </Text>
              <Text style={s.statLabel}>{t("profile.stat_spent")}</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.statCell}>
              <Text style={s.statValue}>{wishlistCount}</Text>
              <Text style={s.statLabel}>{t("profile.stat_wishlist")}</Text>
            </View>
          </View>
        </SlideUpViewDelayed>

        {variant === "tab" && token ? (
          <SlideUpViewDelayed delayMs={nextDelay()}>
            <Pressable
              onPress={() => router.push("/(account)/profile")}
              style={({ pressed }) => [s.stackLink, isRTL && s.rowReverse, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={t("profile.open_full_profile")}
            >
              <MaterialCommunityIcons name="open-in-app" size={18} color={colors.primary} />
              <Text style={s.stackLinkText}>{t("profile.open_full_profile")}</Text>
              <MaterialCommunityIcons name={isRTL ? "chevron-left" : "chevron-right"} size={20} color={colors.primary} />
            </Pressable>
          </SlideUpViewDelayed>
        ) : null}

        <View style={s.sectionsWrap}>
          {MENU_SECTIONS.map((section, si) => (
            <SlideUpViewDelayed key={section.titleKey} delayMs={nextDelay()}>
              <Text style={[s.sectionTitle, isRTL && s.rtlText]}>{t(section.titleKey)}</Text>
              <View style={[s.menuCard, Platform.OS === "web" && s.menuCardWeb]}>
                {section.items.map((item, index) => (
                  <Pressable
                    key={item.key}
                    style={({ pressed }) => [
                      s.menuRow,
                      index < section.items.length - 1 && s.menuRowBorder,
                      { opacity: pressed ? 0.85 : 1 },
                    ]}
                    onPress={() => router.push(item.route as any)}
                    accessibilityRole="button"
                    accessibilityLabel={t(item.labelKey)}
                  >
                    <MaterialCommunityIcons
                      name={item.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                      size={22}
                      color={colors.primary}
                      style={iconMargin}
                    />
                    <Text style={[s.menuLabel, isRTL && s.menuLabelRTL]}>{t(item.labelKey)}</Text>
                    <MaterialCommunityIcons
                      name={isRTL ? "chevron-left" : "chevron-right"}
                      size={22}
                      color={colors.gray400}
                    />
                  </Pressable>
                ))}
              </View>
            </SlideUpViewDelayed>
          ))}

          {showAdminPortal ? (
            <SlideUpViewDelayed delayMs={nextDelay()}>
              <View style={[s.menuCard, Platform.OS === "web" && s.menuCardWeb]}>
                <Pressable
                  style={({ pressed }) => [s.menuRow, { opacity: pressed ? 0.85 : 1 }]}
                  onPress={() => router.push(getAuthenticatedHomeRoute(user) as any)}
                  accessibilityRole="button"
                >
                  <MaterialCommunityIcons
                    name="view-dashboard-outline"
                    size={22}
                    color={colors.primary}
                    style={iconMargin}
                  />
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
                  style={({ pressed }) => [s.menuRow, { opacity: pressed ? 0.85 : 1 }]}
                  onPress={() => router.push(getRedirectPath(resolveRoleFromUser(user)) as any)}
                  accessibilityRole="button"
                >
                  <MaterialCommunityIcons
                    name="account-cog-outline"
                    size={22}
                    color={colors.primary}
                    style={iconMargin}
                  />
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
  headerCard: {
    backgroundColor: colors.white,
    marginHorizontal: spacing[4],
    marginTop: spacing[2],
    paddingVertical: spacing[6],
    paddingHorizontal: spacing[5],
    alignItems: "center",
    borderRadius: radius["2xl"],
    ...shadows.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarRow: { position: "relative", marginBottom: spacing[3], width: 80, height: 80 },
  avatarLarge: { width: 80, height: 80, position: "relative" },
  avatarImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    borderColor: colors.white,
    backgroundColor: colors.gray200,
    ...shadows.md,
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primaryLight + "33",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.white,
    ...shadows.md,
  },
  avatarInitials: { fontSize: 28, fontWeight: "800", color: colors.primary },
  editFab: {
    position: "absolute",
    right: -4,
    bottom: -4,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.white,
    ...shadows.sm,
  },
  editFabRTL: { right: undefined, left: -4 },
  userName: { fontSize: 24, fontWeight: "800", color: colors.gray900, marginBottom: 4 },
  userEmail: { fontSize: 16, color: colors.gray600 },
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
    paddingVertical: 6,
    gap: 6,
  },
  verifyBadgeMuted: { backgroundColor: colors.gray200 },
  verifyBadgeText: { color: colors.white, fontSize: 12, fontWeight: "600" },
  verifyBadgeTextDark: { color: colors.gray800 },
  stackLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginHorizontal: spacing[4],
    marginTop: spacing[3],
    paddingVertical: 12,
    paddingHorizontal: spacing[4],
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primaryLight + "66",
  },
  stackLinkText: { fontSize: 14, fontWeight: "700", color: colors.primary, flex: 1, textAlign: "center" },
  statsRow: {
    flexDirection: "row",
    marginHorizontal: spacing[4],
    marginTop: spacing[4],
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    paddingVertical: spacing[4],
    ...shadows.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statCell: { flex: 1, alignItems: "center" },
  statValue: { fontSize: 20, fontWeight: "800", color: colors.primary },
  statLabel: { fontSize: 11, color: colors.gray600, marginTop: 4, fontWeight: "600", textAlign: "center" },
  statDivider: { width: 1, backgroundColor: colors.border },
  sectionsWrap: { paddingHorizontal: spacing[4], marginTop: spacing[5] },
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
    boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 52,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
  },
  menuRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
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
