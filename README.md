# Optimum Form

Optimum Form is an offline-first, installable personal fitness and wellbeing app.

## Development

- Active working branch: `fix/kegel-persistence-safety`
- Production branch: `main` (kept separate until explicitly approved)
- Front end: HTML, CSS and JavaScript modules
- Local persistence: IndexedDB
- Offline app shell: Service Worker
- Hosting target: GitHub Pages

## Release checklist

The full deployment and physical iPhone acceptance checklist is in [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md).

## Release hosting

The static release workflow is prepared for GitHub Pages and deploys only from `main`. It asks GitHub Actions to enable Pages automatically during deployment. If GitHub denies that request for lack of repository-administrator permission, the owner must enable **Settings → Pages → Build and deployment → Source → GitHub Actions** and rerun the deployment. Merging an approved candidate to `main` creates a hosted validation build; because this repository is public, the URL may be publicly reachable. Do not announce or treat the app as launched until physical-device acceptance and the final launch decision are complete. Development branches do not publish the app.

## iPhone compatibility target

The current compatibility target is Safari 27.2 on iOS 27.2.1. The app uses IndexedDB for local records, service workers and Cache Storage for the offline shell, and Web Crypto for encrypted backups. The layout includes iPhone viewport and safe-area settings and uses dynamic viewport units with a legacy fallback.

This is a code-level compatibility target, not a claim of completed physical-device certification. Final acceptance still requires testing on the actual iPhone after the app is hosted over HTTPS and installed from Safari. Browser storage can be reclaimed by iOS; keep an encrypted backup outside Safari.

### Physical iPhone acceptance checks

- Open the hosted app in Safari and add it to the Home Screen.
- Confirm the Home Screen icon, standalone launch, portrait layout, status area and bottom navigation.
- Complete setup, save a record in each major section, close/reopen the app and confirm records remain.
- Load the app once, enable Airplane Mode, then relaunch and navigate through the cached app shell.
- Exercise date/time pickers, number fields, file selection, audio controls and on-screen keyboard scrolling.
- Export an encrypted backup, then verify a test restore without replacing the only copy of important data.
- Test workout and Kegel sessions, including timers, audio cues, background/resume and screen-awake behaviour.
- Review every exercise from the supplied Work out program and confirm its three-stage body-style guide, technique notes and optional local photo override.

## Local validation

Run the smoke tests with Node.js 22 or later:

```sh
node --test tests/*.test.mjs
```

Check module syntax:

```sh
node --input-type=module --check < src/app.js
node --input-type=module --check < src/core/database.js
```

GitHub Actions runs these checks for pushes and pull requests.

## Rehabilitation Centre (Original foundation)

- A separate top-level portal records injury details, accident context, clinician-provided diagnosis and restrictions, personal recovery check-ins, and archived injury history.
- Records are stored in the existing local `progress` store and included in encrypted Backup & Restore.
- The current foundation is a personal record tracker, not a diagnostic tool or physiotherapy prescription. Direct 3D muscle selection, the improved organic anatomy model, and clinician-reviewed exercise guidance are planned follow-on work.
- Optimum Form HER remains unchanged until the Original implementation has been tested.

## Shared 3D anatomy and Muscle Training Finder

- The app uses one shared, locally hosted anatomy asset selector for every 3D anatomy view. Original is configured for the male model; HER will use the same selector configured for the female model when its separate implementation is tested.
- The asset pipeline downloads both male and female glTF models, and the viewer reuses the same Three.js runtime, camera controls, muscle selection and highlighting behavior.
- Rehabilitation Centre includes a separate Muscle Training Finder. Selecting a muscle group filters the existing exercise library into Calisthenics, Gym Equipment, and Mobility & Recovery categories, with technique, safety notes and easier/harder variations where available.
- The finder is for general training discovery and is not an injury diagnosis or rehabilitation prescription.

## Privacy and data

The app is designed for local-first use. Do not add analytics, advertising, third-party tracking, cloud storage or paid APIs without explicit approval. Browser storage is not a substitute for a user-managed backup; iOS may reclaim website storage under device storage pressure.

## Current implementation notes

- Nutrition includes daily targets, manual meal logging, saved foods, an offline starter catalogue of generic USDA reference foods with gram-based scaling, and macro plus selected micronutrient fields. Unavailable nutrient values remain blank rather than being estimated.
- Settings include persistent accent colour choices (electric blue, violet, green and orange), theme, units, accessibility and training-cue preferences.
- The Dashboard reads local schedule, completed workout and nutrition records to show a compact seven-day training snapshot, upcoming saved activities and today's logged nutrition.
- Whole-app deletion is double-confirmed and uses one IndexedDB transaction across app stores; exported Files backups are unaffected.
- Training cues connect to workout rest completion and Kegel/private-training phase changes, subject to browser and device support.
- My Progress includes separate training, fitness assessment, readiness, nutrition, private-training and activity summaries with selectable time windows and trend groupings.
- General Backup & Restore supports encrypted whole-app exports and merge/replace restoration. The device-specific private-training privacy lock is not exported and is preserved during replacement.
- The service worker pre-caches app modules for first-install offline use and updates its cache version when the shell changes.

`main` is not changed without explicit release approval. Browser-based CI does not establish real-device compatibility; the release checklist and physical iPhone acceptance remain mandatory.

## Optimum 3D Editor

The independent Optimum 3D Editor now opens with three top-level workspaces: Male, Female, and Parts & Apparel. The editor is maintained separately from Optimum Form Original and HER.
