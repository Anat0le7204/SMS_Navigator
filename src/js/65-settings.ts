/* ============================== 设置弹窗 ============================== */
import { $ } from "./00-data";

const settingsLayer = $<HTMLElement>("settingsLayer");
const settingsClose = $<HTMLButtonElement>("settingsClose");
let settingsReturnFocus: Element | null = null;

function settingsOpen(): boolean {
  return settingsLayer.classList.contains("show");
}

function openSettings(): void {
  if (settingsOpen()) return;
  settingsReturnFocus = document.activeElement;
  settingsLayer.classList.add("show");
  settingsLayer.setAttribute("aria-hidden", "false");
  document.body.classList.add("settings-open");
  try {
    settingsClose.focus({ preventScroll: true });
  } catch {
    settingsClose.focus();
  }
}

function closeSettings(): void {
  if (!settingsOpen()) return;
  settingsLayer.classList.remove("show");
  settingsLayer.setAttribute("aria-hidden", "true");
  document.body.classList.remove("settings-open");
  if (settingsReturnFocus instanceof HTMLElement || settingsReturnFocus instanceof SVGElement) {
    try {
      settingsReturnFocus.focus({ preventScroll: true });
    } catch {
      settingsReturnFocus.focus();
    }
  }
  settingsReturnFocus = null;
}

document.querySelectorAll<HTMLElement>(".settings-trigger").forEach((el) => {
  el.addEventListener("click", openSettings);
});
document.querySelectorAll<HTMLElement>("[data-settings-close]").forEach((el) => {
  el.addEventListener("click", closeSettings);
});
settingsClose.addEventListener("click", closeSettings);

document.addEventListener(
  "keydown",
  (e) => {
    if (e.key === "Escape" && settingsOpen()) {
      e.preventDefault();
      e.stopPropagation();
      closeSettings();
    }
  },
  true
);
