// Every deployed module must at least load (catches import and top-level errors).
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join, relative } from "node:path";

const root = fileURLToPath(new URL("../tgcloud/", import.meta.url));
function walk(dir) {
    return readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        return statSync(full).isDirectory() ? walk(full) : full.endsWith(".js") ? [full] : [];
    });
}

for (const file of walk(root)) {
    const name = relative(root, file);
    test(`loads ${name}`, async () => {
        await import(pathToFileURL(file).href);
        assert.ok(true);
    });
}
