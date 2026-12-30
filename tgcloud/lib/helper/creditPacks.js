// Credit packs ("buy N credits for PRICE"), kept separate from premium plans.
// Setting format, one pack per line:  10 credits ➜ ₹50
// Pure functions, no SDK calls, so they can be unit-tested.

export const CREDIT_KEY_PREFIX = "cr";
const MAX_CREDITS_PER_PACK = 100_000;

// Strips HTML tags and {TG:...} placeholders, the same way the plan parser does.
const clean = (line) => String(line).replace(/<[^>]*>|\{TG[^}]*\}/g, "");

/** "10 credits ➜ ₹50" -> { cr10: "₹50" }. Lines that don't match are ignored. */
export function parseCreditPacks(raw = "") {
    const packs = {};
    for (const line of String(raw).split("\n")) {
        const [left, ...rest] = clean(line).split("➜");
        const price = rest.join("➜").trim();
        const match = left.match(/(\d+)\s*(?:credits?|ᴄʀᴇᴅɪᴛꜱ?)/i);
        const credits = match ? Number(match[1]) : 0;
        if (price && credits > 0 && credits <= MAX_CREDITS_PER_PACK) {
            packs[`${CREDIT_KEY_PREFIX}${credits}`] = price;
        }
    }
    return packs;
}

export const isCreditKey = (key) => /^cr\d+$/.test(String(key ?? ""));

/** "cr25" -> 25, anything else -> 0. */
export const creditsFromKey = (key) =>
    isCreditKey(key) ? Number(String(key).slice(CREDIT_KEY_PREFIX.length)) : 0;

export const creditPackLabel = (key) => `${creditsFromKey(key)} Credits`;
