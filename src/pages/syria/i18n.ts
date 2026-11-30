/**
 * The Syria tracker's two languages. English is the default; Arabic is chosen with ?lang=ar or the
 * toggle, and remembered in this browser. Arabic uses Arabic-Indic digits, like the site's Arabic
 * games, and the Levantine month names used in Syria.
 */
export type Lang = "en" | "ar";

/** Number formatting locale: Syrian Arabic writes Arabic-Indic digits and "مليون" for millions. */
export const LOCALE: Record<Lang, string> = { en: "en", ar: "ar-SY" };

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
/**
 * Writes Western digits as Arabic-Indic ones, and % as ٪ (for Arabic prose with years and figures
 * in it).
 */
export const arDigits = (s: string) => s.replace(/[0-9]/g, (d) => ARABIC_DIGITS[Number(d)]).replace(/%/g, "٪");
/** Digits as the language writes them. */
export const digits = (lang: Lang, s: string) => (lang === "ar" ? arDigits(s) : s);

export const MONTHS: Record<Lang, string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  ar: ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"],
};

const KEY = "syria-lang";

/** The language from the URL, else the one this browser chose before, else English. */
export function initialLang(search = typeof location === "undefined" ? "" : location.search): Lang {
  const p = new URLSearchParams(search).get("lang");
  if (p === "ar" || p === "en") return p;
  try {
    return localStorage.getItem(KEY) === "ar" ? "ar" : "en";
  } catch {
    return "en";
  }
}

/** Sets the document's language, direction and title, the URL, and remembers the choice. */
export function applyLang(lang: Lang, title: string) {
  const html = document.documentElement;
  html.lang = lang;
  html.dir = lang === "ar" ? "rtl" : "ltr";
  html.classList.toggle("syria-ar", lang === "ar");
  document.title = title;
  const url = new URL(location.href);
  if (lang === "ar") url.searchParams.set("lang", "ar");
  else url.searchParams.delete("lang");
  history.replaceState(null, "", url);
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Private windows and blocked storage: the URL still carries the choice.
  }
}
