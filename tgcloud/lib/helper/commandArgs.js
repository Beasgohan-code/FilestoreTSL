// Argument parsing for staff and user commands. Pure, no SDK calls.

const MAX_ID_DIGITS = 15;
const MAX_AMOUNT = 10_000_000;

/** "1 22 abc" -> { ids: [1, 22], invalid: ["abc"] }. Duplicates are dropped. */
export function parseIdList(text = "") {
    const ids = [];
    const invalid = [];
    for (const token of String(text).split(/[\s,]+/).filter(Boolean)) {
        const ok = /^\d+$/.test(token) && token.length <= MAX_ID_DIGITS && Number(token) > 0;
        if (!ok) {
            invalid.push(token);
            continue;
        }
        const id = Number(token);
        if (!ids.includes(id)) ids.push(id);
    }
    return { ids, invalid };
}

/** A whole number of credits between 1 and MAX_AMOUNT, otherwise null. */
export function parseAmount(text = "") {
    const value = String(text).trim();
    if (!/^\d+$/.test(value)) return null;
    const n = Number(value);
    return n >= 1 && n <= MAX_AMOUNT ? n : null;
}

/** on / off / status, or null for anything else. Accepts common words. */
export function parseSwitch(text = "") {
    const word = String(text).trim().toLowerCase();
    if (["on", "enable", "enabled", "yes", "1"].includes(word)) return true;
    if (["off", "disable", "disabled", "no", "0"].includes(word)) return false;
    if (["", "status"].includes(word)) return "status";
    return null;
}

/** A message id from "123" or a t.me link ending in /123. */
export function parseMessageRef(text = "") {
    const value = String(text).trim();
    const match = value.match(/(?:^|\/)(\d+)$/);
    if (!match) return null;
    const id = Number(match[1]);
    return id > 0 ? id : null;
}

/** A channel id such as -1001234567890, or null. */
export function parseChannelId(text = "") {
    const value = String(text).trim();
    return /^-100\d{5,}$/.test(value) ? Number(value) : null;
}
