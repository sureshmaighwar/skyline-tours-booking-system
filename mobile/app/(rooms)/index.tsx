import { Redirect } from "expo-router";

/** Canonical public rooms list lives under (tabs)/rooms. */
export default function RoomsIndexRedirect() {
  return <Redirect href="/(tabs)/rooms" />;
}
