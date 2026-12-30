import { kv } from "sdk";
import { api } from "../helper/styledApi.js";
import { MINIAPP_URL } from "../env.js";
import { randomToken } from "../helper/crypto.js";
import { getConfigValue } from "../config.js";
import { streamPlan, sizeLabel } from "../helper/streamPlan.js";

const open = (chatId, text, url) =>
    api.sendMessage({
        chat_id: chatId,
        text,
        reply_markup: {
            inline_keyboard: [[{ text: "Open", web_app: { url } }]],
        },
    });

// Which message field the replied-to file came in as.
function sourceKind(reply) {
    if (reply?.photo?.length) return "photo";
    if (reply?.video) return "video";
    if (reply?.animation) return "animation";
    if (reply?.audio) return "audio";
    if (reply?.voice) return "voice";
    if (reply?.document) return "document";
    return null;
}

async function stream(message) {
    const reply = message.reply_to_message;
    const say = (text) => api.sendMessage({ chat_id: message.chat.id, text });
    const kind = sourceKind(reply);
    if (!kind) return say("Reply to a video, audio or image with /stream.");

    const file =
        kind === "photo" ? reply.photo.at(-1) : reply[kind] ?? reply.document;
    const mime = kind === "photo" ? "image/jpeg" : (file?.mime_type ?? "");
    const plan = streamPlan({ kind, mime, size: file?.file_size });

    if (!plan.ok) return say("That file type can't be played.");

    // Too big for the in-app player (Bot API downloads stop at 20 MB).
    // Re-send it by file_id, which works at any size, so Telegram's own player takes over.
    if (plan.mode === "native") {
        await api[plan.method]({
            chat_id: message.chat.id,
            [plan.field]: file.file_id,
            caption: `Sent in chat: ${sizeLabel(file.file_size)} is too big for the in-app player.`,
            reply_to_message_id: reply.message_id,
        });
        return;
    }

    const id = randomToken(16);
    await kv.set(
        `media:${id}`,
        {
            fileId: file.file_id,
            size: file.file_size,
            mime,
            name: file.file_name ?? "media",
        },
        { ttl: 86400 },
    );

    const miniApp = (await getConfigValue("miniAppUrl")) || MINIAPP_URL;
    await open(
        message.chat.id,
        "Ready to play (valid for 24 hours).",
        `${miniApp}?m=${id}`,
    );
}

async function openHandler(message) {
    const miniApp = (await getConfigValue("miniAppUrl")) || MINIAPP_URL;
    await open(message.chat.id, "Your account", miniApp);
}
export const appCommands = {
    app: openHandler,
};
export const appStaffCommands = { stream };
