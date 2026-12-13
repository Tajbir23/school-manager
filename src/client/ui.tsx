"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

type BtnVariant = "primary" | "secondary" | "danger" | "ghost";

export function Button({
  variant = "secondary",
  size,
  className,
  busy,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm"; busy?: boolean }) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || busy} className={cn("btn", `btn-${variant}`, size === "sm" && "btn-sm", className)}>
      {busy && <Spinner className="h-3.5 w-3.5" />}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cn("inline-block animate-spin rounded-full border-2 border-current border-r-transparent", className ?? "h-5 w-5")} />;
}

export function Field({ label, hint, error, required, className, children }: { label: string; hint?: string; error?: string | null; required?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label className="label">
        {label}
        {required && <span className="text-accent-500"> *</span>}
      </label>
      {children}
      {error ? <p className="mt-1 text-xs text-accent-600">{error}</p> : hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn("input", props.className)} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={cn("input", props.className)} />;
}

export function Select({ options, placeholder, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; placeholder?: string }) {
  return (
    <select {...props} className={cn("input pr-8", props.className)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Checkbox({ label, checked, onChange, disabled }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cn("inline-flex cursor-pointer items-center gap-2 text-sm", disabled && "cursor-not-allowed opacity-60")}>
      <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function Card({ title, actions, className, bodyClassName, children }: { title?: ReactNode; actions?: ReactNode; className?: string; bodyClassName?: string; children: ReactNode }) {
  return (
    <section className={cn("card", className)}>
      {(title || actions) && (
        <div className="card-head">
          <h2 className="card-title">{title}</h2>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="no-print mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
      <div>
        <h1 className="text-xl md:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded border border-dashed border-line bg-white/60 px-4 py-10 text-center">
      <p className="font-medium text-brand-900">{title}</p>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Loading({ label = "লোড হচ্ছে…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-muted">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

export function Stat({ label, value, sub, tone = "brand" }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "brand" | "accent" | "gold" | "ink" }) {
  const bar = { brand: "bg-brand-600", accent: "bg-accent-500", gold: "bg-gold-500", ink: "bg-ink" }[tone];
  return (
    <div className="card relative overflow-hidden p-4 pl-5">
      <span className={cn("absolute inset-y-0 left-0 w-1.5", bar)} />
      <p className="text-[13px] text-muted">{label}</p>
      <p className="mt-0.5 text-2xl font-semibold text-brand-950">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: string }[] }) {
  return (
    <div className="no-print mb-4 flex flex-wrap gap-1 border-b border-line">
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          onClick={() => onChange(it.value)}
          className={cn(
            "-mb-px rounded-t border px-3.5 py-1.5 text-sm",
            value === it.value ? "border-line border-b-white bg-white font-semibold text-brand-800" : "border-transparent text-muted hover:text-brand-800",
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, title, onClose, children, footer, wide }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const titleId = useId();
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-3 pt-[6vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={cn("card w-full shadow-xl", wide ? "max-w-3xl" : "max-w-lg")}>
        <div className="card-head">
          <h2 id={titleId} className="card-title">
            {title}
          </h2>
          <button type="button" onClick={onClose} className="rounded px-2 text-xl leading-none text-muted hover:bg-brand-50" aria-label="বন্ধ করুন">
            ×
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------------- toast + confirm ---------------- */

interface Toast {
  id: number;
  text: string;
  tone: "ok" | "error" | "info";
}

interface ConfirmState {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger: boolean;
  resolve: (v: boolean) => void;
}

interface UiApi {
  toast: (text: string, tone?: Toast["tone"]) => void;
  confirm: (opts: { title: string; message: ReactNode; confirmLabel?: string; danger?: boolean }) => Promise<boolean>;
}

const UiContext = createContext<UiApi | null>(null);

export function UiProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const nextId = useRef(1);

  const toast = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-3), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" ? 6000 : 3200);
  }, []);

  const confirm = useCallback<UiApi["confirm"]>(
    (opts) =>
      new Promise<boolean>((resolve) => {
        setConfirmState({ title: opts.title, message: opts.message, confirmLabel: opts.confirmLabel ?? "হ্যাঁ", danger: opts.danger ?? false, resolve });
      }),
    [],
  );

  const close = (v: boolean) => {
    confirmState?.resolve(v);
    setConfirmState(null);
  };

  return (
    <UiContext.Provider value={{ toast, confirm }}>
      {children}
      <div className="no-print pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-3">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn(
              "pointer-events-auto max-w-md rounded border px-4 py-2 text-sm shadow-lg",
              t.tone === "ok" && "border-brand-700 bg-brand-800 text-white",
              t.tone === "error" && "border-accent-600 bg-accent-500 text-white",
              t.tone === "info" && "border-line bg-white text-ink",
            )}
          >
            {t.text}
          </div>
        ))}
      </div>
      <Modal
        open={!!confirmState}
        title={confirmState?.title ?? ""}
        onClose={() => close(false)}
        footer={
          <>
            <Button onClick={() => close(false)}>বাতিল</Button>
            <Button variant={confirmState?.danger ? "danger" : "primary"} onClick={() => close(true)} autoFocus>
              {confirmState?.confirmLabel}
            </Button>
          </>
        }
      >
        <div className="text-[15px]">{confirmState?.message}</div>
      </Modal>
    </UiContext.Provider>
  );
}

export function useUi(): UiApi {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error("UiProvider missing");
  return ctx;
}

/** Shows a toast for thrown errors. */
export function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
