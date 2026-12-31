// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRuns, settleRuns, MAX_RUN } from "../tgcloud/lib/helper/autobatch.js";

const post = (id, base = "Show", quality = "1080p", ts = 1000) => ({ id, base, quality, ts });

test("consecutive posts with same base and quality form one run", () => {
    const runs = buildRuns([post(10), post(11), post(12)]);
    assert.equal(runs.length, 1);
    assert.deepEqual(runs[0].map((p) => p.id), [10, 11, 12]);
});

test("a different quality or base starts a new run", () => {
    const runs = buildRuns([post(1, "Show", "720p"), post(2, "Show", "1080p"), post(3, "Other", "1080p")]);
    assert.equal(runs.length, 3);
});

test("ids far apart do not join (gap larger than MAX_GAP)", () => {
    const runs = buildRuns([post(1), post(20)]);
    assert.equal(runs.length, 2);
});

test("small gaps (text posts in between) still join", () => {
    const runs = buildRuns([post(1), post(3), post(5)]);
    assert.equal(runs.length, 1);
});

test("runs are split at MAX_RUN so a batch link never exceeds the cap", () => {
    const posts = Array.from({ length: MAX_RUN + 5 }, (_, i) => post(i + 1));
    const runs = buildRuns(posts);
    assert.equal(runs.length, 2);
    assert.ok(runs.every((r) => r.length <= MAX_RUN));
});

test("id span of a run stays under MAX_RUN even with gaps", () => {
    const posts = Array.from({ length: 60 }, (_, i) => post(1 + i * 3));
    const runs = buildRuns(posts);
    for (const r of runs) assert.ok(r.at(-1).id - r[0].id < MAX_RUN);
});

test("settled run with enough files becomes a batch", () => {
    const { batches, expired, pending } = settleRuns(
        [post(1, "Show", "1080p", 100), post(2, "Show", "1080p", 101)],
        { now: 200, window: 60, minFiles: 2 },
    );
    assert.equal(batches.length, 1);
    assert.equal(expired.length, 0);
    assert.equal(pending.length, 0);
});

test("settled run that is too small expires", () => {
    const { batches, expired } = settleRuns([post(1, "Show", "1080p", 100)], {
        now: 200,
        window: 60,
        minFiles: 2,
    });
    assert.equal(batches.length, 0);
    assert.equal(expired.length, 1);
});

test("a run that is still receiving posts stays pending", () => {
    const { batches, pending } = settleRuns(
        [post(1, "Show", "1080p", 190), post(2, "Show", "1080p", 195)],
        { now: 200, window: 60, minFiles: 2 },
    );
    assert.equal(batches.length, 0);
    assert.equal(pending.length, 1);
});

// Episode mode: all qualities of one episode, each quality once.
const ep = (id, base, quality) => ({ id, base, quality, ts: 1000 });

test("episode mode groups qualities of one episode", () => {
    const runs = buildRuns(
        [ep(1, "Show S01E01", "720p"), ep(2, "Show S01E01", "1080p"), ep(3, "Show S01E02", "1080p")],
        { episodeMode: true },
    );
    assert.deepEqual(runs.map((r) => r.map((p) => p.id)), [[1, 2], [3]]);
});

test("episode mode keeps each quality once per run", () => {
    const runs = buildRuns(
        [ep(1, "Movie", "720p"), ep(2, "Movie", "1080p"), ep(3, "Movie", "720p")],
        { episodeMode: true },
    );
    assert.deepEqual(runs.map((r) => r.map((p) => p.id)), [[1, 2], [3]]);
});

test("season mode is unchanged: one quality across episodes", () => {
    const runs = buildRuns([ep(1, "Show", "1080p"), ep(2, "Show", "1080p"), ep(3, "Show", "720p")]);
    assert.deepEqual(runs.map((r) => r.map((p) => p.id)), [[1, 2], [3]]);
});

test("settleRuns passes the mode through", () => {
    const posts = [ep(1, "Movie", "720p"), ep(2, "Movie", "1080p")];
    assert.equal(settleRuns(posts, { now: 9999, window: 60, minFiles: 2 }).batches.length, 0);
    const out = settleRuns(posts, { now: 9999, window: 60, minFiles: 2, episodeMode: true });
    assert.equal(out.batches.length, 1);
    assert.equal(out.batches[0].length, 2);
});
