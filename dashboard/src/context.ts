import type { Row } from "./metrics";
import type { Sdk, Snapshot } from "./types";

/** Everything a view needs; built once in main.ts. */
export interface Context {
  snapshot: Snapshot;
  asOf: Date;
  sdks: Sdk[];
  rows: Row[];
  rowsBySdk: Map<string, Row[]>;
  sdkById: Map<string, Sdk>;
}

/** Track a container's width so charts can re-render responsively. */
export function onResize(el: Element, render: (width: number) => void): void {
  let last = 0;
  const observer = new ResizeObserver(([entry]) => {
    const width = Math.floor(entry.contentRect.width);
    if (width > 0 && Math.abs(width - last) > 8) {
      last = width;
      // Render outside the observer callback; a chart that changes layout would
      // otherwise trigger a "ResizeObserver loop" error.
      requestAnimationFrame(() => render(width));
    }
  });
  observer.observe(el);
}
