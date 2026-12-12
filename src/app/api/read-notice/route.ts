// Reads an uploaded photo of an Ontario N1 rent increase notice with Amazon Bedrock
// (Nova Lite, multimodal) and returns { current_rent, new_rent, effective_date }.
//
// - The image is held in memory for this request only. It is never written to disk,
//   a bucket, the database or a log.
// - Rate-limited per IP (in memory, per server instance).
// - Answers 503 with a friendly message when Bedrock isn't configured (local stack, CI),
//   so the UI falls back to typing the numbers.
import { generateText } from "ai";
import { getModel } from "@/lib/ai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024; // under the 6 MB request-body cap of the app's compute
const TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 6;
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  }
  return false;
}

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "unknown").trim();
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

const INSTRUCTIONS = `You read photos of Ontario residential rent increase notices (form N1 or similar).
Return ONLY a JSON object, no prose, with exactly these keys:
{"current_rent": number|null, "new_rent": number|null, "effective_date": "YYYY-MM-DD"|null}
- current_rent: the monthly rent before the increase.
- new_rent: the monthly rent after the increase.
- If the notice shows the new rent and the increase amount but not the current rent, current_rent = new_rent - increase amount.
- effective_date: the date the new rent starts.
- Use plain numbers without currency symbols or commas (2245.5, not "$2,245.50").
- Use null for anything you cannot read with confidence. Do not guess.
- Ignore and never repeat names, addresses or signatures.`;

function toRent(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v.replace(/[$,\s]/g, "")) : typeof v === "number" ? v : NaN;
  if (!Number.isFinite(n) || n < 100 || n > 50000) return null;
  return Math.round(n * 100) / 100;
}

function toDate(v: unknown): string | null {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

export async function POST(req: Request) {
  const model = getModel();
  if (!model) {
    return json(
      { error: "Reading notices from photos isn't available here right now.", code: "notice_reader_unavailable" },
      503,
    );
  }

  if (rateLimited(clientIp(req))) {
    return json({ error: "You've read several notices in a short time. Please wait a few minutes.", code: "rate_limited" }, 429, {
      "Retry-After": String(WINDOW_MS / 1000),
    });
  }

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES + 64 * 1024) return json({ error: "That photo is too large. Please use one under 5 MB." }, 413);

  let file: FormDataEntryValue | null;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return json({ error: "We couldn't read that upload." }, 400);
  }
  if (!(file instanceof Blob)) return json({ error: "Please choose a photo of your notice." }, 400);
  if (file.size > MAX_BYTES) return json({ error: "That photo is too large. Please use one under 5 MB." }, 413);
  if (!TYPES.has(file.type)) return json({ error: "Please use a JPG, PNG or WebP photo." }, 415);

  const bytes = new Uint8Array(await file.arrayBuffer());

  try {
    const { text } = await generateText({
      model,
      instructions: INSTRUCTIONS,
      temperature: 0,
      maxOutputTokens: 200,
      messages: [
        {
          role: "user",
          content: [
            { type: "file", data: bytes, mediaType: file.type },
            { type: "text", text: "Extract the rent numbers and effective date from this notice as JSON." },
          ],
        },
      ],
    });
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return json({ error: "We couldn't find the rent numbers on that notice." }, 422);
    const parsed = JSON.parse(match[0]) as Record<string, unknown>;
    const reading = {
      current_rent: toRent(parsed.current_rent),
      new_rent: toRent(parsed.new_rent),
      effective_date: toDate(parsed.effective_date),
    };
    if (reading.current_rent == null && reading.new_rent == null) {
      return json({ error: "We couldn't find the rent numbers on that notice." }, 422);
    }
    return json(reading);
  } catch (err) {
    // Log the error type only — never the image or the model's answer.
    console.error("read-notice: bedrock call failed:", err instanceof Error ? err.name : "unknown");
    return json({ error: "The notice reader is having trouble right now." }, 502);
  }
}
