const STORAGE_KEY = "gymTrackerData";
const REST_SECONDS_PER_SET = 45; // typical rest between strength sets
const SECONDS_PER_REP = 3; // typical time under tension per rep

let exercises = [];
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
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return { settings: { bodyWeightKg: null }, logs: {} };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---------- Calorie estimate ----------
function estimateDurationMinutes(sets, reps) {
  const totalSeconds = sets * (reps * SECONDS_PER_REP + REST_SECONDS_PER_SET);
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
    entries.forEach((entry) => {
      const ex = exercises.find((e) => e.id === entry.exerciseId);
      const row = document.createElement("div");
      row.className = "log-item";
      row.innerHTML = `
        <img src="${ex ? ex.image : ""}" alt="">
        <div class="details">
          <div class="name">${entry.exerciseName}</div>
          <div class="meta">${entry.sets} sets × ${entry.reps} reps${entry.weight ? ` @ ${entry.weight}kg` : ""} · ${entry.duration} min</div>
        </div>
        <div class="cals">${entry.calories} kcal</div>
        <button class="delete-btn" data-id="${entry.id}">✕</button>
      `;
      list.appendChild(row);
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
  const cats = ["All", ...new Set(exercises.map((e) => e.category))];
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
  exercises
    .filter((e) => activeCategory === "All" || e.category === activeCategory)
    .filter((e) => e.name.toLowerCase().includes(search))
    .forEach((ex) => {
      const card = document.createElement("button");
      card.className = "exercise-card";
      card.innerHTML = `
        <img src="${ex.image}" alt="${ex.name}" loading="lazy">
        <div class="ec-name">${ex.name}</div>
        <div class="ec-meta">${ex.category} · ${ex.met} MET</div>
      `;
      card.addEventListener("click", () => openEntrySheet(ex));
      grid.appendChild(card);
    });
}

// ---------- Add entry sheet ----------
function openEntrySheet(ex) {
  selectedExercise = ex;
  document.getElementById("entryExerciseName").textContent = ex.name;
  document.getElementById("entryImage").src = ex.image;
  document.getElementById("entrySets").value = 3;
  document.getElementById("entryReps").value = 10;
  document.getElementById("entryWeight").value = "";
  updateDurationAndCalories();
  show("pickerOverlay", false);
  show("entryOverlay", true);
}

function updateDurationAndCalories() {
  const sets = parseFloat(document.getElementById("entrySets").value) || 0;
  const reps = parseFloat(document.getElementById("entryReps").value) || 0;
  const duration = estimateDurationMinutes(sets, reps);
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
  const sets = parseInt(document.getElementById("entrySets").value) || 1;
  const reps = parseInt(document.getElementById("entryReps").value) || 1;
  const weight = parseFloat(document.getElementById("entryWeight").value) || null;
  const duration = parseFloat(document.getElementById("entryDuration").value) || 0;
  const calories = estimateCalories(selectedExercise.met, state.settings.bodyWeightKg, duration);

  if (!state.logs[currentDate]) state.logs[currentDate] = [];
  state.logs[currentDate].push({
    id: uid(),
    exerciseId: selectedExercise.id,
    exerciseName: selectedExercise.name,
    sets, reps, weight, duration, calories,
  });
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
  exercises = await res.json();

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

  document.getElementById("closeEntry").addEventListener("click", () => show("entryOverlay", false));
  document.getElementById("entrySets").addEventListener("input", updateDurationAndCalories);
  document.getElementById("entryReps").addEventListener("input", updateDurationAndCalories);
  document.getElementById("entryDuration").addEventListener("input", recalcCaloriePreview);
  document.getElementById("saveEntry").addEventListener("click", saveEntry);

  document.getElementById("settingsBtn").addEventListener("click", openSettings);
  document.getElementById("closeSettings").addEventListener("click", () => show("settingsOverlay", false));
  document.getElementById("saveSettings").addEventListener("click", saveSettings);

  if (!state.settings.bodyWeightKg) {
    openSettings();
  }
}

init();
