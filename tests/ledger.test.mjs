// Credit activity log: newest-first, sanitized, sortable keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { recentEntries, ledgerKey, describe as describeKind, KINDS } from "../tgcloud/lib/helper/ledger.js";

test("entries come back newest first and capped to the limit", () => {
    const rows = [1, 2, 3, 4].map((n) => [
        ledgerKey(7, n * 1000, "aaaaaa"),
        { at: n * 1000, kind: "credit", amount: n },
    ]);
    const out = recentEntries(rows, 2);
    assert.deepEqual(out.map((e) => e.amount), [4, 3]);
});

test("spending shows as negative, credits as positive", () => {
    assert.equal(describeKind("spend", 2).amount, -2);
    assert.equal(describeKind("credit", 5).amount, 5);
    assert.equal(describeKind("refund", 1).amount, 1);
});

test("unknown kinds and odd values are cleaned, never passed through", () => {
    const [entry] = recentEntries([
        [ledgerKey(1, 5, "x"), { at: "<img onerror=x>", kind: "<b>evil", amount: "3.9" }],
    ]);
    assert.equal(entry.kind, "other");
    assert.equal(entry.at, 0);
    assert.equal(entry.amount, 0);
    assert.equal(entry.label, "Activity");
});

test("keys sort by time even across digit counts", () => {
    const early = ledgerKey(9, 999, "zzzzzz");
    const late = ledgerKey(9, 1_700_000_000_000, "aaaaaa");
    assert.ok(early < late);
});

test("every known kind has a label and icon", () => {
    for (const [kind, meta] of Object.entries(KINDS)) {
        assert.ok(meta.label, kind);
        assert.ok(meta.icon, kind);
    }
});
