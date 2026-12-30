// User commands: /credits, /referral, /buycredits.
import { api } from "sdk";
import { Database } from "../database.js";
import { getConfigValue, trSmallCaps } from "../config.js";
import { button, markup } from "../keyboard.js";
import { changeFormat, getEmojiId } from "../helper/emoji.js";
import { getBotUsername } from "../env.js";
import { openCredits } from "./premium.js";

const fmt = (text) => trSmallCaps(changeFormat(text));

const send = (chatId, text, rows) =>
    api.sendMessage({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
        ...(rows && { reply_markup: markup(rows) }),
    });

const cb = (label, icon, style, callback_data) =>
    button(trSmallCaps(label), {
        callback_data,
        style,
        icon_custom_emoji_id: getEmojiId(icon),
    });

export async function creditsCommand(message) {
    const user = await Database.getUser(message.from.id);
    const refers = await Database.getRefers(message.from.id);
    const credits = user?.credits ?? 0;
    const text = fmt(
        `<b>{TG:wallet|🪙} Your Wallet</b>\n{LINE}\n<blockquote><b>Balance</b> ➜ <code>${credits}</code>\n` +
            `<b>Earned</b> ➜ <code>${user?.totalCredits ?? 0}</code>\n` +
            `<b>Spent</b> ➜ <code>${user?.usedCredits ?? 0}</code>\n` +
            `<b>Referrals</b> ➜ <code>${refers}</code></blockquote>`,
    );
    await send(message.chat.id, text, [
        [cb("Buy Credits", "wallet", "success", "crd_menu")],
        [cb("Refer & Earn", "diamond", "primary", "refer_users")],
    ]);
}

export async function referralCommand(message) {
    const id = message.from.id;
    const link = `https://t.me/${await getBotUsername()}?start=ref_${id}`;
    const reward = Number(await getConfigValue("referCredits")) || 0;
    const refers = await Database.getRefers(id);
    const share = `https://t.me/share/url?url=${encodeURIComponent(link)}`;

    const text = fmt(
        `<b>{TG:diamond|💎} Invite & Earn</b>\n{LINE}\n` +
            `<blockquote><code>${link}</code></blockquote>\n` +
            (reward > 0
                ? `Each friend who joins with your link earns you <b>${reward}</b> credits.\n`
                : "") +
            `<b>Your referrals</b> ➜ <code>${refers}</code>`,
    );
    await send(message.chat.id, text, [
        [
            button(trSmallCaps("Share"), {
                url: share,
                style: "primary",
                icon_custom_emoji_id: getEmojiId("link"),
            }),
            button(trSmallCaps("Copy"), {
                copy_text: { text: link },
                style: "success",
                icon_custom_emoji_id: getEmojiId("check"),
            }),
        ],
    ]);
}

export const walletCommands = {
    credits: creditsCommand,
    referral: referralCommand,
    buycredits: openCredits,
};
