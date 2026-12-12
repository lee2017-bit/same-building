"use client";

import { useId, useState } from "react";

export default function CopyField({ label, value, testId }: { label: string; value: string; testId?: string }) {
  const id = useId();
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
  }

  return (
    <div>
      <label htmlFor={id} className="font-semibold text-ink">
        {label}
      </label>
      <div className="mt-1 flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          readOnly
          value={value}
          data-testid={testId}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-lg border border-ink-soft/30 bg-paper px-3 py-2.5 font-mono text-sm text-ink"
        />
        <button type="button" onClick={copy} className="rounded-full bg-dusk-800 px-5 py-2.5 font-semibold text-paper hover:bg-dusk-700">
          {copied === "ok" ? "Copied" : "Copy"}
        </button>
      </div>
      <p aria-live="polite" className="mt-1 text-sm text-ink-soft">
        {copied === "ok" ? "Copied to your clipboard." : copied === "fail" ? "Couldn't copy automatically — select the text and copy it." : ""}
      </p>
    </div>
  );
}
