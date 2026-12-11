# Optimum Form — AI Personal Coach

## Agreed product direction

AI Personal Coach will have two complementary experiences:

1. An in-app coaching conversation inside Optimum Form.
2. An optional ChatGPT-connected experience that can exchange only user-approved fitness information and proposed routine changes with Optimum Form.

The app must remain useful without AI, without an account, and offline. AI is an optional service and must never become a dependency for core training, records, backups, or navigation.

## Privacy rules

- AI receives no information by default. The user explicitly chooses each ordinary data category to share.
- Ordinary shareable categories are limited to profile, workouts, schedule, nutrition, and non-sensitive progress summaries.
- Protected areas are denied by default: Photo Library, private training, private files, backups, and credentials.
- PIN/password-protected areas must continue to enforce their own existing lock. AI must never bypass or replace that lock.
- A user-requested protected-area exception must call the existing area's own PIN/password verification flow. A successful check grants access only in volatile memory.
- Temporary protected access is revoked on document hide/background, page freeze, page exit, reload, app close, or explicit lock. The user must authenticate again after reopening.
- Never persist protected-area grants, PINs, passwords, tokens, or raw private content in AI permission preferences.
- Disconnecting AI removes its authorization and prevents further data sharing.
- AI may draft recommendations and routines, but it cannot activate, overwrite, or delete user data without a separate explicit confirmation.
- All outbound AI context must be assembled from a strict allowlist. Do not serialize the full IndexedDB database or entire records as a shortcut.

## Integration and deployment constraints

Optimum Form is currently a static, offline-first GitHub Pages app. A production AI connection needs a supported authentication and request path; secrets must never be embedded in browser JavaScript, the public repository, or the service worker. Any API-key-based route requires a trusted server-side component with secrets stored outside the client.

OpenAI's Sign in with ChatGPT documentation describes separate identity and optional plan-usage permissions. Access is not equivalent to reading a user's ChatGPT conversations or memories. The open-source integration path and OAuth client registration must be verified and configured before claiming ChatGPT-plan connection is available. Until then, the UI must describe connection as unavailable/not configured rather than simulate a successful link.

## Implementation sequence

1. Establish the privacy controller and automated tests for default-deny scopes, allowlist validation, PIN-verification gating, and automatic temporary-grant revocation.
2. Add user-facing consent and AI Coach settings/chat shell, without transmitting data until a supported provider is configured.
3. Configure the approved ChatGPT connection and/or a separately hosted secure AI gateway; test account linking, disconnect, quotas, errors, and offline behavior.
4. Add explicit, schema-limited fitness summaries and user-approved routine proposal/import workflows.
5. Complete iPhone testing, privacy review, and recovery/backup regression testing.


## ChatGPT plan-usage feasibility for the current iPhone PWA

OpenAI's current open-source Sign in with ChatGPT path is designed for open-source apps running on a user's own machine with a local Node.js runtime. Its documented flow uses a loopback browser callback and protected local credential storage; the developer guidance explicitly says access and refresh tokens must not be stored in browser storage.

Optimum Form currently runs as a static GitHub Pages PWA in iPhone Safari. It has no local Node.js process, no loopback callback listener, and no OS-protected credential store. Therefore the open-source local SDK must not be inserted directly into the current PWA.

OpenAI's documentation says remotely hosted apps interested in ChatGPT plan usage must use its partner/interest process. That route is not guaranteed or automatically available. A separate API-key integration would require a trusted backend and API billing; a key must never be embedded in the PWA.

Before implementing a live connection, choose and validate one supported deployment path:
1. Ask OpenAI about approval for a remotely hosted open-source PWA and the required secure authorization/backend arrangement.
2. Re-architect as a local/native app with a supported local runtime and protected credential storage, which is a substantial change from the current free iPhone Safari workflow.
3. Use a trusted server-side API integration with a separately funded API account, if the user later accepts that cost and hosting requirement.

Do not present a ChatGPT connection button as functional, store OAuth tokens in IndexedDB/localStorage, or make any paid API requests until the chosen path is confirmed and approved.

## Current status

- Phase 1 privacy groundwork is merged and deployed: default-deny scopes, protected-area verification gate, and volatile temporary grants.
- Phase 2 interface is proposed in PR #33: an AI Personal Coach entry point, locally saved ordinary-data sharing choices (off by default), a protected-area exclusion list, a clearly disconnected chat placeholder, and per-page layout customization.
- Phase 2 does not connect an AI provider, send data, read fitness records, or expose protected content. The chat composer remains disabled until a supported connection is configured.
- Phase 3 must verify current supported ChatGPT sign-in/plan-use permissions and configure a secure request path before enabling chat. Do not describe AI chat or ChatGPT account linking as operational until those later phases are implemented and tested.
