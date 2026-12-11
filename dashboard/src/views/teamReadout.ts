import { h } from "../dom";
import { teamReadout } from "../readouts/2026-12-11";
import { fmtDate } from "../theme";

/** Connect the dated readout to its charts after main has rendered their stable IDs. */
export function mountTeamReadout(): void {
  const layout = document.getElementById("dashboard-layout")!;
  const main = document.getElementById("app")!;
  const allNotes = document.querySelector<HTMLButtonElement>("#open-readout")!;
  const wide = window.matchMedia("(min-width: 1440px)");
  const { author, published, dataThrough, notes } = teamReadout;
  const date = (iso: string) => h("time", { datetime: iso }, fmtDate(new Date(iso)));
  allNotes.append(" · ", date(published));

  const title = h("h2", { id: "readout-title", tabindex: -1 }, "Team readout");
  const close = h("button", { type: "button", class: "note-control", "aria-label": "Close team readout" }, "Close");
  const readAll = h("button", { type: "button", class: "note-control" }, "Read all notes");
  const sections = notes.map(note => h("section", {}, h("h3", {}, note.title), ...note.paragraphs.map(p => h("p", {}, p)),
    note.chart ? h("a", { href: `#${note.chart}`, "aria-label": `Show chart: ${note.title}` }, "Show chart") : null,
  ));
  const panel = h("aside", { id: "team-readout", hidden: true, "aria-labelledby": title.id },
    h("header", {}, title, close),
    h("p", { class: "readout-byline" }, author, " · ", date(published), h("br"), "Based on data through ", date(dataThrough)),
    ...sections, readAll,
  );
  layout.append(panel);

  let opener = allNotes;

  function positionPanel() {
    layout.classList.toggle("readout-docked", wide.matches);
    if (wide.matches) layout.append(panel);
    else if (opener === allNotes) main.prepend(panel);
    else opener.after(panel);
  }

  function showNotes(index: number | null) {
    sections.forEach((section, i) => { section.hidden = index !== null && i !== index; });
    readAll.hidden = index === null;
    panel.scrollTop = 0;
    title.focus({ preventScroll: true });
  }

  function hidePanel(restoreFocus = true) {
    panel.hidden = true;
    layout.classList.remove("readout-docked");
    opener.setAttribute("aria-expanded", "false");
    if (restoreFocus) opener.focus();
  }

  function connect(button: HTMLButtonElement, index: number | null) {
    button.setAttribute("aria-controls", panel.id);
    button.setAttribute("aria-expanded", "false");
    button.addEventListener("click", () => {
      if (!panel.hidden && opener === button) return hidePanel();
      opener.setAttribute("aria-expanded", "false");
      opener = button;
      button.setAttribute("aria-expanded", "true");
      panel.hidden = false;
      positionPanel();
      showNotes(index);
      const readingTarget = wide.matches && index !== null ? button : panel;
      readingTarget.scrollIntoView({ block: "start" });
    });
  }

  connect(allNotes, null);
  notes.forEach((note, i) => {
    if (!note.chart) return;
    const chart = document.getElementById(note.chart)!;
    const button = h("button", { type: "button", class: "note-control chart-note", "aria-label": `Team note: ${note.title}` }, "Team note");
    chart.firstElementChild!.after(button);
    connect(button, i);
    sections[i].querySelector("a")!.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (!wide.matches) hidePanel(false);
      chart.tabIndex = -1;
      chart.focus({ preventScroll: true });
    });
  });
  close.addEventListener("click", () => hidePanel());
  readAll.addEventListener("click", () => { showNotes(null); if (!wide.matches) panel.scrollIntoView(); });
  panel.addEventListener("keydown", event => { if (event.key === "Escape") hidePanel(); });
  wide.addEventListener("change", () => {
    if (panel.hidden) return;
    const focus = panel.querySelector<HTMLElement>(":focus");
    positionPanel();
    focus?.focus({ preventScroll: true });
  });
}
