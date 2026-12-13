import AppRoot from "@/client/AppRoot";
import { BUILD_TARGET } from "@/lib/constants";
import Landing from "@/site/Landing";

/** Website: landing page. Android/Desktop build: the school app itself. */
export default function Home() {
  return BUILD_TARGET === "app" ? <AppRoot /> : <Landing />;
}
