"use client";

import { useId, useRef, useState } from "react";
import { checkRentInput } from "@/lib/format";
import type { NoticeReading } from "@/lib/types";

/** The numbers printed on public/sample-n1.png (a fictional notice). */
export const SAMPLE_NOTICE = { current_rent: 2150, new_rent: 2245, effective_date: "2027-03-01" };

type Props = {
  submitLabel: string;
  busyLabel: string;
  onSubmit: (v: { current: number; next: number; bedrooms: number }) => Promise<void>;
  /** Demo: offer "Use a sample N1 notice". */
  offerSample?: boolean;
  /** Offer reading a photo of the notice. */
  offerPhoto?: boolean;
  disabled?: boolean;
};

/** After this long, stop waiting for the notice reader and let the visitor carry on. */
const READ_TIMEOUT_MS = 20_000;

type ReadResult = { ok: true; reading: NoticeReading } | { ok: false; status: number; message: string };

async function readNotice(file: Blob, name: string): Promise<ReadResult> {
  const fd = new FormData();
  fd.append("file", file, name);
  try {
    const res = await fetch("/api/read-notice", { method: "POST", body: fd, signal: AbortSignal.timeout(READ_TIMEOUT_MS) });
    const body = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, reading: body as NoticeReading };
    return { ok: false, status: res.status, message: (body as { error?: string }).error ?? "We couldn't read that notice." };
  } catch {
    return { ok: false, status: 0, message: "We can't reach the server right now." };
  }
}

export default function RentForm({ submitLabel, busyLabel, onSubmit, offerSample, offerPhoto, disabled }: Props) {
  const id = useId();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [bedrooms, setBedrooms] = useState("");
  // One message per field, so every problem is shown under its own field at once.
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"current" | "next" | "bedrooms", string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<"idle" | "reading">("idle");
  const [readNote, setReadNote] = useState<{ tone: "info" | "warn"; text: string } | null>(null);
  // The button was pressed while the sample notice was still being read: submit when it's done.
  const submitAfterSample = useRef(false);
  const [queued, setQueued] = useState(false);
  const readingSample = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const currentRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLInputElement>(null);
  const bedroomsRef = useRef<HTMLSelectElement>(null);

  function fill(r: NoticeReading) {
    if (r.current_rent != null) setCurrent(String(r.current_rent));
    if (r.new_rent != null) setNext(String(r.new_rent));
    setFieldErrors({});
  }

  async function handlePhoto(file: File) {
    setReadNote(null);
    setReading("reading");
    const r = await readNotice(file, file.name);
    setReading("idle");
    if (fileRef.current) fileRef.current.value = "";
    if (r.ok) {
      fill(r.reading);
      const missing = r.reading.current_rent == null || r.reading.new_rent == null;
      setReadNote({
        tone: missing ? "warn" : "info",
        text: missing
          ? "We could read only part of the notice. Please fill in the missing numbers."
          : `Read from your photo${r.reading.effective_date ? ` (takes effect ${r.reading.effective_date})` : ""}. Please check the numbers against your notice. The photo was not kept.`,
      });
    } else {
      setReadNote({ tone: "warn", text: `${r.message} Please type the numbers from your notice instead.` });
    }
  }

  async function handleSample() {
    setReadNote(null);
    setReading("reading");
    readingSample.current = true;
    let r: ReadResult;
    try {
      const img = await fetch("/sample-n1.png");
      if (!img.ok) throw new Error("no sample");
      r = await readNotice(await img.blob(), "sample-n1.png");
    } catch {
      r = { ok: false, status: 0, message: "" };
    }
    const wasRead = r.ok && r.reading.current_rent != null && r.reading.new_rent != null;
    const values = r.ok && wasRead ? r.reading : SAMPLE_NOTICE;
    const beds = bedroomsRef.current?.value || "1";
    const go = submitAfterSample.current;
    submitAfterSample.current = false;
    readingSample.current = false;
    setQueued(false);
    setReading("idle");
    setBedrooms(beds);
    fill(values);
    setReadNote({
      tone: "info",
      text: wasRead
        ? `Read from the sample notice by the notice reader (Amazon Bedrock).${go ? "" : " Check the numbers, then press the button."}`
        : "The notice reader isn't available right now, so we filled in the numbers printed on the sample notice instead.",
    });
    if (go) await send(String(values.current_rent), String(values.new_rent), beds);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (reading === "reading") {
      // The sample's numbers are known to be right, so the press can be kept. Numbers read from
      // someone's own photo must be checked by them first.
      if (readingSample.current) {
        submitAfterSample.current = true;
        setQueued(true);
      } else {
        setReadNote({ tone: "info", text: "Still reading your photo. Check the numbers when they appear, then press the button." });
      }
      return;
    }
    await send(current, next, bedrooms);
  }

  async function send(current: string, next: string, bedrooms: string) {
    setFormError(null);
    const check = checkRentInput(current, next);
    const errors = { ...(check.ok ? {} : check.errors), ...(bedrooms === "" ? { bedrooms: "Please choose the number of bedrooms." } : {}) };
    setFieldErrors(errors);
    if (!check.ok || bedrooms === "") {
      // Focus the first field with a problem; each message stays under its own field.
      (errors.current ? currentRef : errors.next ? nextRef : bedroomsRef).current?.focus();
      return;
    }
    setBusy(true);
    try {
      await onSubmit({ current: check.current, next: check.next, bedrooms: Number(bedrooms) });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const err = (f: "current" | "next" | "bedrooms") => fieldErrors[f] ?? null;
  const inputCls =
    "mt-1 block w-full rounded-lg border border-ink-soft/30 bg-white px-3 py-2.5 text-lg text-ink shadow-inner focus:border-brick-500 aria-[invalid=true]:border-brick-600";

  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-describedby={`${id}-privacy`}>
      {(offerSample || offerPhoto) && (
        <div className="flex flex-wrap gap-2">
          {offerSample && (
            <button
              type="button"
              onClick={handleSample}
              disabled={reading === "reading" || busy || disabled}
              className="rounded-full border border-brick-500 px-4 py-2 text-sm font-semibold text-brick-700 hover:bg-brick-500/10 disabled:opacity-50"
            >
              Use a sample N1 notice
            </button>
          )}
          {offerPhoto && (
            <label className="inline-flex cursor-pointer items-center rounded-full border border-ink-soft/40 px-4 py-2 text-sm font-semibold text-ink hover:bg-paper-2 has-[:disabled]:opacity-50">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                disabled={reading === "reading" || busy || disabled}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handlePhoto(f);
                }}
              />
              Read numbers from a photo of my notice (optional)
            </label>
          )}
        </div>
      )}
      {reading === "reading" && (
        <p role="status" className="text-sm text-ink-soft">
          {queued ? "Reading the notice, then using its numbers…" : "Reading the notice…"}
        </p>
      )}
      {readNote && (
        <p role="status" className={`rounded-lg p-3 text-sm ${readNote.tone === "warn" ? "bg-glow-200/60 text-ink" : "bg-moss-50 text-ink"}`}>
          {readNote.text}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-current`} className="font-semibold text-ink">
            Current rent <span className="font-normal text-ink-soft">(per month)</span>
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 mt-0.5 -translate-y-1/2 text-lg text-ink-soft">$</span>
            <input
              ref={currentRef}
              id={`${id}-current`}
              name="current_rent"
              inputMode="decimal"
              autoComplete="off"
              placeholder="2150"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              aria-invalid={!!err("current")}
              aria-describedby={err("current") ? `${id}-current-err` : undefined}
              className={`${inputCls} pl-7`}
            />
          </div>
          {err("current") && (
            <p id={`${id}-current-err`} className="mt-1 text-sm text-brick-700" data-testid="current-rent-error">
              {err("current")}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={`${id}-next`} className="font-semibold text-ink">
            New rent <span className="font-normal text-ink-soft">(from your N1 notice)</span>
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 mt-0.5 -translate-y-1/2 text-lg text-ink-soft">$</span>
            <input
              ref={nextRef}
              id={`${id}-next`}
              name="new_rent"
              inputMode="decimal"
              autoComplete="off"
              placeholder="2195"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              aria-invalid={!!err("next")}
              aria-describedby={err("next") ? `${id}-next-err` : undefined}
              className={`${inputCls} pl-7`}
            />
          </div>
          {err("next") && (
            <p id={`${id}-next-err`} className="mt-1 text-sm text-brick-700" data-testid="new-rent-error">
              {err("next")}
            </p>
          )}
        </div>
      </div>

      <div>
        <label htmlFor={`${id}-bed`} className="font-semibold text-ink">
          Bedrooms
        </label>
        <select
          ref={bedroomsRef}
          id={`${id}-bed`}
          name="bedrooms"
          value={bedrooms}
          onChange={(e) => setBedrooms(e.target.value)}
          aria-invalid={!!err("bedrooms")}
          aria-describedby={err("bedrooms") ? `${id}-bed-err` : undefined}
          className={inputCls}
        >
          <option value="">Choose…</option>
          <option value="0">Studio</option>
          <option value="1">1 bedroom</option>
          <option value="2">2 bedrooms</option>
          <option value="3">3 bedrooms</option>
          <option value="4">4 bedrooms</option>
          <option value="5">5 or more</option>
        </select>
        {err("bedrooms") && (
          <p id={`${id}-bed-err`} className="mt-1 text-sm text-brick-700" data-testid="bedrooms-error">
            {err("bedrooms")}
          </p>
        )}
      </div>

      {formError && (
        <p role="alert" className="rounded-lg bg-brick-500/10 p-3 text-brick-800">
          {formError}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || disabled}
        className="w-full rounded-full bg-brick-600 px-6 py-3.5 text-lg font-semibold text-white shadow hover:bg-brick-700 disabled:opacity-60 sm:w-auto"
      >
        {busy || queued ? busyLabel : submitLabel}
      </button>
    </form>
  );
}
