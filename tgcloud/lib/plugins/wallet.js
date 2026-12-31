// User commands: /credits, /referral, /buycredits. Rich messages with a classic fallback.
import { api } from "../helper/styledApi.js";
import { Database } from "../database.js";
import { getConfigValue, trSmallCaps } from "../config.js";
import { button, markup } from "../keyboard.js";
import { getEmojiId } from "../helper/emoji.js";
import { createDoc } from "../helper/richDoc.js";
import { sendRich } from "../helper/richSend.js";
import { getBotUsername } from "../env.js";
import { openCredits } from "./premium.js";

const cb = (label, icon, style, callback_data) =>
    button(trSmallCaps(label), {
        callback_data,
        style,
        icon_custom_emoji_id: getEmojiId(icon),
    });

export async function creditsCommand(message) {
    const user = await Database.getUser(message.from.id);
    const refers = await Database.getRefers(message.from.id);

    const doc = createDoc()
        .heading("🪙 Your wallet", 2)
        .pairs(
            [
                ["Balance", String(user?.credits ?? 0)],
                ["Earned", String(user?.totalCredits ?? 0)],
                ["Spent", String(user?.usedCredits ?? 0)],
                ["Referrals", String(refers)],
            ],
            ["Field", "Amount"],
        )
        .para("Buy a pack to top up, or invite friends to earn more.");

    await sendRich(message.chat.id, doc, {
        replyMarkup: markup([
            [cb("Buy Credits", "wallet", "success", "crd_menu")],
            [cb("Refer & Earn", "diamond", "primary", "refer_users")],
            [cb("Transactions", "history", "primary", "crd_history")],
        ]),
    });
}

export async function referralCommand(message) {
    const id = message.from.id;
    const link = `https://t.me/${await getBotUsername()}?start=ref_${id}`;
    const reward = Number(await getConfigValue("referCredits")) || 0;
    const refers = await Database.getRefers(id);
    const share = `https://t.me/share/url?url=${encodeURIComponent(link)}`;

    const doc = createDoc().heading("🎁 Invite & earn", 2).quote(link, { raw: true });
    if (reward > 0) {
        doc.para(`Every friend who joins with your link earns you ${reward} credits.`);
    }
    doc.pairs([["Your referrals", String(refers)]], ["Field", "Amount"]);

    await sendRich(message.chat.id, doc, {
        replyMarkup: markup([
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
        ]),
    });
}

export const walletCommands = {
    credits: creditsCommand,
    referral: referralCommand,
    buycredits: openCredits,
};
