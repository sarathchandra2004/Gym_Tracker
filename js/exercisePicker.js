import { FALLBACK_IMAGE, PLAN_TODAY_OPTIONS } from "./constants.js";
import { getMergedExercises } from "./state.js";
import { capitalize, show } from "./utils.js";
import { openEntrySheet } from "./entrySheet.js";

let activeCategory = "All";
let pickerFocusIds = null;
let pickerFocusLabel = "";
let planTodaySelected = new Set();

export function renderCategoryTabs() {
  const cats = ["All", ...new Set(getMergedExercises().map((e) => e.category))];
  const container = document.getElementById("categoryTabs");
  container.innerHTML = "";
  cats.forEach((cat) => {
    const btn = document.createElement("button");
    btn.textContent = cat;
    if (cat === activeCategory) btn.classList.add("active");
    btn.addEventListener("click", () => {
      activeCategory = cat;
      renderCategoryTabs();
      renderExerciseGrid();
    });
    container.appendChild(btn);
  });
}

function matchesPlanOption(ex, option) {
  switch (option) {
    case "Chest": return ex.category === "Chest";
    case "Triceps": return ex.category === "Triceps";
    case "Biceps": return ex.category === "Biceps";
    case "Shoulders": return ex.category === "Shoulders";
    case "Back": return ex.category === "Back" && ex.subgroup !== "lats";
    case "Lats": return ex.category === "Back" && ex.subgroup === "lats";
    case "Legs": return ex.category === "Legs";
    default: return false;
  }
}

export function renderPlanTodayChips() {
  const container = document.getElementById("planTodayChips");
  container.innerHTML = "";
  PLAN_TODAY_OPTIONS.forEach((option) => {
    const btn = document.createElement("button");
    btn.className = "toggle-btn";
    btn.textContent = option;
    if (planTodaySelected.has(option)) btn.classList.add("active");
    btn.addEventListener("click", () => {
      if (planTodaySelected.has(option)) planTodaySelected.delete(option);
      else planTodaySelected.add(option);
      btn.classList.toggle("active");
    });
    container.appendChild(btn);
  });
}

export function renderExerciseGrid() {
  const search = document.getElementById("searchInput").value.trim().toLowerCase();
  const grid = document.getElementById("exerciseGrid");
  const banner = document.getElementById("pickerFocusBanner");
  if (pickerFocusIds) {
    banner.textContent = `Suggested for ${pickerFocusLabel} — tap to clear`;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
  grid.innerHTML = "";
  getMergedExercises()
    .filter((e) => activeCategory === "All" || e.category === activeCategory)
    .filter((e) => e.name.toLowerCase().includes(search))
    .filter((e) => !pickerFocusIds || pickerFocusIds.has(e.id))
    .forEach((ex) => {
      const card = document.createElement("button");
      card.className = "exercise-card";
      const targetLabel = ex.subgroup ? ` · Targets: ${capitalize(ex.subgroup)}` : "";
      card.innerHTML = `
        <img src="${ex.image || FALLBACK_IMAGE}" alt="${ex.name}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
        <div class="ec-name">${ex.name}</div>
        <div class="ec-meta">${ex.category} · ${ex.met} MET${targetLabel}</div>
      `;
      card.addEventListener("click", () => openEntrySheet(ex));
      grid.appendChild(card);
    });
}

export function openPickerWithFocus(ids, label) {
  pickerFocusIds = ids && ids.length ? new Set(ids) : null;
  pickerFocusLabel = label;
  activeCategory = "All";
  renderCategoryTabs();
  renderExerciseGrid();
}

export function clearPickerFocus() {
  pickerFocusIds = null;
  pickerFocusLabel = "";
}

export function suggestFromPlanToday() {
  if (planTodaySelected.size === 0) {
    alert("Pick at least one muscle to get suggestions.");
    return;
  }
  const ids = getMergedExercises()
    .filter((ex) => [...planTodaySelected].some((opt) => matchesPlanOption(ex, opt)))
    .map((ex) => ex.id);
  if (ids.length === 0) {
    alert("No matching exercises found for that selection.");
    return;
  }
  show("planTodayOverlay", false);
  openPickerWithFocus(ids, [...planTodaySelected].join(" + "));
  show("pickerOverlay", true);
}
