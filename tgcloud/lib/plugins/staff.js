// Staff and owner commands: bans, usage, auto-batch switch, credit admin, auto-forward.
import { kv } from "sdk";
import { api } from "../helper/styledApi.js";
import { Database } from "../database.js";
import { getConfigValue, setConfig, trSmallCaps } from "../config.js";
import { OWNER_ID } from "../env.js";
import { button, markup } from "../keyboard.js";
import { changeFormat, getEmojiId } from "../helper/emoji.js";
import { logErrorOnly } from "../helper/errorLog.js";
import {
    parseIdList,
    parseSwitch,
    parseMessageRef,
    parseChannelId,
} from "../helper/commandArgs.js";
import { topHolders, creditTotals } from "../helper/credits.js";
import { createDoc } from "../helper/richDoc.js";
import { readStats, clearBypassStats } from "../helper/stats.js";
import { sendRich } from "../helper/richSend.js";

const MAX_FORWARD = 50; // every copy is one API call, so keep a run short
const MAX_CREDITS = 10_000_000;

const fmt = (text) => trSmallCaps(changeFormat(text));
const esc = (v) =>
    String(v ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");

const send = (chatId, text, rows) =>
    api.sendMessage({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
        ...(rows && { reply_markup: markup(rows) }),
    });

const reply = (message, text) => send(message.chat.id, fmt(text));
const usage = (message, text) =>
    send(
        message.chat.id,
        `<b>${trSmallCaps("Usage")}</b>\n<code>${esc(text)}</code>`,
    );
// everything after the command name, e.g. "1 2 3"
const rest = (message) => message.text.trim().split(/\s+/).slice(1).join(" ");
const args = (message) => message.text.trim().split(/\s+/).slice(1);
const isProtected = async (id) =>
    id === OWNER_ID || (await Database.isAdmin(id));

// ------------------------------------------------------------ bans
async function ban(message) {
    const { ids, invalid } = parseIdList(rest(message));
    if (!ids.length)
        return usage(message, "/ban user_id [user_id …]");

    const done = [];
    const protectedIds = [];
    for (const id of ids) {
        if (await isProtected(id)) {
            protectedIds.push(id);
            continue;
        }
        await Database.addUser(id);
        await Database.updateBan(id, true);
        done.push(id);
    }
    await reply(
        message,
        `{TG:lock|🔒} <b>Banned ${done.length} user(s).</b>` +
            (protectedIds.length
                ? `\nSkipped admins: <code>${protectedIds.join(" ")}</code>`
                : "") +
            (invalid.length
                ? `\nNot IDs: <code>${esc(invalid.join(" "))}</code>`
                : ""),
    );
}

async function unban(message) {
    const { ids, invalid } = parseIdList(rest(message));
    if (!ids.length)
        return usage(message, "/unban user_id [user_id …]");

    let count = 0;
    for (const id of ids) {
        if (!(await Database.presentUser(id))) continue;
        await Database.updateBan(id, false);
        count++;
    }
    await reply(
        message,
        `{TG:check|✅} <b>Unbanned ${count} user(s).</b>` +
            (invalid.length
                ? `\nNot IDs: <code>${esc(invalid.join(" "))}</code>`
                : ""),
    );
}

// ------------------------------------------------------------ usage
// Serverless has no CPU or RAM counters, so this reports bot data instead.
async function usageStats(message) {
    const [total, premium, admins, uploaders, channels] = await Promise.all([
        Database.countUsers(),
        Database.allPremiums(),
        Database.allAdmins(),
        Database.allUploaders(),
        Database.allChannels(),
    ]);
    const doc = createDoc()
        .heading("📊 Bot usage", 2)
        .pairs(
            [
                ["Users", String(total)],
                ["Premium", String(premium.length)],
                ["Admins", String(admins.length)],
                ["Uploaders", String(uploaders.length)],
                ["Channels", String(channels.length)],
            ],
            ["Metric", "Count"],
        )
        .para("The serverless runtime doesn't expose CPU or RAM counters, so this shows bot data.");
    await sendRich(message.chat.id, doc);
}

// ------------------------------------------------------------ auto-batch switch
async function autobatch(message) {
    const choice = parseSwitch(rest(message));
    if (choice === null) return usage(message, "/autobatch on | off | status");
    if (choice !== "status") await setConfig("autoBatch", choice ? "on" : "off");

    const on = Boolean(await getConfigValue("autoBatch"));
    const window = Number(await getConfigValue("autoBatchWindow")) || 60;
    const min = Number(await getConfigValue("autoBatchMin")) || 2;
    await reply(
        message,
        `<b>Auto Batch:</b> ${on ? "🟢 on" : "🔴 off"}\n` +
            `<b>Window:</b> <code>${window}s</code>  •  <b>Min files:</b> <code>${min}</code>`,
    );
}

// ------------------------------------------------------------ credit admin
const CREDIT_ACTIONS = {
    addcredit: { usage: "/addcredit user_id amount", min: 1 },
    removecredit: { usage: "/removecredit user_id amount", min: 1 },
    setcredit: { usage: "/setcredit user_id amount", min: 0 },
};

async function adjustCredits(message, command) {
    const spec = CREDIT_ACTIONS[command];
    const [rawId, rawAmount] = args(message);
    const { ids } = parseIdList(rawId ?? "");
    const amount = /^\d+$/.test(rawAmount ?? "") ? Number(rawAmount) : null;
    if (!ids.length || amount === null || amount < spec.min || amount > MAX_CREDITS)
        return usage(message, spec.usage);

    const userId = ids[0];
    if (command === "addcredit") {
        await Database.addUser(userId);
        await Database.addCredits(userId, amount);
    } else if (command === "removecredit") {
        await Database.removeCredits(userId, amount);
    } else {
        await Database.setCredits(userId, amount);
    }

    const user = await Database.getUser(userId);
    await api
        .sendMessage({
            chat_id: userId,
            parse_mode: "HTML",
            text: fmt(
                `<b>{TG:wallet|🪙} Your credit balance changed</b>\n<blockquote>Balance ➜ <code>${user.credits}</code></blockquote>`,
            ),
        })
        .catch(() => {}); // the user may have blocked the bot

    await reply(
        message,
        `{TG:check|✅} <b>Done.</b> <code>${userId}</code> now has <code>${user.credits}</code> credits.`,
    );
}

async function creditStats(message) {
    const t = creditTotals(await Database.allUsers());
    const doc = createDoc()
        .heading("📈 Credit stats", 2)
        .pairs(
            [
                ["Holders", String(t.holders)],
                ["Balance in circulation", String(t.balance)],
                ["Ever earned", String(t.earned)],
                ["Spent", String(t.spent)],
            ],
            ["Metric", "Count"],
        );
    await sendRich(message.chat.id, doc);
}

async function listCredits(message) {
    const top = topHolders(await Database.allUsers(), 10);
    const doc = createDoc().heading("🏆 Top credit holders", 2);
    if (top.length) {
        doc.pairs(
            top.map((u, i) => [`${i + 1}. ${u.id}`, String(u.credits)]),
            ["User ID", "Credits"],
        );
    } else {
        doc.para("No one has credits yet.");
    }
    await sendRich(message.chat.id, doc);
}

// ------------------------------------------------------------ auto-forward
async function setForward(message) {
    const [rawSource, rawTarget] = args(message);
    const source = rawSource === "0" ? "0" : parseChannelId(rawSource);
    const target = rawTarget === "0" ? "0" : parseChannelId(rawTarget);
    if (!source || !target)
        return usage(
            message,
            "/set_forward_config source_id destination_id  (0 turns it off)",
        );
    await setConfig("forwardSource", String(source));
    await setConfig("forwardTarget", String(target));
    await reply(
        message,
        `{TG:check|✅} <b>Forwarding set.</b>\nSource ➜ <code>${source}</code>\nDestination ➜ <code>${target}</code>`,
    );
}

// Copies a range of old posts. Accepts ids or t.me links.
async function forwardOld(message) {
    const [a, b] = args(message);
    const first = parseMessageRef(a ?? "");
    const last = b ? parseMessageRef(b) : first;
    if (!first || !last)
        return usage(message, "/forward_old start end  (ids or post links)");
    if (last < first) return reply(message, "Start must be before the end.");
    if (last - first + 1 > MAX_FORWARD)
        return reply(message, `Copy at most ${MAX_FORWARD} posts at a time.`);

    const source = Number(await getConfigValue("forwardSource"));
    const target = Number(await getConfigValue("forwardTarget"));
    if (!source || !target)
        return reply(message, "Set the channels with /set_forward_config first.");

    let copied = 0;
    let missing = 0;
    let stoppedAt = null;
    for (let id = first; id <= last; id++) {
        try {
            await api.copyMessage({
                chat_id: target,
                from_chat_id: source,
                message_id: id,
            });
            copied++;
        } catch (e) {
            if (e.parameters?.retry_after) {
                stoppedAt = id;
                break;
            }
            missing++; // deleted or not visible to the bot
        }
    }

    await reply(
        message,
        `{TG:check|✅} <b>Copied ${copied} post(s).</b>` +
            (missing ? `\nSkipped ${missing} missing.` : "") +
            (stoppedAt
                ? `\n⚠️ Rate limited at <code>${stoppedAt}</code>. Run again from there.`
                : ""),
    );
}

// ------------------------------------------------------------ registry
const wrap = (fn) => (message) =>
    fn(message).catch(async (e) => {
        await logErrorOnly("staffCommand", e, { actor: message.from });
        await reply(message, "{TG:cross|❌} Something went wrong.");
    });

// the owner only, not admins
const ownerOnly = (fn) => (message) =>
    message.from.id === OWNER_ID
        ? fn(message)
        : reply(message, "{TG:lock|🔒} Only the owner can use this.");

// ------------------------------------------------------------ shortener / bypass
async function shortStats(message) {
    const arg = rest(message).trim().toLowerCase();
    if (arg === "clear") {
        await clearBypassStats();
        return sendRich(
            message.chat.id,
            createDoc().heading("🧹 Bypass stats cleared", 2).para("Shortener totals were kept."),
        );
    }
    if (arg) return usage(message, "/shortstats [clear]");

    const s = await readStats();
    const doc = createDoc()
        .heading("🛡 Shortener & bypass", 2)
        .pairs(
            [
                ["Shortener completed", String(s.shortDone)],
                ["Bypass attempts", String(s.bypassTotal)],
                ["Users blocked", String(s.bypassBlocked)],
            ],
        )
        .heading("Attempts by reason", 3)
        .pairs(
            [
                ["Invalid or reused token", String(s.reasons.invalid)],
                ["Token of another user", String(s.reasons.foreign)],
                ["Used too fast", String(s.reasons.fast)],
                ["Other", String(s.reasons.other)],
            ],
        );
    await sendRich(message.chat.id, doc);
}

export const staffToolCommands = {
    ban: wrap(ban),
    unban: wrap(unban),
    usage: wrap(usageStats),
    autobatch: wrap(autobatch),
    addcredit: wrap((m) => adjustCredits(m, "addcredit")),
    removecredit: wrap((m) => adjustCredits(m, "removecredit")),
    setcredit: wrap((m) => adjustCredits(m, "setcredit")),
    creditstats: wrap(creditStats),
    shortstats: wrap(shortStats),
    listcredits: wrap(listCredits),
    set_forward_config: ownerOnly(wrap(setForward)),
    forward_old: ownerOnly(wrap(forwardOld)),
};
