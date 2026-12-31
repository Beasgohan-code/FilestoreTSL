// Genlink: a wrong input updates the prompt in place, and the user can still send a right one.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as sdk from "./support/fake-sdk.mjs";
import { handleLinkInput } from "../tgcloud/lib/plugins/link_generator.js";

const USER = 4242;
const CHAT = 4242;
const PROMPT = 50;

beforeEach(() => {
    sdk.calls.sent.length = 0;
    sdk.kvStore.clear();
    sdk.kvStore.set("config:dbChannel", -1001234567890);
    sdk.kvStore.set(`link:${USER}`, { mode: "genlink", posts: [], chatId: CHAT, promptId: PROMPT });
});

const input = (text) => ({
    message_id: 77,
    text,
    chat: { id: CHAT, type: "private" },
    from: { id: USER, is_bot: false, first_name: "U" },
});

test("a wrong input edits the prompt instead of adding a message", async () => {
    const used = await handleLinkInput(input("hello there"));
    assert.equal(used, true);
    const edits = sdk.calls.sent.filter((c) => c.method === "editMessageText");
    assert.equal(edits.length, 1);
    assert.equal(edits[0].params.message_id, PROMPT);
    assert.match(edits[0].params.text, /ᴀʟʟᴏᴡᴇᴅ ᴄʜᴀɴɴᴇʟ/);
    assert.equal(sdk.calls.sent.filter((c) => c.method === "sendMessage").length, 0);
});

test("the user's wrong message is removed from the chat", async () => {
    await handleLinkInput(input("hello there"));
    const del = sdk.calls.sent.find((c) => c.method === "deleteMessage");
    assert.equal(del.params.message_id, 77);
});

test("the wait state is kept, so a later right input still works", async () => {
    await handleLinkInput(input("hello there"));
    assert.ok(sdk.kvStore.has(`link:${USER}`));
});
