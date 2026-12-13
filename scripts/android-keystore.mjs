// Creates the Android release signing key once: keys/release.jks (+ base64 and password files).
// Every update must be signed with the SAME key, so back the keys/ folder up safely and never commit it.
// One key can sign the apps of all your schools.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadSchoolConfig, root } from "./school.mjs";

const dir = join(root, "keys");
const jks = join(dir, "release.jks");
if (existsSync(jks)) {
  console.error(`${jks} already exists — keep using it (a new key would break updates for installed apps).`);
  process.exit(1);
}
mkdirSync(dir, { recursive: true });

const school = loadSchoolConfig();
const password = randomBytes(24).toString("base64url");
const keytool = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, "bin", process.platform === "win32" ? "keytool.exe" : "keytool") : "keytool";
const r = spawnSync(
  keytool,
  [
    "-genkeypair", "-keystore", jks, "-storetype", "PKCS12", "-alias", "release",
    "-keyalg", "RSA", "-keysize", "4096", "-validity", "10000",
    "-storepass", password, "-keypass", password,
    "-dname", `CN=${school.nameEn.replace(/[,=+<>#;"\\]/g, " ")}, O=School Manager, C=BD`,
  ],
  { stdio: ["ignore", "inherit", "inherit"] },
);
if (r.error || r.status !== 0) {
  console.error("keytool failed — install a JDK and/or set JAVA_HOME.");
  process.exit(1);
}
writeFileSync(join(dir, "release.jks.base64"), readFileSync(jks).toString("base64"));
writeFileSync(join(dir, "keystore-password.txt"), password);

console.log(`
Created keys/release.jks (alias: release). Back up the whole keys/ folder somewhere safe.

Add these GitHub repository secrets (Settings → Secrets and variables → Actions), or with the GitHub CLI:
  gh secret set ANDROID_KEYSTORE_BASE64 < keys/release.jks.base64
  gh secret set ANDROID_KEYSTORE_PASSWORD < keys/keystore-password.txt
  gh secret set ANDROID_KEY_ALIAS --body release
`);
