// /credits → Transactions: the last movements as a table, and the guard on premium callbacks.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as sdk from "./support/fake-sdk.mjs";
import { Database } from "../tgcloud/lib/database.js";
import { historyPairs } from "../tgcloud/lib/helper/ledger.js";
import { handlePremiumCallback } from "../tgcloud/lib/plugins/premium.js";

beforeEach(() => {
    sdk.calls.sent.length = 0;
    sdk.kvStore.clear();
});

test("history rows show the sign and the kind, newest first", () => {
    const rows = historyPairs([
        { at: Date.UTC(2026, 11, 30, 10, 0), kind: "spend", label: "File download", icon: "📥", amount: -2 },
        { at: Date.UTC(2026, 11, 29, 10, 0), kind: "credit", label: "Credits added", icon: "＋", amount: 5 },
        { at: Date.UTC(2026, 11, 28, 10, 0), kind: "set", label: "Balance set by staff", icon: "✏️", amount: 0 },
    ]);
    assert.equal(rows.length, 3);
    assert.match(rows[0][0], /File download$/);
    assert.equal(rows[0][1], "−2");
    assert.equal(rows[1][1], "+5");
    assert.equal(rows[2][1], "0");
    assert.match(rows[1][0], /IST/);
});

test("Transactions sends a table of the user's last movements", async () => {
    Database.getLedger = async (id) => {
        assert.equal(id, 5);
        return [{ at: Date.UTC(2026, 11, 30, 10, 0), kind: "credit", label: "Credits added", icon: "＋", amount: 5 }];
    };
    const handled = await handlePremiumCallback({
        id: "q1",
        data: "crd_history",
        from: { id: 5, first_name: "Ann" },
        message: { message_id: 9, chat: { id: 77, type: "private" } },
    });
    assert.equal(handled, true);
    const sent = sdk.calls.sent.filter((c) => /sendRichMessage|sendMessage/.test(c.method));
    assert.equal(sent.length, 1);
    const body = JSON.stringify(sent[0].params);
    assert.match(body, /ᴛʀᴀɴꜱᴀᴄᴛɪᴏɴꜱ/);
    assert.match(body, /\+5/);
});

test("a user with no movements sees a plain empty note", async () => {
    Database.getLedger = async () => [];
    await handlePremiumCallback({
        id: "q2",
        data: "crd_history",
        from: { id: 5, first_name: "Ann" },
        message: { message_id: 9, chat: { id: 77, type: "private" } },
    });
    const body = JSON.stringify(sdk.calls.sent.at(-1).params);
    assert.match(body, /ɴᴏ ᴛʀᴀɴꜱᴀᴄᴛɪᴏɴꜱ ʏᴇᴛ/);
});

test("unknown callback data is not claimed by the premium handler", async () => {
    const handled = await handlePremiumCallback({
        id: "q3",
        data: "zzz_unknown",
        from: { id: 5, first_name: "Ann" },
        message: { message_id: 9, chat: { id: 77, type: "private" } },
    });
    assert.equal(handled, false);
});
