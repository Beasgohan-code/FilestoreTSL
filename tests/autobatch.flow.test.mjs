// End-to-end check of channel_post -> kv -> autobatch task, with the SDK faked.
// Run with: npm test
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as sdk from "./support/fake-sdk.mjs";
import onChannelPost from "../tgcloud/handlers/channel_post.js";
import autobatch from "../tgcloud/tasks/autobatch.js";

const CHANNEL = -1001234567890;
const LOG = -1009999999999;
const now = () => Math.floor(Date.now() / 1000);

const post = (id, name) => ({
    chat: { id: CHANNEL },
    message_id: id,
    document: { file_name: name },
});

beforeEach(() => {
    sdk.kvStore.clear();
    sdk.cacheStore.clear();
    sdk.calls.sent.length = 0;
    sdk.calls.enqueued.length = 0;
    sdk.kvStore.set("config:dbChannel", CHANNEL);
    sdk.kvStore.set("config:logChannel", LOG);
    sdk.kvStore.set("config:autoBatch", true);
    sdk.kvStore.set("config:autoBatchWindow", 60);
    sdk.kvStore.set("config:autoBatchMin", 2);
});

// Pretend the posts arrived `secondsAgo` seconds ago, so the window has passed.
function ageAll(secondsAgo) {
    for (const [key, value] of sdk.kvStore) {
        if (key.startsWith(`ab:${CHANNEL}:`)) sdk.kvStore.set(key, { ...value, ts: now() - secondsAgo });
    }
}

test("handler records only qualified posts from the DB channel", async () => {
    await onChannelPost(post(10, "Show.S01E01.1080p.mkv"));
    await onChannelPost(post(11, "random notes.pdf"));
    await onChannelPost({ ...post(12, "Show.S01E02.720p.mkv"), chat: { id: -100 } });
    const keys = [...sdk.kvStore.keys()].filter((k) => k.startsWith("ab:"));
    assert.equal(keys.length, 1);
    assert.equal(keys[0], `ab:${CHANNEL}:000000000010`);
});

test("handler schedules one sweep per window", async () => {
    await onChannelPost(post(10, "Show.S01E01.1080p.mkv"));
    await onChannelPost(post(11, "Show.S01E02.1080p.mkv"));
    assert.equal(sdk.calls.enqueued.length, 1);
    assert.equal(sdk.calls.enqueued[0].name, "autobatch");
    assert.equal(sdk.calls.enqueued[0].opts.delay, 60);
});

test("handler does nothing while auto batch is off", async () => {
    sdk.kvStore.set("config:autoBatch", false);
    await onChannelPost(post(10, "Show.S01E01.1080p.mkv"));
    assert.equal([...sdk.kvStore.keys()].filter((k) => k.startsWith("ab:")).length, 0);
    assert.equal(sdk.calls.enqueued.length, 0);
});

test("sweep builds one batch link for a settled run and logs it", async () => {
    await onChannelPost(post(10, "Show.S01E01.1080p.mkv"));
    await onChannelPost(post(11, "Show.S01E02.1080p.mkv"));
    await onChannelPost(post(12, "Show.S01E03.1080p.mkv"));
    ageAll(120);
    sdk.calls.enqueued.length = 0; // ignore the sweep scheduled by the handler

    await autobatch({ channel: CHANNEL });

    const logs = sdk.calls.sent.filter((c) => c.method === "sendMessage" && c.params.chat_id === LOG);
    assert.equal(logs.length, 1);
    assert.match(logs[0].params.text, /Files:<\/b> 3 \(1080p\)/);
    assert.match(logs[0].params.text, /https:\/\/t\.me\/testbot\?start=/);
    // records are consumed so nothing is batched twice
    assert.equal([...sdk.kvStore.keys()].filter((k) => k.startsWith(`ab:${CHANNEL}:`)).length, 0);
    assert.equal(sdk.calls.enqueued.length, 0); // nothing left pending
});

test("a single settled file is dropped, not batched", async () => {
    await onChannelPost(post(10, "Show.S01E01.1080p.mkv"));
    ageAll(120);
    await autobatch({ channel: CHANNEL });
    assert.equal(sdk.calls.sent.filter((c) => c.method === "sendMessage").length, 0);
    assert.equal([...sdk.kvStore.keys()].filter((k) => k.startsWith(`ab:${CHANNEL}:`)).length, 0);
});

test("a run still receiving posts is kept and re-checked later", async () => {
    await onChannelPost(post(10, "Show.S01E01.1080p.mkv"));
    await onChannelPost(post(11, "Show.S01E02.1080p.mkv")); // fresh: window not passed
    await autobatch({ channel: CHANNEL });
    assert.equal(sdk.calls.sent.filter((c) => c.method === "sendMessage").length, 0);
    assert.equal([...sdk.kvStore.keys()].filter((k) => k.startsWith(`ab:${CHANNEL}:`)).length, 2);
    assert.equal(sdk.calls.enqueued.at(-1).name, "autobatch");
});
