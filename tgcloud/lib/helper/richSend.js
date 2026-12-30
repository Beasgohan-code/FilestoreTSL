import { api } from "./styledApi.js";
import { logErrorOnly } from "./errorLog.js";
import { MAX_RICH_CHARS } from "./richDoc.js";

// Sends a rich message. If that fails or the text is too long, the classic version is sent.
// Returns true when the rich message went through.
export async function sendRich(chatId, doc, { replyMarkup } = {}) {
    const html = doc.rich();
    if (html.length <= MAX_RICH_CHARS) {
        try {
            await api.sendRichMessage({
                chat_id: chatId,
                rich_message: { html },
                ...(replyMarkup && { reply_markup: replyMarkup }),
            });
            return true;
        } catch (e) {
            // a flood limit is handled by the caller's retry, not by a second message
            if (e.parameters?.retry_after) throw e;
            await logErrorOnly("sendRich", e, { target: chatId });
        }
    }
    await api.sendMessage({
        chat_id: chatId,
        text: doc.classic(),
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
        ...(replyMarkup && { reply_markup: replyMarkup }),
    });
    return false;
}
