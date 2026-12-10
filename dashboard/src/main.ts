import "./style.css";
import * as d3 from "d3";
import type { Context } from "./context";
import { prepare, type Row } from "./metrics";
import { fmtDate } from "./theme";
import type { Snapshot } from "./types";
// Bundled at build time so the built page has no runtime fetch and opens from file://.
import snapshotJson from "../data/snapshot.json";
import faviconUrl from "./assets/favicon.svg";
import { initThemeToggle } from "./themeToggle";
import { backlog } from "./views/backlog";
import { contributions } from "./views/contributions";
import { method } from "./views/method";
import { overview } from "./views/overview";
import { queue } from "./views/queue";

function main(): void {
  setFavicon();
  initThemeToggle();
  const app = document.getElementById("app")!;
  // SAFETY: pipeline/build.py writes this file to the Snapshot shape in types.ts;
  // JSON imports infer string literals as `string`, so the union fields need the cast.
  const snapshot = snapshotJson as unknown as Snapshot;

  const rows = prepare(snapshot.items);
  const rowsBySdk = d3.group(rows, (r) => r.sdk) as Map<string, Row[]>;
  const asOf = new Date(snapshot.asOf);
  const ctx: Context = {
    snapshot,
    asOf,
    sdks: snapshot.sdks,
    rows,
    rowsBySdk,
    sdkById: new Map(snapshot.sdks.map((s) => [s.id, s])),
  };

  document.getElementById("as-of")!.textContent = `Data as of ${fmtDate(asOf)}`;

  app.replaceChildren(
    overview(ctx),
    queue(ctx),
    contributions(ctx),
    backlog(ctx),
    method(ctx),
  );

  revealOnScroll();
}

/** Set from JS so Vite inlines the icon as a data URL in the single-file build. */
function setFavicon(): void {
  const link = document.createElement("link");
  link.rel = "icon";
  link.type = "image/svg+xml";
  link.href = faviconUrl;
  document.head.append(link);
}

/** Fade sections in once as they enter the viewport; skipped for reduced motion. */
function revealOnScroll(): void {
  const sections = document.querySelectorAll(".reveal");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
    sections.forEach((s) => s.classList.add("visible"));
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      }
    },
    { rootMargin: "0px 0px -10% 0px" },
  );
  sections.forEach((s) => observer.observe(s));
}

main();
