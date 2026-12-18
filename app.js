const STORAGE_KEY = "gymTrackerData";
const REST_SECONDS_PER_SET = 45; // typical rest between strength sets
const SECONDS_PER_REP = 3; // typical time under tension per rep

const FALLBACK_IMAGE = "assets/icon-192.png";
const CATEGORY_ORDER = ["Chest", "Back", "Legs", "Shoulders", "Biceps", "Triceps", "Core", "Full Body", "Cardio"];
const MUSCLE_SUBGROUPS = {
  Chest: ["upper chest", "mid chest", "lower chest"],
  Back: ["lats", "middle back", "lower back"],
  Shoulders: ["front delts", "side delts", "rear delts"],
  Legs: ["quadriceps", "hamstrings", "glutes", "calves"],
  Biceps: ["biceps long head", "biceps short head", "brachialis"],
  Triceps: ["triceps lateral head", "triceps medial head", "triceps long head"],
  Core: ["upper abs", "lower abs", "obliques"],
};

let baseExercises = [];
let state = loadState();
document.documentElement.setAttribute("data-theme", state.settings.theme);
let currentDate = todayStr();
let activeCategory = "All";
let selectedExercise = null;
let routineQueue = [];
let routineActive = false;
let summaryPeriodDays = 7;
let restTimerSeconds = state.settings.lastRestSeconds;
let restTimerRemaining = restTimerSeconds;
let restTimerInterval = null;
const PLAN_TODAY_OPTIONS = ["Chest", "Triceps", "Biceps", "Shoulders", "Back", "Lats", "Legs"];
let planTodaySelected = new Set();
let pickerFocusIds = null;
let pickerFocusLabel = "";
let expandedMuscleCategory = null;
let lastFlatCoverage = {};

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function withDefaults(parsed) {
  parsed.exerciseOverrides = parsed.exerciseOverrides || {};
  parsed.customExercises = parsed.customExercises || [];
  parsed.hiddenExerciseIds = parsed.hiddenExerciseIds || [];
  parsed.routines = parsed.routines || [];
  parsed.settings = parsed.settings || {};
  parsed.settings.theme = parsed.settings.theme || "dark";
  parsed.settings.lastRestSeconds = parsed.settings.lastRestSeconds || 60;
  parsed.logs = parsed.logs || {};
  return parsed;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return withDefaults(JSON.parse(raw));
    }
  } catch (e) {}
  return withDefaults({
    settings: { bodyWeightKg: null },
    logs: {},
    exerciseOverrides: {},
    customExercises: [],
    hiddenExerciseIds: [],
    routines: [],
  });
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

// ---------- Derived stats ----------
function findLastEntry(exerciseId) {
  const dates = Object.keys(state.logs).sort((a, b) => (a < b ? 1 : -1));
  for (const date of dates) {
    const entry = (state.logs[date] || []).find((e) => e.exerciseId === exerciseId);
    if (entry) return { entry, date };
  }
  return null;
}

function maxWeightForExercise(exerciseId, excludeEntryId) {
  let max = 0;
  Object.values(state.logs).forEach((entries) => {
    entries
      .filter((e) => e.exerciseId === exerciseId && e.id !== excludeEntryId)
      .forEach((e) => {
        e.sets.forEach((s) => {
          if ((s.weight || 0) > max) max = s.weight;
        });
      });
  });
  return max;
}

function computeStreak() {
  let streak = 0;
  let d = todayStr();
  if (!(state.logs[d] && state.logs[d].length)) {
    d = shiftDate(d, -1);
  }
  while (state.logs[d] && state.logs[d].length) {
    streak++;
    d = shiftDate(d, -1);
  }
  return streak;
}

function computeHeatmapData(days) {
  const cells = [];
  let d = todayStr();
  for (let i = 0; i < days; i++) {
    const entries = state.logs[d] || [];
    const kcal = entries.reduce((s, e) => s + e.calories, 0);
    cells.unshift({ date: d, kcal, trained: entries.length > 0 });
    d = shiftDate(d, -1);
  }
  const nonZero = cells.filter((c) => c.kcal > 0).map((c) => c.kcal).sort((a, b) => a - b);
  const t1 = nonZero[Math.floor(nonZero.length / 3)] || 0;
  const t2 = nonZero[Math.floor((nonZero.length * 2) / 3)] || 0;
  cells.forEach((c) => {
    if (!c.trained) c.level = 0;
    else if (c.kcal <= t1) c.level = 1;
    else if (c.kcal <= t2) c.level = 2;
    else c.level = 3;
  });
  return cells;
}

function computeSummary(days) {
  let totalCals = 0, totalVolume = 0, workoutDays = 0, exerciseCount = 0;
  let d = todayStr();
  for (let i = 0; i < days; i++) {
    const entries = state.logs[d] || [];
    if (entries.length) workoutDays++;
    entries.forEach((e) => {
      totalCals += e.calories;
      exerciseCount++;
      e.sets.forEach((s) => {
        totalVolume += s.reps * (s.weight || 0);
      });
    });
    d = shiftDate(d, -1);
  }
  return { totalCals, totalVolume: Math.round(totalVolume), workoutDays, exerciseCount };
}

function computeProgressSeries(exerciseId) {
  const points = [];
  Object.keys(state.logs)
    .sort()
    .forEach((date) => {
      (state.logs[date] || [])
        .filter((e) => e.exerciseId === exerciseId)
        .forEach((e) => {
          const maxWeight = Math.max(0, ...e.sets.map((s) => s.weight || 0));
          if (maxWeight > 0) points.push({ date, weight: maxWeight });
        });
    });
  return points.slice(-15);
}

function computeMuscleCoverage(days) {
  const coverage = {};
  Object.entries(MUSCLE_SUBGROUPS).forEach(([cat, subs]) => {
    coverage[cat] = {};
    subs.forEach((s) => (coverage[cat][s] = false));
  });
  let d = todayStr();
  for (let i = 0; i < days; i++) {
    (state.logs[d] || []).forEach((entry) => {
      const ex = findExercise(entry.exerciseId);
      if (ex && coverage[ex.category] && ex.subgroup in coverage[ex.category]) {
        coverage[ex.category][ex.subgroup] = true;
      }
    });
    d = shiftDate(d, -1);
  }
  return coverage;
}

function computeSuggestedExercises() {
  const coverage = computeMuscleCoverage(7);
  const untrained = [];
  Object.entries(coverage).forEach(([cat, subs]) => {
    Object.entries(subs).forEach(([sub, trained]) => {
      if (!trained) untrained.push({ cat, sub });
    });
  });
  const pool = untrained.length ? untrained : Object.keys(MUSCLE_SUBGROUPS).map((cat) => ({ cat, sub: null }));
  const picked = [];
  pool.slice(0, 8).forEach(({ cat, sub }) => {
    const match = getMergedExercises().find((ex) => ex.category === cat && (!sub || ex.subgroup === sub));
    if (match && !picked.includes(match.id)) picked.push(match.id);
  });
  return { exerciseIds: picked, truncated: pool.length > 8, totalAreas: pool.length };
}

function exercisesWithHistory() {
  const ids = new Set();
  Object.values(state.logs).forEach((entries) => {
    entries.forEach((e) => {
      if (e.sets.some((s) => (s.weight || 0) > 0)) ids.add(e.exerciseId);
    });
  });
  return [...ids].map((id) => findExercise(id)).filter(Boolean);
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
        const bestWeight = maxWeightForExercise(entry.exerciseId);
        const isPR = bestWeight > 0 && entry.sets.some((s) => s.weight === bestWeight);
        const row = document.createElement("div");
        row.className = "log-item";
        row.innerHTML = `
          <img src="${ex ? ex.image : FALLBACK_IMAGE}" alt="" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
          <div class="details">
            <div class="name">${entry.exerciseName}</div>
            <div class="meta">${entry.sets.length} sets: ${setsSummary} · ${entry.duration} min</div>
          </div>
          <div class="cals">${isPR ? '<span class="pr-badge" title="All-time best weight">🏆</span>' : ""}${entry.calories} kcal</div>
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
  renderBodyMap();
}

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

let lastTrainedSubgroups = new Set();
function renderBodyMap() {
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

function openPickerForMuscle(sub) {
  const ids = getMergedExercises()
    .filter((ex) => ex.subgroup === sub)
    .map((ex) => ex.id);
  pickerFocusIds = ids.length ? new Set(ids) : null;
  pickerFocusLabel = capitalize(sub);
  activeCategory = "All";
  renderCategoryTabs();
  renderExerciseGrid();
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
            trained ? '<span class="bm-chip-check" aria-hidden="true">✓</span>' : ""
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

function renderPlanTodayChips() {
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

function renderExerciseGrid() {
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
  document.getElementById("formSubgroup").value = ex ? ex.subgroup || "" : "";

  const datalist = document.getElementById("categoryOptions");
  datalist.innerHTML = [...new Set(getMergedExercises().map((e) => e.category))]
    .map((c) => `<option value="${c}"></option>`)
    .join("");

  const subgroupList = document.getElementById("subgroupOptions");
  subgroupList.innerHTML = [...new Set(Object.values(MUSCLE_SUBGROUPS).flat())]
    .map((s) => `<option value="${s}"></option>`)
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
  const subgroup = document.getElementById("formSubgroup").value.trim().toLowerCase();

  if (!name || !category || !met) {
    alert("Please fill in name, category, and MET value.");
    return;
  }

  if (!id) {
    // new custom exercise
    state.customExercises.push({
      id: "custom_" + uid(),
      name, category, equipment: equipment || "none",
      met, image: image || FALLBACK_IMAGE, subgroup: subgroup || undefined,
    });
  } else if (isCustomExercise(id)) {
    const idx = state.customExercises.findIndex((e) => e.id === id);
    state.customExercises[idx] = {
      ...state.customExercises[idx],
      name, category, equipment: equipment || "none",
      met, image: image || FALLBACK_IMAGE, subgroup: subgroup || undefined,
    };
  } else {
    state.exerciseOverrides[id] = {
      name, category, equipment: equipment || "none", met,
      image: image || undefined, subgroup: subgroup || undefined,
    };
    if (!image) delete state.exerciseOverrides[id].image;
    if (!subgroup) delete state.exerciseOverrides[id].subgroup;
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

// ---------- Routines ----------
function renderRoutinesList() {
  const container = document.getElementById("routinesList");
  container.innerHTML = "";
  if (!state.routines.length) {
    container.innerHTML = '<p class="empty-state">No routines yet. Create one to speed up logging.</p>';
    return;
  }
  state.routines.forEach((r) => {
    const row = document.createElement("div");
    row.className = "manage-row";
    row.innerHTML = `
      <div class="mr-info">
        <div class="mr-name">${r.name}</div>
        <div class="mr-meta">${r.exerciseIds.length} exercises</div>
      </div>
      <div class="mr-actions">
        <button class="mr-start" data-id="${r.id}">▶</button>
        <button class="mr-edit" data-id="${r.id}">✎</button>
        <button class="mr-delete" data-id="${r.id}">✕</button>
      </div>
    `;
    container.appendChild(row);
  });
  container.querySelectorAll(".mr-start").forEach((btn) => {
    btn.addEventListener("click", () => {
      const r = state.routines.find((x) => x.id === btn.dataset.id);
      show("routinesOverlay", false);
      startRoutine(r);
    });
  });
  container.querySelectorAll(".mr-edit").forEach((btn) => {
    btn.addEventListener("click", () => openRoutineForm(state.routines.find((x) => x.id === btn.dataset.id)));
  });
  container.querySelectorAll(".mr-delete").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!confirm("Delete this routine?")) return;
      state.routines = state.routines.filter((x) => x.id !== btn.dataset.id);
      saveState();
      renderRoutinesList();
    });
  });
}

function openRoutineForm(routine, hintText) {
  document.getElementById("routineFormTitle").textContent = routine && routine.id ? "Edit Routine" : "New Routine";
  document.getElementById("formRoutineId").value = routine ? routine.id : "";
  document.getElementById("formRoutineName").value = routine ? routine.name : "";

  const hint = document.getElementById("routineFormHint");
  if (hintText) {
    hint.textContent = hintText;
    hint.classList.remove("hidden");
  } else {
    hint.classList.add("hidden");
  }

  const selectedIds = new Set(routine ? routine.exerciseIds : []);
  const groups = {};
  getMergedExercises().forEach((ex) => (groups[ex.category] = groups[ex.category] || []).push(ex));
  const orderedCats = [
    ...CATEGORY_ORDER.filter((c) => groups[c]),
    ...Object.keys(groups).filter((c) => !CATEGORY_ORDER.includes(c)),
  ];

  const list = document.getElementById("routineExerciseChecklist");
  list.innerHTML = "";
  orderedCats.forEach((cat) => {
    const header = document.createElement("div");
    header.className = "rc-group-header";
    header.textContent = cat;
    list.appendChild(header);
    groups[cat].forEach((ex) => {
      const label = document.createElement("label");
      label.innerHTML = `<input type="checkbox" value="${ex.id}" ${selectedIds.has(ex.id) ? "checked" : ""}> ${ex.name}`;
      list.appendChild(label);
    });
  });

  show("routineFormOverlay", true);
}

function saveRoutineForm() {
  const id = document.getElementById("formRoutineId").value;
  const name = document.getElementById("formRoutineName").value.trim();
  const exerciseIds = Array.from(
    document.querySelectorAll("#routineExerciseChecklist input:checked")
  ).map((cb) => cb.value);

  if (!name || !exerciseIds.length) {
    alert("Give the routine a name and pick at least one exercise.");
    return;
  }

  if (id) {
    const idx = state.routines.findIndex((r) => r.id === id);
    state.routines[idx] = { ...state.routines[idx], name, exerciseIds };
  } else {
    state.routines.push({ id: "routine_" + uid(), name, exerciseIds });
  }
  saveState();
  show("routineFormOverlay", false);
  renderRoutinesList();
}

function startRoutine(routine) {
  if (!routine || !routine.exerciseIds.length) return;
  routineQueue = [...routine.exerciseIds];
  routineActive = true;
  advanceRoutine();
}

function advanceRoutine() {
  if (!routineActive) return;
  const nextId = routineQueue.shift();
  if (nextId) {
    const ex = findExercise(nextId);
    if (ex) {
      openEntrySheet(ex);
    } else {
      advanceRoutine();
    }
  } else {
    routineActive = false;
    showToast("Routine complete 💪");
  }
}

function cancelRoutine() {
  routineQueue = [];
  routineActive = false;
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
    document.getElementById("entryDuration").value = editEntry.duration;
    recalcCaloriePreview();
    hint.classList.add("hidden");
  } else if (lastEntry) {
    hint.textContent = `Prefilled from last time (${formatDateLabel(lastEntry.date)})`;
    hint.classList.remove("hidden");
    updateDurationAndCalories();
  } else {
    hint.classList.add("hidden");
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

  const previousMax = maxWeightForExercise(selectedExercise.id, editingEntryId);
  const newMax = Math.max(0, ...sets.map((s) => s.weight || 0));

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

  if (previousMax > 0 && newMax > previousMax) {
    showToast(`🎉 New PR: ${newMax}kg on ${selectedExercise.name}`);
  }

  advanceRoutine();
}

// ---------- Settings ----------
function openSettings() {
  document.getElementById("bodyWeightInput").value = state.settings.bodyWeightKg || "";
  updateThemeButtons();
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

// ---------- Toast ----------
let toastTimeout = null;
function showToast(message) {
  let el = document.getElementById("toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    el.className = "toast";
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add("visible");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.remove("visible"), 2500);
}

// ---------- Theme ----------
function setTheme(theme) {
  state.settings.theme = theme;
  saveState();
  document.documentElement.setAttribute("data-theme", theme);
  updateThemeButtons();
  renderBodyMap();
}

function updateThemeButtons() {
  document.getElementById("themeDark").classList.toggle("active", state.settings.theme === "dark");
  document.getElementById("themeLight").classList.toggle("active", state.settings.theme === "light");
  // Icon shows the mode a tap switches TO, not the current one.
  document.getElementById("themeToggleBtn").textContent = state.settings.theme === "dark" ? "☀️" : "🌙";
}

function toggleTheme() {
  setTheme(state.settings.theme === "dark" ? "light" : "dark");
}

// ---------- Export / Import ----------
function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `gym-tracker-backup-${todayStr()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let parsed;
    try {
      parsed = JSON.parse(reader.result);
    } catch (e) {
      alert("That file isn't a valid backup (couldn't parse JSON).");
      return;
    }
    if (!confirm("Importing will overwrite your current data on this device. Continue?")) return;
    state = withDefaults(parsed);
    saveState();
    location.reload();
  };
  reader.readAsText(file);
}

// ---------- Stats overlay ----------
function renderStatsOverlay() {
  document.getElementById("streakLine").textContent = `🔥 ${computeStreak()} day streak`;
  renderHeatmap();
  renderSummary(summaryPeriodDays);
  populateProgressSelect();
}

function renderHeatmap() {
  const cells = computeHeatmapData(70);
  const grid = document.getElementById("heatmapGrid");
  grid.innerHTML = "";
  cells.forEach((c) => {
    const div = document.createElement("div");
    div.className = `heatmap-cell level-${c.level}`;
    div.title = `${c.date} · ${c.kcal} kcal`;
    grid.appendChild(div);
  });
}

function renderSummary(days) {
  summaryPeriodDays = days;
  document.getElementById("summaryWeekBtn").classList.toggle("active", days === 7);
  document.getElementById("summaryMonthBtn").classList.toggle("active", days === 30);
  const s = computeSummary(days);
  document.getElementById("summaryGrid").innerHTML = `
    <div class="stat-tile"><div class="st-label">Calories</div><div class="st-value">${s.totalCals}</div></div>
    <div class="stat-tile"><div class="st-label">Volume (kg)</div><div class="st-value">${s.totalVolume}</div></div>
    <div class="stat-tile"><div class="st-label">Workout days</div><div class="st-value">${s.workoutDays}</div></div>
    <div class="stat-tile"><div class="st-label">Exercises logged</div><div class="st-value">${s.exerciseCount}</div></div>
  `;
  renderMuscleCoverage(days);
}

function renderMuscleCoverage(days) {
  const coverage = computeMuscleCoverage(days);
  const container = document.getElementById("muscleCoverageGrid");
  container.innerHTML = Object.entries(coverage)
    .map(([cat, subs]) => {
      const chips = Object.entries(subs)
        .map(
          ([sub, trained]) =>
            `<span class="muscle-chip ${trained ? "trained" : ""}">${trained ? "✓ " : ""}${sub}</span>`
        )
        .join("");
      return `<div class="muscle-cat-block"><div class="muscle-cat-label">${cat}</div><div class="muscle-chip-row">${chips}</div></div>`;
    })
    .join("");
}

function populateProgressSelect() {
  const select = document.getElementById("progressExerciseSelect");
  const exercises = exercisesWithHistory();
  select.innerHTML = exercises.map((ex) => `<option value="${ex.id}">${ex.name}</option>`).join("");
  if (!exercises.length) {
    document.getElementById("progressPr").textContent = "";
    document.getElementById("progressChart").innerHTML =
      '<p class="chart-empty">Log some weighted sets to see progress here.</p>';
    return;
  }
  renderProgressChart(select.value);
}

function renderProgressChart(exerciseId) {
  const pr = maxWeightForExercise(exerciseId);
  document.getElementById("progressPr").textContent = pr > 0 ? `PR: ${pr}kg` : "";
  const points = computeProgressSeries(exerciseId);
  const container = document.getElementById("progressChart");
  if (points.length < 2) {
    container.innerHTML = '<p class="chart-empty">Log this exercise a couple more times to see a trend.</p>';
    return;
  }

  const w = 300, h = 140, padX = 10, padY = 16;
  const weights = points.map((p) => p.weight);
  const minW = Math.min(...weights);
  const maxW = Math.max(...weights);
  const range = maxW - minW || 1;
  const stepX = (w - padX * 2) / (points.length - 1);
  const coords = points.map((p, i) => ({
    x: padX + i * stepX,
    y: h - padY - ((p.weight - minW) / range) * (h - padY * 2),
    p,
  }));
  const linePath = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const circles = coords
    .map(
      (c) =>
        `<circle cx="${c.x}" cy="${c.y}" r="4" fill="var(--accent)"><title>${c.p.date}: ${c.p.weight}kg</title></circle>`
    )
    .join("");

  container.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}">
      <polyline points="${linePath}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      ${circles}
    </svg>
    <div class="hint" style="margin:4px 0 0; display:flex; justify-content:space-between;">
      <span>${formatDateLabel(points[0].date)}</span><span>${formatDateLabel(points[points.length - 1].date)}</span>
    </div>
  `;
}

// ---------- Rest timer ----------
function formatTimer(secs) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function updateTimerDisplay() {
  const el = document.getElementById("timerDisplay");
  el.textContent = formatTimer(restTimerRemaining);
  el.classList.toggle("done", restTimerRemaining === 0);
}

function highlightTimerPreset() {
  document.querySelectorAll(".timer-preset").forEach((btn) => {
    btn.classList.toggle("active", parseInt(btn.dataset.secs) === restTimerSeconds);
  });
}

function setTimerPreset(secs) {
  clearInterval(restTimerInterval);
  restTimerInterval = null;
  restTimerSeconds = secs;
  restTimerRemaining = secs;
  document.getElementById("timerCustomSecs").value = secs;
  updateTimerDisplay();
  highlightTimerPreset();
}

function openTimer() {
  setTimerPreset(state.settings.lastRestSeconds);
  show("timerOverlay", true);
}

function startTimer() {
  if (restTimerInterval) return;
  if (restTimerRemaining <= 0) restTimerRemaining = restTimerSeconds;
  state.settings.lastRestSeconds = restTimerSeconds;
  saveState();
  restTimerInterval = setInterval(() => {
    restTimerRemaining--;
    updateTimerDisplay();
    if (restTimerRemaining <= 0) {
      clearInterval(restTimerInterval);
      restTimerInterval = null;
      onTimerFinish();
    }
  }, 1000);
}

function resetTimer() {
  clearInterval(restTimerInterval);
  restTimerInterval = null;
  restTimerRemaining = restTimerSeconds;
  updateTimerDisplay();
}

function onTimerFinish() {
  updateTimerDisplay();
  if (navigator.vibrate) navigator.vibrate(300);
  playBeep();
  showToast("⏱️ Rest done!");
}

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
    osc.onended = () => ctx.close();
  } catch (e) {}
}

// ---------- Utility ----------
function show(id, visible) {
  document.getElementById(id).classList.toggle("hidden", !visible);
}

// ---------- Init ----------
async function init() {
  try {
    const res = await fetch("exercises.json");
    baseExercises = await res.json();
  } catch (e) {
    console.error("Failed to load exercises.json — continuing with an empty list", e);
    baseExercises = [];
  }

  renderCategoryTabs();
  renderExerciseGrid();
  renderDay();
  renderHistory();
  renderBodyMap();
  const totalEl = document.getElementById("bodyMapTotal");
  if (totalEl) totalEl.textContent = Object.values(MUSCLE_SUBGROUPS).flat().length;
  const bodyMapCanvas = document.getElementById("bodyMapCanvas");
  if (bodyMapCanvas) {
    window.BodyMap?.init(bodyMapCanvas);
    window.BodyMap?.setMuscleClickHandler(openPickerForMuscle);
  }
  renderBodyMap();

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

  document.getElementById("prevDay").addEventListener("click", () => {
    currentDate = shiftDate(currentDate, -1);
    renderDay();
  });
  document.getElementById("nextDay").addEventListener("click", () => {
    currentDate = shiftDate(currentDate, 1);
    renderDay();
  });

  document.getElementById("addExerciseBtn").addEventListener("click", () => {
    pickerFocusIds = null;
    pickerFocusLabel = "";
    renderExerciseGrid();
    show("pickerOverlay", true);
  });
  document.getElementById("closePicker").addEventListener("click", () => {
    pickerFocusIds = null;
    pickerFocusLabel = "";
    show("pickerOverlay", false);
  });
  document.getElementById("pickerFocusBanner").addEventListener("click", () => {
    pickerFocusIds = null;
    pickerFocusLabel = "";
    renderExerciseGrid();
  });
  document.getElementById("searchInput").addEventListener("input", renderExerciseGrid);

  document.getElementById("bodyViewFrontBtn").addEventListener("click", () => {
    window.BodyMap?.setFacing("front");
    document.getElementById("bodyViewFrontBtn").classList.add("active");
    document.getElementById("bodyViewFrontBtn").setAttribute("aria-selected", "true");
    document.getElementById("bodyViewBackBtn").classList.remove("active");
    document.getElementById("bodyViewBackBtn").setAttribute("aria-selected", "false");
  });
  document.getElementById("bodyViewBackBtn").addEventListener("click", () => {
    window.BodyMap?.setFacing("back");
    document.getElementById("bodyViewBackBtn").classList.add("active");
    document.getElementById("bodyViewBackBtn").setAttribute("aria-selected", "true");
    document.getElementById("bodyViewFrontBtn").classList.remove("active");
    document.getElementById("bodyViewFrontBtn").setAttribute("aria-selected", "false");
  });

  document.getElementById("planTodayBtn").addEventListener("click", () => {
    renderPlanTodayChips();
    show("planTodayOverlay", true);
  });
  document.getElementById("closePlanToday").addEventListener("click", () => show("planTodayOverlay", false));
  document.getElementById("planTodaySuggestBtn").addEventListener("click", () => {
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
    pickerFocusIds = new Set(ids);
    pickerFocusLabel = [...planTodaySelected].join(" + ");
    activeCategory = "All";
    show("planTodayOverlay", false);
    renderCategoryTabs();
    renderExerciseGrid();
    show("pickerOverlay", true);
  });

  document.getElementById("closeEntry").addEventListener("click", () => {
    editingEntryId = null;
    document.getElementById("saveEntry").textContent = "Add to Log";
    show("entryOverlay", false);
    cancelRoutine();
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
  document.getElementById("themeDark").addEventListener("click", () => setTheme("dark"));
  document.getElementById("themeLight").addEventListener("click", () => setTheme("light"));
  document.getElementById("themeToggleBtn").addEventListener("click", toggleTheme);
  updateThemeButtons();
  document.getElementById("exportDataBtn").addEventListener("click", exportData);
  document.getElementById("importDataBtn").addEventListener("click", () => {
    document.getElementById("importFileInput").click();
  });
  document.getElementById("importFileInput").addEventListener("change", (e) => {
    if (e.target.files[0]) importData(e.target.files[0]);
  });

  document.getElementById("manageExercisesBtn").addEventListener("click", () => {
    renderManageList();
    show("manageOverlay", true);
  });
  document.getElementById("closeManage").addEventListener("click", () => show("manageOverlay", false));
  document.getElementById("addNewExerciseBtn").addEventListener("click", () => openExerciseForm(null));
  document.getElementById("closeExerciseForm").addEventListener("click", () => show("exerciseFormOverlay", false));
  document.getElementById("saveExerciseForm").addEventListener("click", saveExerciseForm);

  document.getElementById("startRoutineBtn").addEventListener("click", () => {
    renderRoutinesList();
    show("routinesOverlay", true);
  });
  document.getElementById("closeRoutines").addEventListener("click", () => show("routinesOverlay", false));
  document.getElementById("addNewRoutineBtn").addEventListener("click", () => openRoutineForm(null));
  document.getElementById("suggestRoutineBtn").addEventListener("click", () => {
    const { exerciseIds, truncated, totalAreas } = computeSuggestedExercises();
    if (!exerciseIds.length) {
      alert("Log a few workouts first so there's data to base a suggestion on.");
      return;
    }
    show("routinesOverlay", false);
    openRoutineForm(
      { id: "", name: "Suggested Routine", exerciseIds },
      truncated
        ? `Based on muscle areas you haven't trained this week — showing 8 of ${totalAreas}.`
        : "Based on muscle areas you haven't trained this week."
    );
  });
  document.getElementById("closeRoutineForm").addEventListener("click", () => show("routineFormOverlay", false));
  document.getElementById("saveRoutineForm").addEventListener("click", saveRoutineForm);
  document.getElementById("startRoutineNowBtn").addEventListener("click", () => {
    const exerciseIds = Array.from(
      document.querySelectorAll("#routineExerciseChecklist input:checked")
    ).map((cb) => cb.value);
    if (!exerciseIds.length) {
      alert("Pick at least one exercise first.");
      return;
    }
    show("routineFormOverlay", false);
    startRoutine({ exerciseIds });
  });

  document.getElementById("timerBtn").addEventListener("click", openTimer);
  document.getElementById("closeTimer").addEventListener("click", () => {
    clearInterval(restTimerInterval);
    restTimerInterval = null;
    show("timerOverlay", false);
  });
  document.querySelectorAll(".timer-preset").forEach((btn) => {
    btn.addEventListener("click", () => setTimerPreset(parseInt(btn.dataset.secs)));
  });
  document.getElementById("timerCustomSecs").addEventListener("change", (e) => {
    setTimerPreset(Math.max(5, Math.min(600, parseInt(e.target.value) || 60)));
  });
  document.getElementById("timerStart").addEventListener("click", startTimer);
  document.getElementById("timerReset").addEventListener("click", resetTimer);

  document.getElementById("statsBtn").addEventListener("click", () => {
    renderStatsOverlay();
    show("statsOverlay", true);
  });
  document.getElementById("closeStats").addEventListener("click", () => show("statsOverlay", false));
  document.getElementById("summaryWeekBtn").addEventListener("click", () => renderSummary(7));
  document.getElementById("summaryMonthBtn").addEventListener("click", () => renderSummary(30));
  document.getElementById("progressExerciseSelect").addEventListener("change", (e) => {
    renderProgressChart(e.target.value);
  });

  if (!state.settings.bodyWeightKg) {
    openSettings();
  }
}

init();
