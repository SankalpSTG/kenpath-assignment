import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

/**
 * Renders sample documents (quotation, test report, RC, GST invoice, machine photo) as PNG.
 * Every image is stamped "नमुना / SAMPLE" so it can never pass as a real document.
 * Fonts are bundled in apps/api/assets/fonts and wired through a generated fontconfig file,
 * so rendering works in a slim container with no system fonts.
 */

let configured = false;
function configureFonts(): void {
  if (configured) return;
  const fontsDir = resolve(__dirname, "../../assets/fonts");
  const dir = join(tmpdir(), "kya-fontconfig");
  mkdirSync(join(dir, "cache"), { recursive: true });
  const conf = join(dir, "fonts.conf");
  writeFileSync(
    conf,
    `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>${fontsDir}</dir><cachedir>${join(dir, "cache")}</cachedir></fontconfig>`,
  );
  process.env.FONTCONFIG_FILE = conf;
  configured = true;
}

type SharpFn = (input: Buffer) => { png: (o?: { compressionLevel?: number }) => { toBuffer: () => Promise<Buffer> } };
function sharp(): SharpFn {
  configureFonts();
  // Loaded lazily so FONTCONFIG_FILE is set before libvips initialises fontconfig.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("sharp") as SharpFn;
}

const W = 1000;
const H = 1300;
const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inr = (n: number): string => n.toLocaleString("en-IN");
/** DD/MM/YYYY of the IST calendar day (a UTC-midnight calendar date keeps its day). */
export const fmtDate = (x: Date): string => {
  const d = new Date(x.getTime() + 330 * 60_000);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
};

function text(x: number, y: number, s: string, opts: { size?: number; bold?: boolean; anchor?: "start" | "middle" | "end"; fill?: string; mono?: boolean } = {}): string {
  const family = opts.mono ? "Noto Sans Mono" : "Noto Sans, Noto Sans Devanagari";
  return `<text x="${x}" y="${y}" font-family="${family}" font-size="${opts.size ?? 22}" font-weight="${opts.bold ? 700 : 400}" text-anchor="${opts.anchor ?? "start"}" fill="${opts.fill ?? "#1f2937"}">${esc(s)}</text>`;
}

function stamp(): string {
  return `<g transform="translate(${W / 2} ${H / 2}) rotate(-28)" opacity="0.22">
    <rect x="-330" y="-70" width="660" height="140" rx="14" fill="none" stroke="#b91c1c" stroke-width="8"/>
    ${text(0, 24, "नमुना / SAMPLE", { size: 72, bold: true, anchor: "middle", fill: "#b91c1c" })}
  </g>
  ${text(W / 2, H - 24, "Demo document generated for Krishi Yantra Anudan (Kenpath assignment). Not a real document.", { size: 15, anchor: "middle", fill: "#6b7280" })}`;
}

async function toPng(body: string, bg = "#fffdf7"): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="${bg}"/>${body}${stamp()}</svg>`;
  return sharp()(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

function table(x: number, y: number, rows: [string, string][], w = 860): string {
  let out = "";
  rows.forEach(([k, v], i) => {
    const ry = y + i * 46;
    out += `<rect x="${x}" y="${ry}" width="${w}" height="46" fill="${i % 2 ? "#ffffff" : "#f3f4f6"}" stroke="#d1d5db"/>`;
    out += text(x + 14, ry + 30, k, { size: 20, fill: "#4b5563" });
    out += text(x + 330, ry + 30, v, { size: 20, bold: true });
  });
  return out;
}

export interface Dealer {
  name: string;
  address: string;
  gstin: string | null;
  phone: string;
}

export interface MachineSpec {
  maker: string;
  model: string;
  description: string;
  hp: string;
}

function priceRows(total: number): [string, string][] {
  const base = Math.round(total / 1.05);
  const gst = total - base;
  return [
    ["Taxable value", `Rs. ${inr(base)}`],
    ["GST 5% (CGST + SGST)", `Rs. ${inr(gst)}`],
    ["Total (incl. GST)", `Rs. ${inr(total)}`],
  ];
}

function dealerHeader(d: Dealer, title: string): string {
  return `<rect x="0" y="0" width="${W}" height="150" fill="#14532d"/>
  ${text(70, 62, d.name, { size: 36, bold: true, fill: "#ffffff" })}
  ${text(70, 98, d.address, { size: 19, fill: "#dcfce7" })}
  ${text(70, 128, `Ph: ${d.phone}${d.gstin ? `   GSTIN: ${d.gstin}` : ""}`, { size: 19, fill: "#dcfce7" })}
  ${text(W / 2, 205, title, { size: 30, bold: true, anchor: "middle" })}`;
}

export function renderQuotation(o: { dealer: Dealer; quotationNo: string; date: Date; farmerName: string; village: string; taluka?: string; machine: MachineSpec; totalInclGst: number }): Promise<Buffer> {
  return toPng(`${dealerHeader(o.dealer, "QUOTATION")}
  ${text(70, 262, `Quotation No: ${o.quotationNo}`, { size: 21 })}${text(930, 262, `Date: ${fmtDate(o.date)}`, { size: 21, anchor: "end" })}
  ${text(70, 300, `To: ${o.farmerName}, ${o.village}, Tal. ${o.taluka ?? "Purandar"}, Dist. Pune`, { size: 21 })}
  ${text(70, 338, "Subject: Quotation for farm implement under MahaDBT farm mechanisation scheme", { size: 19, fill: "#4b5563" })}
  ${table(70, 370, [
    ["Implement", o.machine.description],
    ["Make", o.machine.maker],
    ["Model", o.machine.model],
    ["Suitable tractor / power", o.machine.hp],
    ...priceRows(o.totalInclGst),
  ])}
  ${text(70, 760, "Terms: Price valid for 30 days. Delivery within 7 days of order.", { size: 19, fill: "#4b5563" })}
  ${text(70, 792, "Model is tested by a centrally approved testing institute; test report attached.", { size: 19, fill: "#4b5563" })}
  ${o.dealer.gstin ? "" : text(70, 824, "GST registration applied for.", { size: 19, fill: "#4b5563" })}
  ${text(930, 960, "For " + o.dealer.name, { size: 20, anchor: "end" })}
  ${text(930, 1040, "Authorised signatory", { size: 18, anchor: "end", fill: "#6b7280" })}`);
}

export function renderTestReport(o: { institute: string; instituteAddress: string; reportNo: string; machine: MachineSpec; issueDate: Date; validUntil: Date }): Promise<Buffer> {
  return toPng(
    `<rect x="0" y="0" width="${W}" height="170" fill="#1e3a8a"/>
  ${text(W / 2, 62, "Government of India · Ministry of Agriculture & Farmers Welfare", { size: 20, anchor: "middle", fill: "#dbeafe" })}
  ${text(W / 2, 108, o.institute, { size: 32, bold: true, anchor: "middle", fill: "#ffffff" })}
  ${text(W / 2, 146, o.instituteAddress, { size: 19, anchor: "middle", fill: "#dbeafe" })}
  ${text(W / 2, 232, "TEST REPORT (COMMERCIAL TEST)", { size: 30, bold: true, anchor: "middle" })}
  ${table(70, 270, [
    ["Test report number", o.reportNo],
    ["Machine", o.machine.description],
    ["Make (manufacturer)", o.machine.maker],
    ["Model", o.machine.model],
    ["Power requirement", o.machine.hp],
    ["Date of issue", fmtDate(o.issueDate)],
    ["Report valid up to", fmtDate(o.validUntil)],
    ["Result", "Conforms to the relevant BIS / test code"],
  ])}
  ${text(70, 700, "The machine was tested as per the test code and found to meet the minimum", { size: 19, fill: "#4b5563" })}
  ${text(70, 730, "performance requirements for the subsidy programme.", { size: 19, fill: "#4b5563" })}
  ${text(930, 900, "Director", { size: 21, anchor: "end", bold: true })}
  ${text(930, 930, o.institute, { size: 18, anchor: "end", fill: "#6b7280" })}`,
    "#f8fafc",
  );
}

export function renderRc(o: { regNo: string; ownerName: string; address: string; tractor: string; regDate: Date }): Promise<Buffer> {
  return toPng(
    `<rect x="0" y="0" width="${W}" height="150" fill="#7c2d12"/>
  ${text(W / 2, 64, "Transport Department, Government of Maharashtra", { size: 24, anchor: "middle", fill: "#ffedd5" })}
  ${text(W / 2, 112, "CERTIFICATE OF REGISTRATION (RC)", { size: 32, bold: true, anchor: "middle", fill: "#ffffff" })}
  ${table(70, 200, [
    ["Registration No.", o.regNo],
    ["Owner name", o.ownerName],
    ["Address", o.address],
    ["Vehicle class", "Agricultural tractor (non-transport)"],
    ["Maker / model", o.tractor],
    ["Date of registration", fmtDate(o.regDate)],
    ["Registering authority", "RTO Pune (MH-12) / Sub-RTO Baramati (MH-42)"],
  ])}
  ${text(930, 720, "Registering Authority", { size: 20, anchor: "end" })}`,
    "#fffbeb",
  );
}

export function renderInvoice(o: { dealer: Dealer; invoiceNo: string; date: Date; farmerName: string; village: string; taluka?: string; machine: MachineSpec; serialNo: string; totalInclGst: number; paymentMode: string }): Promise<Buffer> {
  return toPng(`${dealerHeader(o.dealer, "TAX INVOICE")}
  ${text(70, 262, `Invoice No: ${o.invoiceNo}`, { size: 21 })}${text(930, 262, `Invoice date: ${fmtDate(o.date)}`, { size: 21, anchor: "end" })}
  ${text(70, 300, `Buyer: ${o.farmerName}, ${o.village}, Tal. ${o.taluka ?? "Purandar"}, Dist. Pune`, { size: 21 })}
  ${table(70, 340, [
    ["Description", o.machine.description],
    ["Make", o.machine.maker],
    ["Model", o.machine.model],
    ["Chassis / serial no.", o.serialNo],
    ["HSN", "8432"],
    ...priceRows(o.totalInclGst),
    ["Payment", o.paymentMode],
  ])}
  ${text(70, 840, "Machine permanently marked: beneficiary, scheme, year, MRP and subsidy.", { size: 19, fill: "#4b5563" })}
  ${text(930, 980, "For " + o.dealer.name, { size: 20, anchor: "end" })}
  ${text(930, 1060, "Authorised signatory", { size: 18, anchor: "end", fill: "#6b7280" })}`);
}

/** A simple illustrated "field photo" of a machine, for seeded inspection photos. */
export function renderMachinePhoto(o: { caption: string; lat: number; lng: number; when: Date }): Promise<Buffer> {
  return toPng(
    `<rect x="0" y="0" width="${W}" height="620" fill="#bfdbfe"/>
  <rect x="0" y="620" width="${W}" height="${H - 620}" fill="#a16207"/>
  ${Array.from({ length: 12 }, (_, i) => `<rect x="0" y="${650 + i * 50}" width="${W}" height="18" fill="#854d0e"/>`).join("")}
  <circle cx="820" cy="150" r="70" fill="#fde68a"/>
  <rect x="250" y="470" width="480" height="150" rx="16" fill="#dc2626"/>
  <rect x="290" y="430" width="400" height="60" rx="10" fill="#b91c1c"/>
  ${Array.from({ length: 9 }, (_, i) => `<path d="M ${280 + i * 50} 620 l 14 60 l 14 -60" fill="#374151"/>`).join("")}
  <rect x="200" y="540" width="60" height="20" fill="#374151"/>
  ${text(490, 560, o.caption, { size: 30, bold: true, anchor: "middle", fill: "#ffffff" })}
  <rect x="0" y="${H - 130}" width="${W}" height="80" fill="#000000" opacity="0.55"/>
  ${text(30, H - 82, `GPS ${o.lat.toFixed(5)}, ${o.lng.toFixed(5)}  ·  ${o.when.toISOString().slice(0, 16).replace("T", " ")} UTC`, { size: 24, fill: "#ffffff", mono: true })}`,
    "#bfdbfe",
  );
}
