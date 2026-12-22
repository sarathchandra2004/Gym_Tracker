import { FALLBACK_IMAGE, SECONDS_PER_REP } from "./constants.js";
import { state, findExercise, saveState } from "./state.js";
import { capitalize, formatDateLabel, show, uid, showToast } from "./utils.js";
import { findLastEntry, maxWeightForExercise, computeHistoryMilestones } from "./stats.js";
import { getCurrentDate, renderDay, renderHistory } from "./dayLog.js";
import { advanceRoutine } from "./routines.js";

let selectedExercise = null;
let editingEntryId = null;

// ---------- Calorie estimate ----------
// MET-formula calories for the time spent on reps, scaled up by how heavy each set was
// relative to bodyweight — so both reps performed and weight lifted move the estimate.
function estimateCalories(met, bodyWeightKg, setEntries) {
  if (!bodyWeightKg || !met || !setEntries.length) return 0;
  const calories = setEntries.reduce((sum, s) => {
    const minutes = ((s.reps || 0) * SECONDS_PER_REP) / 60;
    const loadFactor = 1 + (s.weight || 0) / bodyWeightKg;
    return sum + (met * 3.5 * bodyWeightKg) / 200 * minutes * loadFactor;
  }, 0);
  return Math.round(calories);
}

function renderEntryHistory(ex) {
  const container = document.getElementById("entryHistoryMilestones");
  if (!container) return;
  const milestones = computeHistoryMilestones(ex.id, getCurrentDate(), editingEntryId);
  if (!milestones.length) {
    container.innerHTML = "";
    container.classList.add("hidden");
    return;
  }
  container.classList.remove("hidden");
  container.innerHTML = `
    <div class="entry-history-title">Around this time, previously</div>
    ${milestones
      .map(
        (m) =>
          `<div class="entry-history-row"><span>${m.label} (${formatDateLabel(m.date)})</span><span>${m.summary}</span></div>`
      )
      .join("")}
  `;
}

export function openEntrySheet(ex, editEntry) {
  selectedExercise = ex;
  editingEntryId = editEntry ? editEntry.id : null;
  document.getElementById("entryExerciseName").textContent = ex.name;
  document.getElementById("entryImage").src = ex.image || FALLBACK_IMAGE;
  document.getElementById("entryImage").onerror = function () {
    this.onerror = null;
    this.src = FALLBACK_IMAGE;
  };

  renderEntryHistory(ex);

  const targetHint = document.getElementById("entryTargetHint");
  if (targetHint) {
    targetHint.textContent = ex.subgroup ? `Targets: ${capitalize(ex.subgroup)}` : "";
    targetHint.classList.toggle("hidden", !ex.subgroup);
  }

  const hint = document.getElementById("entryPrefillHint");
  const lastEntry = !editEntry ? findLastEntry(ex.id) : null;
  const sourceEntry = editEntry || (lastEntry && lastEntry.entry);

  const setsCount = sourceEntry ? sourceEntry.sets.length : 3;
  document.getElementById("entrySetsCount").value = setsCount;
  renderSetRows(setsCount);

  if (sourceEntry) {
    const rows = document.querySelectorAll(".set-row");
    sourceEntry.sets.forEach((s, i) => {
      rows[i].querySelector(".set-reps").value = s.reps;
      rows[i].querySelector(".set-weight").value = s.weight || "";
    });
  }

  if (editEntry) {
    recalcCaloriePreview();
    hint.classList.add("hidden");
  } else if (lastEntry) {
    hint.textContent = `Prefilled from last time (${formatDateLabel(lastEntry.date)})`;
    hint.classList.remove("hidden");
    recalcCaloriePreview();
  } else {
    hint.classList.add("hidden");
    recalcCaloriePreview();
  }

  document.getElementById("saveEntry").textContent = editEntry ? "Save Changes" : "Add to Log";
  show("pickerOverlay", false);
  show("entryOverlay", true);
}

export function renderSetRows(count, preserve) {
  const container = document.getElementById("setsContainer");
  const existing = preserve
    ? Array.from(container.querySelectorAll(".set-row")).map((row) => ({
        reps: row.querySelector(".set-reps").value,
        weight: row.querySelector(".set-weight").value,
      }))
    : [];

  container.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const prev = existing[i];
    const row = document.createElement("div");
    row.className = "set-row";
    row.dataset.index = i;
    row.innerHTML = `
      <span class="set-label">Set ${i + 1}</span>
      <input type="number" class="set-reps" min="1" placeholder="Reps" value="${prev ? prev.reps : 10}">
      <input type="number" class="set-weight" min="0" step="0.5" placeholder="Weight (kg)" value="${prev ? prev.weight : ""}">
    `;
    container.appendChild(row);
  }
}

export function readSetRows() {
  return Array.from(document.querySelectorAll(".set-row")).map((row) => ({
    reps: parseInt(row.querySelector(".set-reps").value) || 1,
    weight: parseFloat(row.querySelector(".set-weight").value) || null,
  }));
}

export function recalcCaloriePreview() {
  const bw = state.settings.bodyWeightKg;
  const cals = estimateCalories(selectedExercise ? selectedExercise.met : 0, bw, readSetRows());
  document.getElementById("entryCalories").textContent = bw ? cals : "— set bodyweight in Settings";
}

export function saveEntry() {
  if (!state.settings.bodyWeightKg) {
    alert("Please set your bodyweight in Settings first so calories can be estimated.");
    show("entryOverlay", false);
    show("settingsOverlay", true);
    return;
  }
  const sets = readSetRows();
  const calories = estimateCalories(selectedExercise.met, state.settings.bodyWeightKg, sets);

  const previousMax = maxWeightForExercise(selectedExercise.id, editingEntryId);
  const newMax = Math.max(0, ...sets.map((s) => s.weight || 0));

  const currentDate = getCurrentDate();
  if (editingEntryId) {
    const dayEntries = state.logs[currentDate] || [];
    const idx = dayEntries.findIndex((e) => e.id === editingEntryId);
    if (idx !== -1) {
      dayEntries[idx] = {
        ...dayEntries[idx],
        exerciseId: selectedExercise.id,
        exerciseName: selectedExercise.name,
        sets, calories,
      };
    }
    editingEntryId = null;
  } else {
    if (!state.logs[currentDate]) state.logs[currentDate] = [];
    state.logs[currentDate].push({
      id: uid(),
      exerciseId: selectedExercise.id,
      exerciseName: selectedExercise.name,
      sets, calories,
    });
  }
  saveState();
  show("entryOverlay", false);
  renderDay();
  renderHistory();

  if (previousMax > 0 && newMax > previousMax) {
    showToast(`🎉 New PR: ${newMax}kg on ${selectedExercise.name}`);
  }

  advanceRoutine();
}

export function clearEditingEntry() {
  editingEntryId = null;
}
