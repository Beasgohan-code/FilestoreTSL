// Token rules for the shortener flow. Pure functions, no SDK calls, so they can be unit-tested.

export const DEFAULT_TOKEN_POLICY = Object.freeze({
    expiryMinutes: 0, // 0 = tokens never expire
    maxInvalid: 5, // invalid or reused token attempts allowed before a block; 0 = no limit
    blockHours: 24, // how long the block (and the attempt counter) lasts
});

/** True when a token is older than the allowed lifetime. */
export function isTokenExpired(createdAtMs, nowMs, expiryMinutes) {
    if (!expiryMinutes || !createdAtMs) return false;
    return nowMs - createdAtMs > expiryMinutes * 60_000;
}

/** True when the user has used up their invalid-attempt budget. */
export function isBlocked(failures, maxInvalid) {
    return maxInvalid > 0 && Number(failures) >= maxInvalid;
}

/** Clamp admin-entered numbers to sane ranges. Falls back to defaults on junk. */
export function normalizePolicy(raw = {}) {
    const int = (value, fallback, min, max) => {
        const n = Math.floor(Number(value));
        return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback;
    };
    return {
        expiryMinutes: int(raw.expiryMinutes, DEFAULT_TOKEN_POLICY.expiryMinutes, 0, 7 * 24 * 60),
        maxInvalid: int(raw.maxInvalid, DEFAULT_TOKEN_POLICY.maxInvalid, 0, 1000),
        blockHours: int(raw.blockHours, DEFAULT_TOKEN_POLICY.blockHours, 1, 24 * 30),
    };
}

export const failureKey = (userId) => `tokfail:${userId}`;
