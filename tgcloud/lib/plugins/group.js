import { tasks } from "sdk";
import { api } from "../helper/styledApi.js";
import { changeFormat } from "../helper/emoji.js";
import { button, markup } from "../keyboard.js";
import { getBotUsername } from "../env.js";
import { logErrorOnly } from "../helper/errorLog.js";

// Commands that work in groups. Each one only points the user to the private chat;
// it never posts files or account details in the group.
export const GROUP_COMMANDS = new Set(["start", "info", "premium", "app", "help"]);

// Public fallback replies are removed after this long so groups stay clean.
const FALLBACK_DELETE_SECONDS = 60;

export function groupCommandName(message) {
    const entity = message.entities?.[0];
    if (entity?.type !== "bot_command" || entity.offset !== 0) return null;
    const name = message.text.slice(1, entity.length).split("@")[0];
    return GROUP_COMMANDS.has(name) ? name : null;
}

// Bot API 10.2+: an administrator bot may send an ephemeral message to any
// non-bot member at any time. The message is seen only by that member.
async function canSendEphemeral(chatId) {
    const me = await api.getMe();
    const member = await api
        .getChatMember({ chat_id: chatId, user_id: me.id })
        .catch(() => null);
    return member?.status === "administrator";
}

/**
 * Answers a group command. Returns true when the message was a group command.
 * Admin bots reply ephemerally (only the sender sees it). Other bots reply
 * publicly for a short time, then delete the reply.
 */
export async function handleGroupCommand(message) {
    const name = groupCommandName(message);
    if (!name) return false;

    const chatId = message.chat.id;
    const userId = message.from.id;
    const username = await getBotUsername();

    const text = changeFormat(
        `<b>{TG:info|ℹ️} Open me in private chat</b>\n` +
            `<blockquote>Files, premium and your account are only available in a private chat with me.</blockquote>`,
    );
    const reply_markup = markup([
        [button("Open bot", { url: `https://t.me/${username}` })],
    ]);

    try {
        if (await canSendEphemeral(chatId)) {
            await api.sendMessage({
                chat_id: chatId,
                text,
                parse_mode: "HTML",
                reply_markup,
                link_preview_options: { is_disabled: true },
                ephemeral_message_parameters: { receiver_user_id: userId },
            });
            return true;
        }

        const sent = await api.sendMessage({
            chat_id: chatId,
            text,
            parse_mode: "HTML",
            reply_markup,
            link_preview_options: { is_disabled: true },
            reply_parameters: { message_id: message.message_id },
        });
        await tasks.enqueue(
            "deleteMsg",
            { chatId, messageIds: [sent.message_id] },
            { delay: FALLBACK_DELETE_SECONDS },
        );
    } catch (e) {
        await logErrorOnly("groupCommand", e, { actor: message.from, chat: message.chat });
    }
    return true;
}
