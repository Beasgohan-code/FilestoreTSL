// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
    parseCreditPacks,
    isCreditKey,
    creditsFromKey,
    creditPackLabel,
} from "../tgcloud/lib/helper/creditPacks.js";

test("parses credit packs into keys with prices", () => {
    const packs = parseCreditPacks("10 credits ➜ ₹50\n25 Credit ➜ ₹100 / $1.20\n");
    assert.deepEqual(packs, { cr10: "₹50", cr25: "₹100 / $1.20" });
});

test("ignores lines without a count, a price, or a sane amount", () => {
    const packs = parseCreditPacks("hello\n5 credits\n0 credits ➜ ₹1\n999999999 credits ➜ ₹9\n");
    assert.deepEqual(packs, {});
});

test("accepts tags and small-caps wording", () => {
    const packs = parseCreditPacks("<b>{TG:gift|🎁} 30 ᴄʀᴇᴅɪᴛꜱ ➜ ₹150</b>");
    assert.deepEqual(packs, { cr30: "₹150" });
});

test("keys and labels", () => {
    assert.equal(isCreditKey("cr10"), true);
    assert.equal(isCreditKey("10d"), false);
    assert.equal(isCreditKey("crx"), false);
    assert.equal(creditsFromKey("cr10"), 10);
    assert.equal(creditsFromKey("1mon"), 0);
    assert.equal(creditPackLabel("cr1"), "1 Credits");
});
