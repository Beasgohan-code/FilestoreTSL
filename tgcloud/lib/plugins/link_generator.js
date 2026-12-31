import { kv, tasks } from "sdk";
import { api } from "../helper/styledApi.js";
import { getConfigValue, trSmallCaps } from "../config.js";
import { button, markup } from "../keyboard.js";
import { changeFormat, getEmojiId } from "../helper/emoji.js";
import { createPayload } from "../helper/links.js";
import { logErrorOnly } from "../helper/errorLog.js";
import { getBotUsername } from "../env.js";
import {
    candidateOrder,
    dbPool,
    parseChannelIds,
    routeIndex,
} from "../helper/dbRouting.js";

export const WAIT_SECONDS = 120;
const MAX_BATCH = 100; // same limit as the file sender
const MAX_FLINK = 40; // every file needs its own API calls

export const stateKey = (userId) => `link:${userId}`;
const fmt = (text) => changeFormat(text);

const btn = (label, icon, style, action) =>
    button(trSmallCaps(label), {
        ...action,
        style,
        icon_custom_emoji_id: getEmojiId(icon),
    });
const closeRow = () => [
    btn("Close", "cross", "danger", { callback_data: "close" }),
];
const cancelRows = () => [
    [btn("Cancel", "cross", "danger", { callback_data: "ln_cancel" })],
];

const send = (chatId, text, rows) =>
    api.sendMessage({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
        ...(rows && { reply_markup: markup(rows) }),
    });

const edit = (chatId, messageId, text, rows) =>
    api.editMessageText({
        chat_id: chatId,
        message_id: messageId,
        text,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
        ...(rows && { reply_markup: markup(rows) }),
    });

const remove = (chatId, messageId) =>
    api
        .deleteMessage({ chat_id: chatId, message_id: messageId })
        .catch(() => {});

export const errorText = (reason) =>
    fmt(
        `<b>{TG:cross|❌} ${trSmallCaps("Error")}</b>\n\n<blockquote>${reason}</blockquote>`,
    );

const WRONG_POST = trSmallCaps("That post is not from an allowed channel.");

// ------------------------------------------------------------ finding posts
const LINK_RE =
    /(?:https?:\/\/)?(?:t|telegram)\.me\/(c\/(\d+)|[A-Za-z]\w+)\/(?:\d+\/)?(\d+)/g;

async function getSource() {
    const main = Number(await getConfigValue("dbChannel"));
    const multi = Boolean(await getConfigValue("multiChannel"));
    return main || multi ? { main, multi } : null;
}

// a post is { channel, id }; null means it can't be used
async function allowed(channel, id, source) {
    if (!channel) return null;
    if (channel === source.main) return { channel, id };
    if (!source.multi) return null;
    const me = await api.getMe();
    const member = await api
        .getChatMember({ chat_id: channel, user_id: me.id })
        .catch(() => null);
    return member?.status === "administrator" ? { channel, id } : null;
}

async function postsFromText(text = "", source) {
    const posts = [];
    for (const [, name, privateId, msgId] of text.matchAll(LINK_RE)) {
        const channel = privateId
            ? Number(`-100${privateId}`)
            : (await api.getChat({ chat_id: `@${name}` }).catch(() => null))
                  ?.id;
        posts.push(await allowed(channel, Number(msgId), source));
    }
    return posts;
}

async function postFromMessage(message, source) {
    const origin = message.forward_origin;
    if (origin) {
        return origin.type === "channel"
            ? allowed(origin.chat.id, origin.message_id, source)
            : null;
    }
    return (await postsFromText(message.text, source))[0] ?? null;
}

// ------------------------------------------------------------ building links
async function buildLink(channel, ids, direct) {
    const payload = await createPayload(channel, ids[0], ids.at(-1), direct);
    return `https://t.me/${await getBotUsername()}?start=${payload}`;
}

async function sendLinks(chatId, ids, channel) {
    const [normal, short] = await Promise.all([
        buildLink(channel, ids, true),
        buildLink(channel, ids, false),
    ]);
    const count = ids.length === 2 ? ids[1] - ids[0] + 1 : 1;

    const row = (label, url) => [
        btn(label, "link", "primary", { url }),
        btn("Copy", "check", "success", { copy_text: { text: url } }),
    ];

    await send(
        chatId,
        fmt(`<b>{TG:check|✅} ${trSmallCaps("Your links are ready")}</b>
{LINE}
<b>{TG:stats|📊} ${trSmallCaps("Posts")} ➜</b> <code>${count}</code>

<b>{TG:link|🔗} ${trSmallCaps("Normal link")}</b>
<blockquote><code>${normal}</code></blockquote>
<b>{TG:gift|🎁} ${trSmallCaps("Shortener link")}</b>
<blockquote><code>${short}</code></blockquote>`),
        [row("Normal", normal), row("Shortener", short), closeRow()],
    );
}

// ------------------------------------------------------------ format links
function resolution(text) {
    const match = text.match(/(?<![0-9a-z])(\d{3,4})p(?![0-9a-z])/i);
    if (match) return `${match[1]}p`;
    return /hdrip/i.test(text) ? "HDRip" : "Other";
}

const rank = (res) =>
    res === "HDRip" ? 1e5 : res === "Other" ? 1e6 : parseInt(res, 10);

// The Bot API can't read old posts, but forwarding one returns its contents
async function readPosts(chatId, ids, channel) {
    const posts = [];
    const copies = [];
    try {
        for (const id of ids) {
            try {
                const msg = await api.forwardMessage({
                    chat_id: chatId,
                    from_chat_id: channel,
                    message_id: id,
                    disable_notification: true,
                });
                copies.push(msg.message_id);
                const file = msg.video || msg.document || msg.audio;
                const name = msg.caption || file?.file_name || msg.text || "";
                posts.push({ id, res: resolution(name) });
            } catch (e) {
                if (e.parameters?.retry_after) throw e; // flood limit: stop
                console.warn("Skipped post", id, e.description);
            }
        }
    } finally {
        if (copies.length) {
            await api
                .deleteMessages({ chat_id: chatId, message_ids: copies })
                .catch(() => {});
        }
    }
    return posts;
}

async function sendFormatted(chatId, first, last, channel) {
    if (last - first + 1 > MAX_FLINK) {
        return send(
            chatId,
            errorText(`Send at most ${MAX_FLINK} posts at a time.`),
        );
    }

    const wait = await send(
        chatId,
        fmt(`<b>{TG:search|🔍} ${trSmallCaps("Reading your files")}...</b>`),
    );
    const ids = Array.from({ length: last - first + 1 }, (_, i) => first + i);
    const posts = await readPosts(chatId, ids, channel);
    if (!posts.length) {
        return edit(
            chatId,
            wait.message_id,
            errorText("No readable posts in that range."),
            [closeRow()],
        );
    }

    // neighbouring files with the same resolution share one link
    const groups = [];
    for (const post of posts) {
        const current = groups.at(-1);
        if (current?.res === post.res) current.ids.push(post.id);
        else groups.push({ res: post.res, ids: [post.id] });
    }
    groups.sort((a, b) => rank(a.res) - rank(b.res));

    const links = await Promise.all(
        groups.map(async ({ res, ids: g }) => ({
            res,
            url: await buildLink(channel, g, false),
        })),
    );

    const lines = links.map((l) => `#p ${l.res} - ${l.url}`);
    const joined = [];
    for (let i = 0; i < lines.length; i += 3)
        joined.push(lines.slice(i, i + 3).join(" && "));
    const block = joined.join("\n");

    const buttons = links
        .slice(0, 30)
        .map((l) => button(l.res, { url: l.url, style: "primary" }));
    const rows = [];
    for (let i = 0; i < buttons.length; i += 3)
        rows.push(buttons.slice(i, i + 3));
    rows.push(closeRow());

    const summary = [...new Set(links.map((l) => l.res))]
        .map((res) => `${res} × ${links.filter((l) => l.res === res).length}`)
        .join("  •  ");

    await edit(
        chatId,
        wait.message_id,
        fmt(`<b>{TG:check|✅} ${trSmallCaps("Formatted links")}</b>
{LINE}
<blockquote><b>${summary}</b></blockquote>
${block.length < 3500 ? `<pre>${block}</pre>` : trSmallCaps("Too long to show. Use the buttons below.")}`),
        rows,
    );
}

// ------------------------------------------------------------ conversation
const STEPS = { genlink: 1, batch: 2, flink: 2 };

// The wait ends by itself in kv. This task then updates the prompt, so it doesn't
// stay on screen saying the bot is still waiting.
const queueExpiry = (userId, chatId, promptId) =>
    tasks
        .enqueue("linkExpire", { userId, chatId, promptId }, { delay: WAIT_SECONDS + 5 })
        .catch(() => {});

const prompt = (mode, step) => {
    const which =
        STEPS[mode] === 1 ? "the" : step === 0 ? "the FIRST" : "the LAST";
    return fmt(`<b>{TG:send|📩} ${trSmallCaps(`Send ${which} post`)}</b>
{LINE}
<blockquote>${trSmallCaps("Forward it from the channel, or send its post link. You can also send a file here.")}</blockquote>
<i>/cancel • ${WAIT_SECONDS / 60} minutes</i>`);
};

async function finish(chatId, mode, posts) {
    const channel = posts[0].channel;
    if (posts.some((p) => p.channel !== channel)) {
        return send(
            chatId,
            errorText("Both posts must be from the same channel."),
        );
    }
    const [first, last = first] = posts.map((p) => p.id).sort((a, b) => a - b);

    if (mode === "flink") return sendFormatted(chatId, first, last, channel);
    if (last - first + 1 > MAX_BATCH) {
        return send(
            chatId,
            errorText(`A batch can hold ${MAX_BATCH} posts at most.`),
        );
    }
    return sendLinks(
        chatId,
        mode === "batch" ? [first, last] : [first],
        channel,
    );
}

async function startFlow(message, mode) {
    const chatId = message.chat.id;
    const userId = message.from.id;
    await Promise.all([
        kv.delete(stateKey(userId)),
        kv.delete(`input:${userId}`),
    ]);

    const source = await getSource();
    if (!source)
        return send(
            chatId,
            errorText("Set the DB Channel in /settings first."),
        );

    // links typed after the command, or in the message being replied to
    const reply = message.reply_to_message;
    const typed = [message.text, reply?.text ?? reply?.caption]
        .filter(Boolean)
        .join("\n");
    let posts = await postsFromText(typed, source);
    if (!posts.length && reply?.forward_origin)
        posts = [await postFromMessage(reply, source)];
    if (posts.includes(null)) return send(chatId, errorText(WRONG_POST));

    const needed = STEPS[mode];
    if (posts.length >= needed) {
        return finish(
            chatId,
            mode,
            needed === 1 ? [posts[0]] : [posts[0], posts.at(-1)],
        );
    }

    const asked = await send(chatId, prompt(mode, posts.length), cancelRows());
    await kv.set(
        stateKey(userId),
        { mode, posts, chatId, promptId: asked.message_id },
        { ttl: WAIT_SECONDS },
    );
    await queueExpiry(userId, chatId, asked.message_id);
}

// ------------------------------------------------------------ direct upload
const MEDIA = ["document", "video", "audio"];

// Channels to try, in order: the round-robin pick first, then the rest of the pool.
async function dbCandidates(main) {
    if (!(await getConfigValue("multiChannel"))) return [main];
    const pool = dbPool(
        main,
        parseChannelIds(await getConfigValue("extraDbChannels")),
    );
    const counter = await kv.incr("db:route", 1);
    return candidateOrder(pool, routeIndex(counter, pool.length));
}

// Copies into the first channel that accepts it. A flood limit stops the loop,
// since another channel would hit the same limit.
async function copyToDb(main, message) {
    let lastError = null;
    for (const channel of await dbCandidates(main)) {
        try {
            const copy = await api.copyMessage({
                chat_id: channel,
                from_chat_id: message.chat.id,
                message_id: message.message_id,
            });
            return { channel, copy };
        } catch (e) {
            if (e.parameters?.retry_after) throw e;
            lastError = e;
            await logErrorOnly("directUpload", e, {
                actor: message.from,
                target: channel,
            });
        }
    }
    throw lastError ?? new Error("No DB channel");
}

// A file sent straight to the bot: copy it into a DB channel and reply with its links.
// Call for uploaders, after the pending-prompt checks. true = handled.
export async function handleDirectUpload(message) {
    const kind = MEDIA.find((k) => message[k]);
    if (!kind) return false;

    const chatId = message.chat.id;
    const main = Number(await getConfigValue("dbChannel"));
    if (!main) {
        await send(chatId, errorText("Set the DB Channel in /settings first."));
        return true;
    }

    const wait = await send(
        chatId,
        fmt(`<b>{TG:search|🔍} ${trSmallCaps("Saving your file")}...</b>`),
    );
    try {
        const { channel, copy } = await copyToDb(main, message);
        await remove(chatId, wait.message_id);
        await sendLinks(chatId, [copy.message_id], channel);
    } catch (e) {
        await logErrorOnly("directUpload", e, { actor: message.from, target: main });
        await edit(
            chatId,
            wait.message_id,
            errorText(
                "Couldn't save the file. Make sure the bot is an admin of the DB channel.",
            ),
            [closeRow()],
        );
    }
    return true;
}

// Call in the message handler for staff only. true = used as input.
export async function handleLinkInput(message) {
    const key = stateKey(message.from.id);
    const state = await kv.get(key, { consistent: true });
    if (!state || state.chatId !== message.chat.id) return false;

    const { mode, posts, chatId, promptId } = state;
    const text = message.text ?? "";

    if (/^\/cancel(@\w+)?$/.test(text)) {
        await kv.delete(key);
        await edit(chatId, promptId, errorText("Process cancelled."), [
            closeRow(),
        ]);
        await remove(chatId, message.message_id);
        return true;
    }
    if (text.startsWith("/")) {
        await kv.delete(key); // another command: stop waiting
        return false;
    }

    try {
        const source = await getSource();
        const post = source && (await postFromMessage(message, source));
        if (!post) {
            // reuse the prompt for the error, so wrong inputs don't pile up in the chat
            await remove(chatId, message.message_id);
            await edit(
                chatId,
                promptId,
                `${prompt(mode, posts.length)}\n${errorText(WRONG_POST)}`,
                cancelRows(),
            ).catch(() => send(chatId, errorText(WRONG_POST), cancelRows()));
            return true;
        }

        const collected = [...posts, post];
        await remove(chatId, message.message_id);
        await remove(chatId, promptId);

        if (collected.length < STEPS[mode]) {
            const asked = await send(
                chatId,
                prompt(mode, collected.length),
                cancelRows(),
            );
            await kv.set(
                key,
                { mode, posts: collected, chatId, promptId: asked.message_id },
                { ttl: WAIT_SECONDS },
            );
            await queueExpiry(message.from.id, chatId, asked.message_id);
        } else {
            await kv.delete(key);
            await finish(chatId, mode, collected);
        }
    } catch (e) {
        await kv.delete(key);
        await logErrorOnly("handleLinkInput", e, { actor: message.from });
        await send(
            chatId,
            errorText("Could not create the link. Please try again."),
        );
    }
    return true;
}

export async function handleLinkCallback(query) {
    if (query.data !== "ln_cancel") return false;
    await kv.delete(stateKey(query.from.id));
    await api.answerCallbackQuery({
        callback_query_id: query.id,
        text: "Cancelled",
    });
    if (query.message)
        await remove(query.message.chat.id, query.message.message_id);
    return true;
}

// /cancelbatch and /cancel: ends a waiting link step, if there is one
async function cancelCommand(message) {
    const key = stateKey(message.from.id);
    const state = await kv.get(key, { consistent: true });
    await kv.delete(key);
    if (state?.promptId) await remove(state.chatId, state.promptId);
    await send(
        message.chat.id,
        fmt(
            state
                ? `<b>{TG:check|✅} ${trSmallCaps("Process cancelled.")}</b>`
                : `<b>{TG:info|ℹ️} ${trSmallCaps("Nothing to cancel.")}</b>`,
        ),
    );
}

export const linkCommands = {
    genlink: (message) => startFlow(message, "genlink"),
    generatelink: (message) => startFlow(message, "genlink"),
    batch: (message) => startFlow(message, "batch"),
    flink: (message) => startFlow(message, "flink"),
    cancelbatch: cancelCommand,
    cancel: cancelCommand,
};
