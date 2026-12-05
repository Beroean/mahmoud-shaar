/**
 * The site-wide "Feedback" link: a mailto: link whose email is filled in for the reader, in the
 * page's language, with which page they were on, its exact link, and whatever the page itself
 * knows about what they were doing (the game day and how far they got, the chosen indicator…).
 * Pages add those details with useFeedbackDetails; the rest is read from the page at click time.
 */
import { useEffect } from "react";

/** Where feedback goes. */
export const FEEDBACK_EMAIL = "m.shaar94@gmail.com";

/** Extra details a page adds to the email, as label → value. Empty values are left out. */
export type FeedbackDetails = Record<string, string | number | null | undefined>;

let pageDetails: FeedbackDetails = {};

/** Adds this page's details to the feedback email while the component is mounted. */
export function useFeedbackDetails(details: FeedbackDetails) {
  const key = JSON.stringify(details);
  useEffect(() => {
    pageDetails = JSON.parse(key) as FeedbackDetails;
    return () => {
      pageDetails = {};
    };
  }, [key]);
}

/** Each page's name, by path. Anything else is the not-found page. */
const PAGES: Record<string, string> = {
  "/": "Home",
  "/shakkil/": "Shakkil (شَكِّل)",
  "/halab/": "Halabiyyat (حلبيّات)",
  "/arabiyyat/": "Arabiyyat (عربيّات)",
  "/syria/": "Syria Recovery Tracker",
  "/country/": "Country Profiles",
  "/explore/": "World Bank Data Explorer",
  "/review/": "Shakkil review",
  "/halab/review/": "Halabiyyat review",
};

export function pageName(path: string): string {
  const p = path.replace(/index\.html$/, "").replace(/\/?$/, "/");
  return PAGES[p] ?? "Page not found";
}

/** "Chrome on Android" and the like, from a user-agent string; "" when it can't tell. */
export function browserName(ua: string): string {
  const browser = /Edg(A|iOS)?\//.test(ua)
    ? "Edge"
    : /SamsungBrowser\//.test(ua)
      ? "Samsung Internet"
      : /FxiOS\/|Firefox\//.test(ua)
        ? "Firefox"
        : /CriOS\/|Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "";
  const os = /iPhone|iPad|iPod/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return [browser, os].filter(Boolean).join(" on ");
}

export interface FeedbackContext {
  /** The page's current language ("ar" writes the email in Arabic). */
  lang: string;
  path: string;
  url: string;
  details: FeedbackDetails;
  screen?: string;
  browser?: string;
  when?: string;
}

const TEXT = {
  en: {
    subject: "Feedback",
    greeting: "Hi Mahmoud,",
    prompts: [
      "[Replace this line with what you'd like to tell me.]",
      "[If something looked wrong, replace this line with what you expected to see. Otherwise, delete it.]",
    ],
    detailsHeading: "Details, added automatically (delete anything you'd rather not share):",
  },
  ar: {
    subject: "ملاحظات",
    greeting: "مرحباً محمود،",
    prompts: [
      "[اكتب ملاحظتك هنا مكان هذا السطر.]",
      "[إن ظهر لك خطأ، فاكتب مكان هذا السطر ما كنت تتوقّع أن تراه، وإلّا فاحذفه.]",
    ],
    detailsHeading: "تفاصيل أُضيفت تلقائياً (احذف منها ما لا تريد مشاركته):",
  },
};

const filled = (v: string | number | null | undefined) => v !== undefined && v !== null && v !== "";

/** The email link for the given page and moment. */
export function feedbackHref(c: FeedbackContext): string {
  const ar = c.lang.startsWith("ar");
  const t = ar ? TEXT.ar : TEXT.en;
  const page = pageName(c.path);
  const day = c.details.Day;
  const subject = `${t.subject}: ${page}${filled(day) ? ` · Day ${day}` : ""}`;
  const details: [string, string | number | null | undefined][] = [
    ["Page", page],
    ["Link", c.url],
    ["Language", ar ? "Arabic" : "English"],
    ...Object.entries(c.details),
    ["Screen", c.screen],
    ["Browser", c.browser],
    ["Sent", c.when],
  ];
  const body = [
    t.greeting,
    "",
    ...t.prompts.flatMap((p) => [p, "", ""]),
    "—",
    t.detailsHeading,
    ...details.filter(([, v]) => filled(v)).map(([k, v]) => `${k}: ${v}`),
  ].join("\r\n");
  return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** The email link for this page as it is right now. */
export function currentFeedbackHref(): string {
  let when: string;
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    when = `${new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}${zone ? ` (${zone})` : ""}`;
  } catch {
    when = new Date().toISOString();
  }
  return feedbackHref({
    lang: document.documentElement.lang || "en",
    path: location.pathname,
    url: location.href,
    details: pageDetails,
    screen: `${window.innerWidth}×${window.innerHeight}`,
    browser: browserName(navigator.userAgent),
    when,
  });
}
