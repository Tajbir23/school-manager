"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { bnDigits, isISODate, parseNumber, todayISO } from "@/lib/bn";
import type { ClassRoom, Student } from "@/lib/types";
import { getDb } from "../db";
import { classOptions, sectionOptions, useClasses, useRecord } from "../hooks";
import { compressImage } from "../image";
import { remove, save } from "../repo";
import { navigate, useRoute } from "../router";
import { Button, Card, Empty, Field, Input, Loading, PageHeader, Select, Textarea, errorText, useUi } from "../ui";
import { Avatar } from "./Students";

type Form = Omit<Student, "id" | "updatedAt" | "deleted" | "dirty" | "roll" | "session" | "feeDiscountPct"> & { roll: string; session: string; feeDiscountPct: string };

const EMPTY: Form = {
  studentId: "",
  name: "",
  nameEn: "",
  fatherName: "",
  motherName: "",
  guardianPhone: "",
  dob: "",
  gender: "male",
  religion: "ইসলাম",
  bloodGroup: "",
  birthRegNo: "",
  address: "",
  classId: "",
  section: "",
  roll: "",
  session: String(new Date().getFullYear()),
  admissionDate: todayISO(),
  photo: "",
  status: "active",
  feeDiscountPct: "0",
  notes: "",
};

const RELIGIONS = ["ইসলাম", "হিন্দু", "বৌদ্ধ", "খ্রিস্টান", "অন্যান্য"].map((v) => ({ value: v, label: v }));
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((v) => ({ value: v, label: v }));

/** Next free student id like 20260001 for the session year. */
async function nextStudentId(year: number): Promise<string> {
  const rows = await getDb().students.toArray();
  const prefix = String(year);
  let max = 0;
  for (const s of rows) {
    if (s.studentId?.startsWith(prefix) && s.studentId.length === prefix.length + 4) {
      const n = Number(s.studentId.slice(prefix.length));
      if (Number.isFinite(n)) max = Math.max(max, n);
    }
  }
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

export default function StudentForm() {
  const { query } = useRoute();
  const id = query.get("id");
  const qClass = query.get("class");
  const existing = useRecord("students", id);
  const classes = useClasses();
  const nextId = useLiveQuery(() => (id ? Promise.resolve("") : nextStudentId(Number(EMPTY.session))), [id]);

  if (existing === undefined || !classes || nextId === undefined) return <Loading />;
  if (id && existing === null) return <Empty title="শিক্ষার্থী পাওয়া যায়নি" />;

  let initial: Form;
  if (existing) {
    initial = { ...EMPTY, ...existing, roll: existing.roll ? String(existing.roll) : "", session: String(existing.session || ""), feeDiscountPct: String(existing.feeDiscountPct || 0) };
  } else {
    const classId = (qClass && classes.some((c) => c.id === qClass) ? qClass : classes[0]?.id) ?? "";
    initial = { ...EMPTY, classId, section: classes.find((c) => c.id === classId)?.sections[0] ?? "", studentId: nextId };
  }
  return <StudentFormInner key={id ?? "new"} id={id} initial={initial} classes={classes} />;
}

function StudentFormInner({ id, initial, classes }: { id: string | null; initial: Form; classes: ClassRoom[] }) {
  const { toast, confirm } = useUi();
  const [f, setF] = useState<Form>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const cls = classes.find((c) => c.id === f.classId);

  // Warn about a duplicate roll in the same class/section/session.
  const rollWarning = useLiveQuery(async () => {
    const roll = parseNumber(f.roll);
    if (!f.classId || !(roll > 0)) return "";
    const rows = await getDb().students.where("classId").equals(f.classId).toArray();
    const clash = rows.find((s) => !s.deleted && s.id !== id && s.status === "active" && s.section === f.section && s.roll === roll && String(s.session) === f.session);
    return clash ? `এই রোল ইতিমধ্যে ${clash.name} এর আছে` : "";
  }, [f.classId, f.section, f.roll, f.session, id]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((prev) => ({ ...prev, [k]: v }));

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    try {
      set("photo", await compressImage(file, 300, 0.8));
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  function validate(form: Form): Record<string, string> {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = "নাম দিন";
    if (!form.classId) e.classId = "শ্রেণি নির্বাচন করুন";
    if (form.roll && !(parseNumber(form.roll) > 0)) e.roll = "সঠিক রোল দিন";
    if (form.dob && !isISODate(form.dob)) e.dob = "সঠিক তারিখ দিন";
    if (form.guardianPhone && !/^(\+?88)?0?1[3-9]\d{8}$/.test(form.guardianPhone.replace(/[\s-]/g, "").replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))))) e.guardianPhone = "সঠিক মোবাইল নম্বর দিন (০১XXXXXXXXX)";
    const pct = parseNumber(form.feeDiscountPct || "0");
    if (!(pct >= 0 && pct <= 100)) e.feeDiscountPct = "০ থেকে ১০০ এর মধ্যে দিন";
    if (!(parseNumber(form.session) > 1990)) e.session = "সঠিক সাল দিন";
    return e;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate(f);
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast("ফর্মে কিছু ভুল আছে, লাল লেখা দেখুন", "error");
      return;
    }
    setBusy(true);
    try {
      const savedId = await save("students", {
        id: id ?? undefined,
        ...f,
        name: f.name.trim(),
        nameEn: f.nameEn.trim(),
        roll: f.roll ? parseNumber(f.roll) : 0,
        session: parseNumber(f.session),
        feeDiscountPct: parseNumber(f.feeDiscountPct || "0"),
        guardianPhone: f.guardianPhone.trim(),
      });
      toast("সংরক্ষণ হয়েছে");
      navigate("/students/view", { id: savedId }, true);
    } catch (err) {
      toast(errorText(err), "error");
      setBusy(false);
    }
  }

  async function del() {
    if (!id) return;
    const ok = await confirm({ title: "শিক্ষার্থী মুছবেন?", message: "এই শিক্ষার্থীর প্রোফাইল মুছে যাবে। চলে গেলে মুছে না দিয়ে 'নিষ্ক্রিয়' করাই ভালো — তাহলে পুরনো রসিদ ও ফলাফল ঠিক থাকে।", confirmLabel: "মুছে ফেলুন", danger: true });
    if (!ok) return;
    await remove("students", id);
    toast("মুছে ফেলা হয়েছে");
    navigate("/students", undefined, true);
  }

  return (
    <form onSubmit={submit}>
      <PageHeader
        title={id ? "শিক্ষার্থীর তথ্য এডিট" : "নতুন শিক্ষার্থী ভর্তি"}
        actions={
          <>
            {id && (
              <Button variant="danger" onClick={() => void del()}>
                মুছুন
              </Button>
            )}
            <Button onClick={() => window.history.back()}>বাতিল</Button>
            <Button type="submit" variant="primary" busy={busy}>
              সংরক্ষণ করুন
            </Button>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="একাডেমিক তথ্য" className="lg:col-span-2">
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            <Field label="শ্রেণি" required error={errors.classId}>
              <Select
                value={f.classId}
                onChange={(e) => {
                  const c = classes.find((x) => x.id === e.target.value);
                  setF({ ...f, classId: e.target.value, section: c?.sections[0] ?? "" });
                }}
                options={classOptions(classes)}
                placeholder="নির্বাচন করুন"
              />
            </Field>
            <Field label="শাখা">
              <Select value={f.section} onChange={(e) => set("section", e.target.value)} options={sectionOptions(cls)} placeholder="—" />
            </Field>
            <Field label="রোল" error={errors.roll || rollWarning || undefined}>
              <Input value={f.roll} onChange={(e) => set("roll", e.target.value)} inputMode="numeric" />
            </Field>
            <Field label="শিক্ষার্থী আইডি">
              <Input value={f.studentId} onChange={(e) => set("studentId", e.target.value)} />
            </Field>
            <Field label="সেশন (সাল)" error={errors.session}>
              <Input value={f.session} onChange={(e) => set("session", e.target.value)} inputMode="numeric" />
            </Field>
            <Field label="ভর্তির তারিখ">
              <Input type="date" value={f.admissionDate} onChange={(e) => set("admissionDate", e.target.value)} />
            </Field>
            <Field label="বেতন ছাড় (%)" error={errors.feeDiscountPct} hint="৫০ = হাফ ফ্রি, ১০০ = ফুল ফ্রি">
              <Input value={f.feeDiscountPct} onChange={(e) => set("feeDiscountPct", e.target.value)} inputMode="numeric" />
            </Field>
            <Field label="অবস্থা">
              <Select
                value={f.status}
                onChange={(e) => set("status", e.target.value as Form["status"])}
                options={[
                  { value: "active", label: "সক্রিয়" },
                  { value: "inactive", label: "নিষ্ক্রিয় / চলে গেছে" },
                ]}
              />
            </Field>
          </div>
        </Card>
        <Card title="ছবি">
          <div className="flex flex-col items-center gap-3">
            <Avatar s={{ photo: f.photo, name: f.name }} size="h-28 w-28" />
            <label className="btn btn-secondary cursor-pointer">
              ছবি নির্বাচন
              <input type="file" accept="image/*" className="hidden" onChange={(e) => void onPhoto(e.target.files?.[0])} />
            </label>
            {f.photo && (
              <Button size="sm" variant="ghost" onClick={() => set("photo", "")}>
                ছবি সরান
              </Button>
            )}
          </div>
        </Card>
        <Card title="ব্যক্তিগত তথ্য" className="lg:col-span-3">
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            <Field label="নাম (বাংলায়)" required error={errors.name}>
              <Input value={f.name} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field label="Name (English)">
              <Input value={f.nameEn} onChange={(e) => set("nameEn", e.target.value)} />
            </Field>
            <Field label="জন্ম তারিখ" error={errors.dob}>
              <Input type="date" value={f.dob} onChange={(e) => set("dob", e.target.value)} />
            </Field>
            <Field label="পিতার নাম">
              <Input value={f.fatherName} onChange={(e) => set("fatherName", e.target.value)} />
            </Field>
            <Field label="মাতার নাম">
              <Input value={f.motherName} onChange={(e) => set("motherName", e.target.value)} />
            </Field>
            <Field label="অভিভাবকের মোবাইল" error={errors.guardianPhone}>
              <Input value={f.guardianPhone} onChange={(e) => set("guardianPhone", e.target.value)} inputMode="tel" placeholder="01XXXXXXXXX" />
            </Field>
            <Field label="লিঙ্গ">
              <Select
                value={f.gender}
                onChange={(e) => set("gender", e.target.value as Form["gender"])}
                options={[
                  { value: "male", label: "ছেলে" },
                  { value: "female", label: "মেয়ে" },
                  { value: "other", label: "অন্যান্য" },
                ]}
              />
            </Field>
            <Field label="ধর্ম">
              <Select value={f.religion} onChange={(e) => set("religion", e.target.value)} options={RELIGIONS} />
            </Field>
            <Field label="রক্তের গ্রুপ">
              <Select value={f.bloodGroup} onChange={(e) => set("bloodGroup", e.target.value)} options={BLOOD} placeholder="—" />
            </Field>
            <Field label="জন্ম নিবন্ধন নম্বর">
              <Input value={f.birthRegNo} onChange={(e) => set("birthRegNo", e.target.value)} inputMode="numeric" />
            </Field>
            <Field label="ঠিকানা" className="sm:col-span-2">
              <Input value={f.address} onChange={(e) => set("address", e.target.value)} />
            </Field>
            <Field label="মন্তব্য" className="sm:col-span-2 md:col-span-3">
              <Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} rows={2} />
            </Field>
          </div>
        </Card>
      </div>
      <p className="mt-3 text-xs text-muted">আইডি {bnDigits(f.studentId)} · সব তথ্য এই ডিভাইসে সংরক্ষিত হয় এবং ইন্টারনেট পেলে ক্লাউডে ব্যাকআপ হয়।</p>
    </form>
  );
}
