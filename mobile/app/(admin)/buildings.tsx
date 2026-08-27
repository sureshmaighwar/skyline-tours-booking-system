/** Legacy route — opens Room Management with buildings catalog modal. */
import { Redirect } from "expo-router";

export default function AdminBuildingsRedirect() {
  return <Redirect href="/(admin)/rooms?openCatalog=buildings" />;
}
