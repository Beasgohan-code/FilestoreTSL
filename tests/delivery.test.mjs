// File delivery: flood limits stop the run, one bad file doesn't stop the rest.
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyAll, partialText } from "../tgcloud/lib/helper/delivery.js";

test("every file copied is complete", async () => {
    const r = await copyAll([1, 2, 3], async (id) => id * 10);
    assert.deepEqual(r.sent, [10, 20, 30]);
    assert.equal(r.complete, true);
    assert.equal(r.limited, false);
});

test("a bad file is skipped and the rest still go out", async () => {
    const r = await copyAll([1, 2, 3], async (id) => {
        if (id === 2) throw new Error("message to copy not found");
        return id;
    });
    assert.deepEqual(r.sent, [1, 3]);
    assert.equal(r.limited, false);
    assert.equal(r.complete, false);
});

test("a flood limit stops at once, so no more calls are made", async () => {
    const tried = [];
    const r = await copyAll([1, 2, 3, 4], async (id) => {
        tried.push(id);
        if (id === 2) {
            const e = new Error("Too Many Requests");
            e.parameters = { retry_after: 30 };
            throw e;
        }
        return id;
    });
    assert.deepEqual(tried, [1, 2]);
    assert.deepEqual(r.sent, [1]);
    assert.equal(r.limited, true);
    assert.equal(r.total, 4);
});

test("the partial notice says what happened and how to get the rest", () => {
    const flood = partialText({ sent: 3, total: 10, limited: true, refunded: true });
    assert.match(flood, /Sent 3 of 10 files/);
    assert.match(flood, /limiting this bot/);
    assert.match(flood, /credit was returned/);
    const other = partialText({ sent: 9, total: 10, limited: false, refunded: false });
    assert.match(other, /could not be copied/);
    assert.doesNotMatch(other, /credit/);
});
