import { useEffect, useState } from "react";
import { trackEvent } from "../lib/analytics";
import { currentFeedbackHref } from "../lib/feedback";

/** The page's language, kept up to date (the Syria tracker switches it without reloading). */
function useDocumentLang() {
  const [lang, setLang] = useState(() => document.documentElement.lang);
  useEffect(() => {
    const html = document.documentElement;
    const observer = new MutationObserver(() => setLang(html.lang));
    observer.observe(html, { attributes: true, attributeFilter: ["lang"] });
    return () => observer.disconnect();
  }, []);
  return lang;
}

/**
 * The "Feedback" link, in the same spot on every page: fixed to the bottom-right corner, whatever
 * the page's direction. mount() adds it to every page. The email is written as the link is
 * hovered, focused or clicked, so it describes the page as it is at that moment.
 */
export function FeedbackButton() {
  const ar = useDocumentLang().startsWith("ar");
  const label = ar ? "ملاحظات" : "Feedback";
  const title = ar ? "أرسل ملاحظاتك بالبريد الإلكتروني" : "Send feedback by email";
  const refresh = (a: HTMLAnchorElement) => {
    a.href = currentFeedbackHref();
  };
  return (
    <a
      href={currentFeedbackHref()}
      onPointerEnter={(e) => refresh(e.currentTarget)}
      onFocus={(e) => refresh(e.currentTarget)}
      onClick={(e) => {
        refresh(e.currentTarget);
        trackEvent(`feedback${location.pathname}`);
      }}
      dir={ar ? "rtl" : "ltr"}
      lang={ar ? "ar" : "en"}
      aria-label={title}
      title={title}
      // Sizes in px, not rem: the Arabic Syria tracker enlarges the root font size, and the link
      // should be the same size in the same spot everywhere.
      className={`fixed z-40 right-[16px] sm:right-[24px] bottom-[max(16px,env(safe-area-inset-bottom))] flex items-center gap-[8px] h-[36px] px-[12px] rounded-full border border-paper/15 bg-ink/90 backdrop-blur text-paper/60 hover:text-gold hover:border-gold/50 transition-colors shadow-lg shadow-black/40 ${ar ? "text-[14px] font-[system-ui,'Segoe_UI',Tahoma,sans-serif]" : "text-[12px] tracking-[0.2em] uppercase font-mono"}`}
    >
      <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-[16px] h-[16px] shrink-0">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
      </svg>
      {label}
    </a>
  );
}
