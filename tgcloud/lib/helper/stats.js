// Permanent counters for the shortener and bypass protection (Awakener's
// shortener_stats / bypass_stats). kv.incr with no ttl keeps them forever.
import { kv } from "sdk";

export const STAT = {
    shortDone: "stat:short:done",
    bypassTotal: "stat:bypass:total",
    bypassBlocked: "stat:bypass:blocked",
};

// Fixed reasons map to fixed keys, so a reworded log line can't split a counter.
const REASON_KEYS = {
    "invalid or reused token": "stat:bypass:invalid",
    "token belongs to another user": "stat:bypass:foreign",
    "token used too fast": "stat:bypass:fast",
};

export const reasonKey = (reason) => REASON_KEYS[reason] ?? "stat:bypass:other";

export async function bump(key, by = 1) {
    try {
        return await kv.incr(key, by);
    } catch {
        return null; // stats must never break verification
    }
}

export const BYPASS_KEYS = [
    STAT.bypassTotal,
    STAT.bypassBlocked,
    ...Object.values(REASON_KEYS),
    "stat:bypass:other",
];

export async function readStats() {
    const read = async (key) => Number((await kv.get(key)) ?? 0) || 0;
    const out = { shortDone: await read(STAT.shortDone), bypassBlocked: await read(STAT.bypassBlocked) };
    out.bypassTotal = await read(STAT.bypassTotal);
    out.reasons = {
        invalid: await read("stat:bypass:invalid"),
        foreign: await read("stat:bypass:foreign"),
        fast: await read("stat:bypass:fast"),
        other: await read("stat:bypass:other"),
    };
    return out;
}

// Clears the bypass counters only. Shortener completions are kept.
export async function clearBypassStats() {
    for (const key of BYPASS_KEYS) await kv.delete(key);
}
