// A shortener token pays out once, even if two requests carry it at the same time.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as sdk from "./support/fake-sdk.mjs";
import { Database } from "../tgcloud/lib/database.js";
import { tokenSystem } from "../tgcloud/lib/helper/shornter.js";

const USER = 9001;
const token = () => ({
    tokenId: "tok1",
    userId: USER,
    referLink: "ref",
    timeUse: 0,
    // older than the 70 s bypass window, newer than the expiry
    createdAt: new Date(Date.now() - 120_000),
});
const message = { message_id: 1, chat: { id: USER, type: "private" }, from: { id: USER, is_bot: false, first_name: "A" }, text: "" };
const tempMsg = { message_id: 2, chat: { id: USER, type: "private" } };

let credits = 0;
let claimed = false;

beforeEach(() => {
    sdk.kvStore.clear();
    sdk.kvStore.set("config:shortenerMode", "credit");
    sdk.kvStore.set("config:shortenerCredits", 3);
    credits = 0;
    claimed = false;
    Database.getToken = async () => token();
    // the first claim wins; the second finds the token already gone
    Database.claimToken = async () => {
        if (claimed) return false;
        claimed = true;
        return true;
    };
    Database.addCredits = async (_id, amount) => { credits += amount; };
});

test("the first request with a token is paid", async () => {
    await tokenSystem(message, "tk:tok1", tempMsg);
    assert.equal(credits, 3);
});

test("a second request with the same token is not paid again", async () => {
    await tokenSystem(message, "tk:tok1", tempMsg);
    await tokenSystem(message, "tk:tok1", tempMsg);
    assert.equal(credits, 3);
});
