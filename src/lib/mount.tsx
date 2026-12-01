import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { FeedbackButton } from "../components/FeedbackButton";
import "../styles/base.css";

/** Mounts a page component into #root, with the site-wide feedback link. Every HTML entry calls this once. */
export function mount(page: ReactNode) {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      {page}
      <FeedbackButton />
    </StrictMode>,
  );
}
