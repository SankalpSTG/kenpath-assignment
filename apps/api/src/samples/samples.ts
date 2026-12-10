import { istYear } from "../common/time";
import { COMPONENTS, DEALERS, INSTITUTE_ADDRESS, specOf } from "../seed/master-data";
import { renderInvoice, renderMachinePhoto, renderQuotation, renderRc, renderTestReport } from "./render";

export interface SampleOptions {
  component?: string;
  modelIdx?: number;
  farmer?: string;
  village?: string;
  taluka?: string;
  total?: number;
  serial?: string;
  daysFromNow?: number;
  caption?: string;
  noGstin?: boolean;
  dealer?: "SAMARTH" | "KHANDOBA" | "NIRA";
}

const DAY = 24 * 60 * 60 * 1000;

/** Sample documents reviewers can download and upload (all stamped "नमुना / SAMPLE"). Dates are relative to today. */
export async function renderSample(kind: string, o: SampleOptions = {}): Promise<Buffer> {
  const c = COMPONENTS.find((x) => x.id === (o.component ?? "ROTAVATOR_6FT_35_40")) ?? COMPONENTS[0];
  const farmer = o.farmer ?? "Sunita Pawar";
  const village = o.village ?? "Saswad";
  const taluka = o.taluka ?? "Purandar";
  const today = new Date(Date.now() + (o.daysFromNow ?? 0) * DAY);
  const base = DEALERS[o.dealer ?? "SAMARTH"];
  const dealer = o.noGstin ? { ...base, gstin: null } : base;
  switch (kind) {
    case "quotation":
      return renderQuotation({ dealer, quotationNo: `Q/${istYear(today)}/501`, date: today, farmerName: farmer, village, taluka, machine: specOf(c, o.modelIdx ?? 0), totalInclGst: o.total ?? c.spec.price });
    case "testReport": {
      const idx = o.modelIdx ?? 0;
      const m = c.testedModels[idx];
      const inst = INSTITUTE_ADDRESS[m.institute] ?? { full: m.institute, address: "" };
      const validUntil = new Date(`${m.validUntil}T00:00:00Z`);
      return renderTestReport({ institute: inst.full, instituteAddress: inst.address, reportNo: m.reportNo, machine: specOf(c, idx), issueDate: new Date(validUntil.getTime() - 5 * 365 * DAY), validUntil });
    }
    case "rc":
      return renderRc({ regNo: "MH-12-SP-2207", ownerName: farmer.toUpperCase(), address: `${village}, Tal. ${taluka}, Dist. Pune`, tractor: "Mahindra 275 DI (39 HP)", regDate: new Date(Date.UTC(2020, 1, 3)) });
    case "invoice":
      return renderInvoice({
        dealer,
        invoiceNo: `INV/${istYear(today)}/2207`,
        date: today,
        farmerName: farmer,
        village,
        taluka,
        machine: specOf(c, o.modelIdx ?? 0),
        serialNo: o.serial ?? "RV6-24-60218",
        totalInclGst: o.total ?? c.spec.price + 1700,
        paymentMode: "NEFT, buyer's own a/c (UTR 412207551903)",
      });
    case "photo":
      return renderMachinePhoto({ caption: o.caption ?? c.testedModels[0].model, lat: 18.3431, lng: 74.0317, when: today });
    default:
      throw new Error(`unknown sample ${kind}`);
  }
}

/** Public sample files (GET /api/samples/:name). Fixed set so the endpoint takes no free-form input. */
export const PUBLIC_SAMPLES: Record<string, { kind: string; opts: SampleOptions }> = {
  "quotation-rv6.png": { kind: "quotation", opts: {} },
  "test-report-rv6.png": { kind: "testReport", opts: { modelIdx: 0 } },
  "test-report-rv6x-wrong-model.png": { kind: "testReport", opts: { modelIdx: 1 } },
  "tractor-rc.png": { kind: "rc", opts: {} },
  "invoice-rv6.png": { kind: "invoice", opts: { total: 98200 } },
  "invoice-ramesh-rv6.png": { kind: "invoice", opts: { farmer: "Ramesh Jagtap", village: "Jejuri", total: 98200, serial: "RV6-24-55102", dealer: "KHANDOBA" } },
  "quotation-no-gstin.png": { kind: "quotation", opts: { noGstin: true } },
  "machine-photo.png": { kind: "photo", opts: {} },
};

/**
 * The same documents made out to the logged-in farmer (GET /api/samples/mine/:name), so a reviewer who
 * registers their own account uploads papers in their own name, village and taluka.
 */
export const MY_SAMPLES: Record<string, { kind: string; opts: SampleOptions }> = {
  "my-quotation.png": { kind: "quotation", opts: {} },
  "my-test-report.png": { kind: "testReport", opts: { modelIdx: 0 } },
  "my-tractor-rc.png": { kind: "rc", opts: {} },
  "my-invoice.png": { kind: "invoice", opts: { total: 98200 } },
  "my-test-report-wrong-model.png": { kind: "testReport", opts: { modelIdx: 1 } },
};
