import { describe, expect, it } from "vitest";
import { ADMIN_ROLE_ID, ALL_PERMISSIONS, DEFAULT_ROLES, hasPermission, isPermission, permissionsFor, resolveRoles, roleName } from "@/lib/permissions";

describe("roles and permissions", () => {
  it("ships admin, accountant and teacher", () => {
    const roles = resolveRoles([]);
    expect(roles.map((r) => r.id)).toEqual(["admin", "accountant", "teacher"]);
    expect(permissionsFor(ADMIN_ROLE_ID, roles).size).toBe(ALL_PERMISSIONS.length);
    const teacher = permissionsFor("teacher", roles);
    expect(teacher.has("attendance")).toBe(true);
    expect(teacher.has("fees")).toBe(false);
    expect(permissionsFor("accountant", roles).has("feesCancel")).toBe(false);
  });

  it("applies edits to default roles and adds custom roles", () => {
    const roles = resolveRoles([
      { id: "teacher", name: " শ্রেণি শিক্ষক ", permissions: ["attendance", "bogus", "website"] },
      { id: "role-x", name: "অফিস সহকারী", permissions: ["fees", "students"] },
      { id: "role-gone", name: "মুছে ফেলা", permissions: ["settings"], deleted: 1 },
    ]);
    expect(roles.map((r) => r.id)).toEqual(["admin", "accountant", "teacher", "role-x"]);
    expect(roleName("teacher", roles)).toBe("শ্রেণি শিক্ষক");
    expect([...permissionsFor("teacher", roles)].sort()).toEqual(["attendance", "website"]);
    expect(roles.find((r) => r.id === "role-x")?.kind).toBe("custom");
    // deleted and unknown roles give nothing
    expect(permissionsFor("role-gone", roles).size).toBe(0);
    expect(permissionsFor(undefined, roles).size).toBe(0);
    expect(roleName("role-gone", roles)).toBe("অজানা ভূমিকা");
  });

  it("never lets a stored record change the admin role", () => {
    const roles = resolveRoles([{ id: "admin", name: "x", permissions: [] }]);
    expect(roles[0]).toEqual(DEFAULT_ROLES[0]);
    expect(permissionsFor("admin", roles).has("users")).toBe(true);
  });

  it("checks one permission or any of a list", () => {
    const perms = permissionsFor("teacher", resolveRoles([]));
    expect(hasPermission(perms, "exams")).toBe(true);
    expect(hasPermission(perms, ["fees", "exams"])).toBe(true);
    expect(hasPermission(perms, ["fees", "accounts"])).toBe(false);
    expect(isPermission("website")).toBe(true);
    expect(isPermission("root")).toBe(false);
  });
});
