import "./style.css";
import * as d3 from "d3";
import type { Context } from "./context";
import { h } from "./dom";
import { composition, prepare, prOutcomeSummary, repoOverview, type Row } from "./metrics";
import { fmtDate, fmtInt, fmtPct } from "./theme";
import type { Snapshot } from "./types";
// Bundled at build time from the canonical dashboard snapshot so this single-file page opens directly from disk.
import snapshotJson from "../data/snapshot.json";
import faviconUrl from "./assets/favicon.svg";
import { backlog } from "./views/backlog";
import { contributions, POLICY_MONTHS } from "./views/contributions";
import { method } from "./views/method";
import { overview } from "./views/overview";
import { queue } from "./views/queue";
import { mountTeamReadout } from "./views/teamReadout";

declare const __DASHBOARD_VERSION__: string;

function main(): void {
  setFavicon();
  const app = document.getElementById("app")!;
  const snapshot = snapshotJson as Snapshot;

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
  renderHeroSummary(ctx);

  app.replaceChildren(
    overview(ctx),
    backlog(ctx),
    contributions(ctx),
    queue(ctx),
    method(ctx),
  );

  renderColophon(ctx);
  mountTeamReadout(snapshot.asOf);
  initScrollSpy();
}

function renderHeroSummary(ctx: Context): void {
  const container = document.getElementById("hero-summary");
  if (!container) return;

  const overviews = ctx.sdks.map((sdk) => repoOverview(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf));
  const totalIssues = d3.sum(overviews, (o) => o.openIssues);
  const totalPrs = d3.sum(overviews, (o) => o.openPrs);
  const totalOpen = totalIssues + totalPrs;

  const opened13 = d3.sum(overviews, (o) => o.last13.opened);
  const closed13 = d3.sum(overviews, (o) => o.last13.closed);
  const net13 = opened13 - closed13;

  const mixes = ctx.sdks.map((sdk) => composition(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf));
  const totalNoFirstReply = d3.sum(mixes, (m) => m.noFirstReply);

  const prSummaries = ctx.sdks.map((sdk) =>
    prOutcomeSummary(ctx.rowsBySdk.get(sdk.id) ?? [], ctx.asOf, POLICY_MONTHS),
  );
  const extPrTotal = d3.sum(prSummaries, (p) => p.total);
  const extMerged = d3.sum(prSummaries, (p) => p.merged);
  const extDecided = d3.sum(prSummaries, (p) => p.merged + p.closed);
  const overallMergeRate = extDecided ? fmtPct(extMerged / extDecided) : "—";

  const kpis = [
    {
      label: "Open across 5 SDKs",
      value: fmtInt(totalOpen),
      sub: `${totalIssues} issues · ${totalPrs} PRs`,
      tone: "default",
    },
    {
      label: "No 1st reply",
      value: fmtInt(totalNoFirstReply),
      sub: "external items waiting",
      tone: totalNoFirstReply > 0 ? "alert" : "good",
    },
    {
      label: "13-wk net flow",
      value: net13 === 0 ? "0" : d3.format("+,d")(net13),
      sub: `${fmtInt(opened13)} opened · ${fmtInt(closed13)} closed`,
      tone: net13 <= 0 ? "good" : "warn",
    },
    {
      label: "12-mo ext. PRs",
      value: fmtInt(extPrTotal),
      sub: `${overallMergeRate} merged of ${extDecided} decided`,
      tone: "default",
    },
  ];

  container.replaceChildren(
    ...kpis.map((k) =>
      h(
        "div",
        { class: `hero-kpi tone-${k.tone}` },
        h("span", { class: "hero-kpi-label" }, k.label),
        h("strong", { class: "hero-kpi-val" }, k.value),
        h("span", { class: "hero-kpi-sub" }, k.sub),
      ),
    ),
  );
}

function renderColophon(ctx: Context): void {
  const footer = document.getElementById("colophon");
  if (!footer) return;
  const bots = ctx.sdks.reduce((sum, s) => sum + s.botItemsExcluded, 0);
  footer.replaceChildren(
    h(
      "div",
      { class: "colophon-inner" },
      h("p", {}, `Weaviate Client SDK Team · ${ctx.sdks.length} repositories monitored · ${fmtInt(bots)} bot items excluded`),
      h("p", { class: "colophon-date" }, `${__DASHBOARD_VERSION__} · Data as of `,
        h("time", { datetime: ctx.snapshot.asOf }, d3.utcFormat("%Y-%m-%d %H:%M UTC")(ctx.asOf)),
      ),
    ),
  );
}

function setFavicon(): void {
  const link = document.createElement("link");
  link.rel = "icon";
  link.type = "image/svg+xml";
  link.href = faviconUrl;
  document.head.append(link);
}

/** Highlight the active section in the sticky top navigation bar and elevate the bar once scrolled. */
function initScrollSpy(): void {
  const topbar = document.querySelector<HTMLElement>(".topbar-sticky");
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(".nav a[data-section]"));
  const sections = links
    .map((a) => document.getElementById(a.dataset.section!))
    .filter((el): el is HTMLElement => el !== null);
  if (!sections.length) return;

  const update = () => {
    if (topbar) topbar.classList.toggle("scrolled", window.scrollY > 8);
    const marker = window.scrollY + 130;
    let activeId = sections[0].id;
    for (const s of sections) {
      if (s.offsetTop <= marker) activeId = s.id;
    }
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24) {
      activeId = sections[sections.length - 1].id;
    }
    for (const a of links) {
      a.classList.toggle("active", a.dataset.section === activeId);
    }
  };

  let ticking = false;
  window.addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(() => {
          update();
          ticking = false;
        });
      }
    },
    { passive: true },
  );
  update();
}

main();
