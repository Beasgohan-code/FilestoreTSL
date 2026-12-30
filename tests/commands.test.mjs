// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
    parseIdList,
    parseAmount,
    parseSwitch,
    parseMessageRef,
    parseChannelId,
} from "../tgcloud/lib/helper/commandArgs.js";
import { parseChannelIds, dbPool, routeIndex, candidateOrder } from "../tgcloud/lib/helper/dbRouting.js";
import { topHolders, creditTotals } from "../tgcloud/lib/helper/credits.js";

test("id lists keep valid unique ids and report the rest", () => {
    assert.deepEqual(parseIdList("1 22, 22 abc -5 0"), {
        ids: [1, 22],
        invalid: ["abc", "-5", "0"],
    });
    assert.deepEqual(parseIdList(""), { ids: [], invalid: [] });
    assert.deepEqual(parseIdList("1234567890123456").invalid, ["1234567890123456"]);
});

test("amounts are whole numbers from 1 up", () => {
    assert.equal(parseAmount("25"), 25);
    assert.equal(parseAmount("0"), null);
    assert.equal(parseAmount("-3"), null);
    assert.equal(parseAmount("2.5"), null);
    assert.equal(parseAmount("99999999"), null);
});

test("switches accept on, off and status", () => {
    assert.equal(parseSwitch("ON"), true);
    assert.equal(parseSwitch("off"), false);
    assert.equal(parseSwitch(""), "status");
    assert.equal(parseSwitch("status"), "status");
    assert.equal(parseSwitch("maybe"), null);
});

test("message refs come from ids or t.me links", () => {
    assert.equal(parseMessageRef("120"), 120);
    assert.equal(parseMessageRef("https://t.me/c/1234567890/77"), 77);
    assert.equal(parseMessageRef("https://t.me/somechannel/9"), 9);
    assert.equal(parseMessageRef("nope"), null);
    assert.equal(parseMessageRef("0"), null);
});

test("channel ids must be -100 supergroup ids", () => {
    assert.equal(parseChannelId("-1001234567890"), -1001234567890);
    assert.equal(parseChannelId("1234"), null);
    assert.equal(parseChannelId("-100"), null);
});

test("DB channel text parses and dedupes", () => {
    assert.deepEqual(parseChannelIds("-1001111111111, -1002222222222\n-1001111111111 12 x"), [
        -1001111111111, -1002222222222,
    ]);
});

test("pool puts main first and drops duplicates and empties", () => {
    assert.deepEqual(dbPool(-100111, [-100222, -100111, 0]), [-100111, -100222]);
    assert.deepEqual(dbPool(0, []), []);
});

test("round robin cycles through the pool in order", () => {
    const pool = ["a", "b", "c"];
    const picks = [1, 2, 3, 4, 5, 6, 7].map((n) => pool[routeIndex(n, pool.length)]);
    assert.deepEqual(picks, ["a", "b", "c", "a", "b", "c", "a"]);
    assert.equal(routeIndex(5, 0), -1);
});

test("top holders sorted by balance, zero balances skipped", () => {
    const users = [
        { id: 3, credits: 5 },
        { id: 1, credits: 9 },
        { id: 2, credits: 0 },
        { id: 4, credits: 5 },
    ];
    assert.deepEqual(topHolders(users, 2), [
        { id: 1, credits: 9 },
        { id: 3, credits: 5 },
    ]);
});

test("totals add up balances, earnings and spending", () => {
    const users = [
        { id: 1, credits: 4, totalCredits: 10, usedCredits: 6 },
        { id: 2, credits: 0, totalCredits: 3, usedCredits: 3 },
    ];
    assert.deepEqual(creditTotals(users), { holders: 1, balance: 4, earned: 13, spent: 9 });
});

test("fallback order starts at the routed channel and wraps", () => {
    assert.deepEqual(candidateOrder(["a", "b", "c"], 1), ["b", "c", "a"]);
    assert.deepEqual(candidateOrder(["a", "b"], 0), ["a", "b"]);
    assert.deepEqual(candidateOrder(["a", "b"], -4), ["a", "b"]);
    assert.deepEqual(candidateOrder([], 0), []);
});
