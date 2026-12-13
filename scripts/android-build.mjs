// Builds the Android APK into android/dist/<slug>-<version>.apk
//   node scripts/android-build.mjs            -> release APK (signed when ANDROID_KEYSTORE_PATH etc. are set)
//   node scripts/android-build.mjs --debug    -> debug APK for testing on a phone
// Needs JDK 21+ (JAVA_HOME) and the Android SDK (ANDROID_HOME). Values per school come from school/config.json.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadSchoolConfig, root } from "./school.mjs";

const debug = process.argv.includes("--debug");
const skipWeb = process.argv.includes("--skip-web");
const school = loadSchoolConfig();
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const isWin = process.platform === "win32";
const env = { ...process.env };

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: "inherit", cwd: root, env, ...opts });
  if (r.error) throw r.error;
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// Toolchain checks with clear messages.
const javaBin = env.JAVA_HOME ? join(env.JAVA_HOME, "bin", isWin ? "java.exe" : "java") : "java";
const javaVersion = spawnSync(javaBin, ["-version"], { encoding: "utf8", env });
const major = Number(/version "(\d+)/.exec(`${javaVersion.stderr}${javaVersion.stdout}`)?.[1] ?? 0);
if (major < 21) {
  console.error(`JDK 21 or newer is required (found ${major || "none"}). Set JAVA_HOME to a JDK 21 installation.`);
  process.exit(1);
}
if (!env.ANDROID_HOME && !env.ANDROID_SDK_ROOT) {
  const guess = isWin ? join(env.LOCALAPPDATA ?? "", "Android", "Sdk") : join(homedir(), process.platform === "darwin" ? "Library/Android/sdk" : "Android/Sdk");
  if (existsSync(guess)) env.ANDROID_HOME = guess;
  else {
    console.error("Android SDK not found. Set ANDROID_HOME.");
    process.exit(1);
  }
}
if (!debug && !env.ANDROID_KEYSTORE_PATH) {
  console.warn("! ANDROID_KEYSTORE_PATH is not set: the release APK will be unsigned and cannot be installed. Use --debug for testing.");
}

// 1. Web app (static export), icons and Capacitor sync.
if (!skipWeb) run(process.execPath, [join(root, "scripts", "build-app.mjs")]);
run(process.execPath, [join(root, "scripts", "gen-icons.mjs")]);
run(process.execPath, [join(root, "node_modules", "@capacitor", "cli", "bin", "capacitor"), "sync", "android"]);

// 2. Gradle.
const android = join(root, "android");
const task = debug ? "assembleDebug" : "assembleRelease";
if (isWin) run("cmd.exe", ["/d", "/s", "/c", ".\\gradlew.bat", task, "--no-daemon"], { cwd: android });
else run("sh", ["./gradlew", task, "--no-daemon"], { cwd: android });

// 3. Copy the APK to android/dist with a predictable name.
const variant = debug ? "debug" : "release";
const outDir = join(android, "app", "build", "outputs", "apk", variant);
const apk = readdirSync(outDir).find((f) => f.endsWith(".apk"));
if (!apk) {
  console.error(`No APK found in ${outDir}`);
  process.exit(1);
}
const dist = join(android, "dist");
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
const target = join(dist, `${school.slug}-${version}${debug ? "-debug" : ""}.apk`);
copyFileSync(join(outDir, apk), target);
console.log(`APK: ${target}${apk.includes("unsigned") ? " (UNSIGNED)" : ""}`);
