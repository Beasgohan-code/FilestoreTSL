// Credit activity log: one kv entry per movement, so writes never race each other.
// kv keys sort by time, so the newest entries are the last ones in a listing.
import { kv } from "sdk";
import { localTime } from "./timezone.js";

// kv keeps values for at most 30 days, so the activity log shows the last 30 days.
export const LEDGER_TTL = 2_592_000;
export const LEDGER_MAX_READ = 300;

export const KINDS = {
    credit: { label: "Credits added", sign: 1, icon: "＋" },
    referral: { label: "Referral reward", sign: 1, icon: "👥" },
    verify: { label: "Shortener reward", sign: 1, icon: "🔗" },
    rotating: { label: "Daily credits", sign: 1, icon: "🎁" },
    pack: { label: "Credits purchased", sign: 1, icon: "🛍" },
    spend: { label: "File download", sign: -1, icon: "📥" },
    refund: { label: "Refund", sign: 1, icon: "↩️" },
    debit: { label: "Credits removed", sign: -1, icon: "－" },
    set: { label: "Balance set by staff", sign: 0, icon: "✏️" },
};

export const ledgerPrefix = (userId) => `led:${userId}:`;

// Zero-padded time and a random suffix, so two events in one millisecond don't clash.
export const ledgerKey = (userId, at, nonce) =>
    `${ledgerPrefix(userId)}${String(at).padStart(13, "0")}:${nonce}`;

export function describe(kind, amount) {
    const meta = KINDS[kind] ?? { label: "Activity", sign: 0, icon: "•" };
    const n = Math.max(0, Math.trunc(Number(amount) || 0));
    return { label: meta.label, icon: meta.icon, amount: meta.sign * n };
}

// Turns raw kv rows into the newest `limit` clean entries, newest first.
// Only known fields are kept, so nothing stored can leak into the UI as markup.
export function recentEntries(rows, limit = 10) {
    return [...rows]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .slice(-limit)
        .reverse()
        .map(([, value]) => {
            const at = Number(value?.at);
            const { label, icon, amount } = describe(value?.kind, value?.amount);
            return {
                at: Number.isFinite(at) ? at : 0,
                kind: KINDS[value?.kind] ? value.kind : "other",
                label,
                icon,
                amount,
            };
        });
}

// Rows for a rich table: [when and what, signed amount]. Newest first, as given.
export function historyPairs(entries) {
    const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");
    return entries.map((e) => [
        `${localTime(new Date(e.at), { seconds: false })} · ${e.icon} ${e.label}`,
        signed(e.amount),
    ]);
}

export async function recordLedger(userId, kind, amount, now = Date.now()) {
    const n = Math.trunc(Number(amount) || 0);
    if (!userId || !n && kind !== "set") return false;
    const nonce = Math.random().toString(36).slice(2, 8);
    return kv.set(
        ledgerKey(userId, now, nonce),
        { at: now, kind, amount: Math.max(0, n) },
        { ttl: LEDGER_TTL },
    );
}

export async function readLedger(userId, limit = 10) {
    const rows = [];
    let cursor;
    for (let page = 0; page < 3; page++) {
        const res = await kv.entries({
            prefix: ledgerPrefix(userId),
            limit: 100,
            cursor,
        });
        rows.push(...res.entries);
        cursor = res.cursor;
        if (!cursor || rows.length >= LEDGER_MAX_READ) break;
    }
    return recentEntries(rows, limit);
}
