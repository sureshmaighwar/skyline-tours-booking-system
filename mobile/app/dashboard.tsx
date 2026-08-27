import { Redirect } from "expo-router";

/** Customer "dashboard" URL alias — main shell lives under (tabs). */
export default function DashboardRedirect() {
  return <Redirect href="/(tabs)/" />;
}
