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

  notes.forEach((note, i) => {
    const el = teamNote(note, i, signature.cloneNode(true) as HTMLElement);
    if (note.chart) document.getElementById(note.chart)!.append(el);
    else document.getElementById("queue")!.after(h("div", { class: "team-note-closing" }, el));
  });

  document.querySelector(".masthead-copy")!.append(h("a", { class: "team-note-link", href: `#${noteId(0)}` },
    h("span", { class: "team-note-swatch", "aria-hidden": "true" }),
    `${notes.length} team notes on this page · ${fmtDate(new Date(published))}`,
  ));
}

const noteId = (index: number) => index === 0 ? "team-notes" : `team-note-${index + 1}`;

function teamNote(note: Note, index: number, signature: HTMLElement): HTMLElement {
  const count = teamReadout.notes.length;
  return h("aside", {
    id: noteId(index),
    tabindex: -1,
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
    h("div", { class: "team-note-body" },
      ...note.paragraphs.map((p) => h("p", {}, p)),
      ...("sections" in note && note.sections
        ? note.sections.map((section) =>
            h("div", { class: "team-note-section" },
              h("h3", {}, section.heading),
              h("ul", {},
                ...section.items.map((item) =>
                  h("li", {}, h("strong", {}, `${item.label}: `), item.text),
                ),
              ),
            ),
          )
        : []),
      signature,
      h("nav", { class: "team-note-nav", "aria-label": `Navigation for note ${index + 1} of ${count}` },
        index > 0 && h("a", { href: `#${noteId(index - 1)}` }, "← Previous note"),
        h("span", {}, `${index + 1} of ${count}`),
        index + 1 < count && h("a", { href: `#${noteId(index + 1)}` }, "Next note →"),
      ),
    ),
  );
}

const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2);
