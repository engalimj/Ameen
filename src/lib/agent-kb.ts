// Common home maintenance problems and their likely causes, used when the agent
// runs without ANTHROPIC_API_KEY (and as a reference for what a good answer
// looks like). Each problem lists the causes most likely first, how each is
// fixed, and what the person can safely do themselves ("" = technician only).
// Matching is by words in what the person said; the first problem that matches wins.
import type { Category } from "./categories";

type Text = { ar: string; en: string };
export type KbCause = { cause: Text; fix: Text; diy: Text | null };
export type KbProblem = {
  id: string;
  match: (text: string) => boolean;
  category: Category;
  title: Text;
  labor: string;
  materials: { key: string; qty: number }[];
  causes: KbCause[];
};

const AC = /مكيف|مكيّف|تكييف|سبلت|سبليت|\bac\b|a\/c|air ?con|split unit/i;
const has = (...res: RegExp[]) => (t: string) => res.every((re) => re.test(t));

export const PROBLEMS: KbProblem[] = [
  {
    id: "AC_DRIP",
    match: has(AC, /يقطر|يقطّر|ينقط|ينقّط|نقط|تنقيط|يسرب|يسرّب|تسريب|ينزل ماء|ينزل مويه|ماء|مويه|موية|drip|leak|water/i),
    category: "AC",
    title: { ar: "مكيف ينقط ماء", en: "AC dripping water" },
    labor: "AC_WASH",
    materials: [],
    causes: [
      {
        cause: { ar: "مجرى التصريف الداخلي (الدرين) مسدود بالغبار أو الطحالب", en: "The indoor drain line is blocked with dust or algae" },
        fix: { ar: "تسليك المجرى ونفخه بهواء مضغوط وتنظيف صينية التصريف", en: "Clear the drain line with compressed air and clean the drain tray" },
        diy: { ar: "اطفِ المكيف، وصب كوب ماء دافي ببطء في صينية التصريف وتأكد إنه يطلع من الخرطوم برّا", en: "Switch the AC off, pour a cup of warm water slowly into the drain tray and check it comes out of the hose outside" },
      },
      {
        cause: { ar: "الفلاتر وسخة، فيتجمد الملف ثم يذوب الثلج وينقط", en: "Dirty filters make the coil freeze, then the ice melts and drips" },
        fix: { ar: "غسيل المكيف وتنظيف الملف", en: "Wash the AC and clean the coil" },
        diy: { ar: "طلّع الفلاتر واغسلها بماء وصابون وخلها تنشف ثم رجعها", en: "Take out the filters, wash them with soap and water, let them dry and put them back" },
      },
      {
        cause: { ar: "خرطوم التصريف مثني أو مفكوك أو ميلانه غلط", en: "The drain hose is kinked, loose or not sloping down" },
        fix: { ar: "تعديل الخرطوم أو تبديله", en: "Straighten or replace the hose" },
        diy: null,
      },
    ],
  },
  {
    id: "AC_NOT_COOLING",
    match: has(AC),
    category: "AC",
    title: { ar: "مكيف ما يبرد", en: "AC not cooling" },
    labor: "AC_NOT_COOLING",
    materials: [],
    causes: [
      {
        cause: { ar: "الفلاتر أو الملف وسخ فيضعف الهواء البارد", en: "Dirty filters or coil weaken the cold air" },
        fix: { ar: "غسيل المكيف وتنظيف الملف", en: "Wash the AC and clean the coil" },
        diy: { ar: "اغسل الفلاتر، وتأكد إن الريموت على وضع التبريد والحرارة بين 22 و24", en: "Wash the filters, and check the remote is on cool mode at 22 to 24 degrees" },
      },
      {
        cause: { ar: "نقص فريون بسبب تسريب", en: "Low refrigerant from a leak" },
        fix: { ar: "فحص التسريب ولحامه ثم تعبئة الفريون", en: "Find and seal the leak, then recharge the refrigerant" },
        diy: null,
      },
      {
        cause: { ar: "عطل في المكثف (الكباسيتر) أو مروحة الوحدة الخارجية", en: "A faulty capacitor or outdoor fan" },
        fix: { ar: "فحص المكثف والمروحة وتبديل التالف", en: "Test the capacitor and fan and replace the faulty part" },
        diy: null,
      },
    ],
  },
  {
    id: "MIXER_LEAK",
    match: has(/خلاط|حنفي|محبس|mixer|tap|faucet|valve|hose/i),
    category: "PLUMBING",
    title: { ar: "تسريب من الخلاط أو الحنفية", en: "Leaking mixer or tap" },
    labor: "FAUCET_REPLACE",
    materials: [{ key: "FLEX_HOSE", qty: 2 }],
    causes: [
      {
        cause: { ar: "الأملاح أكلت كارتريدج الخلاط أو الجلد الداخلي", en: "Hard-water salts have worn the mixer cartridge or washer" },
        fix: { ar: "تبديل الكارتريدج، أو الخلاط كامل لو قديم", en: "Replace the cartridge, or the whole mixer if it is old" },
        diy: { ar: "فك رأس الحنفية (الفلتر) ونقّعه في خل أبيض ساعة لإزالة الأملاح", en: "Unscrew the tap's aerator and soak it in white vinegar for an hour to remove the salts" },
      },
      {
        cause: { ar: "اللي المرن تحت المغسلة قديم أو مفكوك", en: "The flexible hose under the sink is old or loose" },
        fix: { ar: "تبديل اللي", en: "Replace the flexible hose" },
        diy: { ar: "سكّر محبس الزاوية تحت المغسلة، وشد وصلة اللي باليد بدون قوة زايدة", en: "Close the angle valve under the sink and hand-tighten the hose connection" },
      },
      {
        cause: { ar: "محبس الزاوية نفسه يسرب", en: "The angle valve itself is leaking" },
        fix: { ar: "تبديل محبس الزاوية", en: "Replace the angle valve" },
        diy: null,
      },
    ],
  },
  {
    id: "DRAIN",
    match: has(/مسدود|مسدوده|انسداد|بلاع|ما يصرف|مايصرف|يصرف ببطء|ما ينزل|clog|block|drain|slow/i),
    category: "PLUMBING",
    title: { ar: "انسداد تصريف", en: "Blocked drain" },
    labor: "DRAIN_UNCLOG",
    materials: [],
    causes: [
      {
        cause: { ar: "شعر أو دهون متجمعة في السيفون", en: "Hair or grease collected in the trap" },
        fix: { ar: "فك السيفون وتنظيفه", en: "Open and clean the trap" },
        diy: { ar: "صب ماء حار (مو مغلي على البلاستيك) واستخدم الشفاط (الكباس)، ولا تخلط مواد تسليك كيميائية", en: "Pour hot water and use a plunger; don't mix chemical drain cleaners" },
      },
      {
        cause: { ar: "انسداد أعمق في خط الصرف", en: "A blockage deeper in the drain line" },
        fix: { ar: "تسليك الخط بالماكينة (السوستة)", en: "Clear the line with a drain machine" },
        diy: null,
      },
    ],
  },
  {
    id: "TOILET",
    match: has(/سيفون|كرسي|خزان الحمام|السيفون|flush|toilet|cistern/i),
    category: "PLUMBING",
    title: { ar: "سيفون الحمام يسرب أو ما يعبي", en: "Toilet cistern running or not filling" },
    labor: "LEAK_FIX",
    materials: [{ key: "CISTERN_KIT", qty: 1 }],
    causes: [
      {
        cause: { ar: "جلدة السيفون (الفلابر) تالفة فالماء يمشي على طول", en: "A worn flapper lets water run all the time" },
        fix: { ar: "تبديل طقم الخزان", en: "Replace the cistern fittings" },
        diy: null,
      },
      {
        cause: { ar: "العوامة ضبطها غلط", en: "The float is set wrong" },
        fix: { ar: "ضبط العوامة", en: "Adjust the float" },
        diy: { ar: "افتح غطا الخزان ونزّل العوامة شوي حتى يوقف الماء تحت فتحة الفائض", en: "Lift the cistern lid and lower the float so the water stops below the overflow" },
      },
    ],
  },
  {
    id: "HEATER",
    match: has(/سخان|ماء حار|مويه حاره|موية حارة|الماء بارد|hot water|heater/i),
    category: "PLUMBING",
    title: { ar: "السخان ما يسخن", en: "Water heater not heating" },
    labor: "VISIT",
    materials: [{ key: "HEATER_ELEMENT", qty: 1 }],
    causes: [
      {
        cause: { ar: "قاطع السخان أو مفتاحه طافي", en: "The heater's breaker or switch is off" },
        fix: { ar: "تشغيل القاطع وفحص سبب فصله", en: "Reset the breaker and check why it tripped" },
        diy: { ar: "تأكد إن مفتاح السخان شغال، وارفع قاطعه مرة وحدة بس. لو فصل مرة ثانية اتركه وكلمنا", en: "Check the heater switch is on and reset its breaker once only. If it trips again, leave it and tell us" },
      },
      {
        cause: { ar: "الهيتر (المقاومة) محروق", en: "The heating element has burned out" },
        fix: { ar: "تبديل الهيتر", en: "Replace the element" },
        diy: null,
      },
      {
        cause: { ar: "الثرموستات خربان", en: "A faulty thermostat" },
        fix: { ar: "تبديل الثرموستات", en: "Replace the thermostat" },
        diy: null,
      },
    ],
  },
  {
    id: "LOW_PRESSURE",
    match: has(/ضغط|ضعيف|خفيف|pressure|weak/i),
    category: "PLUMBING",
    title: { ar: "ضغط الماء ضعيف", en: "Low water pressure" },
    labor: "VISIT",
    materials: [],
    causes: [
      {
        cause: { ar: "أملاح في رأس الحنفية أو الدش", en: "Salt build-up in the tap or shower head" },
        fix: { ar: "تنظيف أو تبديل الرأس", en: "Clean or replace the head" },
        diy: { ar: "فك رأس الحنفية أو الدش ونقّعه في خل أبيض ساعة", en: "Unscrew the tap or shower head and soak it in white vinegar for an hour" },
      },
      {
        cause: { ar: "محبس نص مسكر", en: "A valve that is half closed" },
        fix: { ar: "فتح المحابس بالكامل", en: "Open the valves fully" },
        diy: { ar: "تأكد إن محبس الزاوية تحت المغسلة مفتوح للآخر", en: "Make sure the angle valve under the sink is fully open" },
      },
      {
        cause: { ar: "مشكلة في الخزان أو المضخة", en: "A problem with the tank or pump" },
        fix: { ar: "فحص المضخة ومستوى الخزان", en: "Check the pump and the tank level" },
        diy: null,
      },
    ],
  },
  {
    id: "PIPE_LEAK",
    match: has(/تسريب|تسرب|يسرب|يسرّب|ينقط|نقط|رطوبة|leak|drip|damp/i),
    category: "PLUMBING",
    title: { ar: "تسريب ماء", en: "Water leak" },
    labor: "LEAK_FIX",
    materials: [{ key: "SILICONE", qty: 1 }],
    causes: [
      {
        cause: { ar: "وصلة مفكوكة أو جلدة تالفة", en: "A loose joint or worn seal" },
        fix: { ar: "شد الوصلة أو تبديل الجلدة", en: "Tighten the joint or replace the seal" },
        diy: { ar: "سكّر أقرب محبس ونشّف المكان وحط وعاء تحت التسريب", en: "Close the nearest valve, dry the area and put a bowl under the leak" },
      },
      {
        cause: { ar: "ماسورة قديمة أو مكسورة", en: "An old or cracked pipe" },
        fix: { ar: "تبديل الجزء التالف من الماسورة", en: "Replace the damaged section of pipe" },
        diy: null,
      },
    ],
  },
  {
    id: "SOCKET",
    match: has(/فيش|افياش|أفياش|socket|outlet|plug/i),
    category: "ELECTRICAL",
    title: { ar: "فيش ما يشتغل", en: "Socket not working" },
    labor: "SOCKET_REPLACE",
    materials: [{ key: "SOCKET", qty: 1 }],
    causes: [
      {
        cause: { ar: "القاطع فاصل", en: "The breaker has tripped" },
        fix: { ar: "رفع القاطع وفحص سبب الفصل", en: "Reset the breaker and find why it tripped" },
        diy: { ar: "افصل الأجهزة من الفيش وارفع القاطع مرة وحدة. لو فصل مرة ثانية لا تعيد", en: "Unplug everything from the socket and reset the breaker once. If it trips again, don't retry" },
      },
      {
        cause: { ar: "الفيش محروق أو تالف", en: "The socket is burned or damaged" },
        fix: { ar: "تبديل الفيش", en: "Replace the socket" },
        diy: null,
      },
      {
        cause: { ar: "سلك مفكوك داخل العلبة", en: "A loose wire in the box" },
        fix: { ar: "شد التوصيلات", en: "Tighten the connections" },
        diy: null,
      },
    ],
  },
  {
    id: "LIGHT",
    match: has(/لمبة|لمبه|لمبات|نور|إضاءة|اضاءة|اضاءه|سبوت|light|bulb|lamp/i),
    category: "ELECTRICAL",
    title: { ar: "إنارة ما تشتغل", en: "Light not working" },
    labor: "LIGHT_INSTALL",
    materials: [{ key: "LED_BULB", qty: 1 }],
    causes: [
      {
        cause: { ar: "اللمبة محروقة", en: "The bulb has burned out" },
        fix: { ar: "تبديل اللمبة", en: "Replace the bulb" },
        diy: { ar: "اطفِ المفتاح وبدّل اللمبة بنفس النوع والقاعدة", en: "Switch off and replace the bulb with the same type and base" },
      },
      {
        cause: { ar: "مفتاح الإنارة تالف", en: "A faulty light switch" },
        fix: { ar: "تبديل المفتاح", en: "Replace the switch" },
        diy: null,
      },
      {
        cause: { ar: "محوّل (درايفر) السبوت خربان", en: "A failed LED driver" },
        fix: { ar: "تبديل الدرايفر أو السبوت", en: "Replace the driver or the spotlight" },
        diy: null,
      },
    ],
  },
];

export function findProblem(text: string): KbProblem | null {
  return PROBLEMS.find((p) => p.match(text)) ?? null;
}

/** "ar" when the text has Arabic letters, "en" when it has only Latin ones, null otherwise. */
export function languageOf(text: string): "ar" | "en" | null {
  if (/[؀-ۿ]/.test(text)) return "ar";
  if (/[A-Za-z]/.test(text)) return "en";
  return null;
}
