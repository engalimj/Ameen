import "server-only";
// Price list for the WhatsApp agent's estimates: labor ranges per kind of work
// and material ranges per item, each with its source and the date it was
// checked. The agent only picks keys from these lists; prices are always
// computed here, never written by the model.
//
// Labor ranges are published prices of Saudi home-service platforms (Kingdom-wide,
// checked 6 Dec 2026). Material prices are PLACEHOLDERS until the store price
// check (Amazon.sa, SACO, Ace, Noon) is wired in; edit them on /admin/prices.
import { db } from "./db";

const SHAGHEEL = "https://blog.shagheel.app/%D8%A3%D8%B3%D8%B9%D8%A7%D8%B1-%D8%A7%D9%84%D8%B5%D9%8A%D8%A7%D9%86%D8%A9-%D8%A7%D9%84%D9%85%D9%86%D8%B2%D9%84%D9%8A%D8%A9-%D9%81%D9%8A-%D8%A7%D9%84%D8%B3%D8%B9%D9%88%D8%AF%D9%8A%D8%A9-2025-%D8%A8/";
const MUSAAED = "https://musaaed.com/sa/ac-maintenance/";

type Row = { key: string; ar: string; en: string; category: string; min: number; max: number; source: string; url?: string; unit?: string };

// Prices in SAR here; stored in halalas.
export const DEFAULT_LABOR: Row[] = [
  { key: "VISIT", ar: "زيارة معاينة وتشخيص", en: "Inspection visit", category: "OTHER", min: 100, max: 250, source: "Shagheel", url: SHAGHEEL },
  { key: "LEAK_FIX", ar: "إصلاح تسريب", en: "Fix a leak", category: "PLUMBING", min: 150, max: 600, source: "Shagheel", url: SHAGHEEL },
  { key: "FAUCET_REPLACE", ar: "تبديل خلاط أو حنفية", en: "Replace a mixer or tap", category: "PLUMBING", min: 120, max: 400, source: "Shagheel", url: SHAGHEEL },
  { key: "DRAIN_UNCLOG", ar: "تسليك مجاري", en: "Clear a blocked drain", category: "PLUMBING", min: 200, max: 800, source: "Shagheel", url: SHAGHEEL },
  { key: "HEATER_INSTALL", ar: "تركيب سخان", en: "Install a water heater", category: "PLUMBING", min: 250, max: 700, source: "Shagheel", url: SHAGHEEL },
  { key: "PIPE_REPLACE", ar: "تبديل مواسير", en: "Replace pipes", category: "PLUMBING", min: 300, max: 1500, source: "Shagheel", url: SHAGHEEL },
  { key: "SOCKET_REPLACE", ar: "تبديل فيش أو مفتاح", en: "Replace a socket or switch", category: "ELECTRICAL", min: 100, max: 250, source: "Shagheel", url: SHAGHEEL },
  { key: "BREAKER_REPLACE", ar: "تبديل قاطع", en: "Replace a breaker", category: "ELECTRICAL", min: 150, max: 400, source: "Shagheel", url: SHAGHEEL },
  { key: "LIGHT_INSTALL", ar: "تركيب إنارة", en: "Install lighting", category: "ELECTRICAL", min: 100, max: 350, source: "Shagheel", url: SHAGHEEL },
  { key: "PANEL_CHECK", ar: "فحص لوحة الكهرباء", en: "Check the distribution board", category: "ELECTRICAL", min: 200, max: 600, source: "Shagheel", url: SHAGHEEL },
  { key: "WIRING_PARTIAL", ar: "تمديد أسلاك جزئي", en: "Partial rewiring", category: "ELECTRICAL", min: 300, max: 1500, source: "Shagheel", url: SHAGHEEL },
  { key: "AC_WASH", ar: "غسيل مكيف سبليت", en: "Wash a split AC", category: "AC", min: 55, max: 120, source: "Musaaed", url: MUSAAED },
  { key: "AC_NOT_COOLING", ar: "إصلاح مكيف لا يبرد", en: "Repair an AC that isn't cooling", category: "AC", min: 150, max: 320, source: "Musaaed", url: MUSAAED },
  { key: "AC_FREON", ar: "فحص تسريب وتعبئة فريون كاملة", en: "Leak check and full refrigerant charge", category: "AC", min: 150, max: 380, source: "Musaaed", url: MUSAAED },
  { key: "AC_REINSTALL", ar: "فك وتركيب مكيف", en: "Remove and reinstall an AC", category: "AC", min: 180, max: 380, source: "Musaaed", url: MUSAAED },
  { key: "AC_CENTRAL", ar: "صيانة مكيف مركزي أو مخفي", en: "Central or ducted AC service", category: "AC", min: 250, max: 550, source: "Musaaed", url: MUSAAED },
  { key: "HANDYMAN", ar: "أعمال صيانة عامة (أبواب، أقفال، تثبيت)", en: "General handyman work (doors, locks, fixing)", category: "OTHER", min: 100, max: 250, source: "PLACEHOLDER" },
  { key: "CLEANING", ar: "تنظيف", en: "Cleaning", category: "CLEANING", min: 100, max: 250, source: "PLACEHOLDER" },
];

export const DEFAULT_MATERIALS: Row[] = [
  { key: "SINK_MIXER", ar: "خلاط مغسلة", en: "Basin mixer", category: "PLUMBING", min: 80, max: 250, source: "PLACEHOLDER" },
  { key: "KITCHEN_MIXER", ar: "خلاط مطبخ", en: "Kitchen mixer", category: "PLUMBING", min: 120, max: 350, source: "PLACEHOLDER" },
  { key: "FLEX_HOSE", ar: "لي مرن", en: "Flexible hose", category: "PLUMBING", min: 15, max: 35, source: "PLACEHOLDER" },
  { key: "ANGLE_VALVE", ar: "محبس زاوية", en: "Angle valve", category: "PLUMBING", min: 15, max: 40, source: "PLACEHOLDER" },
  { key: "BASIN_TRAP", ar: "سيفون مغسلة", en: "Basin trap", category: "PLUMBING", min: 20, max: 60, source: "PLACEHOLDER" },
  { key: "CISTERN_KIT", ar: "طقم خزان كرسي الحمام", en: "Toilet cistern fittings", category: "PLUMBING", min: 40, max: 120, source: "PLACEHOLDER" },
  { key: "SILICONE", ar: "سيليكون", en: "Silicone sealant", category: "PLUMBING", min: 15, max: 30, source: "PLACEHOLDER" },
  { key: "PIPE_METER", ar: "ماسورة", en: "Pipe", category: "PLUMBING", min: 10, max: 25, source: "PLACEHOLDER", unit: "meter" },
  { key: "WATER_HEATER", ar: "سخان 50 لتر", en: "50 L water heater", category: "PLUMBING", min: 450, max: 900, source: "PLACEHOLDER" },
  { key: "HEATER_ELEMENT", ar: "هيتر سخان (مقاومة)", en: "Heater element", category: "PLUMBING", min: 40, max: 90, source: "PLACEHOLDER" },
  { key: "HEATER_THERMOSTAT", ar: "ثرموستات سخان", en: "Heater thermostat", category: "PLUMBING", min: 35, max: 80, source: "PLACEHOLDER" },
  { key: "SOCKET", ar: "فيش كهرباء", en: "Socket", category: "ELECTRICAL", min: 15, max: 45, source: "PLACEHOLDER" },
  { key: "SWITCH", ar: "مفتاح إنارة", en: "Light switch", category: "ELECTRICAL", min: 12, max: 40, source: "PLACEHOLDER" },
  { key: "BREAKER", ar: "قاطع كهرباء", en: "Circuit breaker", category: "ELECTRICAL", min: 25, max: 80, source: "PLACEHOLDER" },
  { key: "LED_BULB", ar: "لمبة LED", en: "LED bulb", category: "ELECTRICAL", min: 10, max: 30, source: "PLACEHOLDER" },
  { key: "LED_SPOT", ar: "سبوت LED", en: "LED spotlight", category: "ELECTRICAL", min: 25, max: 80, source: "PLACEHOLDER" },
  { key: "WIRE_METER", ar: "سلك كهرباء", en: "Electrical wire", category: "ELECTRICAL", min: 3, max: 8, source: "PLACEHOLDER", unit: "meter" },
  { key: "AC_CAPACITOR", ar: "مكثف مكيف", en: "AC capacitor", category: "AC", min: 40, max: 120, source: "PLACEHOLDER" },
  { key: "AC_FAN_MOTOR", ar: "موتور مروحة مكيف", en: "AC fan motor", category: "AC", min: 150, max: 400, source: "PLACEHOLDER" },
  { key: "AC_REMOTE", ar: "ريموت مكيف", en: "AC remote", category: "AC", min: 25, max: 60, source: "PLACEHOLDER" },
  { key: "AC_DRAIN_PIPE", ar: "خرطوم تصريف مكيف", en: "AC drain hose", category: "AC", min: 10, max: 30, source: "PLACEHOLDER", unit: "meter" },
  { key: "DOOR_LOCK", ar: "كالون باب", en: "Door lock", category: "OTHER", min: 40, max: 150, source: "PLACEHOLDER" },
  { key: "DOOR_HANDLE", ar: "مقبض باب", en: "Door handle", category: "OTHER", min: 25, max: 80, source: "PLACEHOLDER" },
  { key: "DOOR_HINGE", ar: "مفصلة باب", en: "Door hinge", category: "OTHER", min: 10, max: 30, source: "PLACEHOLDER" },
];

/** Fill the price tables the first time they are needed (also on an existing demo database). */
export async function ensureCatalog() {
  const [labor, items] = await Promise.all([db.laborRate.count(), db.priceItem.count()]);
  if (!labor) {
    await db.laborRate.createMany({
      data: DEFAULT_LABOR.map((r) => ({ key: r.key, nameAr: r.ar, nameEn: r.en, category: r.category, minPrice: r.min * 100, maxPrice: r.max * 100, source: r.source, sourceUrl: r.url })),
    });
  }
  if (!items) {
    await db.priceItem.createMany({
      data: DEFAULT_MATERIALS.map((r) => ({ key: r.key, nameAr: r.ar, nameEn: r.en, unit: r.unit ?? "piece", category: r.category, minPrice: r.min * 100, maxPrice: r.max * 100, source: r.source, sourceUrl: r.url })),
    });
  }
}

export async function loadCatalog() {
  await ensureCatalog();
  const [labor, materials] = await Promise.all([
    db.laborRate.findMany({ where: { active: true }, orderBy: { key: "asc" } }),
    db.priceItem.findMany({ where: { active: true }, orderBy: { key: "asc" } }),
  ]);
  return { labor, materials };
}
export type Catalog = Awaited<ReturnType<typeof loadCatalog>>;

export type QuoteLine = { key: string; ar: string; en: string; qty: number; unit: string; min: number; max: number; source: string; checkedAt: string };
export type Quote = {
  labor: QuoteLine | null;
  materials: QuoteLine[];
  /** Totals in halalas, rounded to 5 SAR. */
  min: number;
  max: number;
  materialsMin: number;
  materialsMax: number;
  /** True when a material price is still a placeholder, so the estimate says so. */
  placeholder: boolean;
};

const round5 = (halalas: number, up: boolean) => (up ? Math.ceil(halalas / 500) : Math.floor(halalas / 500)) * 500;

/** Price an agent's pick of labor and materials from the catalog. Unknown keys are dropped. */
export function priceQuote(catalog: Catalog, laborKey: string, picks: { key: string; qty: number }[]): Quote {
  const l = catalog.labor.find((r) => r.key === laborKey) ?? catalog.labor.find((r) => r.key === "VISIT") ?? null;
  const line = (r: { key: string; nameAr: string; nameEn: string; minPrice: number; maxPrice: number; source: string; checkedAt: Date }, qty: number, unit: string): QuoteLine => ({
    key: r.key,
    ar: r.nameAr,
    en: r.nameEn,
    qty,
    unit,
    min: r.minPrice * qty,
    max: r.maxPrice * qty,
    source: r.source,
    checkedAt: r.checkedAt.toISOString().slice(0, 10),
  });
  const materials: QuoteLine[] = [];
  for (const p of picks.slice(0, 8)) {
    const item = catalog.materials.find((m) => m.key === p.key);
    const qty = Math.min(Math.max(Math.round(p.qty) || 1, 1), 20);
    if (item && !materials.some((m) => m.key === item.key)) materials.push(line(item, qty, item.unit));
  }
  const labor = l ? line(l, 1, "job") : null;
  const materialsMin = materials.reduce((s, m) => s + m.min, 0);
  const materialsMax = materials.reduce((s, m) => s + m.max, 0);
  return {
    labor,
    materials,
    materialsMin: round5(materialsMin, false),
    materialsMax: round5(materialsMax, true),
    min: round5((labor?.min ?? 0) + materialsMin, false),
    max: round5((labor?.max ?? 0) + materialsMax, true),
    placeholder: materials.some((m) => m.source === "PLACEHOLDER") || labor?.source === "PLACEHOLDER",
  };
}
