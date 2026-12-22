import { state, saveState, replaceState } from "./state.js";
import { todayStr, show } from "./utils.js";
import { renderBodyMap } from "./bodyMapPanel.js";
import { renderRecommendCard } from "./recommend.js";

function logBodyWeightEntry(kg) {
  const date = todayStr();
  const idx = state.bodyWeightLog.findIndex((e) => e.date === date);
  if (idx !== -1) state.bodyWeightLog[idx].kg = kg;
  else state.bodyWeightLog.push({ date, kg });
}

export function openSettings() {
  document.getElementById("settingsBodyWeight").value = state.settings.bodyWeightKg || "";
  updateThemeButtons();
  show("settingsOverlay", true);
}

export function saveSettings() {
  const val = parseFloat(document.getElementById("settingsBodyWeight").value);
  if (val > 0) {
    state.settings.bodyWeightKg = val;
    logBodyWeightEntry(val);
  }
  saveState();
  show("settingsOverlay", false);
  renderBodyMap();
  renderRecommendCard();
}

export function setTheme(theme) {
  state.settings.theme = theme;
  document.documentElement.setAttribute("data-theme", theme);
  saveState();
  updateThemeButtons();
}

export function updateThemeButtons() {
  document.querySelectorAll(".theme-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.theme === state.settings.theme);
  });
}

export function toggleTheme() {
  setTheme(state.settings.theme === "dark" ? "light" : "dark");
}

export function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `gym-tracker-backup-${todayStr()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      replaceState(parsed);
      saveState();
      location.reload();
    } catch (e) {
      alert("Could not read that file. Please choose a valid backup JSON file.");
    }
  };
  reader.readAsText(file);
}
