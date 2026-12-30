// genlink from a file: copied into the DB channel, then links are sent. Multi-DB round robin.
// Run with: npm test
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as sdk from "./support/fake-sdk.mjs";
import { handleDirectUpload } from "../tgcloud/lib/plugins/link_generator.js";

const MAIN = -1001111111111;
const EXTRA = -1002222222222;
const CHAT = 55;

const fileMsg = (id, extra = {}) => ({
    message_id: id,
    chat: { id: CHAT, type: "private" },
    from: { id: CHAT, is_bot: false, first_name: "Up" },
    document: { file_id: "f" + id, file_name: "Movie.1080p.mkv" },
    ...extra,
});

const copies = () => sdk.calls.sent.filter((c) => c.method === "copyMessage");

beforeEach(() => {
    sdk.kvStore.clear();
    sdk.calls.sent.length = 0;
    sdk.state.failCopy = false;
    sdk.state.failChats = [];
    sdk.kvStore.set("config:dbChannel", MAIN);
});

test("ignores messages without a file", async () => {
    assert.equal(await handleDirectUpload({ message_id: 1, chat: { id: CHAT }, from: { id: CHAT }, text: "hi" }), false);
    assert.equal(copies().length, 0);
});

test("asks for the DB channel when it isn't set", async () => {
    sdk.kvStore.set("config:dbChannel", 0);
    assert.equal(await handleDirectUpload(fileMsg(10)), true);
    assert.equal(copies().length, 0);
    const text = sdk.calls.sent.at(-1).params.text;
    assert.match(text, /DB Channel/);
});

test("copies the file into the DB channel and sends links", async () => {
    assert.equal(await handleDirectUpload(fileMsg(10)), true);
    const [copy] = copies();
    assert.deepEqual(copy.params, { chat_id: MAIN, from_chat_id: CHAT, message_id: 10 });
    const linksMsg = sdk.calls.sent.filter((c) => c.method === "sendMessage").at(-1);
    assert.match(linksMsg.params.text, /https:\/\/t\.me\/testbot\?start=/);
    // the stored link points at the copy, not the original upload
    const stored = [...sdk.kvStore.entries()].filter(([k]) => k.startsWith("file:"));
    // one record for the normal link and one for the shortener link
    assert.equal(stored.length, 2);
    for (const [, link] of stored) {
        assert.equal(link.channel, MAIN);
        assert.notEqual(link.first, 10);
        assert.equal(link.first, link.last);
    }
});

test("with Multi Channel on, files alternate across the pool", async () => {
    sdk.kvStore.set("config:multiChannel", true);
    sdk.kvStore.set("config:extraDbChannels", String(EXTRA));
    for (const id of [10, 11, 12]) await handleDirectUpload(fileMsg(id));
    assert.deepEqual(copies().map((c) => c.params.chat_id), [MAIN, EXTRA, MAIN]);
});

test("a failed copy is reported and doesn't crash", async () => {
    sdk.state.failCopy = true;
    assert.equal(await handleDirectUpload(fileMsg(10)), true);
    assert.equal(copies().length, 1);
    // the "Saving" message is edited into the error, not replaced
    const edit = sdk.calls.sent.filter((c) => c.method === "editMessageText").at(-1);
    assert.match(edit.params.text, /DB channel/);
});

test("a channel that rejects the copy falls back to the next one", async () => {
    sdk.kvStore.set("config:multiChannel", true);
    sdk.kvStore.set("config:extraDbChannels", String(EXTRA));
    sdk.state.failChats = [EXTRA];
    // first file routes to MAIN; second routes to EXTRA, which fails, so it lands in MAIN
    assert.equal(await handleDirectUpload(fileMsg(10)), true);
    assert.equal(await handleDirectUpload(fileMsg(11)), true);
    assert.deepEqual(copies().map((c) => c.params.chat_id), [MAIN, EXTRA, MAIN]);
    const links = [...sdk.kvStore.entries()].filter(([k]) => k.startsWith("file:"));
    assert.ok(links.every(([, l]) => l.channel === MAIN || l.channel === EXTRA));
    assert.equal(links.filter(([, l]) => l.channel === MAIN).length, 4);
});

test("when every channel fails the user is told once", async () => {
    sdk.kvStore.set("config:multiChannel", true);
    sdk.kvStore.set("config:extraDbChannels", String(EXTRA));
    sdk.state.failCopy = true;
    assert.equal(await handleDirectUpload(fileMsg(12)), true);
    assert.equal(copies().length, 2);
    const edits = sdk.calls.sent.filter((c) => c.method === "editMessageText");
    assert.equal(edits.length, 1);
});
