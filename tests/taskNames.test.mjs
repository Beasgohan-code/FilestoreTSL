// Every task the code enqueues must have a module in tgcloud/tasks with that exact name.
// A mismatch fails silently at runtime (the work never runs), so this checks it up front.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, basename, extname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../tgcloud", import.meta.url));

function walk(dir, out = []) {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p, out);
        else if (extname(p) === ".js") out.push(p);
    }
    return out;
}

test("every enqueued task has a matching file in tgcloud/tasks", () => {
    const files = walk(ROOT);
    const taskFiles = new Set(
        files
            .filter((p) => relative(ROOT, p).startsWith("tasks" + "/"))
            .map((p) => basename(p, ".js")),
    );
    const enqueued = new Map();
    for (const p of files) {
        const src = readFileSync(p, "utf8");
        for (const m of src.matchAll(/enqueue\(\s*["']([A-Za-z_]+)["']/g)) {
            enqueued.set(m[1], [...(enqueued.get(m[1]) ?? []), relative(ROOT, p)]);
        }
    }
    assert.ok(enqueued.size > 0, "found enqueue calls");
    const missing = [...enqueued].filter(([name]) => !taskFiles.has(name));
    assert.deepEqual(missing, [], "enqueued names without a task file");
});
