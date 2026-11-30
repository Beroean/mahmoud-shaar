/**
 * The tracker's own words in English and Arabic: headings, explanations and statuses. The Strings
 * type makes both languages carry every entry. Arabic figures and dates arrive already written
 * with Arabic-Indic digits; years written into Arabic prose here go through arDigits.
 */
import { type Lang, arDigits } from "./i18n";

export interface Strings {
  pageTitle: string;
  home: string;
  countryProfile: string;
  toggle: string;
  toggleLabel: string;
  overline: string;
  titleA: string;
  titleB: string;
  intro: (n: number) => string;
  asideLead: string;
  asideRest: string;
  asideRule: string;
  asideLink: string;
  notBuilt: string;
  tallyHeading: (n: number) => string;
  tallyNote: (context: number, date: string) => string;
  tally: { better: string; worse: string; flat: string; none: string };
  verdict: { better: string; worse: string; flat: string; context: string; early: string; nobase: string };
  handEntered: string;
  notRefreshed: string;
  noFigures: string;
  howRead: string;
  keepInMind: string;
  source: string;
  earlierYears: string;
  higherBetter: string;
  lowerBetter: string;
  flatSentence: (rule: string) => string;
  readingLabel: string;
  ruleSinceFirst: string;
  ruleYear: (last: string, complete: boolean) => string;
  rulePeriod: (from: string, to: string, months: boolean, n: string) => string;
  noReadingEarly: string;
  noReadingBase: string;
  feedStale: (date: string) => string;
  feedFetched: (date: string) => string;
  feedNone: string;
  everyFigureWithSource: string;
  everyFigureSince: (year: string) => string;
  colDate: string;
  colFigure: string;
  colSource: string;
  checked: (date: string) => string;
  pts: (n: number) => string;
  places: (n: number) => string;
  touchChart: string;
  chartFall: string;
  chartAria: (label: string, from: string, to: string) => string;
  timelineHeading: string;
  timelineNote: string;
  eventSource: string;
  sourcesHeading: string;
  sourcesNote: string;
  statusCurated: string;
  statusFetched: (date: string) => string;
  statusStale: (date: string) => string;
  statusUnavailable: string;
  statusNotConfigured: string;
  statusNotInBuild: string;
  methodHeading: string;
  method: { title: string; body: string }[];
  cannotTellTitle: string;
  cannotTell: string[];
}

const EN: Strings = {
  pageTitle: "Syria Recovery Tracker · Mahmoud Shaar",
  home: "← Home",
  countryProfile: "Country Profile →",
  toggle: "العربية",
  toggleLabel: "اقرأ هذه الصفحة بالعربية",
  overline: "Syria Recovery Tracker",
  titleA: "Syria since Liberation Day,",
  titleB: "by the record",
  intro: (n) =>
    `${n} measures of displacement, violence, prices, aid, governance and connectivity, each compared before and after 8 December 2024, when the Assad government fell. Syria now marks the day as Liberation Day.`,
  asideLead: "Every figure is its publisher's, named beside it.",
  asideRest:
    'Most are downloaded each night from UN agencies, the World Bank and research groups. A few, marked "hand-entered", have no data feed and are copied from published reports, with a link to each.',
  asideRule:
    "The page reads each measure as better, worse or little changed by a fixed rule, shown with the measure. Things that got worse are counted and shown the same way as things that got better. It gives no overall score.",
  asideLink: "How it works and what it leaves out",
  notBuilt: "The figures for this page haven't been built here. They are built each night for the live site.",
  tallyHeading: (n) => `${n} measures, before the fall and since`,
  tallyNote: (context, date) =>
    `Each measure's latest figures are compared with the last ones from before the fall. The count does not weigh one measure against another and is not a score: fewer refugees abroad and a rise in diesel prices each count once. ${context} more are shown for context without a reading. Figures as of ${date}.`,
  tally: { better: "better", worse: "worse", flat: "little change", none: "no reading" },
  verdict: {
    better: "Better",
    worse: "Worse",
    flat: "Little change",
    context: "Not read",
    early: "No figure since the fall yet",
    nobase: "No figure from before",
  },
  handEntered: "hand-entered",
  notRefreshed: "not refreshed",
  noFigures: "No figures",
  howRead: "How this page reads it",
  keepInMind: "Keep in mind",
  source: "Source",
  earlierYears: "Earlier years:",
  higherBetter: "A higher figure is read as better.",
  lowerBetter: "A lower figure is read as better.",
  flatSentence: (rule) => `A difference of ${rule} counts as little change.`,
  readingLabel: "Reading:",
  ruleSinceFirst: "The first figure on record is compared with the latest.",
  ruleYear: (last, complete) =>
    `The last yearly figure up to ${last} is compared with the latest from 2025 on${complete ? ", leaving out the current year until it is over" : ""}.`,
  rulePeriod: (from, to, _months, n) =>
    `The average of the year before the fall (${from} to ${to}) is compared with the average of the latest ${n}. December 2024 itself counts on neither side.`,
  noReadingEarly: "There is no figure since the fall yet, so there is nothing to compare.",
  noReadingBase: "There is no figure from before the fall to compare with.",
  feedStale: (date) => `The latest download failed, so these are the figures fetched ${date}.`,
  feedFetched: (date) => `Fetched ${date}.`,
  feedNone: "Not available in this build.",
  everyFigureWithSource: "Every figure, with its source",
  everyFigureSince: (year) => `Every figure since ${year}`,
  colDate: "Date",
  colFigure: "Figure",
  colSource: "Source",
  checked: (date) => `checked ${date}`,
  pts: () => " pts",
  places: () => " places",
  touchChart: "touch the chart to read any figure",
  chartFall: "8 Dec 2024",
  chartAria: (label, from, to) => `${label}, ${from} to ${to}. The figures are listed in the table below.`,
  timelineHeading: "What happened",
  timelineNote:
    "Events that no data feed records, entered by hand from published reports. They are listed whether they moved things forward or back, and are not counted above.",
  eventSource: "Source",
  sourcesHeading: "Sources",
  sourcesNote: "Downloaded each night. If a download fails, the last good figures are kept and marked as not refreshed.",
  statusCurated: "entered by hand; each figure shows when it was last checked",
  statusFetched: (date) => `fetched ${date}`,
  statusStale: (date) => `not refreshed: showing figures from ${date}`,
  statusUnavailable: "unavailable",
  statusNotConfigured: "not configured",
  statusNotInBuild: "not in this build",
  methodHeading: "How this page works",
  method: [
    {
      title: "The figures are the publishers'",
      body: "They come from UNHCR, OCHA, WFP, IOM, ACLED, UCDP, UN Comtrade, Cloudflare, V-Dem, Our World in Data and the World Bank, downloaded each night and copied without adjustment. The latest editions of three indices (Freedom House, Reporters Without Borders, Transparency International) are entered by hand from their publishers, since no feed carries them yet. Each series starts in 2000 or when its source begins, whichever is later. Where this page works something out (a food price index from WFP's prices, an exchange rate from its prices in pounds and dollars), the measure says how.",
    },
    {
      title: "The measures were chosen by this site",
      body: "They are the ones with figures both before and after the fall, from sources that publish their methods, where one direction is widely agreed to be better. Where that is open to argument (the exchange rate, protests, population) the measure is shown without a reading. A different list would give different counts.",
    },
    {
      title: "The reading compares before with since",
      body: "Yearly figures: the last from before the fall against the latest since. Monthly and weekly figures: the average of the twelve months before the fall against the average of the latest three months or twelve weeks, so one unusual month doesn't decide the reading. December 2024 counts on neither side. Each measure has a margin under which a change counts as little change, printed with it. Nothing else enters the reading.",
    },
  ],
  cannotTellTitle: "What this cannot tell you",
  cannotTell: [
    'Whether Syria is "recovering". The measures are not weighted, the list is partial, and many of the most important things (safety for minorities, justice for past crimes, the rule of law in practice) have no figures at all.',
    "Why something changed. Prices, traffic and trade also move with the weather, the region and the world economy, and with what sanctions allowed.",
    "The size of the economy. There is no official figure for Syria's GDP since the fall; the IMF has published none since 2010.",
    "Differences inside the country. National totals and medians hide regions, communities and the gap between rich and poor. The violence on the coast and in Suwayda appears in the monthly figures only as part of the national count.",
    "More than the sources can. Counts of deaths and displaced people are estimates from incomplete reports, some figures are modelled, and governance indices measure perceptions. Each measure notes its own limits.",
  ],
};

const AR: Strings = {
  pageTitle: "مرصد تعافي سوريا · محمود شعار",
  home: "→ الرئيسية",
  countryProfile: "ملفات البلدان ←",
  toggle: "English",
  toggleLabel: "Read this page in English",
  overline: "مرصد تعافي سوريا",
  titleA: "سوريا منذ يوم التحرير،",
  titleB: "بالأرقام",
  intro: (n) =>
    arDigits(
      `${n} مقياساً للنزوح والعنف والأسعار والمساعدات والحكم والاتصال، يُقارَن كلٌّ منها قبل 8 كانون الأول 2024، يوم سقوط نظام الأسد، وبعده. وصار هذا اليوم عطلةً رسمية في سوريا باسم يوم التحرير.`,
    ),
  asideLead: "كل رقم لناشره، واسمه بجانبه.",
  asideRest:
    "يُنزَّل معظمها كل ليلة من وكالات الأمم المتحدة والبنك الدولي ومجموعات بحثية. وبعضها، المعلَّم بـ«مُدخَل يدوياً»، ليس له مصدر بيانات آلي، فيُنقل من تقارير منشورة مع رابط لكلٍّ منها.",
  asideRule:
    "تقرأ الصفحة كل مقياس على أنه أفضل أو أسوأ أو قليل التغيّر وفق قاعدة ثابتة تُعرض معه. وما ساء يُعدّ ويُعرض بالطريقة نفسها التي يُعرض بها ما تحسّن. ولا تعطي الصفحة أي درجة إجمالية.",
  asideLink: "كيف تعمل وما الذي تغفله",
  notBuilt: "لم تُبنَ أرقام هذه الصفحة هنا. تُبنى كل ليلة للموقع المنشور.",
  tallyHeading: (n) => arDigits(`${n} مقياساً، قبل السقوط وبعده`),
  tallyNote: (context, date) =>
    arDigits(
      `تُقارَن أحدث أرقام كل مقياس بآخر أرقامه قبل السقوط. والعدّ لا يوازن مقياساً بآخر وليس درجة: انخفاض عدد اللاجئين في الخارج وارتفاع سعر المازوت يُعدّ كلٌّ منهما مرة واحدة. وتُعرض ${context} مقاييس أخرى للسياق دون قراءة. الأرقام حتى ${date}.`,
    ),
  tally: { better: "أفضل", worse: "أسوأ", flat: "تغيّر طفيف", none: "بلا قراءة" },
  verdict: {
    better: "أفضل",
    worse: "أسوأ",
    flat: "تغيّر طفيف",
    context: "لا يُقرأ",
    early: "لا رقم منذ السقوط بعد",
    nobase: "لا رقم من قبل",
  },
  handEntered: "مُدخَل يدوياً",
  notRefreshed: "لم يُحدَّث",
  noFigures: "لا أرقام",
  howRead: "كيف تقرؤه الصفحة",
  keepInMind: "للانتباه",
  source: "المصدر",
  earlierYears: "السنوات السابقة:",
  higherBetter: "يُقرأ الرقم الأعلى على أنه أفضل.",
  lowerBetter: "يُقرأ الرقم الأدنى على أنه أفضل.",
  flatSentence: (rule) => `ويُعدّ الفرق الذي يقلّ عن ${rule.replace(/^أقل من /, "")} تغيّراً طفيفاً.`,
  readingLabel: "القراءة:",
  ruleSinceFirst: "يُقارَن أول رقم مسجَّل بأحدثه.",
  ruleYear: (last, complete) =>
    arDigits(`يُقارَن آخر رقم سنوي حتى ${last} بأحدث رقم منذ 2025${complete ? "، مع استبعاد السنة الجارية حتى تنتهي" : ""}.`),
  rulePeriod: (from, to, _months, n) =>
    arDigits(`يُقارَن متوسط السنة التي سبقت السقوط (من ${from} إلى ${to}) بمتوسط ${n}. ولا يُحسب كانون الأول 2024 نفسه في أيٍّ من الجانبين.`),
  noReadingEarly: "لا رقم منذ السقوط بعد، فلا شيء للمقارنة.",
  noReadingBase: "لا رقم من قبل السقوط للمقارنة به.",
  feedStale: (date) => `فشل آخر تنزيل، فهذه هي الأرقام المنزَّلة في ${date}.`,
  feedFetched: (date) => `نُزِّلت في ${date}.`,
  feedNone: "غير متاحة في هذا البناء.",
  everyFigureWithSource: "كل الأرقام مع مصادرها",
  everyFigureSince: (year) => `كل الأرقام منذ ${year}`,
  colDate: "التاريخ",
  colFigure: "الرقم",
  colSource: "المصدر",
  checked: (date) => `رُوجع في ${date}`,
  pts: (n) => ` ${Number.isInteger(n) && n >= 3 && n <= 10 ? "نقاط" : "نقطة"}`,
  places: (n) => ` ${Number.isInteger(n) && n >= 3 && n <= 10 ? "مراتب" : "مرتبة"}`,
  touchChart: "المس الرسم لقراءة أي رقم",
  chartFall: arDigits("8 كانون الأول 2024"),
  chartAria: (label, from, to) => `${label}، من ${from} إلى ${to}. الأرقام مدرجة في الجدول أدناه.`,
  timelineHeading: "ما الذي حدث",
  timelineNote:
    "أحداث لا يسجّلها أي مصدر بيانات، أُدخلت يدوياً من تقارير منشورة. تُذكر سواء دفعت الأمور إلى الأمام أو إلى الوراء، ولا تُحسب في العدّ أعلاه.",
  eventSource: "المصدر",
  sourcesHeading: "المصادر",
  sourcesNote: "تُنزَّل كل ليلة. إذا فشل تنزيلٌ تُبقى آخر أرقام سليمة وتُعلَّم بأنها لم تُحدَّث.",
  statusCurated: "مُدخلة يدوياً؛ يظهر مع كل رقم تاريخ آخر مراجعة",
  statusFetched: (date) => `نُزِّلت في ${date}`,
  statusStale: (date) => `لم تُحدَّث: الأرقام من ${date}`,
  statusUnavailable: "غير متاحة",
  statusNotConfigured: "غير مهيّأة",
  statusNotInBuild: "ليست في هذا البناء",
  methodHeading: "كيف تعمل هذه الصفحة",
  method: [
    {
      title: "الأرقام أرقام ناشريها",
      body: arDigits(
        "مصدرها المفوضية السامية لشؤون اللاجئين، وأوتشا، وبرنامج الأغذية العالمي، والمنظمة الدولية للهجرة، وأكليد، وبرنامج أوبسالا، وقاعدة بيانات الأمم المتحدة للتجارة، وكلاودفلير، ومعهد V-Dem، وموقع Our World in Data، والبنك الدولي، وتُنزَّل كل ليلة وتُنقل دون تعديل. أما أحدث إصدارات ثلاثة مؤشرات (فريدم هاوس، ومراسلون بلا حدود، ومنظمة الشفافية الدولية) فتُدخَل يدوياً من ناشريها، إذ لا يحملها أي مصدر آلي بعد. تبدأ كل سلسلة في 2000 أو حين يبدأ مصدرها، أيّهما أبعد. وحيث تستخرج الصفحة شيئاً بنفسها (مؤشر أسعار الغذاء من أسعار البرنامج، وسعر الصرف من أسعاره بالليرة والدولار) يذكر المقياس كيف.",
      ),
    },
    {
      title: "المقاييس من اختيار هذا الموقع",
      body: "هي المقاييس التي لها أرقام قبل السقوط وبعده، من مصادر تنشر مناهجها، ويُتّفق على نطاق واسع على أن أحد اتجاهيها أفضل. وحيث يكون ذلك محلّ خلاف (سعر الصرف، والاحتجاجات، وعدد السكان) يُعرض المقياس دون قراءة. وقائمة مختلفة كانت ستعطي عدّاً مختلفاً.",
    },
    {
      title: "القراءة تقارن ما قبل بما بعد",
      body: arDigits(
        "الأرقام السنوية: آخر رقم قبل السقوط مقابل أحدث رقم بعده. الأرقام الشهرية والأسبوعية: متوسط الأشهر الاثني عشر التي سبقت السقوط مقابل متوسط آخر ثلاثة أشهر أو اثني عشر أسبوعاً، حتى لا يحسم شهرٌ استثنائي واحد القراءة. ولا يُحسب كانون الأول 2024 في أيٍّ من الجانبين. ولكل مقياس هامش يُعدّ التغيّر دونه طفيفاً، مطبوع معه. ولا يدخل في القراءة شيء آخر.",
      ),
    },
  ],
  cannotTellTitle: "ما لا تستطيع هذه الصفحة قوله",
  cannotTell: [
    "هل «تتعافى» سوريا. فالمقاييس غير موزونة، والقائمة جزئية، وكثير من أهم الأمور (أمان الأقليات، والعدالة في جرائم الماضي، وسيادة القانون في الواقع) لا أرقام لها أصلاً.",
    "لماذا تغيّر شيءٌ ما. فالأسعار وحركة الإنترنت والتجارة تتحرّك أيضاً مع الطقس والإقليم والاقتصاد العالمي، ومع ما سمحت به العقوبات.",
    arDigits("حجم الاقتصاد. فلا رقم رسمياً للناتج المحلي السوري منذ السقوط، ولم ينشر صندوق النقد الدولي أي رقم منذ 2010."),
    "الفروق داخل البلاد. فالمجاميع والوسطاء الوطنية تُخفي المناطق والمجتمعات والفجوة بين الغني والفقير. والعنف في الساحل وفي السويداء لا يظهر في الأرقام الشهرية إلا جزءاً من العدّ الوطني.",
    "أكثر مما تستطيعه المصادر. فأعداد القتلى والنازحين تقديرات من تقارير ناقصة، وبعض الأرقام نماذج تقديرية، ومؤشرات الحوكمة تقيس الانطباعات. ويذكر كل مقياس حدوده.",
  ],
};

export const STRINGS: Record<Lang, Strings> = { en: EN, ar: AR };
