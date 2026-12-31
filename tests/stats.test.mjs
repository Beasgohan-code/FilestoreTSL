// Shortener and bypass counters: fixed keys, clear keeps shortener totals.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as sdk from "./support/fake-sdk.mjs";
import { STAT, bump, readStats, clearBypassStats, reasonKey } from "../tgcloud/lib/helper/stats.js";

beforeEach(() => sdk.kvStore.clear());

test("known bypass reasons map to fixed keys, unknown ones to other", () => {
    assert.equal(reasonKey("invalid or reused token"), "stat:bypass:invalid");
    assert.equal(reasonKey("token belongs to another user"), "stat:bypass:foreign");
    assert.equal(reasonKey("token used too fast"), "stat:bypass:fast");
    assert.equal(reasonKey("something new"), "stat:bypass:other");
});

test("readStats reads what was bumped", async () => {
    await bump(STAT.shortDone);
    await bump(STAT.shortDone);
    await bump(STAT.bypassTotal);
    await bump(reasonKey("token used too fast"));
    await bump(STAT.bypassBlocked);
    const s = await readStats();
    assert.equal(s.shortDone, 2);
    assert.equal(s.bypassTotal, 1);
    assert.equal(s.bypassBlocked, 1);
    assert.equal(s.reasons.fast, 1);
    assert.equal(s.reasons.invalid, 0);
});

test("clear removes bypass counters and keeps shortener completions", async () => {
    await bump(STAT.shortDone, 5);
    await bump(STAT.bypassTotal, 3);
    await bump(STAT.bypassBlocked, 1);
    await clearBypassStats();
    const s = await readStats();
    assert.equal(s.shortDone, 5);
    assert.equal(s.bypassTotal, 0);
    assert.equal(s.bypassBlocked, 0);
});

test("a missing or broken counter reads as zero", async () => {
    const s = await readStats();
    assert.equal(s.shortDone, 0);
    assert.equal(s.reasons.other, 0);
});
