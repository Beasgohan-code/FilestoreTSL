// The Mini App player: asks for large parts, falls back to small ones if refused, and plays.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const html = readFileSync(fileURLToPath(new URL("../miniapp/index.html", import.meta.url)), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const SMALL = 393216;
const LARGE = 1572864;
const TOTAL = 5 * 1024 * 1024 + 7; // not a multiple of either part size
const FILE = Buffer.alloc(TOTAL, 7);
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));

async function play({ refuseLarge }) {
    const dom = new JSDOM(
        `<!doctype html><html><body><header><h1 id="title"></h1><nav id="nav"></nav></header><main id="main"></main><div id="toast"></div></body></html>`,
        { runScripts: "outside-only", url: "https://app.example/?m=abc123" },
    );
    const w = dom.window;
    const requested = [];
    w.Telegram = {
        WebApp: {
            initDataUnsafe: {},
            ready() {}, expand() {}, setHeaderColor() {}, setBackgroundColor() {},
            onEvent() {}, openTelegramLink() {},
            BackButton: { onClick() {}, show() {}, hide() {} },
            HapticFeedback: { notificationOccurred() {} },
            Serverless: {
                call(name, input, cb) {
                    requested.push(input.size);
                    if (input.size === LARGE && refuseLarge) {
                        return setTimeout(() => cb(new Error("refused")), 0);
                    }
                    const size = input.size ?? SMALL;
                    const end = Math.min(input.offset + size, TOTAL);
                    setTimeout(() => cb(null, {
                        name: "clip.mp3",
                        mime: "audio/mpeg",
                        size: TOTAL,
                        next: end < TOTAL ? end : null,
                        data: FILE.subarray(input.offset, end).toString("base64"),
                    }), 0);
                },
            },
        },
    };
    w.URL.createObjectURL = () => "blob:test";
    w.URL.revokeObjectURL = () => {};
    w.eval(script.replace('"use strict";', ""));
    for (let i = 0; i < 100 && !w.document.querySelector("audio"); i++) await wait(20);
    return { doc: w.document, requested };
}

test("big file plays with large parts when the platform accepts them", async () => {
    const { doc, requested } = await play({ refuseLarge: false });
    assert.ok(doc.querySelector("audio"), "player shown");
    assert.equal(doc.querySelector(".error"), null);
    assert.ok(requested.every((s) => s === LARGE));
    assert.equal(requested.length, Math.ceil(TOTAL / LARGE));
});

test("if the platform refuses large parts, the file still plays with small ones", async () => {
    const { doc, requested } = await play({ refuseLarge: true });
    assert.ok(doc.querySelector("audio"), "player shown");
    assert.equal(doc.querySelector(".error"), null);
    // one refused large request, then small parts for the rest
    assert.equal(requested[0], LARGE);
    assert.ok(requested.slice(1).every((s) => s === SMALL));
    assert.equal(requested.length - 1, Math.ceil(TOTAL / SMALL));
});
