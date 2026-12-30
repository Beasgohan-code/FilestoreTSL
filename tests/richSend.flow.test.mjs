// Rich sends: rich first, classic when rich fails or is too long.
// Run with: npm test
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as sdk from "./support/fake-sdk.mjs";
import { createDoc } from "../tgcloud/lib/helper/richDoc.js";
import { sendRich } from "../tgcloud/lib/helper/richSend.js";

const CHAT = 9;
const doc = () => createDoc().heading("Wallet").pairs([["Balance", "5"]], ["Field", "Amount"]);
const sent = (method) => sdk.calls.sent.filter((c) => c.method === method);

beforeEach(() => {
    sdk.calls.sent.length = 0;
    sdk.state.failRich = false;
    sdk.kvStore.clear();
});

test("sends a rich message when rich works", async () => {
    const ok = await sendRich(CHAT, doc(), { replyMarkup: { inline_keyboard: [] } });
    assert.equal(ok, true);
    assert.equal(sent("sendRichMessage").length, 1);
    assert.equal(sent("sendMessage").length, 0);
    const call = sent("sendRichMessage")[0].params;
    assert.equal(call.chat_id, CHAT);
    assert.match(call.rich_message.html, /<table bordered>/);
    assert.deepEqual(call.reply_markup, { inline_keyboard: [] });
});

test("falls back to classic HTML when rich fails", async () => {
    sdk.state.failRich = true;
    const ok = await sendRich(CHAT, doc());
    assert.equal(ok, false);
    const [classic] = sent("sendMessage");
    assert.ok(classic, "classic message sent");
    assert.equal(classic.params.parse_mode, "HTML");
    assert.ok(!/<table/.test(classic.params.text));
    assert.match(classic.params.text, /<b>Wallet<\/b>/);
});

test("very long documents skip rich and go straight to classic", async () => {
    const long = createDoc().para("x".repeat(40_000));
    assert.equal(await sendRich(CHAT, long), false);
    assert.equal(sent("sendRichMessage").length, 0);
    assert.equal(sent("sendMessage").length, 1);
});
