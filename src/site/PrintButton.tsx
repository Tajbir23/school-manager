"use client";

export function PrintButton({ label = "প্রিন্ট করুন" }: { label?: string }) {
  return (
    <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
      {label}
    </button>
  );
}
