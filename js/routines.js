import { CATEGORY_ORDER } from "./constants.js";
import { state, getMergedExercises, findExercise, saveState } from "./state.js";
import { uid, show, showToast } from "./utils.js";
import { openEntrySheet } from "./entrySheet.js";

let routineQueue = [];
let routineActive = null;

export function renderRoutinesList() {
  const list = document.getElementById("routinesList");
  list.innerHTML = "";
  if (!state.routines.length) {
    list.innerHTML = '<p class="empty-state">No routines yet. Create one to speed up logging.</p>';
    return;
  }
  state.routines.forEach((routine) => {
    const row = document.createElement("div");
    row.className = "manage-item";
    row.innerHTML = `
      <div class="details">
        <div class="name">${routine.name}</div>
        <div class="meta">${routine.exerciseIds.length} exercises</div>
      </div>
      <div class="manage-item-actions">
        <button class="start-routine-btn" data-id="${routine.id}" aria-label="Start routine"><svg class="icon" aria-hidden="true"><use href="#icon-play"/></svg></button>
        <button class="edit-routine-btn" data-id="${routine.id}" aria-label="Edit"><svg class="icon" aria-hidden="true"><use href="#icon-edit"/></svg></button>
        <button class="delete-routine-btn" data-id="${routine.id}" aria-label="Delete"><svg class="icon" aria-hidden="true"><use href="#icon-close"/></svg></button>
      </div>
    `;
    list.appendChild(row);
  });
  list.querySelectorAll(".start-routine-btn").forEach((btn) => {
    btn.addEventListener("click", () => startRoutine(state.routines.find((r) => r.id === btn.dataset.id)));
  });
  list.querySelectorAll(".edit-routine-btn").forEach((btn) => {
    btn.addEventListener("click", () => openRoutineForm(state.routines.find((r) => r.id === btn.dataset.id)));
  });
  list.querySelectorAll(".delete-routine-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!confirm("Delete this routine?")) return;
      state.routines = state.routines.filter((r) => r.id !== btn.dataset.id);
      saveState();
      renderRoutinesList();
    });
  });
}

export function openRoutineForm(routine, hintText) {
  const form = document.getElementById("routineForm");
  form.dataset.editingId = routine ? routine.id : "";
  document.getElementById("routineFormTitle").textContent = routine ? "Edit Routine" : "New Routine";
  document.getElementById("routineName").value = routine ? routine.name : "";
  const hint = document.getElementById("routineFormHint");
  if (hint) hint.textContent = hintText || "";

  const checklist = document.getElementById("routineExerciseChecklist");
  const selected = new Set(routine ? routine.exerciseIds : []);
  const exercises = getMergedExercises();
  const orderedCats = [
    ...CATEGORY_ORDER.filter((c) => exercises.some((e) => e.category === c)),
    ...[...new Set(exercises.map((e) => e.category))].filter((c) => !CATEGORY_ORDER.includes(c)),
  ];
  checklist.innerHTML = orderedCats
    .map((cat) => {
      const items = exercises
        .filter((e) => e.category === cat)
        .map(
          (ex) =>
            `<label class="routine-check-row"><input type="checkbox" value="${ex.id}" ${selected.has(ex.id) ? "checked" : ""}> ${ex.name}</label>`
        )
        .join("");
      return `<div class="routine-check-group"><div class="routine-check-cat">${cat}</div>${items}</div>`;
    })
    .join("");

  show("routinesOverlay", false);
  show("routineFormOverlay", true);
}

export function saveRoutineForm() {
  const form = document.getElementById("routineForm");
  const editingId = form.dataset.editingId;
  const name = document.getElementById("routineName").value.trim();
  if (!name) {
    alert("Please enter a routine name.");
    return;
  }
  const exerciseIds = Array.from(
    document.querySelectorAll("#routineExerciseChecklist input:checked")
  ).map((cb) => cb.value);
  if (!exerciseIds.length) {
    alert("Please select at least one exercise.");
    return;
  }
  if (editingId) {
    const idx = state.routines.findIndex((r) => r.id === editingId);
    if (idx !== -1) state.routines[idx] = { ...state.routines[idx], name, exerciseIds };
  } else {
    state.routines.push({ id: uid(), name, exerciseIds });
  }
  saveState();
  show("routineFormOverlay", false);
  show("routinesOverlay", true);
  renderRoutinesList();
}

export function startRoutine(routine) {
  if (!routine || !routine.exerciseIds.length) return;
  routineQueue = routine.exerciseIds.slice();
  routineActive = routine.name;
  show("routinesOverlay", false);
  advanceRoutine();
}

export function advanceRoutine() {
  if (!routineActive) return;
  if (!routineQueue.length) {
    showToast(`✅ Routine "${routineActive}" complete`);
    routineActive = null;
    return;
  }
  const nextId = routineQueue.shift();
  const ex = findExercise(nextId);
  if (!ex) {
    advanceRoutine();
    return;
  }
  openEntrySheet(ex);
}

export function cancelRoutine() {
  routineQueue = [];
  routineActive = null;
}
