"use client";

import { App as CapApp } from "@capacitor/app";
import { lazy, Suspense, useEffect, useState, type ComponentType, type LazyExoticComponent } from "react";
import { bnDigits } from "@/lib/bn";
import { APP_NAME, APP_VERSION, SOFTWARE_NAME } from "@/lib/constants";
import { SCHOOL_LOGO } from "@/lib/school";
import type { Permission } from "@/lib/permissions";
import { useApp } from "../context";
import { Icon } from "../icons";
import { isAndroid } from "../platform";
import { href, useRoute } from "../router";
import { cn, Empty, Loading } from "../ui";
import { SyncBadge } from "./SyncBadge";
import { ConnectBanner } from "./ConnectBanner";
import { UpdateBanner } from "./UpdateBanner";

/** Permission needed to open a page (any one of a list); null = every signed-in user. */
type Area = Permission | readonly Permission[] | null;

interface RouteDef {
  view: LazyExoticComponent<ComponentType>;
  area: Area;
}

const ROUTES: Record<string, RouteDef> = {
  "/": { view: lazy(() => import("../views/Dashboard")), area: null },
  "/students": { view: lazy(() => import("../views/Students")), area: "students" },
  "/students/edit": { view: lazy(() => import("../views/StudentForm")), area: "studentsEdit" },
  "/students/view": { view: lazy(() => import("../views/StudentView")), area: "students" },
  "/students/idcards": { view: lazy(() => import("../views/IdCards")), area: "students" },
  "/staff": { view: lazy(() => import("../views/Staff")), area: ["staff", "salary"] },
  "/classes": { view: lazy(() => import("../views/Classes")), area: "classes" },
  "/attendance": { view: lazy(() => import("../views/Attendance")), area: "attendance" },
  "/fees": { view: lazy(() => import("../views/Fees")), area: ["fees", "feesManage"] },
  "/fees/receipt": { view: lazy(() => import("../views/Receipt")), area: "fees" },
  "/exams": { view: lazy(() => import("../views/Exams")), area: ["exams", "examsManage"] },
  "/exams/marks": { view: lazy(() => import("../views/MarksEntry")), area: "exams" },
  "/exams/results": { view: lazy(() => import("../views/Results")), area: ["exams", "examsManage"] },
  "/accounts": { view: lazy(() => import("../views/Accounts")), area: "accounts" },
  "/notices": { view: lazy(() => import("../views/Notices")), area: ["notices", "noticesEdit"] },
  "/posts": { view: lazy(() => import("../views/Posts")), area: "posts" },
  "/posts/edit": { view: lazy(() => import("../views/PostEditor")), area: "posts" },
  "/reports": { view: lazy(() => import("../views/Reports")), area: "reports" },
  "/website": { view: lazy(() => import("../views/Website")), area: "website" },
  "/users": { view: lazy(() => import("../views/Users")), area: "users" },
  "/downloads": { view: lazy(() => import("../views/Downloads")), area: "downloads" },
  "/settings": { view: lazy(() => import("../views/Settings")), area: "settings" },
  "/profile": { view: lazy(() => import("../views/Profile")), area: null },
};

const NAV: { path: string; label: string; icon: string; area: Area }[] = [
  { path: "/", label: "ড্যাশবোর্ড", icon: "dashboard", area: null },
  { path: "/students", label: "শিক্ষার্থী", icon: "students", area: "students" },
  { path: "/attendance", label: "হাজিরা", icon: "attendance", area: "attendance" },
  { path: "/fees", label: "বেতন ও ফি", icon: "fees", area: ["fees", "feesManage"] },
  { path: "/exams", label: "পরীক্ষা ও ফলাফল", icon: "exams", area: ["exams", "examsManage"] },
  { path: "/staff", label: "শিক্ষক ও কর্মচারী", icon: "staff", area: ["staff", "salary"] },
  { path: "/accounts", label: "আয়-ব্যয়", icon: "accounts", area: "accounts" },
  { path: "/notices", label: "নোটিশ", icon: "notices", area: ["notices", "noticesEdit"] },
  { path: "/posts", label: "কার্যক্রম ও ব্লগ", icon: "article", area: "posts" },
  { path: "/reports", label: "রিপোর্ট", icon: "reports", area: "reports" },
  { path: "/classes", label: "শ্রেণি ও বিষয়", icon: "classes", area: "classes" },
  { path: "/website", label: "ওয়েবসাইট", icon: "globe", area: "website" },
  { path: "/users", label: "ইউজার ও ভূমিকা", icon: "key", area: "users" },
  { path: "/downloads", label: "সফটওয়্যার ডাউনলোড", icon: "download", area: "downloads" },
  { path: "/settings", label: "সেটিংস", icon: "settings", area: "settings" },
];

function isActive(current: string, path: string) {
  if (path === "/") return current === "/";
  return current === path || current.startsWith(path + "/");
}

export function Shell() {
  const { user, school, logout, can, roleName } = useApp();
  const route = useRoute();
  // The mobile menu stays open only on the page where it was opened (navigating closes it).
  const [drawerAt, setDrawerAt] = useState<string | null>(null);
  const drawer = drawerAt === route.path;
  const setDrawer = (open: boolean) => setDrawerAt(open ? route.path : null);
  const def = ROUTES[route.path];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.path]);

  // Android hardware back button: go back inside the app, exit from the dashboard.
  useEffect(() => {
    if (!isAndroid()) return;
    const handle = CapApp.addListener("backButton", () => {
      const h = window.location.hash;
      if (h && h !== "#/" && h !== "#") window.history.back();
      else void CapApp.exitApp();
    });
    return () => {
      void handle.then((h) => h.remove());
    };
  }, []);

  const allowedArea = (area: Area) => area === null || can(area);
  const nav = NAV.filter((n) => allowedArea(n.area));
  const View = def?.view;
  const allowed = def ? allowedArea(def.area) : false;

  return (
    <div className="min-h-screen md:flex">
      {/* Sidebar */}
      <aside
        className={cn(
          "no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-brand-900 text-brand-50 transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0",
          drawer ? "translate-x-0 shadow-2xl" : "-translate-x-full",
        )}
      >
        <div className="border-b-4 border-accent-500 bg-brand-950 px-4 py-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={school?.logo || SCHOOL_LOGO} alt="" className="h-11 w-11 shrink-0 rounded-full bg-white object-contain p-0.5" />
            <div className="min-w-0">
              <p className="truncate font-semibold leading-tight text-white" title={school?.name}>
                {school?.name || APP_NAME}
              </p>
              {school?.eiin ? <p className="text-xs text-brand-200">EIIN: {bnDigits(school.eiin)}</p> : <p className="text-xs text-brand-200">{SOFTWARE_NAME}</p>}
            </div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto py-2">
          {nav.map((n) => (
            <a
              key={n.path}
              href={href(n.path)}
              className={cn(
                "flex items-center gap-3 border-l-4 px-4 py-2.5 text-[15px] no-underline transition-colors",
                isActive(route.path, n.path) ? "border-accent-500 bg-brand-800 font-semibold text-white" : "border-transparent text-brand-100 hover:bg-brand-800/60 hover:text-white",
              )}
            >
              <Icon name={n.icon} className="h-5 w-5 shrink-0 opacity-90" />
              {n.label}
            </a>
          ))}
        </nav>
        <div className="border-t border-brand-800 px-4 py-3 text-xs text-brand-300">
          {SOFTWARE_NAME} · সংস্করণ {APP_VERSION}
        </div>
      </aside>
      {drawer && <div className="no-print fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setDrawer(false)} />}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="no-print sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-white/95 px-3 py-2 backdrop-blur md:px-5">
          <button type="button" className="btn btn-ghost px-2 md:hidden" onClick={() => setDrawer(true)} aria-label="মেনু">
            <Icon name="menu" />
          </button>
          <p className="min-w-0 flex-1 truncate font-semibold text-brand-900 md:hidden">{school?.name || APP_NAME}</p>
          <div className="hidden flex-1 md:block" />
          <SyncBadge />
          <a href={href("/profile")} className="hidden items-center gap-2 rounded px-2 py-1 text-sm text-ink no-underline hover:bg-brand-50 sm:flex">
            <Icon name="user" className="h-5 w-5 text-brand-700" />
            <span className="max-w-40 truncate">{user.name}</span>
            <span className="badge bg-brand-100 text-brand-800">{roleName}</span>
          </a>
          <button type="button" className="btn btn-ghost px-2" onClick={logout} title="লগআউট" aria-label="লগআউট">
            <Icon name="logout" />
          </button>
        </header>
        <UpdateBanner />
        <ConnectBanner />
        <main className="w-full max-w-[1400px] flex-1 p-3 md:p-6 print:max-w-none print:p-0">
          <Suspense fallback={<Loading />}>
            {!View ? (
              <Empty title="পেজটি পাওয়া যায়নি">
                <a href={href("/")}>ড্যাশবোর্ডে ফিরে যান</a>
              </Empty>
            ) : !allowed ? (
              <Empty title="এই অংশে প্রবেশের অনুমতি নেই">
                আপনার ভূমিকা: {roleName}। অনুমতির জন্য অ্যাডমিনের সাথে যোগাযোগ করুন।
              </Empty>
            ) : (
              <View key={route.path} />
            )}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
