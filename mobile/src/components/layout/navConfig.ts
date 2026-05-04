/**
 * Shared main nav items for Header (desktop) and MobileNavDrawer.
 * Keep paths in sync; `authOnly` links are shown only when the user is signed in.
 */
export type MainNavItem = {
  path: string;
  labelKey: string;
  icon: string;
  authOnly?: boolean;
};

export const MAIN_NAV_ITEMS: MainNavItem[] = [
  { path: "/(tabs)", labelKey: "nav.home", icon: "home-outline" },
  { path: "/(tabs)/rooms", labelKey: "nav.rooms", icon: "bed-outline" },
  { path: "/(tabs)/bookings", labelKey: "nav.bookings", icon: "calendar-check-outline" },
  {
    path: "/(account)/bookings",
    labelKey: "nav.my_bookings",
    icon: "calendar-multiple-check",
    authOnly: true,
  },
  { path: "/(tabs)/profile", labelKey: "nav.profile", icon: "account-outline" },
  { path: "/(tabs)/about", labelKey: "nav.about", icon: "information-outline" },
  { path: "/(tabs)/contact", labelKey: "nav.contact", icon: "email-outline" },
  { path: "/(tabs)/policies", labelKey: "nav.policies", icon: "file-document-outline" },
];

export function isNavItemActive(
  pathname: string,
  itemPath: string,
  segments: string[],
): boolean {
  const p = pathname || "";
  if (itemPath === "/(tabs)") {
    return p === "/(tabs)" || p === "/" || p === "/(tabs)/";
  }
  if (itemPath === "/(account)/bookings") {
    return segments[0] === "(account)" && segments[1] === "bookings";
  }
  if (itemPath === "/(tabs)/bookings") {
    if (segments[0] === "(account)" && segments[1] === "bookings") return false;
    return (
      (segments[0] === "(tabs)" && segments[1] === "bookings") ||
      p.startsWith("/(tabs)/bookings")
    );
  }
  if (itemPath === "/(tabs)/policies") {
    return p.startsWith("/(tabs)/policies");
  }
  return p.startsWith(itemPath);
}
