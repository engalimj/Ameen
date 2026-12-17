// Common home maintenance problems and their likely causes, used when the agent
// runs without ANTHROPIC_API_KEY (and as a reference for what a good answer
// looks like). Each problem lists the causes most likely first, how each is
// fixed, and what the person can safely do themselves ("" = technician only).
// Matching is by words in what the person said; the first problem that matches wins.
// The list also goes into the Claude prompt as a reference (referenceForPrompt).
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

/** One cause: [cause ar, cause en], [fix ar, fix en], and [diy ar, diy en] or nothing for technician only. */
const c = (cause: [string, string], fix: [string, string], diy?: [string, string]): KbCause => ({
  cause: { ar: cause[0], en: cause[1] },
  fix: { ar: fix[0], en: fix[1] },
  diy: diy ? { ar: diy[0], en: diy[1] } : null,
});
const p = (
  id: string,
  match: (t: string) => boolean,
  category: Category,
  title: [string, string],
  labor: string,
  materials: { key: string; qty: number }[],
  causes: KbCause[],
): KbProblem => ({ id, match, category, title: { ar: title[0], en: title[1] }, labor, materials, causes });

const SMELL = /ريحة|ريحه|رائحة|رايحة|smell|odou?r/i;
const BLOCKED = /مسدود|مسدوده|انسداد|سدّ|ما يصرف|مايصرف|يصرف ببطء|ما ينزل|يطفح|طفح|clog|block|overflow|slow/i;
const NOT_WORKING = /ما يشتغل|مايشتغل|ما تشتغل|ماتشتغل|خربان|خربانه|خربت|خرب|عطلان|عطلانه|معطل|واقف|وقف|طافي|ما يولع|ما تولع|not working|doesn'?t work|stopped|broken|dead|won'?t/i;

// Order matters: the first match wins, so specific problems come before general ones
// (a washing machine before a "مغسلة" sink, an AC drip before a general leak).
export const PROBLEMS: KbProblem[] = [
  // ---------- Appliances ----------
  p("WASHER", has(/غسال|مغسلة الملابس|مغسلة ملابس|مغسله الملابس|washing machine|washer\b/i), "OTHER",
    ["غسالة الملابس ما تشتغل عدل", "Washing machine not working properly"], "VISIT", [], [
    c(["الغطا مو مسكر عدل أو قفل الأطفال شغال", "The lid isn't fully closed or the child lock is on"],
      ["فحص حساس الغطا ولوحة التحكم", "Check the lid sensor and the control panel"],
      ["تأكد إن الفيش موصل والغطا مسكر، وطفّ قفل الأطفال (غالبًا ضغطة طويلة على زرين مكتوب تحتهم Child Lock) وأعد التشغيل", "Check it is plugged in and the lid is shut, turn off the child lock (usually a long press on two buttons marked Child Lock) and restart"]),
    c(["محبس الماء خلف الغسالة مسكر أو فلتر دخول الماء مسدود بالأملاح", "The water tap behind it is closed or the inlet filter is blocked with salts"],
      ["تنظيف فلتر الدخول أو تبديل خرطوم الماء", "Clean the inlet filter or replace the inlet hose"],
      ["افتح محبس الماء خلف الغسالة للآخر، وتأكد إن الخرطوم مو مثني", "Open the tap behind the machine fully and check the hose isn't kinked"]),
    c(["فلتر أو مضخة التصريف مسدودة فما تكمل الدورة", "The drain filter or pump is blocked, so the cycle doesn't finish"],
      ["تنظيف فلتر التصريف أو تبديل المضخة", "Clean the drain filter or replace the pump"]),
    c(["عطل في الموتور أو السير أو اللوحة الإلكترونية", "A fault in the motor, belt or control board"],
      ["فحص الفني وتبديل القطعة التالفة", "The technician tests and replaces the faulty part"]),
  ]),
  p("DISHWASHER", has(/غسالة الصحون|غسالة صحون|غسالة الاطباق|غسالة أطباق|dishwasher/i), "OTHER",
    ["غسالة الصحون فيها مشكلة", "Dishwasher problem"], "VISIT", [], [
    c(["فلتر القاع مسدود ببقايا الأكل", "The bottom filter is clogged with food"],
      ["تنظيف الفلتر وخط التصريف", "Clean the filter and the drain line"],
      ["طلّع الفلتر من قاع الغسالة واغسله تحت الماء", "Take out the filter at the bottom and rinse it"]),
    c(["أذرع الرش مسدودة بالأملاح فالصحون تطلع وسخة", "Spray arms blocked with salts, so dishes come out dirty"],
      ["تنظيف الأذرع وإزالة الأملاح", "Clean the arms and descale"],
      ["فك الأذرع ونظّف فتحاتها بعود، وشغّل دورة فاضية مع خل أو منظف أملاح", "Remove the arms, clear the holes with a toothpick and run an empty cycle with vinegar or descaler"]),
    c(["مضخة التصريف أو الدخول تالفة", "A faulty drain or inlet pump"],
      ["تبديل المضخة", "Replace the pump"]),
  ]),
  p("FRIDGE", has(/ثلاج|برادة|براده|فريزر|fridge|refrigerator|freezer/i), "OTHER",
    ["الثلاجة ما تبرد", "Fridge not cooling"], "VISIT", [], [
    c(["منظم الحرارة على درجة ضعيفة أو الباب ما يسكر عدل", "The thermostat is set too warm or the door doesn't seal"],
      ["ضبط المنظم أو تبديل جلدة الباب", "Adjust the thermostat or replace the door seal"],
      ["تأكد إن المنظم على الوسط أو أبرد، وإن الباب يسكر وما فيه شي يمنعه", "Set the thermostat to the middle or colder and check nothing stops the door closing"]),
    c(["الملف الخلفي عليه غبار أو الثلاجة لاصقة بالجدار", "Dusty coils at the back, or the fridge is pushed against the wall"],
      ["تنظيف الملف وترك مسافة للتهوية", "Clean the coils and leave room for air"],
      ["بعّدها عن الجدار 10 سم تقريبًا", "Move it about 10 cm away from the wall"]),
    c(["نقص غاز أو عطل في الكمبروسر أو مروحة الفريزر", "Low refrigerant, or a compressor or freezer-fan fault"],
      ["فحص الفني وتعبئة الغاز أو تبديل القطعة", "The technician tests, recharges or replaces the part"]),
  ]),
  p("OVEN", has(/فرن|طباخ|موقد|عين الغاز|شعلة|oven|stove|cooker|hob|burner/i), "OTHER",
    ["الفرن أو الطباخ ما يشتغل عدل", "Oven or stove not working properly"], "VISIT", [], [
    c(["فتحات الشعلة مسدودة بالأكل أو الغطا مو راكب عدل", "Burner holes blocked with food or the cap is misplaced"],
      ["تنظيف رؤوس الشعلات", "Clean the burner heads"],
      ["والطباخ بارد ومسكّر، نظّف رأس الشعلة بفرشاة ورجّع الغطا في مكانه", "With the stove cold and off, brush the burner head clean and seat the cap properly"]),
    c(["الشرارة (الإشعال) ضعيفة أو البطارية خلصت", "Weak igniter, or its battery is flat"],
      ["تبديل الإشعال أو البطارية", "Replace the igniter or the battery"],
      ["لو فيه بطارية للإشعال بدّلها", "If the igniter takes a battery, replace it"]),
    c(["الثرموستات أو مقاومة الفرن الكهربائي تالفة", "A faulty thermostat or heating element (electric oven)"],
      ["تبديل القطعة التالفة", "Replace the faulty part"]),
  ]),
  p("EXHAUST_FAN", has(/شفاط|مروحة الحمام|مروحة المطبخ|exhaust|extractor|range hood|hood/i), "ELECTRICAL",
    ["الشفاط ما يشتغل أو صوته عالي", "Exhaust fan not working or noisy"], "VISIT", [], [
    c(["فلتر الشفاط مليان دهون أو غبار", "The fan filter is full of grease or dust"],
      ["تنظيف أو تبديل الفلتر", "Clean or replace the filter"],
      ["طلّع فلتر شفاط المطبخ ونقّعه في ماء حار وصابون", "Take out the kitchen hood filter and soak it in hot soapy water"]),
    c(["موتور الشفاط تالف أو المروحة مرتخية", "A failed motor or a loose fan blade"],
      ["تبديل الموتور أو الشفاط", "Replace the motor or the fan"]),
  ]),

  // ---------- AC ----------
  p("AC_DRIP", has(AC, /يقطر|يقطّر|ينقط|ينقّط|نقط|تنقيط|يسرب|يسرّب|تسريب|ينزل ماء|ينزل مويه|ماء|ماي|مويه|موية|drip|leak|water/i), "AC",
    ["مكيف ينقط ماء", "AC dripping water"], "AC_WASH", [], [
    c(["مجرى التصريف الداخلي (الدرين) مسدود بالغبار أو الطحالب", "The indoor drain line is blocked with dust or algae"],
      ["تسليك المجرى ونفخه بهواء مضغوط وتنظيف صينية التصريف", "Clear the drain line with compressed air and clean the drain tray"],
      ["اطفِ المكيف، وصب كوب ماء دافي ببطء في صينية التصريف وتأكد إنه يطلع من الخرطوم برّا", "Switch the AC off, pour a cup of warm water slowly into the drain tray and check it comes out of the hose outside"]),
    c(["الفلاتر وسخة، فيتجمد الملف ثم يذوب الثلج وينقط", "Dirty filters make the coil freeze, then the ice melts and drips"],
      ["غسيل المكيف وتنظيف الملف", "Wash the AC and clean the coil"],
      ["طلّع الفلاتر واغسلها بماء وصابون وخلها تنشف ثم رجعها", "Take out the filters, wash them with soap and water, let them dry and put them back"]),
    c(["خرطوم التصريف مثني أو مفكوك أو ميلانه غلط", "The drain hose is kinked, loose or not sloping down"],
      ["تعديل الخرطوم أو تبديله", "Straighten or replace the hose"]),
  ]),
  p("AC_SMELL", has(AC, SMELL), "AC",
    ["ريحة من المكيف", "Bad smell from the AC"], "AC_WASH", [], [
    c(["فطريات وغبار في الفلاتر والملف الداخلي", "Mould and dust in the filters and indoor coil"],
      ["غسيل المكيف وتعقيم الملف", "Wash the AC and disinfect the coil"],
      ["اغسل الفلاتر، وشغّل المكيف على وضع المروحة ربع ساعة قبل ما تطفيه عشان ينشف", "Wash the filters and run the AC on fan only for 15 minutes before switching off so it dries"]),
    c(["ماء راكد في صينية التصريف", "Standing water in the drain tray"],
      ["تسليك وتنظيف الصينية", "Clear and clean the tray"]),
  ]),
  p("AC_NOISE", has(AC, /صوت|ازعاج|إزعاج|يطقطق|طقطقة|يهز|اهتزاز|noise|noisy|rattl|vibrat|click/i), "AC",
    ["المكيف يطلع صوت", "AC making noise"], "AC_NOT_COOLING", [], [
    c(["غطا أو برغي مرتخي يهتز", "A loose panel or screw vibrating"],
      ["شد الأغطية والقواعد", "Tighten the panels and mounts"]),
    c(["ريشة المروحة وسخة أو مكسورة", "A dirty or cracked fan blade"],
      ["تنظيف أو تبديل المروحة", "Clean or replace the fan"]),
    c(["بيليا موتور المروحة تالفة أو الكمبروسر يعاني", "Worn fan-motor bearings or a struggling compressor"],
      ["فحص الموتور والكمبروسر وتبديل التالف", "Check the motor and compressor and replace what has failed"]),
  ]),
  p("AC_NO_POWER", has(AC, NOT_WORKING), "AC",
    ["المكيف ما يشتغل", "AC won't turn on"], "AC_NOT_COOLING", [{ key: "AC_CAPACITOR", qty: 1 }], [
    c(["بطاريات الريموت خلصانة أو الريموت على وضع غلط", "Flat remote batteries or the remote is on the wrong mode"],
      ["تبديل الريموت", "Replace the remote"],
      ["بدّل بطاريات الريموت وتأكد إنه على وضع التبريد", "Change the remote batteries and check it is on cool mode"]),
    c(["قاطع المكيف فاصل", "The AC breaker has tripped"],
      ["فحص سبب الفصل", "Find why it tripped"],
      ["ارفع قاطع المكيف مرة وحدة بس. لو فصل مرة ثانية لا تعيد وأرسل لنا", "Reset the AC breaker once only. If it trips again, don't retry and tell us"]),
    c(["المكثف (الكباسيتر) أو اللوحة الإلكترونية تالفة", "A failed capacitor or control board"],
      ["تبديل القطعة", "Replace the part"]),
  ]),
  p("AC_NOT_COOLING", has(AC), "AC",
    ["مكيف ما يبرد", "AC not cooling"], "AC_NOT_COOLING", [], [
    c(["الفلاتر أو الملف وسخ فيضعف الهواء البارد", "Dirty filters or coil weaken the cold air"],
      ["غسيل المكيف وتنظيف الملف", "Wash the AC and clean the coil"],
      ["اغسل الفلاتر، وتأكد إن الريموت على وضع التبريد والحرارة بين 22 و24", "Wash the filters, and check the remote is on cool mode at 22 to 24 degrees"]),
    c(["نقص فريون بسبب تسريب", "Low refrigerant from a leak"],
      ["فحص التسريب ولحامه ثم تعبئة الفريون", "Find and seal the leak, then recharge the refrigerant"]),
    c(["عطل في المكثف (الكباسيتر) أو مروحة الوحدة الخارجية", "A faulty capacitor or outdoor fan"],
      ["فحص المكثف والمروحة وتبديل التالف", "Test the capacitor and fan and replace the faulty part"]),
  ]),

  // ---------- Plumbing ----------
  p("NO_WATER", has(/ما فيه ماء|مافيه ماء|ما فيه مويه|مافي مويه|مافي ماء|ما فيه موية|انقطع الماء|انقطعت المويه|الماء مقطوع|المويه مقطوعة|الخزان فاضي|خزان الماء|خزان المويه|الخزان العلوي|مضخة|مضخه|دينمو|ماطور الماء|no water|water tank|pump/i), "PLUMBING",
    ["ما فيه ماء أو مشكلة في الخزان والمضخة", "No water, or a tank or pump problem"], "VISIT", [], [
    c(["الخزان العلوي فاضي لأن المضخة ما ترفع الماء", "The roof tank is empty because the pump isn't filling it"],
      ["فحص المضخة والعوامة", "Check the pump and the float switch"],
      ["تأكد إن قاطع المضخة شغال", "Check the pump's breaker is on"]),
    c(["عوامة الخزان معلقة", "The tank float valve is stuck"],
      ["تعديل أو تبديل العوامة", "Adjust or replace the float valve"]),
    c(["انقطاع من الشبكة أو الخزان الأرضي فاضي", "A mains supply cut or the ground tank is empty"],
      ["التأكد من التوريد أو طلب وايت", "Check the supply or order a water tanker"],
      ["اسأل الجيران أو إدارة المجمع إذا الانقطاع عام", "Ask neighbours or the compound office whether the cut is general"]),
  ]),
  p("HEATER", has(/سخان|ماء حار|ماي حار|مويه حاره|موية حارة|الماء بارد|ما فيه حار|hot water|heater/i), "PLUMBING",
    ["السخان ما يسخن", "Water heater not heating"], "VISIT", [{ key: "HEATER_ELEMENT", qty: 1 }], [
    c(["قاطع السخان أو مفتاحه طافي", "The heater's breaker or switch is off"],
      ["تشغيل القاطع وفحص سبب فصله", "Reset the breaker and check why it tripped"],
      ["تأكد إن مفتاح السخان شغال، وارفع قاطعه مرة وحدة بس. لو فصل مرة ثانية اتركه وكلمنا", "Check the heater switch is on and reset its breaker once only. If it trips again, leave it and tell us"]),
    c(["الهيتر (المقاومة) محروق أو عليه أملاح", "The heating element has burned out or is scaled"],
      ["تبديل الهيتر", "Replace the element"]),
    c(["الثرموستات خربان", "A faulty thermostat"],
      ["تبديل الثرموستات", "Replace the thermostat"]),
  ]),
  p("TOILET_CLOG", has(/كرسي|المرحاض|toilet/i, BLOCKED), "PLUMBING",
    ["كرسي الحمام مسدود", "Blocked toilet"], "DRAIN_UNCLOG", [], [
    c(["مناديل أو أغراض نازلة في الكرسي", "Wipes or objects flushed down the toilet"],
      ["تسليك الكرسي", "Clear the toilet"],
      ["استخدم الشفاط (الكباس) بضغطات قوية، ولا ترمي مناديل مبللة في الكرسي", "Use a plunger with firm strokes, and don't flush wet wipes"]),
    c(["انسداد في خط الصرف الرئيسي", "A blockage in the main drain line"],
      ["تسليك الخط بالماكينة", "Clear the line with a drain machine"]),
  ]),
  p("DRAIN_SMELL", has(SMELL, /مجاري|بلاع|صرف|حمام|مغسل|drain|sewer|bathroom/i), "PLUMBING",
    ["ريحة مجاري", "Drain smell"], "DRAIN_UNCLOG", [{ key: "BASIN_TRAP", qty: 1 }], [
    c(["سيفون البلاعة ناشف لأنها ما تُستخدم", "A dry floor-drain trap because it isn't used"],
      ["تعبئة أو تبديل السيفون", "Refill or replace the trap"],
      ["صب سطل ماء في البلاعة كل أسبوع، وغطّها لو ما تستخدمها", "Pour a bucket of water into the drain every week, and cover it if unused"]),
    c(["سيفون المغسلة مفكوك أو تالف", "A loose or broken basin trap"],
      ["شد أو تبديل السيفون", "Tighten or replace the trap"]),
    c(["مشكلة في التهوية أو خط الصرف", "A vent or drain-line problem"],
      ["فحص خط الصرف والتهوية", "Inspect the drain line and vent"]),
  ]),
  p("DRAIN", has(BLOCKED), "PLUMBING",
    ["انسداد تصريف", "Blocked drain"], "DRAIN_UNCLOG", [], [
    c(["شعر أو دهون متجمعة في السيفون", "Hair or grease collected in the trap"],
      ["فك السيفون وتنظيفه", "Open and clean the trap"],
      ["صب ماء حار (مو مغلي على البلاستيك) واستخدم الشفاط (الكباس)، ولا تخلط مواد تسليك كيميائية", "Pour hot water and use a plunger; don't mix chemical drain cleaners"]),
    c(["انسداد أعمق في خط الصرف", "A blockage deeper in the drain line"],
      ["تسليك الخط بالماكينة (السوستة)", "Clear the line with a drain machine"]),
  ]),
  p("TOILET", has(/سيفون|كرسي|خزان الحمام|flush|toilet|cistern/i), "PLUMBING",
    ["سيفون الحمام يسرب أو ما يعبي", "Toilet cistern running or not filling"], "LEAK_FIX", [{ key: "CISTERN_KIT", qty: 1 }], [
    c(["جلدة السيفون (الفلابر) تالفة فالماء يمشي على طول", "A worn flapper lets water run all the time"],
      ["تبديل طقم الخزان", "Replace the cistern fittings"]),
    c(["العوامة ضبطها غلط", "The float is set wrong"],
      ["ضبط العوامة", "Adjust the float"],
      ["افتح غطا الخزان ونزّل العوامة شوي حتى يوقف الماء تحت فتحة الفائض", "Lift the cistern lid and lower the float so the water stops below the overflow"]),
    c(["محبس الزاوية خلف الكرسي مسكر أو مسدود", "The angle valve behind the toilet is closed or blocked"],
      ["فتح أو تبديل المحبس", "Open or replace the valve"],
      ["تأكد إن المحبس خلف الكرسي مفتوح", "Check the valve behind the toilet is open"]),
  ]),
  p("LOW_PRESSURE", has(/ضغط|ضعيف|خفيف|pressure|weak/i), "PLUMBING",
    ["ضغط الماء ضعيف", "Low water pressure"], "VISIT", [], [
    c(["أملاح في رأس الحنفية أو الدش", "Salt build-up in the tap or shower head"],
      ["تنظيف أو تبديل الرأس", "Clean or replace the head"],
      ["فك رأس الحنفية أو الدش ونقّعه في خل أبيض ساعة", "Unscrew the tap or shower head and soak it in white vinegar for an hour"]),
    c(["محبس نص مسكر", "A valve that is half closed"],
      ["فتح المحابس بالكامل", "Open the valves fully"],
      ["تأكد إن محبس الزاوية تحت المغسلة مفتوح للآخر", "Make sure the angle valve under the sink is fully open"]),
    c(["مشكلة في الخزان أو المضخة", "A problem with the tank or pump"],
      ["فحص المضخة ومستوى الخزان", "Check the pump and the tank level"]),
  ]),
  p("MIXER_LEAK", has(/خلاط|حنفي|محبس|دش|شاور|mixer|tap|faucet|valve|hose|shower/i), "PLUMBING",
    ["تسريب من الخلاط أو الحنفية", "Leaking mixer or tap"], "FAUCET_REPLACE", [{ key: "FLEX_HOSE", qty: 2 }], [
    c(["الأملاح أكلت كارتريدج الخلاط أو الجلد الداخلي", "Hard-water salts have worn the mixer cartridge or washer"],
      ["تبديل الكارتريدج، أو الخلاط كامل لو قديم", "Replace the cartridge, or the whole mixer if it is old"],
      ["فك رأس الحنفية (الفلتر) ونقّعه في خل أبيض ساعة لإزالة الأملاح", "Unscrew the tap's aerator and soak it in white vinegar for an hour to remove the salts"]),
    c(["اللي المرن تحت المغسلة قديم أو مفكوك", "The flexible hose under the sink is old or loose"],
      ["تبديل اللي", "Replace the flexible hose"],
      ["سكّر محبس الزاوية تحت المغسلة، وشد وصلة اللي باليد بدون قوة زايدة", "Close the angle valve under the sink and hand-tighten the hose connection"]),
    c(["محبس الزاوية نفسه يسرب", "The angle valve itself is leaking"],
      ["تبديل محبس الزاوية", "Replace the angle valve"]),
  ]),

  // ---------- Building ----------
  p("ROOF_LEAK", has(/مطر|امطار|أمطار|السطح|سطح|rain|roof/i), "PLUMBING",
    ["تسريب من السقف وقت المطر", "Roof leaking when it rains"], "VISIT", [], [
    c(["عزل السطح متشقق أو قديم", "Cracked or old roof waterproofing"],
      ["ترميم العزل المائي", "Repair the waterproofing"]),
    c(["مزراب أو تصريف السطح مسدود فيتجمع الماء", "A blocked roof drain lets water pool"],
      ["تسليك تصريف السطح", "Clear the roof drain"],
      ["لو تقدر توصل للسطح بأمان، شيل الأوراق والتراب من فتحة التصريف", "If you can reach the roof safely, clear leaves and dirt from the drain opening"]),
  ]),
  p("DAMP", has(/رطوب|عفن|فطري|تقشر|تقشّر|انتفاخ الدهان|بقع|mou?ld|damp|peel|stain|seep/i), "PLUMBING",
    ["رطوبة أو عفن في الجدار", "Damp or mould on a wall"], "LEAK_FIX", [], [
    c(["تسريب من ماسورة داخل الجدار (غالبًا خلف حمام أو مطبخ)", "A leaking pipe inside the wall, usually behind a bathroom or kitchen"],
      ["كشف التسريب وإصلاح الماسورة ثم الترميم", "Find the leak, fix the pipe, then repair the wall"],
      ["سكّر كل الحنفيات وشوف عداد الماء، لو يدور فيه تسريب", "Close all taps and watch the water meter; if it moves, there is a leak"]),
    c(["تكثف من قلة التهوية", "Condensation from poor ventilation"],
      ["تحسين التهوية ودهان مقاوم للرطوبة", "Improve ventilation and use damp-resistant paint"],
      ["افتح الشبابيك وشغّل الشفاط بعد الاستحمام، وامسح العفن بماء وكلور مخفف", "Open windows and run the fan after showers, and wipe mould with diluted bleach"]),
    c(["ماء مطر أو سقاية يدخل من الجدار الخارجي", "Rain or garden water getting through the outside wall"],
      ["عزل الجدار الخارجي", "Waterproof the outside wall"]),
  ]),
  p("CRACK_PAINT", has(/شقوق|شق في|شق بالجدار|تشقق|تشقّق|كسر في الجدار|دهان|بوية|صبغ|crack|paint/i), "OTHER",
    ["شقوق أو دهان تالف", "Wall cracks or damaged paint"], "HANDYMAN", [], [
    c(["شقوق شعرية في اللياسة من الحرارة والجفاف", "Hairline plaster cracks from heat and drying"],
      ["معجون ودهان", "Fill and repaint"]),
    c(["رطوبة تحت الدهان", "Damp under the paint"],
      ["علاج مصدر الرطوبة ثم الدهان", "Fix the source of damp, then repaint"]),
    c(["شق عريض أو يكبر قد يكون إنشائي", "A wide or growing crack may be structural"],
      ["معاينة مهندس", "An engineer's inspection"],
      ["علّم طرف الشق بقلم وتاريخ، ولو كبر خلال أيام أرسل لنا صورة", "Mark the crack ends with a pencil and the date, and send us a photo if it grows"]),
  ]),
  p("TILES", has(/بلاط|بلاطة|سيراميك|رخام|بورسلان|tile|tiles|marble/i), "OTHER",
    ["بلاط مكسور أو متحرك", "Broken or loose tiles"], "HANDYMAN", [{ key: "SILICONE", qty: 1 }], [
    c(["اللاصق تحت البلاطة ضعف أو فيه فراغ", "The adhesive under the tile failed or left a gap"],
      ["فك البلاطة وتركيبها من جديد", "Lift and re-lay the tile"]),
    c(["الترويب (الفواصل) تالف فيدخل الماء", "Worn grout lets water in"],
      ["تجديد الترويب", "Re-grout the joints"]),
  ]),

  // ---------- Doors, windows, fittings ----------
  p("WINDOW", has(/شباك|شبابيك|نافذة|نوافذ|دريشة|دريشه|سحاب|زجاج|window|sliding|glass/i), "OTHER",
    ["مشكلة في شباك أو باب سحاب", "Window or sliding door problem"], "HANDYMAN", [], [
    c(["عجلات أو مجرى السحاب وسخ أو تالف", "Dirty or worn sliding rollers or track"],
      ["تنظيف المجرى أو تبديل العجلات", "Clean the track or replace the rollers"],
      ["نظّف المجرى بالمكنسة وفرشاة، ورش سيليكون سبراي خفيف", "Vacuum and brush the track, then spray a little silicone lubricant"]),
    c(["القفل أو المقبض مكسور", "A broken latch or handle"],
      ["تبديل القفل أو المقبض", "Replace the latch or handle"]),
    c(["جلدة العزل تالفة فيدخل غبار أو ماء", "Worn seals let dust or water in"],
      ["تبديل الجلدة والسيليكون", "Replace the seals and silicone"]),
  ]),
  p("CABINET", has(/دولاب|دواليب|خزانة|كبت|كبوت|درج|ادراج|أدراج|مفصلة|cabinet|wardrobe|cupboard|drawer/i), "OTHER",
    ["باب دولاب أو درج مكسور", "Cabinet door or drawer broken"], "HANDYMAN", [], [
    c(["مفصلة الباب مرتخية أو مكسورة", "A loose or broken hinge"],
      ["شد أو تبديل المفصلة", "Tighten or replace the hinge"],
      ["شد براغي المفصلة بمفك، وفيه برغي ضبط يرفع وينزل الباب", "Tighten the hinge screws; there is also an adjustment screw that lifts and aligns the door"]),
    c(["سكة الدرج طالعة من مكانها أو مكسورة", "The drawer runner has come off or broken"],
      ["تركيب أو تبديل السكة", "Refit or replace the runner"],
      ["طلّع الدرج كامل ورجّعه على السكة بزاوية", "Pull the drawer fully out and refit it onto the runners at an angle"]),
  ]),
  p("CURTAIN", has(/ستار|ستاره|ستائر|برادي|curtain|blind/i), "OTHER",
    ["الستارة طايحة أو السكة مكسورة", "Curtain or rail fallen or broken"], "HANDYMAN", [], [
    c(["براغي السكة طلعت من الجدار أو الجبس", "The rail screws pulled out of the wall or ceiling board"],
      ["إعادة التثبيت بفيشر مناسب", "Refix with proper wall plugs"]),
    c(["سكة أو حلقات مكسورة", "A broken rail or rings"],
      ["تبديل السكة أو الحلقات", "Replace the rail or rings"]),
  ]),
  p("DOOR_LOCK", has(/باب|بيبان|قفل|كالون|مفتاح الباب|مقبض|door|lock|hinge|handle/i), "OTHER",
    ["مشكلة في باب أو قفل", "Door or lock problem"], "HANDYMAN", [], [
    c(["براغي المفصلات مرتخية فالباب نازل ويحتك", "Loose hinge screws make the door drop and rub"],
      ["شد المفصلات أو تبديلها", "Tighten or replace the hinges"],
      ["شد براغي المفصلات بمفك", "Tighten the hinge screws with a screwdriver"]),
    c(["الكالون (السلندر) قديم أو معلق", "The lock cylinder is worn or sticking"],
      ["تزييت الكالون أو تبديله", "Lubricate or replace the cylinder"],
      ["رش زيت خفيف أو بودرة جرافيت في فتحة المفتاح", "Spray light oil or graphite powder into the keyhole"]),
    c(["الباب منفوخ من الرطوبة أو اللسان ما يركب في مكانه", "The door has swollen from damp or the latch misses the strike plate"],
      ["تعديل اللسان أو كشط الباب", "Adjust the strike plate or plane the door"]),
  ]),

  // ---------- Electrical ----------
  p("BREAKER_TRIP", has(/قاطع|طبلون|لوحة الكهرباء|يفصل|يطيح|breaker|trip|fuse/i), "ELECTRICAL",
    ["القاطع يفصل", "Breaker keeps tripping"], "PANEL_CHECK", [{ key: "BREAKER", qty: 1 }], [
    c(["أحمال كثيرة على نفس الخط (سخان، مكوى، غلاية مع بعض)", "Too many appliances on one circuit (heater, iron, kettle together)"],
      ["توزيع الأحمال أو تمديد خط جديد", "Spread the load or add a new circuit"],
      ["افصل الأجهزة الكبيرة وشغّلها وحدة وحدة، وارفع القاطع مرة وحدة بس", "Unplug large appliances, use them one at a time, and reset the breaker once only"]),
    c(["جهاز فيه عطل أو تماس", "A faulty appliance or a short circuit"],
      ["تحديد الجهاز أو الخط التالف وإصلاحه", "Find and fix the faulty appliance or circuit"],
      ["لو القاطع يفصل لما تشغّل جهاز معيّن، لا تستخدمه", "If it trips when a particular appliance is used, stop using it"]),
    c(["القاطع نفسه ضعيف أو تالف", "The breaker itself is weak or failed"],
      ["تبديل القاطع", "Replace the breaker"]),
  ]),
  p("DOORBELL", has(/جرس|انتركم|إنتركم|انترفون|doorbell|intercom|bell/i), "ELECTRICAL",
    ["الجرس أو الانتركم ما يشتغل", "Doorbell or intercom not working"], "VISIT", [], [
    c(["البطارية خلصت (في الجرس اللاسلكي)", "Flat battery (wireless bell)"],
      ["تبديل البطارية", "Replace the battery"],
      ["بدّل بطارية الجرس والزر الخارجي", "Change the batteries in the bell and the outside button"]),
    c(["سلك مفكوك أو محوّل تالف", "A loose wire or failed transformer"],
      ["فحص التوصيلات والمحوّل", "Check the wiring and transformer"]),
  ]),
  p("SOCKET", has(/فيش|افياش|أفياش|يشحن|socket|outlet|plug/i), "ELECTRICAL",
    ["فيش ما يشتغل", "Socket not working"], "SOCKET_REPLACE", [{ key: "SOCKET", qty: 1 }], [
    c(["القاطع فاصل", "The breaker has tripped"],
      ["رفع القاطع وفحص سبب الفصل", "Reset the breaker and find why it tripped"],
      ["افصل الأجهزة من الفيش وارفع القاطع مرة وحدة. لو فصل مرة ثانية لا تعيد", "Unplug everything from the socket and reset the breaker once. If it trips again, don't retry"]),
    c(["الفيش محروق أو تالف", "The socket is burned or damaged"],
      ["تبديل الفيش", "Replace the socket"]),
    c(["سلك مفكوك داخل العلبة", "A loose wire in the box"],
      ["شد التوصيلات", "Tighten the connections"]),
  ]),
  p("LIGHT", has(/لمبة|لمبه|لمبات|نور|إضاءة|اضاءة|اضاءه|سبوت|ثريا|light|bulb|lamp|chandelier/i), "ELECTRICAL",
    ["إنارة ما تشتغل", "Light not working"], "LIGHT_INSTALL", [{ key: "LED_BULB", qty: 1 }], [
    c(["اللمبة محروقة", "The bulb has burned out"],
      ["تبديل اللمبة", "Replace the bulb"],
      ["اطفِ المفتاح وبدّل اللمبة بنفس النوع والقاعدة", "Switch off and replace the bulb with the same type and base"]),
    c(["مفتاح الإنارة تالف", "A faulty light switch"],
      ["تبديل المفتاح", "Replace the switch"]),
    c(["محوّل (درايفر) السبوت خربان", "A failed LED driver"],
      ["تبديل الدرايفر أو السبوت", "Replace the driver or the spotlight"]),
  ]),

  // ---------- Leaks (general, after the specific ones) ----------
  p("PIPE_LEAK", has(/تسريب|تسرب|يسرب|يسرّب|ينقط|نقط|leak|drip/i), "PLUMBING",
    ["تسريب ماء", "Water leak"], "LEAK_FIX", [{ key: "SILICONE", qty: 1 }], [
    c(["وصلة مفكوكة أو جلدة تالفة", "A loose joint or worn seal"],
      ["شد الوصلة أو تبديل الجلدة", "Tighten the joint or replace the seal"],
      ["سكّر أقرب محبس ونشّف المكان وحط وعاء تحت التسريب", "Close the nearest valve, dry the area and put a bowl under the leak"]),
    c(["ماسورة قديمة أو مكسورة", "An old or cracked pipe"],
      ["تبديل الجزء التالف من الماسورة", "Replace the damaged section of pipe"]),
  ]),

  // ---------- Pests ----------
  p("PESTS", has(/صراصير|صرصور|حشرات|حشره|نمل|فئران|فأر|الفار|بق الفراش|ناموس|cockroach|roach|insect|pest|\bants?\b|\brats?\b|mice|mouse|bed ?bugs?|mosquito/i), "CLEANING",
    ["حشرات أو قوارض", "Insects or rodents"], "CLEANING", [], [
    c(["فتحات تصريف أو فراغات حول المواسير يدخل منها", "Drain openings or gaps around pipes let them in"],
      ["رش مبيد وسد الفتحات", "Spray treatment and seal the gaps"],
      ["غطّ البلاعات بالليل، ولا تخلي أكل أو زبالة مفتوحة", "Cover floor drains at night and don't leave food or rubbish open"]),
    c(["انتشار من شقة مجاورة أو من غرفة الزبالة", "Spread from a neighbouring flat or the rubbish room"],
      ["رش شامل للمبنى", "Treat the whole building"]),
  ]),
];

/** A short reference of the problems above, for the Claude prompt. */
export function referenceForPrompt(): string {
  return PROBLEMS.map((p) => `- ${p.title.en}: ${p.causes.map((x) => x.cause.en + (x.diy ? " (DIY: " + x.diy.en + ")" : "")).join("; ")}`).join("\n");
}

export function findProblem(text: string): KbProblem | null {
  return PROBLEMS.find((p) => p.match(text)) ?? null;
}

/** "ar" when the text has Arabic letters, "en" when it has only Latin ones, null otherwise. */
export function languageOf(text: string): "ar" | "en" | null {
  if (/[؀-ۿ]/.test(text)) return "ar";
  if (/[A-Za-z]/.test(text)) return "en";
  return null;
}
