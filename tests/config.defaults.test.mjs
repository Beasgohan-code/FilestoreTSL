// The shipped env.js must not carry the upstream author's identity, and optional
// placeholders must not break messages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { OWNER_ID, Tutorial } from "../tgcloud/lib/env.js";
import { tutorialButton } from "../tgcloud/lib/helper/shornter.js";

const UPSTREAM_OWNER = 7225682334;
const env = readFileSync(fileURLToPath(new URL("../tgcloud/lib/env.js", import.meta.url)), "utf8");

test("the shipped owner is not the upstream author", () => {
    assert.notEqual(OWNER_ID, UPSTREAM_OWNER);
    assert.equal(OWNER_ID, 0, "0 means not set: nobody is owner until the deployer sets it");
    assert.doesNotMatch(env, /7225682334/);
});

test("the shipped tutorial link is not the upstream group", () => {
    assert.equal(Tutorial, "");
    assert.doesNotMatch(env, /2ITANi8WV204M2M1/);
});

test("an empty tutorial adds no button, so no message is sent with an empty URL", () => {
    assert.deepEqual(tutorialButton(""), []);
    assert.deepEqual(tutorialButton(undefined), []);
    assert.deepEqual(tutorialButton("javascript:alert(1)"), []);
});

test("a set https tutorial adds one button with that URL", () => {
    const [b] = tutorialButton("https://t.me/example");
    assert.equal(b.url, "https://t.me/example");
    assert.equal(tutorialButton("https://t.me/example").length, 1);
});
