const STORAGE_KEY = "gymTrackerData";
const REST_SECONDS_PER_SET = 45; // typical rest between strength sets
const SECONDS_PER_REP = 3; // typical time under tension per rep

const FALLBACK_IMAGE = "assets/icon-192.png";
const CATEGORY_ORDER = ["Chest", "Back", "Legs", "Shoulders", "Biceps", "Triceps", "Core", "Full Body", "Cardio"];

let baseExercises = [];
let state = loadState();
let currentDate = todayStr();
let activeCategory = "All";
let selectedExercise = null;

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      parsed.exerciseOverrides = parsed.exerciseOverrides || {};
      parsed.customExercises = parsed.customExercises || [];
      parsed.hiddenExerciseIds = parsed.hiddenExerciseIds || [];
      return parsed;
    }
  } catch (e) {}
  return {
    settings: { bodyWeightKg: null },
    logs: {},
    exerciseOverrides: {},
    customExercises: [],
    hiddenExerciseIds: [],
  };
}

// ---------- Exercise merging (base JSON + user edits/additions) ----------
function getMergedExercises() {
  const fromBase = baseExercises
    .filter((e) => !state.hiddenExerciseIds.includes(e.id))
    .map((e) => ({ ...e, ...(state.exerciseOverrides[e.id] || {}) }));
  return [...fromBase, ...state.customExercises];
}

function findExercise(id) {
  return getMergedExercises().find((e) => e.id === id);
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---------- Calorie estimate ----------
function estimateDurationMinutes(setEntries) {
  const totalSeconds = setEntries.reduce(
    (sum, s) => sum + s.reps * SECONDS_PER_REP + REST_SECONDS_PER_SET,
    0
  );
  return Math.round((totalSeconds / 60) * 10) / 10;
}

function estimateCalories(met, bodyWeightKg, durationMinutes) {
  if (!bodyWeightKg || !met || !durationMinutes) return 0;
  const calories = met * 3.5 * bodyWeightKg / 200 * durationMinutes;
  return Math.round(calories);
}

// ---------- Rendering: day log ----------
function formatDateLabel(dateStr) {
  if (dateStr === todayStr()) return "Today";
  const d = new Date(dateStr + "T00:00:00");
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (dateStr === `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`) {
    return "Yesterday";
  }
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function shiftDate(dateStr, days) {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function renderDay() {
  document.getElementById("dayDate").textContent = formatDateLabel(currentDate);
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

      groups[cat].forEach((entry) => {
        const ex = findExercise(entry.exerciseId);
        const setsSummary = entry.sets
          .map((s) => (s.weight ? `${s.reps}@${s.weight}kg` : `${s.reps}`))
          .join(", ");
        const row = document.createElement("div");
        row.className = "log-item";
        row.innerHTML = `
          <img src="${ex ? ex.image : FALLBACK_IMAGE}" alt="" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
          <div class="details">
            <div class="name">${entry.exerciseName}</div>
            <div class="meta">${entry.sets.length} sets: ${setsSummary} · ${entry.duration} min</div>
          </div>
          <div class="cals">${entry.calories} kcal</div>
          <div class="log-item-actions">
            <button class="edit-btn" data-id="${entry.id}">✎</button>
            <button class="delete-btn" data-id="${entry.id}">✕</button>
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
}

function renderHistory() {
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
    row.addEventListener("click", () => {
      currentDate = d;
      renderDay();
    });
    container.appendChild(row);
  });
}

// ---------- Exercise picker ----------
function renderCategoryTabs() {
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

function renderExerciseGrid() {
  const search = document.getElementById("searchInput").value.trim().toLowerCase();
  const grid = document.getElementById("exerciseGrid");
  grid.innerHTML = "";
  getMergedExercises()
    .filter((e) => activeCategory === "All" || e.category === activeCategory)
    .filter((e) => e.name.toLowerCase().includes(search))
    .forEach((ex) => {
      const card = document.createElement("button");
      card.className = "exercise-card";
      card.innerHTML = `
        <img src="${ex.image || FALLBACK_IMAGE}" alt="${ex.name}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
        <div class="ec-name">${ex.name}</div>
        <div class="ec-meta">${ex.category} · ${ex.met} MET</div>
      `;
      card.addEventListener("click", () => openEntrySheet(ex));
      grid.appendChild(card);
    });
}

// ---------- Manage exercises (add/edit/delete) ----------
function renderManageList() {
  const container = document.getElementById("manageList");
  container.innerHTML = "";
  getMergedExercises().forEach((ex) => {
    const row = document.createElement("div");
    row.className = "manage-row";
    row.innerHTML = `
      <img src="${ex.image || FALLBACK_IMAGE}" alt="" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
      <div class="mr-info">
        <div class="mr-name">${ex.name}</div>
        <div class="mr-meta">${ex.category} · ${ex.met} MET</div>
      </div>
      <div class="mr-actions">
        <button class="mr-edit" data-id="${ex.id}">✎</button>
        <button class="mr-delete" data-id="${ex.id}">✕</button>
      </div>
    `;
    container.appendChild(row);
  });
  container.querySelectorAll(".mr-edit").forEach((btn) => {
    btn.addEventListener("click", () => openExerciseForm(findExercise(btn.dataset.id)));
  });
  container.querySelectorAll(".mr-delete").forEach((btn) => {
    btn.addEventListener("click", () => deleteExercise(btn.dataset.id));
  });
}

function isCustomExercise(id) {
  return state.customExercises.some((e) => e.id === id);
}

function openExerciseForm(ex) {
  document.getElementById("exerciseFormTitle").textContent = ex ? "Edit Exercise" : "Add Exercise";
  document.getElementById("formExerciseId").value = ex ? ex.id : "";
  document.getElementById("formName").value = ex ? ex.name : "";
  document.getElementById("formCategory").value = ex ? ex.category : "";
  document.getElementById("formEquipment").value = ex ? ex.equipment || "" : "";
  document.getElementById("formMet").value = ex ? ex.met : "";
  document.getElementById("formImage").value = ex && !ex.image?.startsWith("assets/images/") ? ex.image : "";

  const datalist = document.getElementById("categoryOptions");
  datalist.innerHTML = [...new Set(getMergedExercises().map((e) => e.category))]
    .map((c) => `<option value="${c}"></option>`)
    .join("");

  show("exerciseFormOverlay", true);
}

function saveExerciseForm() {
  const id = document.getElementById("formExerciseId").value;
  const name = document.getElementById("formName").value.trim();
  const category = document.getElementById("formCategory").value.trim();
  const equipment = document.getElementById("formEquipment").value.trim();
  const met = parseFloat(document.getElementById("formMet").value);
  const image = document.getElementById("formImage").value.trim();

  if (!name || !category || !met) {
    alert("Please fill in name, category, and MET value.");
    return;
  }

  if (!id) {
    // new custom exercise
    state.customExercises.push({
      id: "custom_" + uid(),
      name, category, equipment: equipment || "none",
      met, image: image || FALLBACK_IMAGE,
    });
  } else if (isCustomExercise(id)) {
    const idx = state.customExercises.findIndex((e) => e.id === id);
    state.customExercises[idx] = {
      ...state.customExercises[idx],
      name, category, equipment: equipment || "none",
      met, image: image || FALLBACK_IMAGE,
    };
  } else {
    state.exerciseOverrides[id] = { name, category, equipment: equipment || "none", met, image: image || undefined };
    if (!image) delete state.exerciseOverrides[id].image;
  }

  saveState();
  show("exerciseFormOverlay", false);
  renderManageList();
  renderCategoryTabs();
  renderExerciseGrid();
}

function deleteExercise(id) {
  const ex = findExercise(id);
  if (!confirm(`Remove "${ex.name}" from your exercise list?`)) return;

  if (isCustomExercise(id)) {
    state.customExercises = state.customExercises.filter((e) => e.id !== id);
  } else {
    state.hiddenExerciseIds.push(id);
    delete state.exerciseOverrides[id];
  }
  saveState();
  renderManageList();
  renderCategoryTabs();
  renderExerciseGrid();
}

// ---------- Add entry sheet ----------
let editingEntryId = null;

function openEntrySheet(ex, editEntry) {
  selectedExercise = ex;
  editingEntryId = editEntry ? editEntry.id : null;
  document.getElementById("entryExerciseName").textContent = ex.name;
  document.getElementById("entryImage").src = ex.image || FALLBACK_IMAGE;
  document.getElementById("entryImage").onerror = function () {
    this.onerror = null;
    this.src = FALLBACK_IMAGE;
  };

  const setsCount = editEntry ? editEntry.sets.length : 3;
  document.getElementById("entrySetsCount").value = setsCount;
  renderSetRows(setsCount);

  if (editEntry) {
    const rows = document.querySelectorAll(".set-row");
    editEntry.sets.forEach((s, i) => {
      rows[i].querySelector(".set-reps").value = s.reps;
      rows[i].querySelector(".set-weight").value = s.weight || "";
    });
    document.getElementById("entryDuration").value = editEntry.duration;
    recalcCaloriePreview();
  } else {
    updateDurationAndCalories();
  }

  document.getElementById("saveEntry").textContent = editEntry ? "Save Changes" : "Add to Log";
  show("pickerOverlay", false);
  show("entryOverlay", true);
}

function renderSetRows(count, preserve) {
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

function readSetRows() {
  return Array.from(document.querySelectorAll(".set-row")).map((row) => ({
    reps: parseInt(row.querySelector(".set-reps").value) || 1,
    weight: parseFloat(row.querySelector(".set-weight").value) || null,
  }));
}

function updateDurationAndCalories() {
  const duration = estimateDurationMinutes(readSetRows());
  document.getElementById("entryDuration").value = duration;
  recalcCaloriePreview();
}

function recalcCaloriePreview() {
  const duration = parseFloat(document.getElementById("entryDuration").value) || 0;
  const bw = state.settings.bodyWeightKg;
  const cals = estimateCalories(selectedExercise ? selectedExercise.met : 0, bw, duration);
  document.getElementById("entryCalories").textContent = bw ? cals : "— set bodyweight in Settings";
}

function saveEntry() {
  if (!state.settings.bodyWeightKg) {
    alert("Please set your bodyweight in Settings first so calories can be estimated.");
    show("entryOverlay", false);
    show("settingsOverlay", true);
    return;
  }
  const sets = readSetRows();
  const duration = parseFloat(document.getElementById("entryDuration").value) || 0;
  const calories = estimateCalories(selectedExercise.met, state.settings.bodyWeightKg, duration);

  if (editingEntryId) {
    const dayEntries = state.logs[currentDate] || [];
    const idx = dayEntries.findIndex((e) => e.id === editingEntryId);
    if (idx !== -1) {
      dayEntries[idx] = {
        ...dayEntries[idx],
        exerciseId: selectedExercise.id,
        exerciseName: selectedExercise.name,
        sets, duration, calories,
      };
    }
    editingEntryId = null;
  } else {
    if (!state.logs[currentDate]) state.logs[currentDate] = [];
    state.logs[currentDate].push({
      id: uid(),
      exerciseId: selectedExercise.id,
      exerciseName: selectedExercise.name,
      sets, duration, calories,
    });
  }
  saveState();
  show("entryOverlay", false);
  renderDay();
  renderHistory();
}

// ---------- Settings ----------
function openSettings() {
  document.getElementById("bodyWeightInput").value = state.settings.bodyWeightKg || "";
  show("settingsOverlay", true);
}

function saveSettings() {
  const val = parseFloat(document.getElementById("bodyWeightInput").value);
  if (val && val > 0) {
    state.settings.bodyWeightKg = val;
    saveState();
  }
  show("settingsOverlay", false);
}

// ---------- Utility ----------
function show(id, visible) {
  document.getElementById(id).classList.toggle("hidden", !visible);
}

// ---------- Init ----------
async function init() {
  const res = await fetch("exercises.json");
  baseExercises = await res.json();

  renderCategoryTabs();
  renderExerciseGrid();
  renderDay();
  renderHistory();

  document.getElementById("prevDay").addEventListener("click", () => {
    currentDate = shiftDate(currentDate, -1);
    renderDay();
  });
  document.getElementById("nextDay").addEventListener("click", () => {
    currentDate = shiftDate(currentDate, 1);
    renderDay();
  });

  document.getElementById("addExerciseBtn").addEventListener("click", () => show("pickerOverlay", true));
  document.getElementById("closePicker").addEventListener("click", () => show("pickerOverlay", false));
  document.getElementById("searchInput").addEventListener("input", renderExerciseGrid);

  document.getElementById("closeEntry").addEventListener("click", () => {
    editingEntryId = null;
    document.getElementById("saveEntry").textContent = "Add to Log";
    show("entryOverlay", false);
  });
  document.getElementById("entrySetsCount").addEventListener("input", (e) => {
    const count = Math.max(1, Math.min(20, parseInt(e.target.value) || 1));
    renderSetRows(count, true);
    updateDurationAndCalories();
  });
  document.getElementById("setsContainer").addEventListener("input", updateDurationAndCalories);
  document.getElementById("entryDuration").addEventListener("input", recalcCaloriePreview);
  document.getElementById("saveEntry").addEventListener("click", saveEntry);

  document.getElementById("settingsBtn").addEventListener("click", openSettings);
  document.getElementById("closeSettings").addEventListener("click", () => show("settingsOverlay", false));
  document.getElementById("saveSettings").addEventListener("click", saveSettings);

  document.getElementById("manageExercisesBtn").addEventListener("click", () => {
    renderManageList();
    show("manageOverlay", true);
  });
  document.getElementById("closeManage").addEventListener("click", () => show("manageOverlay", false));
  document.getElementById("addNewExerciseBtn").addEventListener("click", () => openExerciseForm(null));
  document.getElementById("closeExerciseForm").addEventListener("click", () => show("exerciseFormOverlay", false));
  document.getElementById("saveExerciseForm").addEventListener("click", saveExerciseForm);

  if (!state.settings.bodyWeightKg) {
    openSettings();
  }
}

init();
