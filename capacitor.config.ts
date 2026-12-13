import type { CapacitorConfig } from "@capacitor/cli";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The Android package name (applicationId) and launcher label come from school/config.json and are
// applied by android/app/build.gradle; the Java namespace stays fixed (bd.schoolmanager.app).
const school = JSON.parse(readFileSync(join(__dirname, "school", "config.json"), "utf8")) as { appId: string; shortName: string };

const config: CapacitorConfig = {
  appId: school.appId,
  appName: school.shortName,
  webDir: "out",
  android: {
    allowMixedContent: false,
    captureInput: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SystemBars: { insetsHandling: "native" },
  },
};

export default config;
