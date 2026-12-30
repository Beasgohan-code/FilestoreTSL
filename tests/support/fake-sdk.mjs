// In-memory stand-in for the platform's `sdk` module, used only by tests.
export const kvStore = new Map();
export const cacheStore = new Map();
export const calls = { sent: [], enqueued: [] };
// Tests set the bot's status in its groups: "member" | "administrator"
export const state = { botStatus: "member" };

const sortedKeys = (map, prefix = "") =>
    [...map.keys()].filter((k) => k.startsWith(prefix)).sort();

export const kv = {
    async get(key) { return kvStore.has(key) ? structuredClone(kvStore.get(key)) : null; },
    async set(key, value) { kvStore.set(key, structuredClone(value)); return true; },
    async delete(key) { return kvStore.delete(key); },
    async entries({ prefix = "", limit = 100, cursor } = {}) {
        const keys = sortedKeys(kvStore, prefix);
        const start = cursor ? Number(cursor) : 0;
        const page = keys.slice(start, start + limit);
        const next = start + limit < keys.length ? String(start + limit) : null;
        return { entries: page.map((k) => [k, structuredClone(kvStore.get(k))]), cursor: next };
    },
};

export const cache = {
    async get(key) { return cacheStore.has(key) ? cacheStore.get(key) : null; },
    async add(key, value) { if (cacheStore.has(key)) return false; cacheStore.set(key, value); return true; },
    async set(key, value) { cacheStore.set(key, value); return true; },
};

export const tasks = {
    async enqueue(name, input, opts = {}) { calls.enqueued.push({ name, input, opts }); return { id: "t" }; },
};

export const api = new Proxy({}, {
    get(_t, method) {
        if (method === "getMe") return async () => ({ id: 1, username: "testbot" });
        if (method === "getChatMember") return async () => ({ status: state.botStatus });
        return async (params) => { calls.sent.push({ method, params }); return { message_id: 42 }; };
    },
});

export class EndpointError extends Error {}
export class BotApiError extends Error {}
export class TaskError extends Error {}
export const db = {};
export const fetch = globalThis.fetch;
export const FormData = globalThis.FormData;
export class InputFile {}
