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

The static release workflow is prepared for GitHub Pages and deploys only from `main`. Before the first release, enable **Settings → Pages → Build and deployment → Source → GitHub Actions**. A successful deployment provides the HTTPS address used for Safari installation. Development branches do not publish the app.

## iPhone compatibility target

The current compatibility target is Safari 27.2 on iOS 27.2.1. The app uses standard web-platform features available in modern Safari: IndexedDB for local records, service workers and Cache Storage for the offline shell, and Web Crypto for encrypted backups. The layout includes the iPhone viewport and safe-area settings and uses dynamic viewport units with a legacy fallback.

This is a code-level compatibility target, not a claim of completed physical-device certification. Final acceptance still requires testing on the actual iPhone after the app is hosted over HTTPS and installed from Safari. Browser storage can be reclaimed by iOS; users should keep an encrypted backup outside Safari.

### Physical iPhone acceptance checks

- Open the hosted app in Safari and add it to the Home Screen.
- Confirm the Home Screen icon, standalone launch, portrait layout, status area and bottom navigation.
- Complete setup, save a record in each major section, close/reopen the app and confirm records remain.
- Load the app once, enable Airplane Mode, then relaunch and navigate through the cached app shell.
- Exercise date/time pickers, number fields, file selection, audio controls where available, and on-screen keyboard scrolling.
- Export an encrypted backup, then verify a test restore without replacing the only copy of important data.
- Background and resume the app during ordinary use and confirm interrupted-session safeguards behave as designed.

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

GitHub Actions runs these checks for pushes and pull requests targeting `development`.

## Privacy and data

The app is designed for local-first use. Do not add analytics, advertising, third-party tracking, cloud storage, or paid APIs without explicit approval. Browser storage is not a substitute for a user-managed backup; iOS may reclaim website storage under device storage pressure.

## Current development status

- Nutrition includes daily targets, manual meal logging, saved foods, a searchable offline starter catalogue of generic USDA reference foods with gram-based scaling, and macro plus selected micronutrient fields. Unavailable nutrient values remain blank rather than being estimated.
- Settings now include persistent accent colour choices (electric blue, violet, green and orange), alongside theme, units, accessibility and training cue preferences.
- The Dashboard reads local schedule, completed workout and nutrition records to show a compact seven-day training snapshot, upcoming saved activities and today's logged nutrition.
- Settings now explain local data handling and provide a double-confirmed whole-app deletion control. The deletion uses one IndexedDB transaction across all app stores and returns the app to initial setup; exported Files backups are unaffected.
- Optional training cues now connect to workout rest completion and Kegel/Edging phase changes. They respect saved subtle-audio, spoken-coaching and vibration preferences, subject to browser and device support.
- My Progress includes separate training, fitness assessment, readiness, nutrition, private-training and activity summaries with selectable time windows and trend groupings.
- General Backup & Restore supports encrypted whole-app exports and merge/replace restoration. The device-specific Edging privacy lock is not exported and is preserved during replacement.
- The service worker pre-caches the app modules for first-install offline use and updates its cache version when the shell changes.
- Development remains on the `development` branch. `main` is not changed without explicit approval.

Features still require continued implementation, regression checks and final installation/testing on a physical iPhone. Browser-based CI does not establish real-device compatibility.
