/**
 * Light/dark toggle. The inline script in index.html applies the initial theme
 * before first paint; this module wires the button and keeps the choice.
 *
 * Charts use CSS custom properties for every colour, so switching the
 * `data-theme` attribute restyles them without re-rendering.
 */
type Theme = "light" | "dark";

const STORAGE_KEY = "sdk-pulse-theme";

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function apply(theme: Theme): void {
  if (theme === "light") document.documentElement.dataset.theme = "light";
  else document.documentElement.removeAttribute("data-theme");
  syncButton(theme);
}

function syncButton(theme: Theme): void {
  const button = document.getElementById("theme-toggle");
  if (!button) return;
  const next = theme === "light" ? "dark" : "light";
  button.setAttribute("aria-label", `Switch to ${next} mode`);
  const label = button.querySelector(".theme-label");
  if (label) label.textContent = next === "light" ? "Light" : "Dark";
}

function save(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable (private mode, file:// in some browsers); the toggle still works for this visit.
  }
}

function hasSavedChoice(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export function initThemeToggle(): void {
  syncButton(currentTheme());

  document.getElementById("theme-toggle")?.addEventListener("click", () => {
    const next: Theme = currentTheme() === "light" ? "dark" : "light";
    apply(next);
    save(next);
  });

  // Follow the operating system until the reader picks a theme explicitly.
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", (event) => {
    if (!hasSavedChoice()) apply(event.matches ? "light" : "dark");
  });
}
