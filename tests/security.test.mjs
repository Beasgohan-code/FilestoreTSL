// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { rankOffenders, pageOf, summarize, FAILURE_PREFIX } from "../tgcloud/lib/helper/security.js";

const entries = [
    [`${FAILURE_PREFIX}111`, 2],
    [`${FAILURE_PREFIX}222`, 7],
    [`${FAILURE_PREFIX}333`, 7],
    [`${FAILURE_PREFIX}444`, 0],
    [`${FAILURE_PREFIX}abc`, 9], // not a user id, ignored
    ["ab:unrelated", 3],
];

test("ranks offenders by attempts, then id, and marks blocked users", () => {
    const list = rankOffenders(entries, 5);
    assert.deepEqual(list.map((o) => o.userId), ["222", "333", "111"]);
    assert.equal(list[0].blocked, true);
    assert.equal(list[2].blocked, false);
});

test("maxInvalid 0 means nobody is blocked", () => {
    assert.ok(rankOffenders(entries, 0).every((o) => !o.blocked));
});

test("pages are clamped and sliced", () => {
    const list = Array.from({ length: 19 }, (_, i) => ({ userId: String(i) }));
    const p = pageOf(list, 2, 8);
    assert.equal(p.pages, 3);
    assert.equal(p.items.length, 3);
    assert.equal(pageOf(list, 99, 8).page, 2);
    assert.equal(pageOf(list, -5, 8).page, 0);
    assert.equal(pageOf([], 0, 8).pages, 1);
});

test("summary counts users, blocked users and total attempts", () => {
    const s = summarize(rankOffenders(entries, 5));
    assert.deepEqual(s, { users: 3, blocked: 2, attempts: 16 });
});
