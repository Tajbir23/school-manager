import AppRoot from "@/client/AppRoot";
import { BUILD_TARGET } from "@/lib/constants";
import SiteHome from "@/site/Home";

/** Website: the school's home page. Android/Desktop build: the school app itself. */
export default function Home() {
  return BUILD_TARGET === "app" ? <AppRoot /> : <SiteHome />;
}
