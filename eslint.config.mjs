import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [".next/**", "out/**", "android/**", "desktop/dist/**", "desktop/web/**", "desktop/node_modules/**", "next-env.d.ts"],
  },
  {
    files: ["**/*.cjs", "scripts/**/*.mjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
];
export default config;
