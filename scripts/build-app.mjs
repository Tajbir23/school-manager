// Static export of the school app for Android (Capacitor) and Desktop (Electron) -> ./out
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";

rmSync("out", { recursive: true, force: true });
const res = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
  stdio: "inherit",
  env: { ...process.env, BUILD_TARGET: "app" },
});
process.exit(res.status ?? 1);
