// A regular user who sends a staff command gets the Not Admin Text, not silence.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as sdk from "./support/fake-sdk.mjs";
import { Database } from "../tgcloud/lib/database.js";
import handle from "../tgcloud/handlers/message.js";

const CHAT = 808;
let staff = false;

// the fake db returns a chain for every query, so stub what the handler reads
Database.registerUser = undefined;
Database.addUser = async () => {};
Database.getUser = async () => ({});
Database.saveUsername = async () => {};
Database.isAdmin = async () => staff;
Database.isUploader = async () => false;
Database.isUserBan = async () => false;

const cmd = (text) => ({
    message_id: 1,
    text,
    entities: [{ type: "bot_command", offset: 0, length: text.split(" ")[0].length }],
    chat: { id: CHAT, type: "private" },
    from: { id: 42, is_bot: false, first_name: "Ann", username: "ann" },
});
const last = () => sdk.calls.sent.at(-1);

beforeEach(() => {
    sdk.calls.sent.length = 0;
    staff = false;
});

test("a regular user gets the Not Admin Text for a staff command", async () => {
    await handle(cmd("/usage"), {});
    assert.equal(last().method, "sendMessage");
    assert.equal(last().params.chat_id, CHAT);
    assert.match(last().params.text, /ᴀᴅᴍɪɴꜱ ᴏɴʟʏ/);
});

test("the Not Admin Text can be changed in settings", async () => {
    sdk.kvStore.set("config:notAdminTxt", "<b>Nope.</b>");
    await handle(cmd("/usage"), {});
    assert.match(last().params.text, /ɴᴏᴘᴇ\./);
    sdk.kvStore.delete("config:notAdminTxt");
});

test("an unknown command from a regular user stays silent", async () => {
    await handle(cmd("/nosuchcommand"), {});
    assert.equal(sdk.calls.sent.length, 0);
});
