# Release readiness checklist

This checklist applies to the Optimum Form static, installable PWA release. The app is not considered launched until the physical-device acceptance checks below pass.

## Release gate

- [ ] Review the draft pull request and confirm its head is the intended release candidate.
- [ ] Confirm GitHub Actions reports JavaScript syntax checks, all automated tests, and static release-artifact packaging as successful.
- [ ] Confirm the pull request is mergeable and has no unresolved review issues.
- [ ] In repository Settings → Pages → Build and deployment, set Source to **GitHub Actions**. This is a one-time repository setting.
- [ ] Approve and merge the release pull request to `main`.
- [ ] Confirm the main-branch Pages deployment completes successfully and provides an HTTPS URL.
- [ ] Open the deployed URL in Safari and confirm the app identity, manifest, icons and service worker load from the correct repository path.

## iPhone acceptance

Use the iPhone 12 mini with the target iOS/Safari version recorded in the README.

- [ ] Open the HTTPS URL in Safari and choose Share → Add to Home Screen.
- [ ] Confirm the correct app icon, app name, standalone launch, portrait layout, safe areas and bottom navigation.
- [ ] Complete onboarding and verify settings persist after closing and reopening the Home Screen app.
- [ ] Save and reload representative records in Workout, Kegel, Schedule, Nutrition and Progress.
- [ ] Run a workout and test set logging, rest countdown, Tempo Coach, pause/resume, background/foreground and screen-awake behaviour.
- [ ] Run a Kegel session and test phase cues, pause/resume, screen-awake behaviour and recovery after closing/reopening.
- [ ] Load the app once, enable Airplane Mode, then relaunch and navigate the cached app shell.
- [ ] Export an encrypted backup to Files. Verify a safe test restore without risking the only copy of important data.
- [ ] Confirm privacy PIN behaviour and understand that the PIN is an access barrier, not encryption of photos at rest.
- [ ] Test small-screen scrolling, keyboard input, date/time controls, file selection, audio cues and accessible text settings.
- [ ] Review all exercises from the supplied Work out program in the exercise library; confirm each has a relevant three-stage body-style guide, readable technique notes and a working local photo override.

## Data and privacy

- Records are stored locally in the app's IndexedDB database. No mandatory account or cloud service is required.
- iOS may reclaim browser storage under device storage pressure. Keep encrypted backups in Files or another location outside Safari.
- Backup passphrases cannot be recovered. Keep them separate from the backup file.
- The app's service-worker cache is separate from user records. Deleting app records does not remove the offline app shell.
- The supplied Work out program is represented in the built-in exercise library. Every program exercise must resolve to a three-stage body-style movement guide; owner-supplied personal reference photos remain optional local overrides.

## Launch decision

Only mark this release ready after all release-gate items and physical iPhone acceptance items have been checked. A passing automated test suite alone is not proof of iPhone compatibility.
