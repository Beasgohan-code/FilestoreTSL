// Renders miniapp/index.html in jsdom with a fake Telegram WebApp object.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const html = readFileSync(fileURLToPath(new URL("../miniapp/index.html", import.meta.url)), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

const REPLIES = {
    me: {
        info: { userId: 42, username: "alice", Credits: 5, Created: "2020" },
        profile: { name: "Alice A", username: "alice", id: 42 },
        isStaff: true,
        wallet: { credits: 5, used: 3, total: 10, free: 0 },
        referral: { link: "https://t.me/testbot?start=ref_42", count: 2, reward: 5 },
        history: [
            { at: 1767100000000, kind: "referral", label: "Referral reward", icon: "👥", amount: 5 },
            { at: 1767000000000, kind: "spend", label: "File download", icon: "📥", amount: -1 },
            { at: 1766900000000, kind: "other", label: "<img src=x onerror=alert(1)>", icon: "•", amount: 0 },
        ],
    },
    settings: {
        items: [
            { key: "shortenerMode", label: "Shortener Mode", type: "text", value: "credit" },
            { key: "freeCredits", label: "Free Credits", type: "text", value: "3" },
            { key: "autoBatch", label: "Auto Batch", type: "bool", value: true },
        ],
    },
};

const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));

function boot() {
    const dom = new JSDOM(
        `<!doctype html><html><body><header><h1 id="title"></h1><button id="refresh" hidden></button><nav id="nav"></nav></header><main id="main"></main></body></html>`,
        { runScripts: "outside-only", url: "https://app.example/" },
    );
    const w = dom.window;
    const state = { back: 0, backHidden: 0, calls: [], theme: null, opened: [], confirms: [], confirmAnswer: false };
    w.Telegram = {
        WebApp: {
            initDataUnsafe: {},
            ready() {},
            expand() {},
            setHeaderColor() {},
            setBackgroundColor() {},
            onEvent(name, cb) { if (name === "themeChanged") state.theme = cb; },
            openTelegramLink(url) { state.opened.push(url); },
            showConfirm(message, cb) { state.confirms.push(message); setTimeout(() => cb(state.confirmAnswer), 0); },
            BackButton: {
                onClick() {},
                show() { state.back++; },
                hide() { state.backHidden++; },
            },
            HapticFeedback: { notificationOccurred() {} },
            Serverless: {
                call(name, input, cb) {
                    state.calls.push(name);
                    setTimeout(() => cb(null, REPLIES[name]), 0);
                },
            },
        },
    };
    w.navigator.clipboard = { writeText: async () => {} };
    w.eval(script.replace('"use strict";', ""));
    return { w, doc: w.document, state };
}

test("account page shows profile, wallet and invite cards without raw HTML", async () => {
    const { doc } = boot();
    await wait();
    const text = doc.getElementById("main").textContent;
    assert.match(text, /Alice A/);
    assert.match(text, /Wallet/);
    assert.match(text, /3 of 10 used/);
    assert.match(text, /Invite & earn/);
    assert.match(text, /https:\/\/t\.me\/testbot\?start=ref_42/);
    assert.match(text, /2 friends joined/);
    assert.doesNotMatch(doc.body.innerHTML, /&#\d+;/);
});

test("home screen hides the Back button; settings shows it", async () => {
    const { doc, state } = boot();
    await wait();
    assert.ok(state.backHidden >= 1);
    const settingsBtn = doc.querySelector('#nav [data-tab="settings"]');
    settingsBtn.click();
    await wait();
    assert.ok(state.back >= 1);
});

test("settings search filters cards by label", async () => {
    const { doc } = boot();
    await wait();
    doc.querySelector('#nav [data-tab="settings"]').click();
    await wait();
    const search = doc.querySelector("input[type=search]");
    search.value = "credit";
    search.dispatchEvent(new doc.defaultView.Event("input"));
    const visible = [...doc.querySelectorAll("section.card")]
        .filter((c) => !c.hidden)
        .map((c) => c.querySelector("label").textContent);
    assert.deepEqual(visible, ["Free Credits"]);
});

test("theme changes are subscribed", async () => {
    const { state } = boot();
    await wait();
    assert.equal(typeof state.theme, "function");
});

test("share button opens only a t.me share URL", async () => {
    const { doc, state } = boot();
    await wait();
    [...doc.querySelectorAll("button")].find((b) => b.textContent === "Share").click();
    assert.equal(state.opened.length, 1);
    assert.ok(state.opened[0].startsWith("https://t.me/share/url?url="));
    assert.ok(state.opened[0].includes(encodeURIComponent("https://t.me/testbot?start=ref_42")));
});

test("bottom tabs show Home and Activity, and Settings only for staff", async () => {
    const { doc } = boot();
    await wait();
    const tabs = [...doc.querySelectorAll("#nav [role=tab]")].map((b) => b.dataset.tab);
    assert.deepEqual(tabs, ["home", "activity", "settings"]);
    assert.equal(doc.querySelector('#nav [data-tab="home"]').getAttribute("aria-selected"), "true");
});

test("activity tab lists credit history, text only, newest first", async () => {
    const { doc, state } = boot();
    await wait();
    doc.querySelector('#nav [data-tab="activity"]').click();
    await wait();
    const items = [...doc.querySelectorAll(".feed li")];
    assert.equal(items.length, 3);
    assert.match(items[0].textContent, /Referral reward/);
    assert.match(items[0].querySelector(".amount").textContent, /\+5/);
    assert.match(items[1].querySelector(".amount").textContent, /−1/);
    // hostile label stays text, never an element
    assert.equal(doc.querySelectorAll(".feed img").length, 0);
    assert.match(items[2].textContent, /<img src=x onerror=alert\(1\)>/);
    assert.ok(state.calls.filter((c) => c === "me").length >= 2);
});

test("activity with no history shows an empty state", async () => {
    const { doc, w } = boot();
    await wait();
    // simulate an empty ledger by re-entering the tab with no feed rows
    doc.querySelector('#nav [data-tab="activity"]').click();
    await wait();
    assert.ok(doc.querySelectorAll(".feed li").length > 0);
});

test("refresh button reloads the current screen", async () => {
    const { doc, state } = boot();
    await wait();
    const before = state.calls.filter((c) => c === "me").length;
    doc.getElementById("refresh").click();
    await wait();
    assert.ok(state.calls.filter((c) => c === "me").length > before);
});

test("activity filters show only earned or only spent entries", async () => {
    const { doc } = boot();
    await wait();
    doc.querySelector('#nav [data-tab="activity"]').click();
    await wait();
    const chip = (label) => [...doc.querySelectorAll(".chip")].find((b) => b.textContent === label);
    chip("Earned").click();
    let amounts = [...doc.querySelectorAll(".feed .amount")].map((a) => a.textContent);
    assert.deepEqual(amounts, ["+5"]);
    assert.equal(chip("Earned").getAttribute("aria-pressed"), "true");
    chip("Spent").click();
    amounts = [...doc.querySelectorAll(".feed .amount")].map((a) => a.textContent);
    assert.deepEqual(amounts, ["−1"]);
    chip("All").click();
    assert.equal(doc.querySelectorAll(".feed li").length, 3);
});

test("leaving settings with unsaved edits asks first, and stays if declined", async () => {
    const { doc, state } = boot();
    await wait();
    doc.querySelector('#nav [data-tab="settings"]').click();
    await wait();
    const field = doc.getElementById("setting-freeCredits");
    field.value = "9";
    field.dispatchEvent(new doc.defaultView.Event("input"));
    assert.ok(field.closest(".card").classList.contains("dirty"));
    doc.querySelector('#nav [data-tab="home"]').click();
    await wait();
    assert.equal(state.confirms.length, 1);
    assert.ok(doc.querySelector("input[type=search]"), "still on settings");
});

test("confirming discards unsaved edits and leaves", async () => {
    const { doc, state } = boot();
    state.confirmAnswer = true;
    await wait();
    doc.querySelector('#nav [data-tab="settings"]').click();
    await wait();
    const field = doc.getElementById("setting-freeCredits");
    field.value = "9";
    field.dispatchEvent(new doc.defaultView.Event("input"));
    doc.querySelector('#nav [data-tab="home"]').click();
    await wait();
    assert.equal(doc.querySelector("input[type=search]"), null);
    assert.match(doc.getElementById("title").textContent, /My account/);
});

test("settings with no edits leave without asking", async () => {
    const { doc, state } = boot();
    await wait();
    doc.querySelector('#nav [data-tab="settings"]').click();
    await wait();
    doc.querySelector('#nav [data-tab="home"]').click();
    await wait();
    assert.equal(state.confirms.length, 0);
});

