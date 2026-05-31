/** Legacy route — opens Room Management with types catalog modal. */
import { Redirect } from "expo-router";

export default function AdminRoomTypesRedirect() {
  return <Redirect href="/(admin)/rooms?openCatalog=types" />;
}
