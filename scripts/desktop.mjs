// Desktop (Electron) helper.
//   node scripts/desktop.mjs dev                 -> build the static app if needed and run it in Electron
//   node scripts/desktop.mjs dist [--win|--linux] -> build installers into desktop/dist (never publishes)
// The school name, app id and update repository come from school/config.json.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { loadSchoolConfig, root } from "./school.mjs";

const [mode = "dev", ...extra] = process.argv.slice(2);
if (!["dev", "dist"].includes(mode)) {
  console.error("usage: node scripts/desktop.mjs dev|dist [electron-builder args]");
  process.exit(1);
}

const desktop = join(root, "desktop");
const school = loadSchoolConfig();
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: "inherit", cwd: root, ...opts });
  if (r.error) throw r.error;
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// 1. Keep desktop/package.json's version in step with the root (electron-builder and the updater read it).
const deskPkgPath = join(desktop, "package.json");
const deskPkg = JSON.parse(readFileSync(deskPkgPath, "utf8"));
if (deskPkg.version !== version) {
  deskPkg.version = version;
  writeFileSync(deskPkgPath, JSON.stringify(deskPkg, null, 2) + "\n");
}

// 2. Icons from the school logo, and the static app.
run(process.execPath, [join(root, "scripts", "gen-icons.mjs")]);
const out = join(root, "out");
if (mode === "dist" || !existsSync(join(out, "index.html"))) run(process.execPath, [join(root, "scripts", "build-app.mjs")]);
const web = join(desktop, "web");
rmSync(web, { recursive: true, force: true });
cpSync(out, web, { recursive: true });

// 3. Desktop dependencies (Electron itself is a dev dependency of desktop/).
if (!existsSync(join(desktop, "node_modules", "electron"))) {
  run(process.platform === "win32" ? "npm.cmd" : "npm", [existsSync(join(desktop, "package-lock.json")) ? "ci" : "install"], { cwd: desktop, shell: process.platform === "win32" });
}
const requireDesktop = createRequire(deskPkgPath);

if (mode === "dev") {
  // Electron's binary is fetched by its install script, which some npm setups skip.
  if (!existsSync(join(desktop, "node_modules", "electron", "path.txt"))) run(process.execPath, [join(desktop, "node_modules", "electron", "install.js")], { cwd: desktop });
  const electron = requireDesktop("electron");
  run(electron, ["."], { cwd: desktop });
  process.exit(0);
}

// 4. Installers. Publishing is done by the release workflow, never from here.
const repo = (process.env.GITHUB_REPOSITORY || process.env.NEXT_PUBLIC_GITHUB_REPO || school.githubRepo || "").trim();
const [owner, repoName] = repo.split("/");
const email = school.email || "noreply@example.com";
const config = {
  appId: school.appId,
  productName: school.nameEn,
  copyright: `© ${new Date().getFullYear()} ${school.nameEn}`,
  extraMetadata: {
    name: school.slug,
    productName: school.nameEn,
    description: `${school.nameEn} — School Manager`,
    author: { name: school.nameEn, email },
    homepage: school.apiUrl || (repo ? `https://github.com/${repo}` : "https://github.com"),
  },
  directories: { output: "dist", buildResources: "build" },
  files: ["main.cjs", "preload.cjs", "package.json", "web/**/*", "build/icon.png"],
  asar: true,
  compression: "maximum",
  win: { target: [{ target: "nsis", arch: ["x64"] }], icon: "build/icon.png" },
  nsis: {
    oneClick: true,
    perMachine: false,
    deleteAppDataOnUninstall: false,
    shortcutName: school.nameEn,
    artifactName: `${school.slug}-setup-\${version}.\${ext}`,
  },
  linux: {
    target: [
      { target: "AppImage", arch: ["x64"] },
      { target: "deb", arch: ["x64"] },
    ],
    category: "Education",
    icon: "build/icon.png",
    maintainer: `${school.nameEn} <${email}>`,
    synopsis: `${school.nameEn} — School Manager`,
    artifactName: `${school.slug}-\${version}-\${arch}.\${ext}`,
  },
  publish: owner && repoName ? [{ provider: "github", owner, repo: repoName, releaseType: "release" }] : null,
};
const configPath = join(desktop, "builder.generated.json");
writeFileSync(configPath, JSON.stringify(config, null, 2));
if (!config.publish) console.warn("! No GitHub repository configured: the installer will not auto-update (set githubRepo in school/config.json).");

const builderCli = requireDesktop.resolve("electron-builder/cli.js");
rmSync(join(desktop, "dist"), { recursive: true, force: true });
run(process.execPath, [builderCli, "--config", configPath, "--publish", "never", ...extra], { cwd: desktop });
