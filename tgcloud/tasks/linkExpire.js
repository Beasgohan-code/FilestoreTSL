import { kv } from "sdk";
import { api } from "../lib/helper/styledApi.js";
import { stateKey, errorText } from "../lib/plugins/link_generator.js";

const EXPIRED = "This request timed out. Send /genlink to start again.";

// Runs after the wait. Only edits the prompt if the user is no longer waiting on it.
export default async function ({ userId, chatId, promptId }) {
    try {
        const state = await kv.get(stateKey(userId));
        if (state?.promptId === promptId) return; // still waiting on this prompt
        await api.editMessageText({
            chat_id: chatId,
            message_id: promptId,
            text: errorText(EXPIRED),
            parse_mode: "HTML",
        });
    } catch {
        // the prompt was already removed, or the user moved on: nothing to do
    }
}
