import { MUSCLE_SUBGROUPS } from "./constants.js";
import { getMergedExercises } from "./state.js";
import { capitalize, show } from "./utils.js";
import { computeMuscleCoverage } from "./stats.js";
import { openPickerWithFocus } from "./exercisePicker.js";

let lastFlatCoverage = {};
let lastTrainedSubgroups = new Set();
let expandedMuscleCategory = null;

export function renderBodyMap() {
  const coverage = computeMuscleCoverage(1);
  const flat = {};
  Object.values(coverage).forEach((subs) => Object.assign(flat, subs));
  lastFlatCoverage = flat;
  const trainedNow = new Set(Object.entries(flat).filter(([, v]) => v).map(([k]) => k));
  const newlyTrained = [...trainedNow].filter((k) => !lastTrainedSubgroups.has(k));
  lastTrainedSubgroups = trainedNow;

  if (window.BodyMap && window.BodyMap.isReady()) {
    window.BodyMap.updateMaterials(flat, newlyTrained);
  }

  const total = Object.values(MUSCLE_SUBGROUPS).flat().length;
  const countEl = document.getElementById("bodyMapCount");
  if (countEl) countEl.textContent = trainedNow.size;
  const trackEl = document.getElementById("bodyMapProgressTrack");
  if (trackEl) trackEl.setAttribute("aria-valuenow", trainedNow.size);
  const fillEl = document.getElementById("bodyMapProgressFill");
  if (fillEl) fillEl.style.width = `${total ? (trainedNow.size / total) * 100 : 0}%`;

  renderMuscleGroupsCard(flat);
}

export function openPickerForMuscle(sub) {
  const ids = getMergedExercises()
    .filter((ex) => ex.subgroup === sub)
    .map((ex) => ex.id);
  openPickerWithFocus(ids, capitalize(sub));
  show("pickerOverlay", true);
}

function renderMuscleGroupsCard(flat) {
  const container = document.getElementById("muscleGroupsList");
  if (!container) return;
  const isDesktop = window.matchMedia("(min-width: 768px)").matches;

  container.innerHTML = Object.entries(MUSCLE_SUBGROUPS)
    .map(([cat, subs]) => {
      const expanded = isDesktop || expandedMuscleCategory === cat;
      const panelId = `bmPanel-${cat.replace(/\s+/g, "-")}`;
      const chips = subs
        .map((sub) => {
          const trained = !!flat[sub];
          return `<button type="button" class="bm-chip ${trained ? "trained" : ""}" data-sub="${sub}" aria-pressed="${trained}">${
            trained ? '<svg class="icon bm-chip-check" aria-hidden="true"><use href="#icon-check"/></svg>' : ""
          }${capitalize(sub)}</button>`;
        })
        .join("");
      return `
        <div class="bm-cat" data-cat="${cat}">
          <button type="button" class="bm-cat-header" aria-expanded="${expanded}" aria-controls="${panelId}">
            <span class="bm-cat-name">${cat}</span>
            <span class="bm-cat-chevron" aria-hidden="true">⌄</span>
          </button>
          <div class="bm-cat-panel ${expanded ? "expanded" : ""}" id="${panelId}">
            <div><div class="bm-chip-row">${chips}</div></div>
          </div>
        </div>`;
    })
    .join("");
}

export function wireBodyMapPanelEvents() {
  document.getElementById("muscleGroupsList").addEventListener("click", (e) => {
    const header = e.target.closest(".bm-cat-header");
    if (header) {
      const cat = header.closest(".bm-cat").dataset.cat;
      expandedMuscleCategory = expandedMuscleCategory === cat ? null : cat;
      renderMuscleGroupsCard(lastFlatCoverage);
      return;
    }
    const chip = e.target.closest(".bm-chip");
    if (chip) openPickerForMuscle(chip.dataset.sub);
  });
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => renderMuscleGroupsCard(lastFlatCoverage), 150);
  });
}
