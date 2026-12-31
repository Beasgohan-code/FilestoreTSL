// Genlink prompt expiry: the wait ends by itself, and a task tidies the prompt.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as sdk from "./support/fake-sdk.mjs";
import expire from "../tgcloud/tasks/linkExpire.js";
import { handleLinkInput, WAIT_SECONDS } from "../tgcloud/lib/plugins/link_generator.js";

const USER = 6161;
const CHAT = 6161;
const PROMPT = 70;
const DB = -1001234567890;

beforeEach(() => {
    sdk.calls.sent.length = 0;
    sdk.calls.enqueued.length = 0;
    sdk.kvStore.clear();
    sdk.kvStore.set("config:dbChannel", DB);
});

test("an expired wait edits its prompt to say it timed out", async () => {
    await expire({ userId: USER, chatId: CHAT, promptId: PROMPT });
    const edit = sdk.calls.sent.find((c) => c.method === "editMessageText");
    assert.equal(edit.params.message_id, PROMPT);
    assert.match(edit.params.text, /ᴛɪᴍᴇᴅ ᴏᴜᴛ/);
});

test("a prompt the user is still waiting on is left alone", async () => {
    sdk.kvStore.set(`link:${USER}`, { mode: "genlink", posts: [], chatId: CHAT, promptId: PROMPT });
    await expire({ userId: USER, chatId: CHAT, promptId: PROMPT });
    assert.equal(sdk.calls.sent.filter((c) => c.method === "editMessageText").length, 0);
});

test("a batch's first step queues the expiry task for after the wait", async () => {
    sdk.kvStore.set(`link:${USER}`, { mode: "batch", posts: [], chatId: CHAT, promptId: PROMPT });
    const forwarded = {
        message_id: 90,
        chat: { id: CHAT, type: "private" },
        from: { id: USER, is_bot: false, first_name: "U" },
        forward_origin: { type: "channel", chat: { id: DB }, message_id: 5 },
    };
    const used = await handleLinkInput(forwarded);
    assert.equal(used, true);
    const queued = sdk.calls.enqueued.find((c) => c.name === "linkExpire");
    assert.ok(queued, "expiry task queued");
    assert.equal(queued.opts.delay, WAIT_SECONDS + 5);
    assert.equal(queued.input.userId, USER);
    assert.equal(queued.input.promptId, 42); // the new prompt's id from the fake send
});
