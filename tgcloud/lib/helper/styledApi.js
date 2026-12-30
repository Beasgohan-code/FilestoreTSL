// The Bot API client with small caps applied to outgoing text.
// Import { api } from here instead of "sdk" to get it. Only HTML text, captions, callback
// alerts and button labels change, so MarkdownV2 and raw data are never touched.
import { api as raw } from "sdk";
import { trSmallCaps } from "./smallCaps.js";

const TEXT_METHODS = new Set([
    "sendMessage",
    "editMessageText",
    "sendPhoto",
    "sendVideo",
    "sendDocument",
    "sendAnimation",
    "sendAudio",
    "sendVoice",
    "editMessageCaption",
    "answerCallbackQuery",
]);

const styleButtons = (markup) => {
    if (!markup?.inline_keyboard) return markup;
    return {
        ...markup,
        inline_keyboard: markup.inline_keyboard.map((row) =>
            row.map((b) =>
                typeof b?.text === "string" ? { ...b, text: trSmallCaps(b.text) } : b,
            ),
        ),
    };
};

export function styleParams(method, params) {
    if (!params || typeof params !== "object" || !TEXT_METHODS.has(method)) return params;
    const out = { ...params };
    const html = out.parse_mode === "HTML";

    if (method === "answerCallbackQuery") {
        if (typeof out.text === "string") out.text = trSmallCaps(out.text);
        return out;
    }
    if (typeof out.text === "string" && html) out.text = trSmallCaps(out.text);
    if (typeof out.caption === "string" && html) out.caption = trSmallCaps(out.caption);
    if (out.reply_markup) out.reply_markup = styleButtons(out.reply_markup);
    return out;
}

export const api = new Proxy(
    {},
    {
        get(_t, method) {
            if (typeof method !== "string" || method === "then") return undefined;
            const call = raw[method];
            if (!TEXT_METHODS.has(method)) return call;
            return (params, ...rest) => call(styleParams(method, params), ...rest);
        },
    },
);
