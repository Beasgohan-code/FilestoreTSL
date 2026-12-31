// Media part sizes: the large size is honoured only when asked for; both divide by 3.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chunkFor, SMALL_CHUNK, LARGE_CHUNK } from "../tgcloud/lib/helper/mediaChunks.js";

test("no size asked for gives the small part", () => {
    assert.equal(chunkFor(undefined), SMALL_CHUNK);
    assert.equal(chunkFor(0), SMALL_CHUNK);
});

test("the large size is honoured, including as a string", () => {
    assert.equal(chunkFor(LARGE_CHUNK), LARGE_CHUNK);
    assert.equal(chunkFor(String(LARGE_CHUNK)), LARGE_CHUNK);
});

test("any other size is refused and gets the small part", () => {
    assert.equal(chunkFor(10 * 1024 * 1024), SMALL_CHUNK);
    assert.equal(chunkFor(-1), SMALL_CHUNK);
});

test("both sizes divide by 3, so base64 parts never end mid-group", () => {
    assert.equal(SMALL_CHUNK % 3, 0);
    assert.equal(LARGE_CHUNK % 3, 0);
});
