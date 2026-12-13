// Copies the root package.json version to desktop/package.json (run automatically by `npm version`).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "./school.mjs";

const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const file = join(root, "desktop", "package.json");
const pkg = JSON.parse(readFileSync(file, "utf8"));
if (pkg.version !== version) {
  pkg.version = version;
  writeFileSync(file, JSON.stringify(pkg, null, 2) + "\n");
  if (existsSync(join(root, ".git"))) execFileSync("git", ["add", file], { cwd: root });
}
console.log(`version ${version}`);
