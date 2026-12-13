"use client";

import { useEffect, useState } from "react";
import { bnDigits } from "@/lib/bn";
import { siteContent } from "@/lib/site";
import type { SiteContent, SiteSection } from "@/lib/types";
import { getApiUrl, getCloud } from "../cloud";
import { useApp } from "../context";
import { useSchool, useSyncState } from "../hooks";
import { newId } from "../ids";
import { compressImage } from "../image";
import { openExternal } from "../platform";
import { save } from "../repo";
import { href } from "../router";
import { Button, Card, Checkbox, Empty, Field, Input, Loading, PageHeader, Textarea, errorText, useUi } from "../ui";

const SECTION_IDEAS = ["স্কুলের ইতিহাস", "ভর্তি তথ্য", "সুযোগ-সুবিধা", "সহশিক্ষা কার্যক্রম", "পোশাক ও নিয়মাবলি"];

export default function Website() {
  const school = useSchool();
  if (school === undefined) return <Loading />;
  if (!school) return <Empty title="আগে সেটিংসে স্কুলের তথ্য দিন" />;
  return <WebsiteForm initial={siteContent(school)} headName={school.headName} headTitle={school.headTitle} />;
}

function WebsiteForm({ initial, headName, headTitle }: { initial: SiteContent; headName: string; headTitle: string }) {
  const { can } = useApp();
  const { toast } = useUi();
  const sync = useSyncState();
  const [f, setF] = useState<SiteContent>(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [busy, setBusy] = useState(false);
  const [site, setSite] = useState<{ url: string; cloud: boolean } | null>(null);
  const dirty = JSON.stringify(f) !== saved;

  useEffect(() => {
    void Promise.all([getApiUrl(), getCloud()]).then(([url, cloud]) => setSite({ url, cloud: !!cloud }));
  }, [sync.status]);

  // Warn before leaving with unsaved text (closing the window / reloading).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof SiteContent>(k: K, v: SiteContent[K]) => setF((p) => ({ ...p, [k]: v }));
  const setSection = (id: string, patch: Partial<SiteSection>) => set("sections", f.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const move = (i: number, d: -1 | 1) => {
    const next = f.sections.slice();
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    set("sections", next);
  };

  async function submit() {
    if (f.mapUrl && !/^https?:\/\//i.test(f.mapUrl.trim())) return toast("মানচিত্রের লিংক https:// দিয়ে শুরু হতে হবে", "error");
    setBusy(true);
    try {
      const clean: SiteContent = {
        ...f,
        motto: f.motto.trim(),
        about: f.about.trim(),
        headMessage: f.headMessage.trim(),
        officeHours: f.officeHours.trim(),
        mapUrl: f.mapUrl.trim(),
        sections: f.sections.map((s) => ({ ...s, title: s.title.trim(), body: s.body.trim() })).filter((s) => s.title || s.body),
      };
      await save("school", { id: "school", site: clean });
      setF(clean);
      setSaved(JSON.stringify(clean));
      toast(site?.cloud ? "সংরক্ষণ হয়েছে — ক্লাউডে ব্যাকআপ হলেই ওয়েবসাইটে দেখা যাবে" : "সংরক্ষণ হয়েছে");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="ওয়েবসাইট"
        subtitle="স্কুলের ওয়েবসাইটে সবাই যা দেখবে — পরিচিতি, বাণী, নোটিশ, শিক্ষকমণ্ডলী ও ফলাফল"
        actions={
          <>
            {site?.url && site.cloud && <Button onClick={() => void openExternal(site.url)}>ওয়েবসাইট দেখুন</Button>}
            <Button variant="primary" busy={busy} disabled={!dirty} onClick={() => void submit()}>
              {dirty ? "সংরক্ষণ" : "সংরক্ষিত"}
            </Button>
          </>
        }
      />

      {site && !site.cloud && (
        <div className="mb-4 rounded border border-gold-500/60 bg-[#fdf6e3] p-3 text-sm">
          ওয়েবসাইট তথ্য নেয় ক্লাউড সার্ভার থেকে। এখানকার পরিবর্তন ওয়েবসাইটে দেখাতে{" "}
          {can("settings") ? <a href={href("/settings", { tab: "cloud" })}>সেটিংস → ক্লাউড ব্যাকআপ</a> : "ক্লাউড ব্যাকআপ"} চালু করুন।
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="হোমপেজ">
          <div className="grid gap-3">
            <Field label="নীতিবাক্য / স্লোগান" hint="নামের নিচে বড় করে দেখাবে">
              <Input value={f.motto} onChange={(e) => set("motto", e.target.value)} maxLength={300} />
            </Field>
            <Field label="স্কুলের পরিচিতি">
              <Textarea rows={7} value={f.about} onChange={(e) => set("about", e.target.value)} />
            </Field>
          </div>
        </Card>

        <Card title={`${headTitle || "প্রতিষ্ঠান প্রধান"}ের বাণী`}>
          <div className="grid gap-3">
            <div className="flex items-center gap-3">
              {f.headPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f.headPhoto} alt="" className="h-20 w-16 rounded border border-line object-cover" />
              ) : (
                <span className="flex h-20 w-16 items-center justify-center rounded border border-dashed border-line text-xs text-muted">ছবি</span>
              )}
              <div className="text-sm">
                <p className="font-medium">{headName || "নাম দেওয়া হয়নি"}</p>
                <p className="text-xs text-muted">নাম ও পদবি: সেটিংস → স্কুলের তথ্য</p>
                <div className="mt-2 flex gap-2">
                  <label className="btn btn-secondary btn-sm cursor-pointer">
                    ছবি নির্বাচন
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) void compressImage(file, 360, 0.85).then((photo) => set("headPhoto", photo), (err) => toast(errorText(err), "error"));
                      }}
                    />
                  </label>
                  {f.headPhoto && (
                    <Button size="sm" variant="ghost" onClick={() => set("headPhoto", "")}>
                      সরান
                    </Button>
                  )}
                </div>
              </div>
            </div>
            <Field label="বাণী">
              <Textarea rows={6} value={f.headMessage} onChange={(e) => set("headMessage", e.target.value)} placeholder="খালি রাখলে ওয়েবসাইটে এই অংশ দেখাবে না" />
            </Field>
          </div>
        </Card>

        <Card
          title="অন্যান্য অংশ"
          className="lg:col-span-2"
          actions={
            <Button size="sm" onClick={() => set("sections", [...f.sections, { id: newId(), title: SECTION_IDEAS.find((t) => !f.sections.some((s) => s.title === t)) ?? "", body: "" }])}>
              নতুন অংশ যোগ করুন
            </Button>
          }
        >
          {f.sections.length === 0 ? (
            <p className="text-sm text-muted">ইতিহাস, ভর্তি তথ্য, সুযোগ-সুবিধা — যেকোনো বিষয়ে শিরোনাম ও লেখা দিয়ে অংশ যোগ করুন। হোমপেজে এই ক্রমে দেখাবে।</p>
          ) : (
            <div className="grid gap-3">
              {f.sections.map((s, i) => (
                <div key={s.id} className="rounded border border-line p-3">
                  <div className="flex flex-wrap items-end gap-2">
                    <Field label={`শিরোনাম ${bnDigits(i + 1)}`} className="min-w-48 flex-1">
                      <Input value={s.title} onChange={(e) => setSection(s.id, { title: e.target.value })} maxLength={200} />
                    </Field>
                    <div className="flex gap-1 pb-0.5">
                      <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label="উপরে">
                        ↑
                      </Button>
                      <Button size="sm" variant="ghost" disabled={i === f.sections.length - 1} onClick={() => move(i, 1)} aria-label="নিচে">
                        ↓
                      </Button>
                      <Button size="sm" variant="ghost" className="text-accent-600" onClick={() => set("sections", f.sections.filter((x) => x.id !== s.id))}>
                        মুছুন
                      </Button>
                    </div>
                  </div>
                  <Textarea className="mt-2" rows={4} value={s.body} onChange={(e) => setSection(s.id, { body: e.target.value })} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="যোগাযোগ">
          <div className="grid gap-3">
            <Field label="অফিস সময়" hint="যেমন: শনি–বৃহস্পতি, সকাল ৯টা – বিকাল ৪টা">
              <Input value={f.officeHours} onChange={(e) => set("officeHours", e.target.value)} maxLength={300} />
            </Field>
            <Field label="মানচিত্রের লিংক" hint="Google Maps-এ স্কুলের অবস্থান খুলে Share → Copy link">
              <Input value={f.mapUrl} onChange={(e) => set("mapUrl", e.target.value)} placeholder="https://maps.app.goo.gl/..." inputMode="url" />
            </Field>
            <p className="text-xs text-muted">ঠিকানা, ফোন, ইমেইল ও লোগো: সেটিংস → স্কুলের তথ্য।</p>
          </div>
        </Card>

        <Card title="ওয়েবসাইটে যা দেখানো হবে">
          <div className="grid gap-2.5">
            <Checkbox label="শিক্ষার্থী, শিক্ষক ও শ্রেণির সংখ্যা" checked={f.showStats} onChange={(v) => set("showStats", v)} />
            <Checkbox label="নোটিশ বোর্ড (শুধু “ওয়েবসাইটে দেখান” চিহ্নিত নোটিশ)" checked={f.showNotices} onChange={(v) => set("showNotices", v)} />
            <Checkbox label="শিক্ষকমণ্ডলী — নাম, পদবি, বিষয়, যোগ্যতা ও ছবি" checked={f.showTeachers} onChange={(v) => set("showTeachers", v)} />
            <Checkbox label="ফলাফল — শিক্ষার্থীরা রোল ও আইডি দিয়ে প্রকাশিত পরীক্ষার ফলাফল দেখবে" checked={f.showResults} onChange={(v) => set("showResults", v)} />
          </div>
          <p className="mt-3 text-xs text-muted">
            শিক্ষার্থীর ব্যক্তিগত তথ্য, ফোন নম্বর, বেতন বা হিসাব কখনো ওয়েবসাইটে দেখানো হয় না। কোন পরীক্ষার ফলাফল দেখা যাবে তা ঠিক করুন{" "}
            {can("examsManage") ? <a href={href("/exams")}>পরীক্ষা ও ফলাফল</a> : "পরীক্ষা ও ফলাফল"} পাতা থেকে।
          </p>
        </Card>
      </div>
    </div>
  );
}
