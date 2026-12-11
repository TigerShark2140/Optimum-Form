# Optimum Form — ChatGPT Coach Plan Import

## Agreed product direction

Optimum Form does not contain an AI chat window and does not connect to an AI provider. Users talk to ChatGPT separately. ChatGPT prepares a weekly routine as a structured JSON file, and the user imports that file into Optimum Form.

This is a **one-way, user-initiated transfer from ChatGPT into Optimum Form**:
1. The user discusses goals, schedule, training, recovery and nutrition with ChatGPT.
2. ChatGPT prepares an Optimum Form Coach Plan JSON file.
3. The user selects the file inside Optimum Form.
4. Optimum Form validates it and previews all seven days.
5. The user explicitly approves import.
6. New workout plan records and schedule activities are saved locally.

No ChatGPT API, plugin, OAuth, account linking, API key, paid service, backend, hosting dependency, automatic network transfer or app-to-ChatGPT data export is involved. ChatGPT Free can be used subject to its normal usage limits. File creation and import require the user's manual action.

## Coach Plan JSON format

The file must be UTF-8 JSON, maximum 1 MB, with this structure:

```json
{
  "format": "optimum-form-coach-plan",
  "version": 1,
  "plan": {
    "name": "Example weekly routine",
    "goal": "Strength and muscle development",
    "weekStart": "2026-12-14",
    "days": [
      {
        "day": "Monday",
        "type": "training",
        "title": "Upper body",
        "minutes": 45,
        "exercises": [
          {
            "exerciseId": "push-up",
            "mode": "reps",
            "sets": 3,
            "reps": 10,
            "restSeconds": 90,
            "tempo": "2-0-2"
          }
        ]
      },
      { "day": "Tuesday", "type": "active-recovery" },
      { "day": "Wednesday", "type": "rest" },
      { "day": "Thursday", "type": "rest" },
      { "day": "Friday", "type": "rest" },
      { "day": "Saturday", "type": "rest" },
      { "day": "Sunday", "type": "rest" }
    ]
  }
}
```

The real plan must include each weekday exactly once. `weekStart` must be a Monday in YYYY-MM-DD format. Every exercise ID must exist in the current Optimum Form exercise library. Exercise settings are bounded: 1–10 sets, 1–100 reps, 0–600 seconds rest, 5–600 seconds for timed exercises, and 10–240 minutes per training day. Use `mode: "timed"` with `durationSeconds` instead of reps for timed holds. Each training day must contain 1–20 exercises.

Do not invent exercise IDs. Use only IDs supplied by the current app exercise catalogue. If an exercise is not available in the library, leave it out or ask the user to choose an existing alternative.

## Import and data safety

- The file is read locally in the browser; it is not uploaded or transmitted.
- The app validates the file format, date, seven-day structure, exercise IDs and numeric ranges before enabling approval.
- The user sees a seven-day preview before saving.
- Imported routines create new workout plans and schedule activities; they do not replace existing plans or completed workout history.
- Existing schedule activities are not deleted or overwritten.
- Protected data is never read for this feature: Photo Library, Kegel/Edging Personal Training, private files, backups, PINs, passwords and credentials.
- No app records are exported to ChatGPT by this feature.
- The import is a data file, not executable code. It cannot modify the app source code.

## Source-code access

End users do not receive GitHub repository permissions through this feature. Repository access remains controlled separately by the repository owner. The published app only accepts validated Coach Plan data files; it does not accept scripts, modules or source-code patches.

## Current implementation status

- Phase 1 privacy foundation remains merged and deployed.
- Phase 2 is under review in PR #33.
- PR #33 now replaces the disabled chat placeholder and sharing-consent UI with a local Coach Plan file picker, schema validation, seven-day preview and explicit import approval.
- A supported exercise catalogue export is used only for validation; it does not expose or transmit personal records.
- The app does not automatically deliver files. The user manually saves the file from ChatGPT and imports it using the iPhone Files picker.
- The PR must pass syntax checks and automated tests, followed by iPhone testing, before it is ready for review/merge.
