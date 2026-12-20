import { MUSCLE_SUBGROUPS } from "./constants.js";
import { state, setBaseExercises } from "./state.js";
import { show } from "./utils.js";
import { renderDay, renderHistory, goToPreviousDay, goToNextDay, wireDayNoteInput } from "./dayLog.js";
import { renderBodyMap, openPickerForMuscle, wireBodyMapPanelEvents } from "./bodyMapPanel.js";
import {
  renderCategoryTabs,
  renderExerciseGrid,
  renderPlanTodayChips,
  clearPickerFocus,
  suggestFromPlanToday,
} from "./exercisePicker.js";
import {
  renderSetRows,
  updateDurationAndCalories,
  recalcCaloriePreview,
  saveEntry,
  clearEditingEntry,
} from "./entrySheet.js";
import {
  openSettings,
  saveSettings,
  setTheme,
  updateThemeButtons,
  toggleTheme,
  exportData,
  importData,
} from "./settings.js";
import { renderManageList, openExerciseForm, saveExerciseForm } from "./manageExercises.js";
import { renderRoutinesList, openRoutineForm, saveRoutineForm, startRoutine, cancelRoutine } from "./routines.js";
import { openTimer, stopTimerInterval, setTimerPreset, startTimer, resetTimer } from "./timer.js";
import { renderStatsOverlay, renderSummary, renderProgressChart, computeSuggestedExercises } from "./stats.js";

async function init() {
  try {
    const res = await fetch("exercises.json");
    setBaseExercises(await res.json());
  } catch (e) {
    console.error("Failed to load exercises.json — continuing with an empty list", e);
    setBaseExercises([]);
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

  wireBodyMapPanelEvents();
  wireDayNoteInput();

  document.getElementById("prevDay").addEventListener("click", goToPreviousDay);
  document.getElementById("nextDay").addEventListener("click", goToNextDay);

  document.getElementById("addExerciseBtn").addEventListener("click", () => {
    clearPickerFocus();
    renderExerciseGrid();
    show("pickerOverlay", true);
  });
  document.getElementById("closePicker").addEventListener("click", () => {
    clearPickerFocus();
    show("pickerOverlay", false);
  });
  document.getElementById("pickerFocusBanner").addEventListener("click", () => {
    clearPickerFocus();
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
  document.getElementById("planTodaySuggestBtn").addEventListener("click", suggestFromPlanToday);

  document.getElementById("closeEntry").addEventListener("click", () => {
    clearEditingEntry();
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
    stopTimerInterval();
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
