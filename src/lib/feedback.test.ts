import { describe, expect, it } from "vitest";
import { FEEDBACK_EMAIL, browserName, feedbackHref, pageName } from "./feedback";

const parse = (href: string) => {
  const [to, query] = href.slice("mailto:".length).split("?");
  const p = new URLSearchParams(query);
  return { to, subject: p.get("subject") ?? "", body: p.get("body") ?? "", raw: query };
};

describe("pageName", () => {
  it("names each page from its path", () => {
    expect(pageName("/")).toBe("Home");
    expect(pageName("/syria/")).toBe("Syria Recovery Tracker");
    expect(pageName("/syria")).toBe("Syria Recovery Tracker");
    expect(pageName("/halab/index.html")).toBe("Halabiyyat (حلبيّات)");
    expect(pageName("/no/such/page")).toBe("Page not found");
  });
});

describe("browserName", () => {
  it("tells common browsers apart", () => {
    const iphone =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
    const chromeAndroid =
      "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";
    const edge =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 Edg/120.0";
    expect(browserName(iphone)).toBe("Safari on iOS");
    expect(browserName(chromeAndroid)).toBe("Chrome on Android");
    expect(browserName(edge)).toBe("Edge on Windows");
    expect(browserName("")).toBe("");
  });
});

describe("feedbackHref", () => {
  const base = { path: "/shakkil/", url: "https://mahmoudshaar.com/shakkil/?day=3", screen: "390×844" };

  it("addresses the email and names the page and day in the subject", () => {
    const m = parse(feedbackHref({ ...base, lang: "en", details: { Day: 3, Progress: "finished" } }));
    expect(m.to).toBe(FEEDBACK_EMAIL);
    expect(m.subject).toBe("Feedback: Shakkil (شَكِّل) · Day 3");
    expect(m.body).toContain("Link: https://mahmoudshaar.com/shakkil/?day=3");
    expect(m.body).toContain("Progress: finished");
    expect(m.body).toContain("Screen: 390×844");
  });

  it("writes the email in Arabic on Arabic pages", () => {
    const m = parse(feedbackHref({ ...base, path: "/syria/", lang: "ar", details: {} }));
    expect(m.subject).toBe("ملاحظات: Syria Recovery Tracker");
    expect(m.body.startsWith("مرحباً محمود،")).toBe(true);
    expect(m.body).toContain("Language: Arabic");
  });

  it("leaves out empty details", () => {
    const m = parse(feedbackHref({ ...base, lang: "en", details: { Day: undefined, Country: "" } }));
    expect(m.subject).toBe("Feedback: Shakkil (شَكِّل)");
    expect(m.body).not.toContain("Country:");
    expect(m.body).not.toContain("Browser:");
  });

  it("encodes spaces as %20, which mail apps read, not +", () => {
    const m = parse(feedbackHref({ ...base, lang: "en", details: {} }));
    expect(m.raw).not.toContain("+");
    expect(m.raw).toContain("%20");
  });
});
