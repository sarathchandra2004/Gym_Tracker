import { CATEGORY_ORDER, FALLBACK_IMAGE } from "./constants.js";
import { state, findExercise, saveState } from "./state.js";
import { formatDateLabel, shiftDate, todayStr } from "./utils.js";
import { maxWeightForExercise } from "./stats.js";
import { openEntrySheet } from "./entrySheet.js";
import { renderBodyMap } from "./bodyMapPanel.js";
import { renderRecommendCard } from "./recommend.js";

let currentDate = todayStr();

export function getCurrentDate() {
  return currentDate;
}

export function goToPreviousDay() {
  currentDate = shiftDate(currentDate, -1);
  renderDay();
}

export function goToNextDay() {
  currentDate = shiftDate(currentDate, 1);
  renderDay();
}

export function jumpToDate(date) {
  currentDate = date;
  renderDay();
}

function renderDayNote() {
  const el = document.getElementById("dayNoteInput");
  if (el) el.value = state.dayNotes[currentDate] || "";
}

export function renderDay() {
  document.getElementById("dayDate").textContent = formatDateLabel(currentDate);
  renderDayNote();
  const entries = state.logs[currentDate] || [];
  const totalCals = entries.reduce((s, e) => s + e.calories, 0);
  document.getElementById("dayCalories").textContent = `${totalCals} kcal`;

  const list = document.getElementById("logList");
  list.innerHTML = "";
  if (entries.length === 0) {
    list.innerHTML = '<p class="empty-state">No exercises logged yet. Tap "+ Add Exercise" to start.</p>';
  } else {
    const groups = {};
    entries.forEach((entry) => {
      const ex = findExercise(entry.exerciseId);
      const cat = ex ? ex.category : "Other";
      (groups[cat] = groups[cat] || []).push(entry);
    });
    const orderedCats = [
      ...CATEGORY_ORDER.filter((c) => groups[c]),
      ...Object.keys(groups).filter((c) => !CATEGORY_ORDER.includes(c)),
    ];

    orderedCats.forEach((cat) => {
      const header = document.createElement("div");
      header.className = "log-group-header";
      header.textContent = cat;
      list.appendChild(header);

      groups[cat].forEach((entry, idxInGroup) => {
        const ex = findExercise(entry.exerciseId);
        const setsSummary = entry.sets
          .map((s) => (s.weight ? `${s.reps}@${s.weight}kg` : `${s.reps}`))
          .join(", ");
        const bestWeight = maxWeightForExercise(entry.exerciseId);
        const isPR = bestWeight > 0 && entry.sets.some((s) => s.weight === bestWeight);
        const row = document.createElement("div");
        row.className = "log-item";
        row.innerHTML = `
          <div class="reorder-col">
            <button class="reorder-up" data-id="${entry.id}" ${idxInGroup === 0 ? "disabled" : ""} aria-label="Move up">▲</button>
            <button class="reorder-down" data-id="${entry.id}" ${idxInGroup === groups[cat].length - 1 ? "disabled" : ""} aria-label="Move down">▼</button>
          </div>
          <img src="${ex ? ex.image : FALLBACK_IMAGE}" alt="" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
          <div class="details">
            <div class="name">${entry.exerciseName}</div>
            <div class="meta">${entry.sets.length} sets: ${setsSummary}</div>
          </div>
          <div class="cals">${isPR ? '<span class="pr-badge" title="All-time best weight"><svg class="icon" aria-hidden="true"><use href="#icon-trophy"/></svg></span>' : ""}${entry.calories} kcal</div>
          <div class="log-item-actions">
            <button class="edit-btn" data-id="${entry.id}" aria-label="Edit"><svg class="icon" aria-hidden="true"><use href="#icon-edit"/></svg></button>
            <button class="delete-btn" data-id="${entry.id}" aria-label="Delete"><svg class="icon" aria-hidden="true"><use href="#icon-close"/></svg></button>
          </div>
        `;
        list.appendChild(row);
      });
    });
  }
  list.querySelectorAll(".delete-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.logs[currentDate] = state.logs[currentDate].filter((e) => e.id !== btn.dataset.id);
      saveState();
      renderDay();
      renderHistory();
    });
  });
  list.querySelectorAll(".edit-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const entry = state.logs[currentDate].find((e) => e.id === btn.dataset.id);
      const ex = findExercise(entry.exerciseId);
      if (!ex) {
        alert("This exercise no longer exists in your list, so it can't be edited. You can delete and re-add it.");
        return;
      }
      openEntrySheet(ex, entry);
    });
  });
  list.querySelectorAll(".reorder-up").forEach((btn) => {
    btn.addEventListener("click", () => moveEntry(btn.dataset.id, -1));
  });
  list.querySelectorAll(".reorder-down").forEach((btn) => {
    btn.addEventListener("click", () => moveEntry(btn.dataset.id, 1));
  });
  renderBodyMap();
  renderRecommendCard();
}

function moveEntry(id, dir) {
  const entries = state.logs[currentDate] || [];
  const categoryOf = (e) => {
    const ex = findExercise(e.exerciseId);
    return ex ? ex.category : "Other";
  };
  const entry = entries.find((e) => e.id === id);
  if (!entry) return;
  const cat = categoryOf(entry);
  const sameCat = entries.filter((e) => categoryOf(e) === cat);
  const idx = sameCat.findIndex((e) => e.id === id);
  const swapIdx = idx + dir;
  if (swapIdx < 0 || swapIdx >= sameCat.length) return;
  const mainIdxA = entries.indexOf(sameCat[idx]);
  const mainIdxB = entries.indexOf(sameCat[swapIdx]);
  [entries[mainIdxA], entries[mainIdxB]] = [entries[mainIdxB], entries[mainIdxA]];
  saveState();
  renderDay();
}

export function renderHistory() {
  const container = document.getElementById("historyList");
  const dates = Object.keys(state.logs)
    .filter((d) => state.logs[d] && state.logs[d].length)
    .sort((a, b) => (a < b ? 1 : -1))
    .slice(0, 14);

  container.innerHTML = "";
  if (dates.length === 0) {
    container.innerHTML = '<p class="empty-state">Your logged days will show up here.</p>';
    return;
  }
  dates.forEach((d) => {
    const total = state.logs[d].reduce((s, e) => s + e.calories, 0);
    const row = document.createElement("div");
    row.className = "history-row";
    row.innerHTML = `<span>${formatDateLabel(d)}</span><span class="hcals">${total} kcal · ${state.logs[d].length} ex</span>`;
    row.addEventListener("click", () => jumpToDate(d));
    container.appendChild(row);
  });
}

export function wireDayNoteInput() {
  let noteSaveTimer = null;
  document.getElementById("dayNoteInput").addEventListener("input", (e) => {
    const noteDate = currentDate;
    clearTimeout(noteSaveTimer);
    noteSaveTimer = setTimeout(() => {
      const text = e.target.value.trim();
      if (text) state.dayNotes[noteDate] = text;
      else delete state.dayNotes[noteDate];
      saveState();
    }, 400);
  });
}
