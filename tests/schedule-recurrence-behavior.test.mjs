import test from "node:test";
import assert from "node:assert/strict";
import { occurrence, calendarWeeksBetween } from "../src/modules/schedule.js";

const day = value => new Date(value + "T12:00:00");

test("one-time and daily schedule occurrences respect their start date", () => {
  const oneTime = { date: "2026-12-12", repeat: "none" };
  assert.equal(occurrence(oneTime, day("2026-12-11")), false);
  assert.equal(occurrence(oneTime, day("2026-12-12")), true);
  assert.equal(occurrence(oneTime, day("2026-12-13")), false);
  const daily = { date: "2026-12-12", repeat: "daily" };
  assert.equal(occurrence(daily, day("2026-12-11")), false);
  assert.equal(occurrence(daily, day("2026-12-13")), true);
});

test("weekday, weekly, and biweekly recurrence rules remain anchored", () => {
  const weekdays = { date: "2026-12-07", repeat: "weekdays" };
  assert.equal(occurrence(weekdays, day("2026-12-11")), true);
  assert.equal(occurrence(weekdays, day("2026-12-12")), false);
  const weekly = { date: "2026-12-07", repeat: "weekly" };
  assert.equal(occurrence(weekly, day("2026-12-14")), true);
  assert.equal(occurrence(weekly, day("2026-12-15")), false);
  const biweekly = { date: "2026-12-07", repeat: "biweekly" };
  assert.equal(occurrence(biweekly, day("2026-12-21")), true);
  assert.equal(occurrence(biweekly, day("2026-12-14")), false);
});

test("monthly recurrence uses the selected calendar day, including leap day", () => {
  const monthEnd = { date: "2026-01-31", repeat: "monthly" };
  assert.equal(occurrence(monthEnd, day("2026-02-28")), false);
  assert.equal(occurrence(monthEnd, day("2026-03-31")), true);
  const leapDay = { date: "2024-02-29", repeat: "monthly" };
  assert.equal(occurrence(leapDay, day("2024-03-29")), true);
  assert.equal(occurrence(leapDay, day("2024-03-28")), false);
});

test("alternating week calculations work before and after the Monday anchor", () => {
  assert.equal(calendarWeeksBetween("2026-12-07", "2026-12-21"), 2);
  assert.equal(calendarWeeksBetween("2026-12-07", "2026-11-30"), -1);
  assert.equal(calendarWeeksBetween("2024-02-26", "2024-03-11"), 2);
});

test("alternating week calculations reject invalid calendar dates", () => {
  assert.throws(() => calendarWeeksBetween("2026-02-30", "2026-03-02"), /valid calendar date/i);
  assert.throws(() => calendarWeeksBetween("not-a-date", "2026-03-02"), /valid calendar date/i);
});
