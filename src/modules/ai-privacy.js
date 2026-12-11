const ALLOWED_AI_SCOPES = Object.freeze([
  "profile",
  "workouts",
  "schedule",
  "nutrition",
  "progress-summary"
]);

const PROTECTED_AI_AREAS = Object.freeze([
  "photo-library",
  "private-training",
  "private-files",
  "backups",
  "credentials"
]);

const allowedScopes = new Set(ALLOWED_AI_SCOPES);
const protectedAreas = new Set(PROTECTED_AI_AREAS);

/**
 * Creates an in-memory AI permission controller.
 *
 * Nothing is persisted: protected-area grants disappear on page reload and
 * whenever the document is hidden, frozen, or the page is being left.
 * Callers must still enforce these checks at the point where protected data
 * is read; this controller is not a substitute for the area's own PIN lock.
 */
export function createAiPrivacyController({
  documentRef = globalThis.document,
  windowRef = globalThis.window
} = {}) {
  let consentedScopes = new Set();
  let temporaryProtectedGrants = new Set();
  let disposed = false;

  const revokeTemporaryAccess = () => {
    temporaryProtectedGrants.clear();
  };

  const handleVisibilityChange = () => {
    if (documentRef?.visibilityState === "hidden") revokeTemporaryAccess();
  };
  const handlePageExit = () => revokeTemporaryAccess();

  documentRef?.addEventListener?.("visibilitychange", handleVisibilityChange);
  windowRef?.addEventListener?.("pagehide", handlePageExit);
  windowRef?.addEventListener?.("freeze", handlePageExit);
  windowRef?.addEventListener?.("beforeunload", handlePageExit);

  return Object.freeze({
    getAllowedScopes() {
      return [...ALLOWED_AI_SCOPES];
    },
    getProtectedAreas() {
      return [...PROTECTED_AI_AREAS];
    },
    setConsent(scopes) {
      if (disposed) throw new Error("AI privacy controller is no longer active.");
      if (!Array.isArray(scopes) || scopes.some(scope => !allowedScopes.has(scope))) {
        throw new Error("One or more AI data-sharing categories are not supported.");
      }
      consentedScopes = new Set(scopes);
      return [...consentedScopes];
    },
    getConsent() {
      return [...consentedScopes];
    },
    canShare(scope) {
      return !disposed && allowedScopes.has(scope) && consentedScopes.has(scope);
    },
    async requestProtectedAccess(area, verifyWithExistingLock) {
      if (disposed || !protectedAreas.has(area) || typeof verifyWithExistingLock !== "function") return false;
      revokeTemporaryAccess();
      let verified = false;
      try {
        verified = await verifyWithExistingLock();
      } catch {
        verified = false;
      }
      if (disposed || !verified) {
        revokeTemporaryAccess();
        return false;
      }
      temporaryProtectedGrants.add(area);
      return true;
    },
    canAccessProtected(area) {
      return !disposed && protectedAreas.has(area) && temporaryProtectedGrants.has(area);
    },
    revokeProtectedAccess() {
      revokeTemporaryAccess();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      consentedScopes.clear();
      revokeTemporaryAccess();
      documentRef?.removeEventListener?.("visibilitychange", handleVisibilityChange);
      windowRef?.removeEventListener?.("pagehide", handlePageExit);
      windowRef?.removeEventListener?.("freeze", handlePageExit);
      windowRef?.removeEventListener?.("beforeunload", handlePageExit);
    }
  });
}

export const AI_DATA_SCOPES = ALLOWED_AI_SCOPES;
export const AI_PROTECTED_AREAS = PROTECTED_AI_AREAS;
