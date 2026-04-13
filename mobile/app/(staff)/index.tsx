import { Redirect } from "expo-router";

import {
  getRedirectPath,
  isStaffPortalUser,
  resolveRoleFromUser,
} from "@/config/dashboard.config";
import { useAuthStore } from "@/store/authStore";

export default function StaffIndex() {
  const user = useAuthStore((s) => s.user);
  if (!user) return <Redirect href="/(auth)/login" />;
  if (!isStaffPortalUser(user)) return <Redirect href="/(tabs)" />;
  return <Redirect href={getRedirectPath(resolveRoleFromUser(user)) as any} />;
}
