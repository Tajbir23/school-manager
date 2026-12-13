"use client";

import type { ReactNode } from "react";
import { SCHOOL, SCHOOL_LOGO } from "@/lib/school";
import type { School } from "@/lib/types";
import { Icon } from "./icons";
import { printPage } from "./platform";
import { Button, useUi } from "./ui";

/** School letterhead used on every printed document. */
export function PrintHeader({ school, title, subtitle, compact }: { school: School | null | undefined; title?: ReactNode; subtitle?: ReactNode; compact?: boolean }) {
  return (
    <div className={compact ? "mb-2 text-center" : "mb-4 border-b-2 border-brand-800 pb-2 text-center"}>
      <div className="flex items-center justify-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={school?.logo || SCHOOL_LOGO} alt="" className={compact ? "h-9 w-9 object-contain" : "h-14 w-14 object-contain"} />
        <div>
          <p className={compact ? "text-base font-bold text-brand-900" : "text-xl font-bold text-brand-900"}>{school?.name || SCHOOL.name}</p>
          {school?.address && <p className="text-xs">{school.address}</p>}
          {!compact && (school?.eiin || school?.phone) && (
            <p className="text-xs">
              {school?.eiin && <>EIIN: {school.eiin}</>}
              {school?.eiin && school?.phone && " · "}
              {school?.phone && <>ফোন: {school.phone}</>}
            </p>
          )}
        </div>
      </div>
      {title && <p className={compact ? "mt-1 text-sm font-semibold" : "mt-2 inline-block rounded border border-brand-800 px-4 py-0.5 text-base font-semibold"}>{title}</p>}
      {subtitle && <p className="mt-1 text-xs">{subtitle}</p>}
    </div>
  );
}

export function PrintButton({ label = "প্রিন্ট", name }: { label?: string; name?: string }) {
  const { toast } = useUi();
  return (
    <Button
      onClick={() =>
        void printPage(name).catch((err: unknown) => {
          toast(`প্রিন্ট করা যায়নি: ${err instanceof Error ? err.message : String(err)}`, "error");
        })
      }
    >
      <Icon name="print" className="h-4 w-4" />
      {label}
    </Button>
  );
}

export function SignatureLine({ label }: { label: string }) {
  return (
    <div className="pt-10 text-center text-xs">
      <div className="mx-auto w-40 border-t border-ink pt-1">{label}</div>
    </div>
  );
}
