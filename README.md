# Optimum Form

Optimum Form is an offline-first, installable personal fitness and wellbeing app.

## Development

- Active development branch: `development`
- Production branch: `main` (kept separate until explicitly approved)
- Front end: HTML, CSS and JavaScript modules
- Local persistence: IndexedDB
- Offline app shell: Service Worker
- Hosting target: GitHub Pages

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

## Project status

The current milestone contains the app shell, guided setup, IndexedDB foundation and initial offline caching. Feature screens are still under development and must not be treated as complete until their individual tests and iPhone checks pass.
