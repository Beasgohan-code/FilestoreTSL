// /stream delivery rules: in-app player for small files, native send for big ones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { streamPlan, APP_LIMIT, sizeLabel } from "../tgcloud/lib/helper/streamPlan.js";

const MB = 1024 * 1024;

test("small video plays in the app", () => {
    const p = streamPlan({ kind: "video", mime: "video/mp4", size: 5 * MB });
    assert.equal(p.ok, true);
    assert.equal(p.mode, "app");
});

test("a 300 MB video is sent in the chat, not the app", () => {
    const p = streamPlan({ kind: "video", mime: "video/mp4", size: 300 * MB });
    assert.equal(p.ok, true);
    assert.equal(p.mode, "native");
    assert.equal(p.method, "sendVideo");
    assert.equal(p.field, "video");
});

test("the 20 MB line is inclusive, one byte over goes native", () => {
    assert.equal(streamPlan({ kind: "video", mime: "video/mp4", size: APP_LIMIT }).mode, "app");
    assert.equal(streamPlan({ kind: "video", mime: "video/mp4", size: APP_LIMIT + 1 }).mode, "native");
});

test("a file with no size goes native, so it can't fail silently", () => {
    const p = streamPlan({ kind: "video", mime: "video/mp4", size: 0 });
    assert.equal(p.mode, "native");
});

test("svg is never played, in the app or the chat", () => {
    assert.equal(streamPlan({ kind: "photo", mime: "image/svg+xml", size: 1 }).ok, false);
});

test("non-media mime types are refused", () => {
    assert.equal(streamPlan({ kind: "document", mime: "application/zip", size: 1 }).ok, false);
    assert.equal(streamPlan({ kind: "video", mime: "text/html", size: 1 }).ok, false);
});

test("each message kind maps to its own send method", () => {
    assert.equal(streamPlan({ kind: "photo", mime: "image/jpeg", size: 1 }).method, "sendPhoto");
    assert.equal(streamPlan({ kind: "audio", mime: "audio/mpeg", size: 1 }).method, "sendAudio");
    assert.equal(streamPlan({ kind: "voice", mime: "audio/ogg", size: 1 }).method, "sendVoice");
    assert.equal(streamPlan({ kind: "animation", mime: "video/mp4", size: 1 }).method, "sendAnimation");
    assert.equal(streamPlan({ kind: "nope", mime: "video/mp4", size: 1 }).ok, false);
});

test("size label reads in MB and GB", () => {
    assert.equal(sizeLabel(300 * MB), "300.0 MB");
    assert.equal(sizeLabel(2 * 1024 * MB), "2.0 GB");
});
