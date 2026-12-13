import type { Metadata, Viewport } from "next";
import "@fontsource/hind-siliguri/400.css";
import "@fontsource/hind-siliguri/500.css";
import "@fontsource/hind-siliguri/600.css";
import "@fontsource/hind-siliguri/700.css";
import "./fonts/bn-digits.css";
import "./globals.css";
import { SOFTWARE_NAME_EN } from "@/lib/constants";
import { SCHOOL, SCHOOL_LOGO } from "@/lib/school";

export const metadata: Metadata = {
  title: { default: `${SCHOOL.name} — ${SCHOOL.nameEn}`, template: `%s | ${SCHOOL.name}` },
  description: SCHOOL.about || `${SCHOOL.name} — স্কুল ব্যবস্থাপনা সফটওয়্যার`,
  applicationName: SCHOOL.nameEn,
  generator: SOFTWARE_NAME_EN,
  icons: { icon: SCHOOL_LOGO, apple: SCHOOL_LOGO },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a573a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn">
      <body>{children}</body>
    </html>
  );
}
