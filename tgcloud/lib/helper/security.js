// Security panel helpers: ranking offenders and paging. Pure, no SDK calls.
import { failureKey, isBlocked } from "./tokenPolicy.js";

export const PAGE_SIZE = 8;
export const FAILURE_PREFIX = failureKey(""); // "tokfail:"

/**
 * entries: [[key, count]] from kv.entries({ prefix: FAILURE_PREFIX }).
 * Returns offenders sorted by attempts (most first), then by id.
 */
export function rankOffenders(entries, maxInvalid) {
    return entries
        .map(([key, count]) => ({
            userId: String(key).slice(FAILURE_PREFIX.length),
            attempts: Number(count) || 0,
        }))
        .filter((o) => /^\d+$/.test(o.userId) && o.attempts > 0)
        .map((o) => ({ ...o, blocked: isBlocked(o.attempts, maxInvalid) }))
        .sort((a, b) => b.attempts - a.attempts || a.userId.localeCompare(b.userId));
}

/** One page of a ranked list. The page number is clamped to the valid range. */
export function pageOf(list, page, size = PAGE_SIZE) {
    const pages = Math.max(1, Math.ceil(list.length / size));
    const current = Math.min(Math.max(Math.floor(Number(page) || 0), 0), pages - 1);
    return {
        items: list.slice(current * size, (current + 1) * size),
        page: current,
        pages,
        total: list.length,
    };
}

export function summarize(list) {
    return {
        users: list.length,
        blocked: list.filter((o) => o.blocked).length,
        attempts: list.reduce((sum, o) => sum + o.attempts, 0),
    };
}
