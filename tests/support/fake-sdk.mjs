// In-memory stand-in for the platform's `sdk` module, used only by tests.
export const kvStore = new Map();
export const cacheStore = new Map();
export const calls = { sent: [], enqueued: [] };
// Tests set the bot's status in its groups: "member" | "administrator"
export const state = { botStatus: "member", failCopy: false, failChats: [], failRich: false };

const sortedKeys = (map, prefix = "") =>
    [...map.keys()].filter((k) => k.startsWith(prefix)).sort();

export const kv = {
    async get(key) { return kvStore.has(key) ? structuredClone(kvStore.get(key)) : null; },
    async set(key, value) { kvStore.set(key, structuredClone(value)); return true; },
    async delete(key) { return kvStore.delete(key); },
    async incr(key, delta = 1) { const n = (kvStore.get(key) ?? 0) + delta; kvStore.set(key, n); return n; },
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
        if (method === "sendRichMessage") {
            return async (params) => {
                calls.sent.push({ method, params });
                if (state.failRich) throw Object.assign(new Error("rich not supported"), { description: "rich not supported" });
                return { message_id: 77 };
            };
        }
        if (method === "copyMessage") {
            return async (params) => {
                calls.sent.push({ method, params });
                if (state.failCopy || state.failChats.includes(params.chat_id)) throw Object.assign(new Error("chat not found"), { description: "chat not found" });
                return { message_id: 900 + calls.sent.length };
            };
        }
        return async (params) => { calls.sent.push({ method, params }); return { message_id: 42 }; };
    },
});

export class EndpointError extends Error {}
export class BotApiError extends Error {}
export class TaskError extends Error {}
// chainable stub: any query returns itself (the tests don't read the database)
const chain = new Proxy(function () {}, {
    get(_t, prop) { return prop === "then" ? undefined : chain; },
    apply() { return chain; },
});
export const db = chain;
export const fetch = globalThis.fetch;
export const FormData = globalThis.FormData;
export class InputFile {}
