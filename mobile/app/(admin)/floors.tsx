/** Legacy route — floors are managed inside buildings catalog on Room Management. */
import { Redirect } from "expo-router";

export default function AdminFloorsRedirect() {
  return <Redirect href="/(admin)/rooms?openCatalog=buildings" />;
}
