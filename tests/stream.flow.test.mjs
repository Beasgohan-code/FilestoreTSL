// /stream end to end: small files open in the app, big files play in the chat.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as sdk from "./support/fake-sdk.mjs";
import { appStaffCommands } from "../tgcloud/lib/plugins/miniapp.js";

const MB = 1024 * 1024;
const CHAT = 555;
const msg = (reply) => ({
    message_id: 10,
    text: "/stream",
    chat: { id: CHAT, type: "private" },
    from: { id: 1, is_bot: false, first_name: "A" },
    reply_to_message: reply,
});
const last = () => sdk.calls.sent.at(-1);

beforeEach(() => {
    sdk.calls.sent.length = 0;
    sdk.kvStore.clear();
});

test("without a reply it explains how to use /stream", async () => {
    await appStaffCommands.stream(msg(undefined));
    assert.equal(last().method, "sendMessage");
    assert.match(last().params.text, /Reply to a video/);
});

test("a small video opens in the in-app player", async () => {
    await appStaffCommands.stream(msg({
        message_id: 9,
        video: { file_id: "F1", file_size: 5 * MB, mime_type: "video/mp4", file_name: "a.mp4" },
    }));
    assert.equal(last().method, "sendMessage");
    const button = last().params.reply_markup.inline_keyboard[0][0];
    assert.ok(button.web_app.url.includes("?m="));
    assert.ok([...sdk.kvStore.keys()].some((k) => k.startsWith("media:")));
});

test("a 300 MB video is re-sent in the chat by file_id", async () => {
    await appStaffCommands.stream(msg({
        message_id: 9,
        video: { file_id: "BIG", file_size: 300 * MB, mime_type: "video/mp4" },
    }));
    assert.equal(last().method, "sendVideo");
    assert.equal(last().params.video, "BIG");
    assert.equal(last().params.chat_id, CHAT);
    assert.equal(last().params.reply_to_message_id, 9);
    assert.match(last().params.caption, /too big for the in-app player/);
    // nothing stored for the app, since the app can't load it
    assert.equal([...sdk.kvStore.keys()].filter((k) => k.startsWith("media:")).length, 0);
});

test("an audio file without a size still plays, in the chat", async () => {
    await appStaffCommands.stream(msg({
        message_id: 9,
        audio: { file_id: "A1", mime_type: "audio/mpeg" },
    }));
    assert.equal(last().method, "sendAudio");
    assert.equal(last().params.audio, "A1");
});

test("the largest photo size is used for images", async () => {
    await appStaffCommands.stream(msg({
        message_id: 9,
        photo: [
            { file_id: "small", file_size: 1000 },
            { file_id: "large", file_size: 2000 },
        ],
    }));
    const sent = sdk.calls.sent.at(-1);
    assert.equal(sent.method, "sendMessage");
    const stored = [...sdk.kvStore.entries()].find(([k]) => k.startsWith("media:"));
    assert.equal(stored[1].fileId, "large");
});

test("a zip is refused, nothing sent to the chat", async () => {
    await appStaffCommands.stream(msg({
        message_id: 9,
        document: { file_id: "Z", file_size: 10, mime_type: "application/zip" },
    }));
    assert.match(last().params.text, /can't be played/);
    assert.equal(sdk.calls.sent.filter((c) => c.method !== "sendMessage").length, 0);
});
