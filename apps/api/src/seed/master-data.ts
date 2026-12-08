import type { TestedModel } from "@kya/shared";
import type { Dealer, MachineSpec } from "../samples/render";

/**
 * Seeded master data. Makers, models and dealers are fictional; ceilings are illustrative and
 * editable (labelled "नमुना" in the UI). Structure follows the MahaDBT application form:
 * main component → item → wheel drive → HP range → machine type → machine name.
 */
export interface ComponentSeed {
  id: string;
  mainMr: string;
  mainEn: string;
  itemMr: string;
  itemEn: string;
  wheelDrive: string | null;
  hpRange: string | null;
  typeMr: string;
  typeEn: string;
  nameMr: string;
  nameEn: string;
  tractorDrawn: boolean;
  ceilingPriority: number;
  ceilingGeneral: number;
  testedModels: TestedModel[];
  /** Spec printed on sample documents for the first tested model. */
  spec: { description: string; hp: string; price: number };
}

const MAIN = { mainMr: "कृषी यंत्र / अवजारे", mainEn: "Farm machinery / implements" };
const TRACTOR_DRAWN = { itemMr: "ट्रॅक्टरचलित अवजारे", itemEn: "Tractor-drawn implements" };
const TILLAGE = { typeMr: "जमीन मशागत", typeEn: "Land preparation" };

export const COMPONENTS: ComponentSeed[] = [
  {
    id: "ROTAVATOR_6FT_35_40",
    ...MAIN,
    ...TRACTOR_DRAWN,
    wheelDrive: "2WD",
    hpRange: "35-40 HP",
    ...TILLAGE,
    nameMr: "रोटाव्हेटर (६ फूट)",
    nameEn: "Rotavator (6 ft)",
    tractorDrawn: true,
    ceilingPriority: 42000,
    ceilingGeneral: 34000,
    testedModels: [
      { maker: "Kisanveer Agro Implements", model: "RV-6", institute: "CFMTTI, Budni", reportNo: "CFMTTI/CT/2024/1187", validUntil: "2029-03-31" },
      { maker: "Kisanveer Agro Implements", model: "RV-6X", institute: "CFMTTI, Budni", reportNo: "CFMTTI/CT/2025/0412", validUntil: "2030-03-31" },
      { maker: "Sahyadri Farm Tools", model: "SR-180", institute: "MPKV, Rahuri", reportNo: "MPKV/FMP/2024/77", validUntil: "2028-12-31" },
    ],
    spec: { description: "Rotavator 6 ft (42 blades)", hp: "35-40 HP tractor, 2WD", price: 96500 },
  },
  {
    id: "ROTAVATOR_5FT_20_35",
    ...MAIN,
    ...TRACTOR_DRAWN,
    wheelDrive: "2WD",
    hpRange: "20-35 HP",
    ...TILLAGE,
    nameMr: "रोटाव्हेटर (५ फूट)",
    nameEn: "Rotavator (5 ft)",
    tractorDrawn: true,
    ceilingPriority: 38000,
    ceilingGeneral: 30000,
    testedModels: [
      { maker: "Kisanveer Agro Implements", model: "RV-5", institute: "CFMTTI, Budni", reportNo: "CFMTTI/CT/2024/1188", validUntil: "2029-03-31" },
      { maker: "Sahyadri Farm Tools", model: "SR-150", institute: "MPKV, Rahuri", reportNo: "MPKV/FMP/2024/78", validUntil: "2028-12-31" },
    ],
    spec: { description: "Rotavator 5 ft (36 blades)", hp: "20-35 HP tractor, 2WD", price: 82000 },
  },
  {
    id: "CULTIVATOR_9T_35_40",
    ...MAIN,
    ...TRACTOR_DRAWN,
    wheelDrive: "2WD",
    hpRange: "35-40 HP",
    ...TILLAGE,
    nameMr: "कल्टीव्हेटर (९ फण)",
    nameEn: "Cultivator (9 tine)",
    tractorDrawn: true,
    ceilingPriority: 21000,
    ceilingGeneral: 17000,
    testedModels: [
      { maker: "Shivneri Implements", model: "SC-9", institute: "Dr. PDKV, Akola", reportNo: "PDKV/FMT/2023/215", validUntil: "2028-06-30" },
      { maker: "Sahyadri Farm Tools", model: "ST-9", institute: "MPKV, Rahuri", reportNo: "MPKV/FMP/2022/31", validUntil: "2025-06-30" },
    ],
    spec: { description: "Spring cultivator, 9 tines", hp: "35-40 HP tractor, 2WD", price: 38500 },
  },
  {
    id: "SEED_DRILL_9R_35_40",
    ...MAIN,
    ...TRACTOR_DRAWN,
    wheelDrive: "2WD",
    hpRange: "35-40 HP",
    typeMr: "पेरणी व लागवड",
    typeEn: "Sowing and planting",
    nameMr: "सीड कम फर्टिलायझर ड्रिल (९ ओळी)",
    nameEn: "Seed-cum-fertiliser drill (9 rows)",
    tractorDrawn: true,
    ceilingPriority: 40000,
    ceilingGeneral: 32000,
    testedModels: [
      { maker: "Sahyadri Farm Tools", model: "SD-9", institute: "VNMKV, Parbhani", reportNo: "VNMKV/AE/2024/102", validUntil: "2029-01-31" },
      { maker: "Shivneri Implements", model: "SFD-9", institute: "CFMTTI, Budni", reportNo: "CFMTTI/CT/2023/0890", validUntil: "2025-09-30" },
    ],
    spec: { description: "Seed-cum-fertiliser drill, 9 rows", hp: "35-40 HP tractor, 2WD", price: 78000 },
  },
  {
    id: "THRESHER_MULTICROP_35_40",
    ...MAIN,
    ...TRACTOR_DRAWN,
    wheelDrive: "2WD",
    hpRange: "35-40 HP",
    typeMr: "काढणी व मळणी",
    typeEn: "Harvesting and threshing",
    nameMr: "मल्टीक्रॉप थ्रेशर",
    nameEn: "Multi-crop thresher",
    tractorDrawn: true,
    ceilingPriority: 100000,
    ceilingGeneral: 80000,
    testedModels: [
      { maker: "Bhimthadi Agro Works", model: "MT-40", institute: "CFMTTI, Budni", reportNo: "CFMTTI/CT/2024/1501", validUntil: "2029-08-31" },
      { maker: "Shivneri Implements", model: "STH-35", institute: "NRFMTTI, Hisar", reportNo: "NRFMTTI/2024/337", validUntil: "2029-02-28" },
    ],
    spec: { description: "Multi-crop thresher (PTO driven)", hp: "35-40 HP tractor, 2WD", price: 215000 },
  },
  {
    id: "POWER_TILLER_8HP",
    ...MAIN,
    itemMr: "पॉवर टिलर",
    itemEn: "Power tiller",
    wheelDrive: null,
    hpRange: "8 HP+",
    ...TILLAGE,
    nameMr: "रोटरीसह पॉवर टिलर",
    nameEn: "Power tiller with rotary",
    tractorDrawn: false,
    ceilingPriority: 85000,
    ceilingGeneral: 70000,
    testedModels: [
      { maker: "Bhimthadi Agro Works", model: "PT-9", institute: "SRFMTTI, Anantapur", reportNo: "SRFMTTI/PT/2024/58", validUntil: "2029-05-31" },
      { maker: "Kisanveer Agro Implements", model: "KPT-12", institute: "CFMTTI, Budni", reportNo: "CFMTTI/CT/2024/0711", validUntil: "2029-04-30" },
    ],
    spec: { description: "Power tiller, 9 HP diesel, with rotary", hp: "9 HP diesel engine", price: 172000 },
  },
  {
    id: "POWER_SPRAYER_16L",
    ...MAIN,
    itemMr: "पीक संरक्षण उपकरणे",
    itemEn: "Plant protection equipment",
    wheelDrive: null,
    hpRange: null,
    typeMr: "पीक संरक्षण",
    typeEn: "Plant protection",
    nameMr: "पॉवर स्प्रेअर (इंजिनचलित, १६ लिटर)",
    nameEn: "Power sprayer (engine, 16 L)",
    tractorDrawn: false,
    ceilingPriority: 10000,
    ceilingGeneral: 8000,
    testedModels: [
      { maker: "Krishimitra Equipments", model: "PS-16", institute: "Dr. PDKV, Akola", reportNo: "PDKV/FMT/2024/301", validUntil: "2029-03-31" },
      { maker: "Sahyadri Farm Tools", model: "KS-20", institute: "TNAU, Coimbatore", reportNo: "TNAU/AMRC/2024/45", validUntil: "2028-11-30" },
    ],
    spec: { description: "Engine operated knapsack power sprayer, 16 L", hp: "1.5 HP petrol engine", price: 14500 },
  },
  {
    id: "REAPER_SELF_PROPELLED",
    ...MAIN,
    itemMr: "स्वयंचलित यंत्रे",
    itemEn: "Self-propelled machines",
    wheelDrive: null,
    hpRange: null,
    typeMr: "काढणी व मळणी",
    typeEn: "Harvesting and threshing",
    nameMr: "रीपर (स्वयंचलित, २ ओळी)",
    nameEn: "Self-propelled reaper (2 rows)",
    tractorDrawn: false,
    ceilingPriority: 75000,
    ceilingGeneral: 60000,
    testedModels: [
      { maker: "Bhimthadi Agro Works", model: "SR-120", institute: "CFMTTI, Budni", reportNo: "CFMTTI/CT/2024/1622", validUntil: "2029-09-30" },
      { maker: "Krishimitra Equipments", model: "KR-2", institute: "NRFMTTI, Hisar", reportNo: "NRFMTTI/2023/219", validUntil: "2028-10-31" },
    ],
    spec: { description: "Self-propelled vertical conveyor reaper, 2 rows", hp: "5 HP diesel engine", price: 142000 },
  },
  {
    id: "BRUSH_CUTTER",
    ...MAIN,
    itemMr: "स्वयंचलित यंत्रे",
    itemEn: "Self-propelled machines",
    wheelDrive: null,
    hpRange: null,
    typeMr: "आंतरमशागत",
    typeEn: "Inter-cultivation",
    nameMr: "ब्रश कटर",
    nameEn: "Brush cutter",
    tractorDrawn: false,
    ceilingPriority: 25000,
    ceilingGeneral: 20000,
    testedModels: [
      { maker: "Krishimitra Equipments", model: "BC-52", institute: "Dr. PDKV, Akola", reportNo: "PDKV/FMT/2024/322", validUntil: "2029-03-31" },
      { maker: "Sahyadri Farm Tools", model: "SBC-43", institute: "MPKV, Rahuri", reportNo: "MPKV/FMP/2024/92", validUntil: "2028-12-31" },
    ],
    spec: { description: "Brush cutter, 2-stroke 52 cc", hp: "2 HP petrol engine", price: 32000 },
  },
];

export const INSTITUTE_ADDRESS: Record<string, { full: string; address: string }> = {
  "CFMTTI, Budni": { full: "Central Farm Machinery Training & Testing Institute", address: "Budni, District Sehore, Madhya Pradesh" },
  "NRFMTTI, Hisar": { full: "Northern Region Farm Machinery Training & Testing Institute", address: "Hisar, Haryana" },
  "SRFMTTI, Anantapur": { full: "Southern Region Farm Machinery Training & Testing Institute", address: "Garladinne, Anantapur, Andhra Pradesh" },
  "MPKV, Rahuri": { full: "Mahatma Phule Krishi Vidyapeeth (Testing Centre)", address: "Rahuri, District Ahilyanagar, Maharashtra" },
  "Dr. PDKV, Akola": { full: "Dr. Panjabrao Deshmukh Krishi Vidyapeeth (Testing Centre)", address: "Akola, Maharashtra" },
  "VNMKV, Parbhani": { full: "Vasantrao Naik Marathwada Krishi Vidyapeeth (Testing Centre)", address: "Parbhani, Maharashtra" },
  "TNAU, Coimbatore": { full: "Tamil Nadu Agricultural University (AMRC)", address: "Coimbatore, Tamil Nadu" },
};

export const DEALERS: Record<string, Dealer> = {
  SAMARTH: { name: "Shree Samarth Krishi Seva Kendra", address: "Market Yard, Saswad, Tal. Purandar, Dist. Pune 412301", gstin: "27AAKFS4321M1Z5", phone: "02115-222311" },
  KHANDOBA: { name: "Khandoba Tractors & Implements", address: "Morgaon Road, Jejuri, Tal. Purandar, Dist. Pune 412303", gstin: "27AABCK7788Q1Z2", phone: "02115-253410" },
  NIRA: { name: "Nira Agro Agencies", address: "Station Road, Nira, Tal. Purandar, Dist. Pune 412102", gstin: "27AAGFN1203R1ZK", phone: "02169-266120" },
};

export function specOf(c: ComponentSeed, modelIdx = 0): MachineSpec {
  const m = c.testedModels[modelIdx];
  return { maker: m.maker, model: m.model, description: c.spec.description, hp: c.spec.hp };
}

export const VILLAGE_GPS: Record<string, { lat: number; lng: number }> = {
  SASWAD: { lat: 18.3431, lng: 74.0317 },
  JEJURI: { lat: 18.2758, lng: 74.1611 },
  WALHE: { lat: 18.1702, lng: 74.1385 },
  NIRA: { lat: 18.1036, lng: 74.1662 },
  PISARVE: { lat: 18.3329, lng: 74.0995 },
  KODIT: { lat: 18.3746, lng: 73.9842 },
};
