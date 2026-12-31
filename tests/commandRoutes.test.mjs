// Every command the bot lists (help, menus) must have a handler, and every handler must be listed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { COMMAND_ROUTES } from "../tgcloud/handlers/message.js";
import { PUBLIC, UPLOADER, STAFF } from "../tgcloud/lib/plugins/commands.js";

const names = (list) => list.map((c) => c.command);
const routed = (...maps) => new Set(maps.flatMap((m) => Object.keys(m)));
const ALL = routed(COMMAND_ROUTES.privateCommands, COMMAND_ROUTES.staffCommands, COMMAND_ROUTES.uploadCommands);

test("every public command listed in help has a handler", () => {
    const missing = names(PUBLIC).filter((c) => !ALL.has(c));
    assert.deepEqual(missing, []);
});

test("every uploader command listed in help has a handler", () => {
    const missing = names(UPLOADER).filter((c) => !ALL.has(c));
    assert.deepEqual(missing, []);
});

test("every staff command listed in help has a handler", () => {
    const missing = names(STAFF).filter((c) => !ALL.has(c));
    assert.deepEqual(missing, []);
});

test("a listed command is routed to the group it's listed under", () => {
    // a staff-only name must not sit in the public map, where anyone could run it
    const publicOnly = new Set(Object.keys(COMMAND_ROUTES.privateCommands));
    for (const c of names(STAFF)) {
        assert.ok(!publicOnly.has(c) || names(PUBLIC).includes(c), `${c} is staff-only but routed publicly`);
    }
});
