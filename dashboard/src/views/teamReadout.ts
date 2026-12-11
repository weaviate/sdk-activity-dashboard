import { h } from "../dom";
import { teamReadout } from "../readouts/2026-12-11";
import { fmtDate } from "../theme";

type Note = (typeof teamReadout.notes)[number];

/**
 * Pin each readout note below the chart it discusses, and the closing note after the queue section.
 * Call after main has rendered the chart IDs named in the readout.
 */
export function mountTeamReadout(snapshotAsOf: string): void {
  const { author, published, dataThrough, notes } = teamReadout;
  // The charts refresh weekly and the notes do not, so flag notes written about older data.
  const chartsUpdated = snapshotAsOf.slice(0, 10) > dataThrough;
  const signature = h("p", { class: "team-note-sign" },
    h("span", { class: "team-note-initials", "aria-hidden": "true" }, initials(author)),
    `${author} · ${fmtDate(new Date(published))}`,
    chartsUpdated ? h("span", { class: "team-note-stale" }, " · charts have updated since") : null,
  );

  const pinned = notes.map((note, i) => {
    const el = teamNote(note, i, signature.cloneNode(true) as HTMLElement);
    if (note.chart) document.getElementById(note.chart)!.append(el);
    else document.getElementById("queue")!.after(h("div", { class: "team-note-closing" }, el));
    return el;
  });

  const first = pinned[0];
  first.id = "team-notes";
  document.querySelector(".masthead-copy")!.append(h("a", { class: "team-note-link", href: `#${first.id}` },
    h("span", { class: "team-note-swatch", "aria-hidden": "true" }),
    `${notes.length} team notes on this page · ${fmtDate(new Date(published))}`,
  ));
}

function teamNote(note: Note, index: number, signature: HTMLElement): HTMLElement {
  return h("aside", {
    class: `team-note ${index % 2 ? "tilt-right" : "tilt-left"}`,
    "aria-label": note.chart ? `Team note on the charts above: ${note.title}` : `Team note: ${note.title}`,
  },
    h("span", { class: "team-note-tape", "aria-hidden": "true" },
      note.chart ? h("span", { class: "team-note-arrow" }, "↑") : null,
      note.title,
    ),
    h("div", { class: "team-note-lead" },
      h("p", { class: "team-note-claim" }, note.claim),
      "figure" in note
        ? h("p", { class: "team-note-figure" }, h("strong", {}, note.figure), h("span", {}, note.figureLabel))
        : null,
    ),
    h("div", { class: "team-note-body" }, ...note.paragraphs.map((p) => h("p", {}, p)), signature),
  );
}

const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2);
