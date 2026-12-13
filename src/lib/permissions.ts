/**
 * Role-based access. A role is a named set of permissions; every user has one role.
 * "admin" is built in and always has every permission. "accountant" and "teacher" ship as
 * default roles that the admin may rename or change; more roles can be added in the app.
 */

export const PERMISSIONS = [
  { key: "students", label: "শিক্ষার্থীর তালিকা ও প্রোফাইল দেখা", group: "শিক্ষার্থী" },
  { key: "studentsEdit", label: "শিক্ষার্থী ভর্তি, এডিট ও শ্রেণি উন্নীত", group: "শিক্ষার্থী" },
  { key: "attendance", label: "হাজিরা নেওয়া ও হাজিরা শিট", group: "শিক্ষার্থী" },
  { key: "fees", label: "বেতন-ফি আদায়, রসিদ ও বকেয়া তালিকা", group: "হিসাব" },
  { key: "feesManage", label: "ফি নির্ধারণ (খাত ও পরিমাণ)", group: "হিসাব" },
  { key: "feesCancel", label: "আদায়ের রসিদ বাতিল", group: "হিসাব" },
  { key: "accounts", label: "আয়-ব্যয় হিসাব", group: "হিসাব" },
  { key: "salary", label: "শিক্ষক-কর্মচারীর বেতন প্রদান", group: "হিসাব" },
  { key: "exams", label: "পরীক্ষার নম্বর প্রদান ও ফলাফল দেখা", group: "পরীক্ষা" },
  { key: "examsManage", label: "পরীক্ষা তৈরি/মুছা ও ওয়েবসাইটে ফলাফল প্রকাশ", group: "পরীক্ষা" },
  { key: "staff", label: "শিক্ষক-কর্মচারীর তথ্য যোগ ও এডিট", group: "প্রশাসন" },
  { key: "classes", label: "শ্রেণি, শাখা ও বিষয়", group: "প্রশাসন" },
  { key: "notices", label: "নোটিশ দেখা", group: "প্রশাসন" },
  { key: "noticesEdit", label: "নোটিশ লেখা ও ওয়েবসাইটে প্রকাশ", group: "প্রশাসন" },
  { key: "posts", label: "কর্মসূচি, ইভেন্ট ও ব্লগ লেখা এবং ওয়েবসাইটে প্রকাশ", group: "প্রশাসন" },
  { key: "reports", label: "রিপোর্ট", group: "প্রশাসন" },
  { key: "website", label: "ওয়েবসাইটের কনটেন্ট (পরিচিতি, বাণী, প্রদর্শন)", group: "সিস্টেম" },
  { key: "settings", label: "স্কুলের তথ্য, ক্লাউড ব্যাকআপ ও ডাটা", group: "সিস্টেম" },
  { key: "users", label: "ইউজার অ্যাকাউন্ট (অ্যাডমিন ছাড়া)", group: "সিস্টেম" },
  { key: "downloads", label: "সফটওয়্যার ডাউনলোড", group: "সিস্টেম" },
] as const;

export type Permission = (typeof PERMISSIONS)[number]["key"];

export const ALL_PERMISSIONS: Permission[] = PERMISSIONS.map((p) => p.key);

export const PERMISSION_GROUPS: string[] = [...new Set(PERMISSIONS.map((p) => p.group))];

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && (ALL_PERMISSIONS as string[]).includes(value);
}

export const ADMIN_ROLE_ID = "admin";

export interface RoleDef {
  id: string;
  name: string;
  permissions: Permission[];
  /** "admin" cannot be changed; "default" ships with the software and cannot be deleted. */
  kind: "admin" | "default" | "custom";
}

export const DEFAULT_ROLES: RoleDef[] = [
  { id: ADMIN_ROLE_ID, name: "অ্যাডমিন", permissions: ALL_PERMISSIONS, kind: "admin" },
  { id: "accountant", name: "হিসাবরক্ষক", permissions: ["students", "fees", "feesManage", "accounts", "salary", "notices", "reports"], kind: "default" },
  { id: "teacher", name: "শিক্ষক", permissions: ["students", "attendance", "exams", "notices", "reports"], kind: "default" },
];

/** What a stored role record looks like (synced table "roles"). */
export interface RoleRecordLike {
  id: string;
  name?: string;
  permissions?: unknown;
  deleted?: 0 | 1 | boolean;
}

/**
 * All roles: the built-in admin, the default roles (as edited, if they were), then custom roles by name.
 * Unknown permission keys in stored records are ignored.
 */
export function resolveRoles(records: readonly RoleRecordLike[] | undefined): RoleDef[] {
  const stored = new Map((records ?? []).filter((r) => !r.deleted).map((r) => [r.id, r]));
  const clean = (p: unknown): Permission[] => (Array.isArray(p) ? ALL_PERMISSIONS.filter((k) => p.includes(k)) : []);
  const out: RoleDef[] = DEFAULT_ROLES.map((d) => {
    const r = stored.get(d.id);
    if (d.kind === "admin" || !r) return d;
    return { ...d, name: r.name?.trim() || d.name, permissions: clean(r.permissions) };
  });
  const custom = [...stored.values()]
    .filter((r) => !DEFAULT_ROLES.some((d) => d.id === r.id))
    .map((r): RoleDef => ({ id: r.id, name: r.name?.trim() || "নামহীন ভূমিকা", permissions: clean(r.permissions), kind: "custom" }))
    .sort((a, b) => a.name.localeCompare(b.name, "bn"));
  return [...out, ...custom];
}

/** Permissions of a role id. An unknown or deleted role has none. */
export function permissionsFor(roleId: string | undefined, roles: readonly RoleDef[]): ReadonlySet<Permission> {
  if (roleId === ADMIN_ROLE_ID) return new Set(ALL_PERMISSIONS);
  return new Set(roles.find((r) => r.id === roleId)?.permissions ?? []);
}

/** True when the set holds the permission (or, for a list, any of them). */
export function hasPermission(perms: ReadonlySet<Permission>, need: Permission | readonly Permission[]): boolean {
  return typeof need === "string" ? perms.has(need) : need.some((p) => perms.has(p));
}

export function roleName(roleId: string | undefined, roles: readonly RoleDef[]): string {
  return roles.find((r) => r.id === roleId)?.name ?? "অজানা ভূমিকা";
}
