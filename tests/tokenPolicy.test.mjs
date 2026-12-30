// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
    isTokenExpired,
    isBlocked,
    normalizePolicy,
    failureKey,
    DEFAULT_TOKEN_POLICY,
} from "../tgcloud/lib/helper/tokenPolicy.js";

const MIN = 60_000;

test("tokens never expire when expiry is 0", () => {
    assert.equal(isTokenExpired(0, Date.now() - 10 * 24 * MIN * 60, 0), false);
});

test("token expires after the configured minutes", () => {
    const created = 1_000_000;
    assert.equal(isTokenExpired(created, created + 9 * MIN, 10), false);
    assert.equal(isTokenExpired(created, created + 11 * MIN, 10), true);
});

test("missing creation time never counts as expired", () => {
    assert.equal(isTokenExpired(undefined, Date.now(), 10), false);
});

test("block starts exactly at maxInvalid failures", () => {
    assert.equal(isBlocked(4, 5), false);
    assert.equal(isBlocked(5, 5), true);
    assert.equal(isBlocked(99, 0), false); // 0 disables the limit
    assert.equal(isBlocked(null, 5), false);
});

test("normalizePolicy keeps values in range and falls back on junk", () => {
    assert.deepEqual(normalizePolicy({}), DEFAULT_TOKEN_POLICY);
    assert.deepEqual(normalizePolicy({ expiryMinutes: "15", maxInvalid: "3", blockHours: "2" }), {
        expiryMinutes: 15,
        maxInvalid: 3,
        blockHours: 2,
    });
    assert.equal(normalizePolicy({ blockHours: 0 }).blockHours, 1);
    assert.equal(normalizePolicy({ expiryMinutes: "abc" }).expiryMinutes, 0);
    assert.equal(normalizePolicy({ maxInvalid: -4 }).maxInvalid, 0);
});

test("failure counters are per user", () => {
    assert.notEqual(failureKey(1), failureKey(2));
});
