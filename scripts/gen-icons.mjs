// Generates PNG icons for the website, Electron and Android from the school's logo (school/logo.png or school/logo.svg).
import sharp from "sharp";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { root, schoolLogoPath } from "./school.mjs";

const logoPath = schoolLogoPath();
const svg = readFileSync(logoPath);
const isSvg = logoPath.endsWith(".svg");

async function png(size, out, { padding = 0, background } = {}) {
  mkdirSync(dirname(out), { recursive: true });
  const inner = Math.round(size * (1 - padding * 2));
  let img = sharp(svg, isSvg ? { density: 384 } : {}).resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } });
  if (padding > 0) {
    const pad = Math.round((size - inner) / 2);
    img = img.extend({ top: pad, bottom: size - inner - pad, left: pad, right: size - inner - pad, background: background ?? { r: 0, g: 0, b: 0, alpha: 0 } });
  }
  await img.png().toFile(out);
}

await png(192, join(root, "public", "icon-192.png"));
await png(512, join(root, "public", "icon-512.png"));
await png(1024, join(root, "desktop", "build", "icon.png"));

const res = join(root, "android", "app", "src", "main", "res");
if (existsSync(res)) {
  const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  const fg = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
  for (const [d, s] of Object.entries(sizes)) {
    await png(s, join(res, `mipmap-${d}`, "ic_launcher.png"));
    await png(s, join(res, `mipmap-${d}`, "ic_launcher_round.png"));
    // Adaptive icon foreground: keep the artwork inside the 66% safe zone.
    await png(fg[d], join(res, `mipmap-${d}`, "ic_launcher_foreground.png"), { padding: 0.17 });
  }
  // Launch splash: the logo centred on the paper background (replaces Capacitor's default artwork).
  for (const dir of readdirSync(res).filter((d) => d.startsWith("drawable"))) {
    const file = join(res, dir, "splash.png");
    if (!existsSync(file)) continue;
    const { width, height } = await sharp(readFileSync(file)).metadata();
    const size = Math.round(Math.min(width, height) * 0.32);
    const logo = await sharp(svg, isSvg ? { density: 384 } : {}).resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    await sharp({ create: { width, height, channels: 4, background: "#f7f6f0" } })
      .composite([{ input: logo, gravity: "center" }])
      .png()
      .toFile(file);
  }
}
console.log("icons generated");
