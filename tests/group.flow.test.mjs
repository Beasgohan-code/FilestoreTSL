// Group commands: admin bots reply ephemerally, others reply publicly then clean up.
// Run with: npm test
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as sdk from "./support/fake-sdk.mjs";
import { handleGroupCommand, groupCommandName } from "../tgcloud/lib/plugins/group.js";

const GROUP = -1005555555555;
const cmd = (text, extra = {}) => ({
    message_id: 7,
    text,
    entities: [{ type: "bot_command", offset: 0, length: text.split(" ")[0].length }],
    chat: { id: GROUP, type: "supergroup" },
    from: { id: 99, is_bot: false, first_name: "Ann" },
    ...extra,
});

beforeEach(() => {
    sdk.calls.sent.length = 0;
    sdk.calls.enqueued.length = 0;
    sdk.state.botStatus = "member";
});

test("recognises allowed group commands only", () => {
    assert.equal(groupCommandName(cmd("/info")), "info");
    assert.equal(groupCommandName(cmd("/start@FileBot")), "start");
    assert.equal(groupCommandName(cmd("/genlink")), null);
    assert.equal(groupCommandName({ text: "hello", entities: [] }), null);
});

test("admin bot sends an ephemeral reply to the sender only", async () => {
    sdk.state.botStatus = "administrator";
    assert.equal(await handleGroupCommand(cmd("/info")), true);
    const sent = sdk.calls.sent.filter((c) => c.method === "sendMessage");
    assert.equal(sent.length, 1);
    assert.equal(sent[0].params.chat_id, GROUP);
    assert.deepEqual(sent[0].params.ephemeral_message_parameters, { receiver_user_id: 99 });
    assert.equal(sent[0].params.reply_parameters, undefined);
    assert.equal(sdk.calls.enqueued.length, 0); // nothing to clean up
});

test("non-admin bot replies publicly and schedules deletion", async () => {
    sdk.state.botStatus = "member";
    await handleGroupCommand(cmd("/premium"));
    const sent = sdk.calls.sent.filter((c) => c.method === "sendMessage");
    assert.equal(sent.length, 1);
    assert.equal(sent[0].params.ephemeral_message_parameters, undefined);
    assert.deepEqual(sent[0].params.reply_parameters, { message_id: 7 });
    assert.equal(sdk.calls.enqueued.length, 1);
    assert.equal(sdk.calls.enqueued[0].name, "deleteMsg");
    assert.deepEqual(sdk.calls.enqueued[0].input, { chatId: GROUP, messageIds: [42] });
    assert.equal(sdk.calls.enqueued[0].opts.delay, 60);
});

test("reply links to the bot without leaking command payloads", async () => {
    sdk.state.botStatus = "administrator";
    await handleGroupCommand(cmd("/info"));
    const markup = sdk.calls.sent[0].params.reply_markup;
    assert.equal(markup.inline_keyboard[0][0].url, "https://t.me/testbot");
});

test("ignores non-group commands", async () => {
    assert.equal(await handleGroupCommand(cmd("/genlink")), false);
    assert.equal(sdk.calls.sent.length, 0);
});
