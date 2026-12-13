import { describe, expect, it } from "vitest";
import { loadSchoolConfig, schoolLogoPath, validateSchoolConfig } from "../scripts/school.mjs";
import { SCHOOL } from "@/lib/school";

describe("school config", () => {
  it("the committed school/config.json is valid and matches what the app imports", () => {
    const config = loadSchoolConfig();
    expect(config).toEqual(SCHOOL);
    expect(schoolLogoPath()).toMatch(/logo\.(png|svg)$/);
  });

  it("rejects values that would break the app builds", () => {
    const good = loadSchoolConfig();
    expect(validateSchoolConfig(good)).toEqual([]);
    expect(validateSchoolConfig({ ...good, appId: "My.App" })).toHaveLength(1);
    expect(validateSchoolConfig({ ...good, appId: "single" })).toHaveLength(1);
    expect(validateSchoolConfig({ ...good, nameEn: "আদর্শ" })).toHaveLength(1);
    expect(validateSchoolConfig({ ...good, slug: "Bad Slug" })).toHaveLength(1);
    expect(validateSchoolConfig({ ...good, githubRepo: "no-slash" })).toHaveLength(1);
    expect(validateSchoolConfig({ ...good, apiUrl: "ftp://x" })).toHaveLength(1);
    expect(validateSchoolConfig({ ...good, name: 5 })).toHaveLength(1);
    expect(validateSchoolConfig(null)).toHaveLength(1);
  });
});
