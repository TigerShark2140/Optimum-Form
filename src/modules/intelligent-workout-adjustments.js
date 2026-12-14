export function buildIntelligentWorkoutAdjustment(plan, options = {}) {
  if (!plan || !Array.isArray(plan.exerciseIds) || !plan.exerciseIds.length) {
    return { status: "unavailable", suggestions: ["Choose a plan with at least one exercise first."], adjustedPlan: null };
  }
  const availableMinutes = Number(options.availableMinutes);
  const readinessScore = Number(options.readinessScore);
  const exercises = Array.isArray(options.exercises) ? options.exercises : [];
  const substitutions = options.substitutions && typeof options.substitutions === "object" ? options.substitutions : {};
  const equipment = Array.isArray(options.equipment) ? options.equipment : [];
  const estimateDuration = typeof options.estimateDuration === "function" ? options.estimateDuration : () => ({ minutes: 0 });
  const suggestions = [];
  if (!Number.isFinite(readinessScore)) suggestions.push("No check-in is saved for today. The adjustment will use your time and equipment choices only.");
  if (Number.isFinite(readinessScore) && readinessScore < 40) {
    return { status: "recovery", suggestions: ["Your check-in is in the recovery range. The safer suggestion is to postpone this demanding plan or choose gentle mobility or rest today. Your saved plan will not be changed."], adjustedPlan: null };
  }

  const adjustedPlan = {
    ...plan,
    id: undefined,
    name: (plan.name || "Workout") + " — adjusted",
    exerciseIds: [...plan.exerciseIds],
    exerciseSettings: { ...(plan.exerciseSettings || {}) },
    kind: "plan",
    adjustedFromPlanId: plan.id,
    adjustmentCreatedAt: new Date().toISOString()
  };
  delete adjustedPlan.id;
  let changed = false;

  if (Number.isFinite(readinessScore) && readinessScore < 60) {
    for (const exerciseId of adjustedPlan.exerciseIds) {
      const cfg = { ...(adjustedPlan.exerciseSettings[exerciseId] || {}) };
      if ((Number(cfg.sets) || 3) > 2) { cfg.sets = 2; changed = true; }
      if (cfg.mode !== "timed" && Number(cfg.reps) > 6) { cfg.reps = Math.max(6, Math.round(Number(cfg.reps) * 0.8)); changed = true; }
      adjustedPlan.exerciseSettings[exerciseId] = cfg;
    }
    suggestions.push("Readiness is below 60: reduce working volume and keep several comfortable repetitions in reserve.");
  } else if (Number.isFinite(readinessScore) && readinessScore < 80) {
    for (const exerciseId of adjustedPlan.exerciseIds) {
      const cfg = { ...(adjustedPlan.exerciseSettings[exerciseId] || {}) };
      if ((Number(cfg.sets) || 3) > 2) { cfg.sets = 2; changed = true; }
      adjustedPlan.exerciseSettings[exerciseId] = cfg;
    }
    suggestions.push("Readiness is moderate: use two controlled sets where the plan currently has more, and avoid maximal efforts.");
  } else if (Number.isFinite(readinessScore)) {
    suggestions.push("Readiness check-in is 80 or higher: keep the planned effort, warm up progressively and adjust if your body disagrees.");
  }

  const unavailable = adjustedPlan.exerciseIds.filter(id => {
    const exercise = exercises.find(item => item.id === id);
    return exercise && (exercise.category === "Gym Equipment") && !equipment.includes("gym");
  });
  for (const exerciseId of unavailable) {
    const optionsForExercise = Array.isArray(substitutions[exerciseId]) ? substitutions[exerciseId] : [];
    const replacement = optionsForExercise.find(item => {
      const candidate = exercises.find(ex => ex.id === (typeof item === "string" ? item : item.id));
      if (!candidate) return false;
      if (candidate.category === "Gym Equipment") return equipment.includes("gym");
      return candidate.category !== "Gym Equipment";
    });
    if (replacement) {
      const replacementId = typeof replacement === "string" ? replacement : replacement.id;
      const index = adjustedPlan.exerciseIds.indexOf(exerciseId);
      adjustedPlan.exerciseIds[index] = replacementId;
      adjustedPlan.exerciseSettings[replacementId] = { ...(adjustedPlan.exerciseSettings[exerciseId] || {}) };
      changed = true;
      suggestions.push("Equipment alternative selected for " + (exercises.find(item => item.id === exerciseId)?.name || exerciseId) + ".");
    } else {
      suggestions.push("No suitable equipment-free substitute is listed for " + (exercises.find(item => item.id === exerciseId)?.name || exerciseId) + ". Review this movement before starting.");
    }
  }

  let finalEstimate = estimateDuration(plan);
  if (Number.isFinite(availableMinutes) && availableMinutes > 0) {
    if (Number(plan.timeLimitMinutes) !== availableMinutes) changed = true;
    adjustedPlan.timeLimitMinutes = availableMinutes;
    let estimate = estimateDuration(adjustedPlan);
    if (estimate.minutes > availableMinutes) {
      for (const exerciseId of adjustedPlan.exerciseIds) {
        const cfg = { ...(adjustedPlan.exerciseSettings[exerciseId] || {}) };
        if (Number(cfg.restSeconds ?? 60) > 45) { cfg.restSeconds = 45; adjustedPlan.exerciseSettings[exerciseId] = cfg; changed = true; }
      }
      estimate = estimateDuration(adjustedPlan);
    }
    if (estimate.minutes > availableMinutes) {
      for (const exerciseId of adjustedPlan.exerciseIds) {
        const cfg = { ...(adjustedPlan.exerciseSettings[exerciseId] || {}) };
        if ((Number(cfg.sets) || 3) > 1) { cfg.sets = Math.max(1, Number(cfg.sets) - 1); adjustedPlan.exerciseSettings[exerciseId] = cfg; changed = true; }
      }
      estimate = estimateDuration(adjustedPlan);
    }
    finalEstimate = estimate;
    suggestions.push(estimate.minutes <= availableMinutes
      ? "The adjusted estimate fits your " + availableMinutes + "-minute window."
      : "Even after reducing rest and sets, the estimate is " + estimate.minutes + " minutes. Consider choosing fewer exercises yourself; no exercises have been silently removed.");
  }

  if (!changed && !Number.isFinite(availableMinutes)) suggestions.push("No changes are needed based on the information supplied.");
  return { status: "preview", suggestions, adjustedPlan: changed ? adjustedPlan : null, estimate: finalEstimate };
}
