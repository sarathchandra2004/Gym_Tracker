import { FALLBACK_IMAGE, MUSCLE_SUBGROUPS } from "./constants.js";
import { state, getMergedExercises, findExercise, saveState } from "./state.js";
import { uid, show } from "./utils.js";
import { renderCategoryTabs, renderExerciseGrid } from "./exercisePicker.js";

export function isCustomExercise(id) {
  return state.customExercises.some((e) => e.id === id);
}

export function renderManageList() {
  const list = document.getElementById("manageList");
  list.innerHTML = "";
  getMergedExercises().forEach((ex) => {
    const row = document.createElement("div");
    row.className = "manage-item";
    const custom = isCustomExercise(ex.id);
    row.innerHTML = `
      <img src="${ex.image || FALLBACK_IMAGE}" alt="" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
      <div class="details">
        <div class="name">${ex.name}${custom ? ' <span class="custom-tag">custom</span>' : ""}</div>
        <div class="meta">${ex.category} · ${ex.met} MET</div>
      </div>
      <div class="manage-item-actions">
        <button class="edit-ex-btn" data-id="${ex.id}" aria-label="Edit"><svg class="icon" aria-hidden="true"><use href="#icon-edit"/></svg></button>
        ${custom ? `<button class="delete-ex-btn" data-id="${ex.id}" aria-label="Delete"><svg class="icon" aria-hidden="true"><use href="#icon-close"/></svg></button>` : ""}
      </div>
    `;
    list.appendChild(row);
  });
  list.querySelectorAll(".edit-ex-btn").forEach((btn) => {
    btn.addEventListener("click", () => openExerciseForm(findExercise(btn.dataset.id)));
  });
  list.querySelectorAll(".delete-ex-btn").forEach((btn) => {
    btn.addEventListener("click", () => deleteExercise(btn.dataset.id));
  });
}

export function openExerciseForm(ex) {
  const form = document.getElementById("exerciseForm");
  form.dataset.editingId = ex ? ex.id : "";
  document.getElementById("exerciseFormTitle").textContent = ex ? "Edit Exercise" : "New Exercise";
  document.getElementById("exName").value = ex ? ex.name : "";
  document.getElementById("exCategory").value = ex ? ex.category : "Chest";
  document.getElementById("exMet").value = ex ? ex.met : 5;
  document.getElementById("exImage").value = ex ? ex.image || "" : "";
  const subSelect = document.getElementById("exSubgroup");
  function populateSubgroups(category) {
    const subs = MUSCLE_SUBGROUPS[category] || [];
    subSelect.innerHTML = '<option value="">—</option>' + subs.map((s) => `<option value="${s}">${s}</option>`).join("");
  }
  populateSubgroups(document.getElementById("exCategory").value);
  document.getElementById("exCategory").onchange = (e) => populateSubgroups(e.target.value);
  subSelect.value = ex && ex.subgroup ? ex.subgroup : "";
  document.getElementById("deleteExerciseBtn").classList.toggle("hidden", !ex || !isCustomExercise(ex.id));
  show("manageOverlay", false);
  show("exerciseFormOverlay", true);
}

export function saveExerciseForm() {
  const form = document.getElementById("exerciseForm");
  const editingId = form.dataset.editingId;
  const name = document.getElementById("exName").value.trim();
  if (!name) {
    alert("Please enter an exercise name.");
    return;
  }
  const data = {
    name,
    category: document.getElementById("exCategory").value,
    met: parseFloat(document.getElementById("exMet").value) || 5,
    image: document.getElementById("exImage").value.trim(),
    subgroup: document.getElementById("exSubgroup").value || null,
  };
  if (editingId) {
    const idx = state.customExercises.findIndex((e) => e.id === editingId);
    if (idx !== -1) {
      state.customExercises[idx] = { ...state.customExercises[idx], ...data };
    } else {
      state.customExercises.push({ id: uid(), ...data });
      state.hiddenExerciseIds = state.hiddenExerciseIds.filter((id) => id !== editingId);
      state.hiddenExerciseIds.push(editingId);
    }
  } else {
    state.customExercises.push({ id: uid(), ...data });
  }
  saveState();
  show("exerciseFormOverlay", false);
  show("manageOverlay", true);
  renderManageList();
  renderCategoryTabs();
  renderExerciseGrid();
}

export function deleteExercise(id) {
  if (!confirm("Delete this exercise? This cannot be undone.")) return;
  state.customExercises = state.customExercises.filter((e) => e.id !== id);
  saveState();
  renderManageList();
  renderCategoryTabs();
  renderExerciseGrid();
}
