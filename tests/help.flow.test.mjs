// /help: the command list, then the admin's Help Text when one is set.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as sdk from "./support/fake-sdk.mjs";
import { Database } from "../tgcloud/lib/database.js";
import { helpCommands } from "../tgcloud/lib/plugins/help.js";

Database.isAdmin = async () => false;
Database.isUploader = async () => false;

const msg = { message_id: 1, text: "/help", chat: { id: 77, type: "private" }, from: { id: 5, is_bot: false, first_name: "Ann" } };

beforeEach(() => {
    sdk.calls.sent.length = 0;
    sdk.kvStore.clear();
});

test("with no Help Text set, /help sends only the command list", async () => {
    await helpCommands.help(msg, {});
    assert.equal(sdk.calls.sent.length, 1);
});

test("a Help Text set by the admin is sent after the command list", async () => {
    sdk.kvStore.set("config:helpTxt", "<b>Contact</b> @support");
    await helpCommands.help(msg, {});
    assert.equal(sdk.calls.sent.length, 2);
    const custom = sdk.calls.sent[1];
    assert.equal(custom.method, "sendMessage");
    assert.equal(custom.params.chat_id, 77);
    assert.equal(custom.params.parse_mode, "HTML");
    assert.match(custom.params.text, /@support/);
});

test("a blank Help Text counts as not set", async () => {
    sdk.kvStore.set("config:helpTxt", "   ");
    await helpCommands.help(msg, {});
    assert.equal(sdk.calls.sent.length, 1);
});
