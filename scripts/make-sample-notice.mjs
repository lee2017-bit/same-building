// Draws public/sample-n1.png: a FICTIONAL rent increase notice for the demo
// (fictional names and address, clearly marked SAMPLE, not the official form).
// The numbers must match SAMPLE_NOTICE in src/components/RentForm.tsx.
//
//   node scripts/make-sample-notice.mjs
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import path from "node:path";

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "sample-n1.png");

const W = 900;
const H = 1160;
const font = "DejaVu Sans, Liberation Sans, Arial, Helvetica, sans-serif";
const serif = "DejaVu Serif, Liberation Serif, Georgia, Times New Roman, serif";

const row = (y, label, value, bold = false) => `
  <text x="80" y="${y}" font-family="${font}" font-size="22" fill="#4a4a4a">${label}</text>
  <rect x="80" y="${y + 12}" width="740" height="46" fill="#ffffff" stroke="#9a9a9a" />
  <text x="96" y="${y + 44}" font-family="${font}" font-size="24" fill="#111" ${bold ? 'font-weight="700"' : ""}>${value}</text>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#f7f4ec" />
  <rect x="40" y="40" width="${W - 80}" height="${H - 80}" fill="#fdfcf8" stroke="#333" stroke-width="2" />

  <text x="${W / 2}" y="132" text-anchor="middle" font-family="${serif}" font-size="38" font-weight="700" fill="#111">Notice of Rent Increase</text>
  <text x="${W / 2}" y="150" text-anchor="middle" font-family="${font}" font-size="17" fill="#555" dy="12">Fictional sample for the Same Building demo — modelled loosely on an Ontario N1</text>
  <line x1="80" y1="176" x2="${W - 80}" y2="176" stroke="#333" stroke-width="1.5" />

  ${row(220, "To (tenant):", "Sam Example")}
  ${row(310, "From (landlord):", "Maple Example Properties Inc.")}
  ${row(400, "Address of the rental unit:", "Unit 5, 88 Cedar Row, Toronto ON")}

  <text x="80" y="520" font-family="${font}" font-size="24" font-weight="700" fill="#111">Rent change</text>
  ${row(550, "Your current rent is:", "$2,150.00 per month", true)}
  ${row(640, "Your new rent will be:", "$2,245.00 per month", true)}
  ${row(730, "Starting on:", "March 1, 2027", true)}
  ${row(820, "This is an increase of:", "$95.00 per month (4.42%)")}

  <text x="80" y="950" font-family="${font}" font-size="19" fill="#555">Signature: Pat Placeholder (agent) · Date: November 20, 2026</text>
  <text x="80" y="985" font-family="${font}" font-size="17" fill="#777">All names, the address and the amounts on this page are made up.</text>

  <g transform="translate(${W - 220} 1022) rotate(-6) scale(0.8)">
    <rect x="-140" y="-40" width="280" height="80" fill="none" stroke="#c0392b" stroke-width="6" opacity="0.7" rx="10" />
    <text x="0" y="22" text-anchor="middle" font-family="${font}" font-size="60" font-weight="700" fill="#c0392b" opacity="0.7" letter-spacing="8">SAMPLE</text>
  </g>
  <rect x="${W - 210}" y="52" width="150" height="34" fill="#c0392b" rx="4" />
  <text x="${W - 135}" y="76" text-anchor="middle" font-family="${font}" font-size="20" font-weight="700" fill="#fff" letter-spacing="3">SAMPLE</text>
  <text x="${W / 2}" y="${H - 56}" text-anchor="middle" font-family="${font}" font-size="20" font-weight="700" fill="#c0392b">SAMPLE — NOT A REAL NOTICE — FICTIONAL DATA</text>
</svg>`;

await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
console.log(`wrote ${out}`);
