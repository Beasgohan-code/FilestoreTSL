// Small caps must change words only: entities, links, codes, mentions and commands keep their spelling.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { trSmallCaps } from "../tgcloud/lib/config.js";

test("plain words become small caps", () => {
    assert.equal(trSmallCaps("hello"), "ʜᴇʟʟᴏ");
    assert.equal(trSmallCaps("Hi 42!"), "ʜɪ 42!");
});

test("HTML entities survive", () => {
    assert.equal(trSmallCaps("Hi &amp; bye"), "ʜɪ &amp; ʙʏᴇ");
    assert.equal(trSmallCaps("a &lt;b&gt;"), "ᴀ &lt;ʙ&gt;");
});

test("code and pre blocks are untouched", () => {
    assert.equal(
        trSmallCaps("<code>https://t.me/x?start=ref_1</code>"),
        "<code>https://t.me/x?start=ref_1</code>",
    );
    assert.equal(trSmallCaps("<pre>ABC</pre> go"), "<pre>ABC</pre> ɢᴏ");
});

test("URLs, mentions and commands keep their spelling", () => {
    assert.equal(trSmallCaps("see https://t.me/abc"), "ꜱᴇᴇ https://t.me/abc");
    assert.equal(trSmallCaps("ask @Ann_1 now"), "ᴀꜱᴋ @Ann_1 ɴᴏᴡ");
    assert.equal(trSmallCaps("try /ban now"), "ᴛʀʏ /ban ɴᴏᴡ");
    assert.equal(trSmallCaps("and/or"), "ᴀɴᴅ/ᴏʀ");
});

test("placeholders and tags are kept", () => {
    assert.equal(trSmallCaps("a {TG:check|✅} b"), "ᴀ {TG:check|✅} ʙ");
    assert.equal(trSmallCaps("<b>Hi</b>"), "<b>ʜɪ</b>");
    assert.equal(
        trSmallCaps('<tg-emoji emoji-id="5">✅</tg-emoji> ok'),
        '<tg-emoji emoji-id="5">✅</tg-emoji> ᴏᴋ',
    );
});

test("empty input is empty", () => {
    assert.equal(trSmallCaps(""), "");
    assert.equal(trSmallCaps(null), "");
});

// The Bot API wrapper applies small caps on the way out.
import * as sdk from "./support/fake-sdk.mjs";
import { api, styleParams } from "../tgcloud/lib/helper/styledApi.js";

test("sendMessage HTML text is styled, codes and links kept", async () => {
    sdk.calls.sent.length = 0;
    await api.sendMessage({
        chat_id: 1,
        parse_mode: "HTML",
        text: "<b>Hello</b> <code>https://t.me/x?start=a</code> ok",
    });
    const sent = sdk.calls.sent.at(-1).params.text;
    assert.equal(sent, "<b>ʜᴇʟʟᴏ</b> <code>https://t.me/x?start=a</code> ᴏᴋ");
});

test("plain text without parse_mode is not changed", () => {
    const p = styleParams("sendMessage", { chat_id: 1, text: "Hello" });
    assert.equal(p.text, "Hello");
});

test("alerts and button labels are styled", () => {
    const alert = styleParams("answerCallbackQuery", { callback_query_id: "x", text: "Saved" });
    assert.equal(alert.text, "ꜱᴀᴠᴇᴅ");
    const kb = styleParams("sendMessage", {
        chat_id: 1,
        parse_mode: "HTML",
        text: "hi",
        reply_markup: { inline_keyboard: [[{ text: "Close", callback_data: "close" }]] },
    });
    assert.equal(kb.reply_markup.inline_keyboard[0][0].text, "ᴄʟᴏꜱᴇ");
    assert.equal(kb.reply_markup.inline_keyboard[0][0].callback_data, "close");
});

test("other methods pass straight through", () => {
    const params = { chat_id: 1, message_ids: [1, 2] };
    assert.equal(styleParams("deleteMessages", params), params);
});
