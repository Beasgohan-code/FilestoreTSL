import { kv } from "sdk";
import { api } from "../helper/styledApi.js";
import { getConfigValue, trSmallCaps } from "../config.js";
import { Database } from "../database.js";
import { OWNER_ID } from "../env.js";
import { button, markup } from "../keyboard.js";
import { getEmojiId } from "../helper/emoji.js";
import { logErrorOnly } from "../helper/errorLog.js";
import { failureKey, normalizePolicy } from "../helper/tokenPolicy.js";
import {
    FAILURE_PREFIX,
    PAGE_SIZE,
    rankOffenders,
    pageOf,
    summarize,
} from "../helper/security.js";

const MAX_SCAN_PAGES = 10; // up to 1000 counters are read per view

const esc = (v) =>
    String(v ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");

const isStaff = async (id) => id === OWNER_ID || (await Database.isAdmin(id));

const btn = (label, icon, style, action) =>
    button(trSmallCaps(label), {
        ...action,
        style,
        icon_custom_emoji_id: getEmojiId(icon),
    });

async function loadPolicy() {
    return normalizePolicy({
        expiryMinutes: await getConfigValue("tokenExpiryMinutes"),
        maxInvalid: await getConfigValue("tokenMaxInvalid"),
        blockHours: await getConfigValue("tokenBlockHours"),
    });
}

async function loadOffenders(policy) {
    const rows = [];
    let cursor;
    for (let page = 0; page < MAX_SCAN_PAGES; page++) {
        const res = await kv.entries({ prefix: FAILURE_PREFIX, limit: 100, cursor });
        rows.push(...res.entries);
        cursor = res.cursor;
        if (!cursor) break;
    }
    return rankOffenders(rows, policy.maxInvalid);
}

const expiryText = (minutes) =>
    minutes ? `${minutes} min` : "never";

function homeView(policy, list) {
    const s = summarize(list);
    const text =
        `<b>🔒 ${trSmallCaps("Security")}</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━\n` +
        `<blockquote><b>Token expiry:</b> <code>${expiryText(policy.expiryMinutes)}</code>\n` +
        `<b>Max invalid attempts:</b> <code>${policy.maxInvalid || "no limit"}</code>\n` +
        `<b>Block duration:</b> <code>${policy.blockHours} h</code></blockquote>\n` +
        `<b>Users with attempts:</b> <code>${s.users}</code>\n` +
        `<b>Blocked now:</b> <code>${s.blocked}</code>\n` +
        `<b>Total attempts:</b> <code>${s.attempts}</code>`;
    return [
        text,
        markup([
            [btn("Offenders", "settings", "primary", { callback_data: "sec_list:0" })],
            [btn("Reset counters", "cross", "danger", { callback_data: "sec_confirm" })],
            [btn("Back", "settings", "success", { callback_data: "main_settings" })],
        ]),
    ];
}

function listView(policy, list, requested) {
    const view = pageOf(list, requested);
    const lines = view.items.map(
        (o, i) =>
            `<b>${view.page * PAGE_SIZE + i + 1}.</b> <code>${esc(o.userId)}</code> — ` +
            `${o.attempts} attempt(s)${o.blocked ? " 🔒 blocked" : ""}`,
    );
    const text =
        `<b>🚫 ${trSmallCaps("Offenders")}</b>\n━━━━━━━━━━━━━━━━━━━━\n` +
        (lines.join("\n") || "<i>No attempts recorded.</i>") +
        `\n\n<b>Page:</b> <code>${view.page + 1}/${view.pages}</code>` +
        `  •  <b>Limit:</b> <code>${policy.maxInvalid || "none"}</code>`;

    const unblock = view.items.map((o) =>
        btn(`Unblock ${o.userId}`, "check", "success", { callback_data: `sec_unb:${o.userId}:${view.page}` }),
    );
    const rows = [];
    for (let i = 0; i < unblock.length; i += 2) rows.push(unblock.slice(i, i + 2));

    const nav = [];
    if (view.page > 0)
        nav.push(btn("Prev", "back", "primary", { callback_data: `sec_list:${view.page - 1}` }));
    if (view.page < view.pages - 1)
        nav.push(btn("Next", "next", "primary", { callback_data: `sec_list:${view.page + 1}` }));
    if (nav.length) rows.push(nav);
    rows.push([btn("Back", "back", "success", { callback_data: "sec_home" })]);
    return [text, markup(rows)];
}

async function show(message, [text, reply_markup]) {
    try {
        await api.editMessageText({
            chat_id: message.chat.id,
            message_id: message.message_id,
            text: trSmallCaps(text),
            parse_mode: "HTML",
            reply_markup,
        });
    } catch (e) {
        // "message is not modified" when a refresh changes nothing
        if (!String(e?.description ?? "").includes("not modified")) throw e;
    }
}

/** /security: opens the panel as a new message. */
export async function securityCommand(message) {
    const policy = await loadPolicy();
    const [text, reply_markup] = homeView(policy, await loadOffenders(policy));
    await api.sendMessage({
        chat_id: message.chat.id,
        text: trSmallCaps(text),
        parse_mode: "HTML",
        reply_markup,
    });
}

/** Handles sec_* callbacks. Returns true when handled. */
export async function handleSecurityCallback(query) {
    const data = query.data ?? "";
    if (!data.startsWith("sec_")) return false;

    const answer = (text, alert = false) =>
        api.answerCallbackQuery({
            callback_query_id: query.id,
            ...(text && { text: trSmallCaps(text), show_alert: alert }),
        });

    if (!(await isStaff(query.from.id))) return (await answer("Admins only", true), true);
    const message = query.message;
    if (!message) return (await answer("This message is too old.", true), true);

    try {
        const [action, arg, back] = data.split(":");
        const policy = await loadPolicy();

        if (action === "sec_home") {
            await answer();
            await show(message, homeView(policy, await loadOffenders(policy)));
        } else if (action === "sec_list") {
            await answer();
            await show(message, listView(policy, await loadOffenders(policy), Number(arg) || 0));
        } else if (action === "sec_unb") {
            if (!/^\d+$/.test(arg ?? "")) return (await answer("Invalid user", true), true);
            await kv.delete(failureKey(arg));
            await answer("Unblocked");
            await show(message, listView(policy, await loadOffenders(policy), Number(back) || 0));
        } else if (action === "sec_confirm") {
            await answer();
            await show(message, [
                `<b>⚠️ Reset all attempt counters?</b>\n<blockquote>Every blocked user gets a fresh start. This cannot be undone.</blockquote>`,
                markup([
                    [btn("Yes, reset", "check", "danger", { callback_data: "sec_reset" })],
                    [btn("Cancel", "cross", "success", { callback_data: "sec_home" })],
                ]),
            ]);
        } else if (action === "sec_reset") {
            const offenders = await loadOffenders(policy);
            await Promise.all(offenders.map((o) => kv.delete(failureKey(o.userId))));
            await answer("Counters reset");
            await show(message, homeView(policy, await loadOffenders(policy)));
        } else {
            await answer();
        }
    } catch (e) {
        await logErrorOnly("security", e, { actor: query.from, extra: data });
        await answer("Something went wrong", true).catch(() => {});
    }
    return true;
}
