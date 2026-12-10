/** Minimal DOM builder so views stay declarative without a framework. */

type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | undefined | ((event: Event) => void)>;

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

/** Replace a container's content, keeping its identity for layout. */
export function replace(container: Element, ...children: Child[]): void {
  container.replaceChildren();
  append(container, children);
}

export function legend(entries: { label: string; color: string; marker?: "dot" | "hollow" | "bar" | "diamond" }[]): HTMLElement {
  return h(
    "ul",
    { class: "legend" },
    ...entries.map((entry) =>
      h(
        "li",
        {},
        h("span", { class: `swatch ${entry.marker ?? "bar"}`, style: `--c:${entry.color}` }),
        entry.label,
      ),
    ),
  );
}

/** Section scaffold: question-style title, a one-line answer slot, and a body. */
export function section(id: string, eyebrow: string, title: string, lede: string): HTMLElement {
  return h(
    "section",
    { id, class: "section reveal" },
    h(
      "header",
      { class: "section-head" },
      h("p", { class: "eyebrow" }, eyebrow),
      h("h2", {}, title),
      h("p", { class: "lede" }, lede),
    ),
  );
}

export function figure(title: string, note: string | null, ...body: Child[]): HTMLElement {
  return h(
    "figure",
    { class: "panel" },
    h("figcaption", {}, h("h3", {}, title), note ? h("p", { class: "note" }, note) : null),
    ...body,
  );
}
