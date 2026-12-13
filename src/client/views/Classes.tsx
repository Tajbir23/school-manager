"use client";

import { useState } from "react";
import { bnDigits, parseNumber } from "@/lib/bn";
import type { ClassRoom, Subject } from "@/lib/types";
import { getDb } from "../db";
import { useClasses, useSubjects } from "../hooks";
import { Icon } from "../icons";
import { remove, save, saveMany } from "../repo";
import { defaultSubjectNames } from "../seed";
import { Button, Card, Checkbox, Empty, Field, Input, Loading, Modal, PageHeader, cn, errorText, useUi } from "../ui";

export default function Classes() {
  const classes = useClasses();
  const [selected, setSelected] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ id?: string; name: string; order: string; sections: string } | null>(null);
  const { toast, confirm } = useUi();

  if (!classes) return <Loading />;
  const current = classes.find((c) => c.id === selected) ?? classes[0];

  async function saveClass() {
    if (!edit) return;
    const name = edit.name.trim();
    if (!name) return toast("শ্রেণির নাম দিন", "error");
    const sections = edit.sections
      .split(/[,،\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const unique = [...new Set(sections)];
    try {
      const id = await save("classes", { id: edit.id, name, order: parseNumber(edit.order) || classes!.length + 1, sections: unique.length ? unique : ["ক"] });
      setSelected(id);
      setEdit(null);
      toast("সংরক্ষণ হয়েছে");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  async function deleteClass(c: ClassRoom) {
    const count = await getDb().students.where("classId").equals(c.id).filter((s) => !s.deleted).count();
    if (count > 0) return toast(`এই শ্রেণিতে ${bnDigits(count)} জন শিক্ষার্থী আছে — আগে তাদের অন্য শ্রেণিতে নিন`, "error");
    if (!(await confirm({ title: "শ্রেণি মুছবেন?", message: `${c.name} এবং এর বিষয়গুলো মুছে যাবে।`, danger: true, confirmLabel: "মুছুন" }))) return;
    const subjects = await getDb().subjects.where("classId").equals(c.id).toArray();
    for (const s of subjects) await remove("subjects", s.id);
    await remove("classes", c.id);
    setSelected(null);
    toast("মুছে ফেলা হয়েছে");
  }

  return (
    <div>
      <PageHeader
        title="শ্রেণি ও বিষয়"
        subtitle="শ্রেণি, শাখা এবং প্রতিটি শ্রেণির বিষয় ও পূর্ণমান"
        actions={
          <Button variant="primary" onClick={() => setEdit({ name: "", order: String(classes.length + 1), sections: "ক" })}>
            <Icon name="plus" className="h-4 w-4" />
            নতুন শ্রেণি
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Card title="শ্রেণিসমূহ" bodyClassName="p-0">
          {classes.length === 0 ? (
            <div className="p-4">
              <Empty title="কোনো শ্রেণি নেই" />
            </div>
          ) : (
            <ul>
              {classes.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(c.id)}
                    className={cn("flex w-full items-center justify-between border-b border-line px-4 py-2.5 text-left last:border-0", current?.id === c.id ? "bg-brand-50 font-semibold text-brand-900" : "hover:bg-[#fafaf6]")}
                  >
                    <span>{c.name}</span>
                    <span className="text-xs text-muted">শাখা: {c.sections.join(", ")}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {current ? (
          <div className="space-y-4">
            <Card
              title={current.name}
              actions={
                <>
                  <Button size="sm" onClick={() => setEdit({ id: current.id, name: current.name, order: String(current.order), sections: current.sections.join(", ") })}>
                    শ্রেণি এডিট
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => void deleteClass(current)}>
                    মুছুন
                  </Button>
                </>
              }
            >
              <p className="text-sm">
                শাখা: <b>{current.sections.join(", ")}</b> · ক্রম: {bnDigits(current.order)}
              </p>
            </Card>
            <SubjectsCard cls={current} />
          </div>
        ) : (
          <Empty title="একটি শ্রেণি নির্বাচন করুন" />
        )}
      </div>
      <Modal
        open={!!edit}
        title={edit?.id ? "শ্রেণি এডিট" : "নতুন শ্রেণি"}
        onClose={() => setEdit(null)}
        footer={
          <>
            <Button onClick={() => setEdit(null)}>বাতিল</Button>
            <Button variant="primary" onClick={() => void saveClass()}>
              সংরক্ষণ
            </Button>
          </>
        }
      >
        {edit && (
          <div className="grid gap-3">
            <Field label="শ্রেণির নাম" required>
              <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus />
            </Field>
            <Field label="শাখা (কমা দিয়ে আলাদা করুন)" hint="যেমন: ক, খ, গ অথবা Morning, Day">
              <Input value={edit.sections} onChange={(e) => setEdit({ ...edit, sections: e.target.value })} />
            </Field>
            <Field label="ক্রম (তালিকায় অবস্থান)">
              <Input value={edit.order} onChange={(e) => setEdit({ ...edit, order: e.target.value })} inputMode="numeric" />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

type SubForm = { id?: string; name: string; code: string; fullMarks: string; passMarks: string; optional: boolean; order: string };

function SubjectsCard({ cls }: { cls: ClassRoom }) {
  const subjects = useSubjects(cls.id);
  const [edit, setEdit] = useState<SubForm | null>(null);
  const { toast, confirm } = useUi();

  async function submit() {
    if (!edit) return;
    const fullMarks = parseNumber(edit.fullMarks);
    const passMarks = parseNumber(edit.passMarks);
    if (!edit.name.trim()) return toast("বিষয়ের নাম দিন", "error");
    if (!(fullMarks > 0)) return toast("সঠিক পূর্ণমান দিন", "error");
    if (!(passMarks >= 0 && passMarks <= fullMarks)) return toast("পাস নম্বর পূর্ণমানের চেয়ে বেশি হতে পারে না", "error");
    await save("subjects", { id: edit.id, classId: cls.id, name: edit.name.trim(), code: edit.code.trim(), fullMarks, passMarks, optional: edit.optional, order: parseNumber(edit.order) || (subjects?.length ?? 0) + 1 });
    setEdit(null);
    toast("সংরক্ষণ হয়েছে");
  }

  async function addDefaults() {
    const existing = new Set((subjects ?? []).map((s) => s.name));
    const names = defaultSubjectNames(cls.id).filter((n) => !existing.has(n));
    if (names.length === 0) return toast("সব সাধারণ বিষয় আগেই যোগ আছে", "info");
    const start = subjects?.length ?? 0;
    await saveMany(
      "subjects",
      names.map((name, i) => ({ classId: cls.id, name, code: String(101 + start + i), fullMarks: 100, passMarks: 33, optional: false, order: start + i + 1 })),
    );
    toast(`${bnDigits(names.length)}টি বিষয় যোগ হয়েছে`);
  }

  async function del(s: Subject) {
    if (!(await confirm({ title: "বিষয় মুছবেন?", message: `${s.name} মুছে যাবে। এই বিষয়ের পুরনো নম্বর ফলাফলে আর দেখাবে না।`, danger: true, confirmLabel: "মুছুন" }))) return;
    await remove("subjects", s.id);
  }

  return (
    <Card
      title="বিষয়সমূহ"
      bodyClassName="p-0 overflow-x-auto"
      actions={
        <>
          <Button size="sm" onClick={() => void addDefaults()}>
            সাধারণ বিষয় যোগ
          </Button>
          <Button size="sm" variant="primary" onClick={() => setEdit({ name: "", code: "", fullMarks: "100", passMarks: "33", optional: false, order: String((subjects?.length ?? 0) + 1) })}>
            নতুন বিষয়
          </Button>
        </>
      }
    >
      {!subjects ? (
        <Loading />
      ) : subjects.length === 0 ? (
        <div className="p-4">
          <Empty title="কোনো বিষয় নেই" />
        </div>
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>ক্রম</th>
              <th>বিষয়</th>
              <th>কোড</th>
              <th className="text-right">পূর্ণমান</th>
              <th className="text-right">পাস নম্বর</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((s) => (
              <tr key={s.id}>
                <td>{bnDigits(s.order)}</td>
                <td className="font-medium">
                  {s.name}
                  {s.optional && <span className="badge ml-2 bg-gold-500/15 text-[#7a5a00]">৪র্থ বিষয়</span>}
                </td>
                <td>{s.code}</td>
                <td className="text-right">{bnDigits(s.fullMarks)}</td>
                <td className="text-right">{bnDigits(s.passMarks)}</td>
                <td className="text-right whitespace-nowrap">
                  <Button size="sm" variant="ghost" onClick={() => setEdit({ id: s.id, name: s.name, code: s.code, fullMarks: String(s.fullMarks), passMarks: String(s.passMarks), optional: s.optional, order: String(s.order) })}>
                    এডিট
                  </Button>
                  <Button size="sm" variant="ghost" className="text-accent-600" onClick={() => void del(s)}>
                    মুছুন
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Modal
        open={!!edit}
        title={edit?.id ? "বিষয় এডিট" : "নতুন বিষয়"}
        onClose={() => setEdit(null)}
        footer={
          <>
            <Button onClick={() => setEdit(null)}>বাতিল</Button>
            <Button variant="primary" onClick={() => void submit()}>
              সংরক্ষণ
            </Button>
          </>
        }
      >
        {edit && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="বিষয়ের নাম" required className="sm:col-span-2">
              <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus />
            </Field>
            <Field label="কোড">
              <Input value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value })} />
            </Field>
            <Field label="ক্রম">
              <Input value={edit.order} onChange={(e) => setEdit({ ...edit, order: e.target.value })} inputMode="numeric" />
            </Field>
            <Field label="পূর্ণমান">
              <Input value={edit.fullMarks} onChange={(e) => setEdit({ ...edit, fullMarks: e.target.value })} inputMode="numeric" />
            </Field>
            <Field label="পাস নম্বর">
              <Input value={edit.passMarks} onChange={(e) => setEdit({ ...edit, passMarks: e.target.value })} inputMode="numeric" />
            </Field>
            <div className="sm:col-span-2">
              <Checkbox label="৪র্থ / ঐচ্ছিক বিষয় (GPA তে শুধু ২ এর বেশি পয়েন্ট যোগ হবে)" checked={edit.optional} onChange={(v) => setEdit({ ...edit, optional: v })} />
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}
