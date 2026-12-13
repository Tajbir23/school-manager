import type { Metadata } from "next";
import AppRoot from "@/client/AppRoot";

export const metadata: Metadata = { title: "অ্যাপ" };

export default function WebApp() {
  return <AppRoot />;
}
