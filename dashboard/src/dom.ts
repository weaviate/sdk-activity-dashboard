/** Minimal declarative DOM helpers for Meridian. */

export type Child = Node | string | number | null | undefined | false;
export type Attrs = Record<string, string | number | boolean | undefined | ((event: Event) => void)>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    if (typeof value === "function") el.addEventListener(key.replace(/^on/, ""), value);
    else if (value === true) el.setAttribute(key, "");
    else el.setAttribute(key, String(value));
  }
  append(el, children);
  return el;
}

export function append(parent: Element, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    parent.append(child instanceof Node ? child : String(child));
  }
}

export function replace(container: Element, ...children: Child[]): void {
  container.replaceChildren();
  append(container, children);
}

export interface LegendEntry {
  label: string;
  color: string;
  marker?: "dot" | "hollow" | "bar" | "line" | "dashed";
}

export function legend(entries: LegendEntry[], prefix?: string): HTMLElement {
  return h(
    "div",
    { class: "legend-group" },
    prefix ? h("span", { class: "legend-prefix" }, prefix) : null,
    h(
      "ul",
      { class: "legend" },
      ...entries.map((entry) =>
        h(
          "li",
          {},
          h("span", {
            class: `swatch ${entry.marker ?? "bar"}`,
            style: `--c:${entry.color}`,
            "aria-hidden": "true",
          }),
          entry.label,
        ),
      ),
    ),
  );
}

/** Editorial section header with index numeral, eyebrow, title, optional lede and legend below it. */
export function section(
  id: string,
  index: string,
  eyebrow: string,
  title: string,
  lede?: string,
  aside?: Child,
): HTMLElement {
  return h(
    "section",
    { id, class: "section" },
    h(
      "header",
      { class: "section-head" },
      h(
        "div",
        { class: "section-head-main" },
        h(
          "p",
          { class: "section-eyebrow" },
          h("span", { class: "section-index" }, index),
          h("span", { class: "section-slash", "aria-hidden": "true" }, "/"),
          eyebrow,
        ),
        h("h2", {}, title),
        lede ? h("p", { class: "lede" }, lede) : null,
      ),
      aside ? h("div", { class: "section-head-aside" }, aside) : null,
    ),
  );
}

export function figure(
  title: string,
  note: string | null,
  ...body: Child[]
): HTMLElement {
  return h(
    "figure",
    { class: "panel" },
    h(
      "figcaption",
      { class: "panel-head" },
      h("h3", {}, title),
      note ? h("p", { class: "note" }, note) : null,
    ),
    ...body,
  );
}
