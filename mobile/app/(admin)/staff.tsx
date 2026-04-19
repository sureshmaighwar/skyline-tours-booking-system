/**
 * Product spec route /(admin)/staff — staff roster is managed under Users today.
 */
import { Redirect } from "expo-router";

export default function AdminStaffScreen() {
  return <Redirect href="/(admin)/users?tab=employees" />;
}
