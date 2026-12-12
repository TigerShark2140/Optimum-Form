import test from "node:test";
import assert from "node:assert/strict";
import { restoreActiveWorkoutState } from "../src/modules/workout.js";

test("recovery resumes at the next uncompleted set and preserves logged work", () => {
  const now = Date.parse("2026-12-12T12:00:00.000Z");
  const record = {
    id: "active-test",
    kind: "active-session",
    planName: "Recovery test",
    startedAt: "2026-12-12T11:00:00.000Z",
    workoutFormat: "straight",
    entries: [
      { exerciseId: "push-up", originalExerciseId: "push-up", settings: { sets: 2, reps: 10 }, sets: [{ reps: 9, loggedAt: "2026-12-12T11:10:00.000Z" }] },
      { exerciseId: "squat", originalExerciseId: "squat", settings: { sets: 1, reps: 12 }, sets: [] }
    ]
  };
  const restored = restoreActiveWorkoutState(record, now);
  assert.equal(restored.sequenceIndex, 1);
  assert.equal(restored.entries[0].sets.length, 1);
  assert.equal(restored.entries[0].sets[0].reps, 9);
  assert.equal(restored.entries[1].exerciseId, "squat");
  assert.equal(restored.recoveredAt, new Date(now).toISOString());
});

test("recovery keeps a future rest checkpoint and clears an expired one", () => {
  const now = 1_800_000_000_000;
  const base = {
    id: "active-rest-test",
    kind: "active-session",
    startedAt: new Date(now - 60_000).toISOString(),
    entries: [{ exerciseId: "push-up", settings: { sets: 2 }, sets: [{ reps: 10 }] }]
  };
  const future = restoreActiveWorkoutState({ ...base, restEndsAt: now + 30_000, restExerciseIndex: 0 }, now);
  assert.equal(future.restEndsAt, now + 30_000);
  assert.equal(future.restExerciseIndex, 0);
  const expired = restoreActiveWorkoutState({ ...base, restEndsAt: now - 1, restExerciseIndex: 0 }, now);
  assert.equal(expired.restEndsAt, null);
  assert.equal(expired.restExerciseIndex, null);
});

test("recovery pauses an interrupted guided timer without losing its remaining time", () => {
  const now = 1_800_000_000_000;
  const restored = restoreActiveWorkoutState({
    id: "guided-recovery-test",
    kind: "active-session",
    guidedRoutine: true,
    startedAt: new Date(now - 60_000).toISOString(),
    entries: [],
    guidedState: { stage: "working", stageEndsAt: now + 8_000, repIndex: 2, phaseIndex: 1 }
  }, now);
  assert.equal(restored.guidedState.stage, "paused");
  assert.equal(restored.guidedState.pausedFromStage, "working");
  assert.equal(restored.guidedState.pausedRemainingMs, 8_000);
  assert.equal(restored.guidedState.repIndex, 2);
  assert.equal(restored.guidedState.phaseIndex, 1);
});
