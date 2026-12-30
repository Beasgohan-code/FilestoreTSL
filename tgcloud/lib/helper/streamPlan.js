// Decides how /stream delivers a file. Pure, so the rules are testable.
//
// Bot API downloads (getFile) are capped at 20 MB, so the in-app player can
// only open small files. Any file the bot holds can still be re-sent by file_id
// (no download), so a bigger video plays in the chat with Telegram's own player.

export const APP_LIMIT = 20 * 1024 * 1024;

const PLAYABLE = /^(video|audio|image)\//;

// kind = which message field the file came in as
const METHODS = {
    photo: { method: "sendPhoto", field: "photo" },
    video: { method: "sendVideo", field: "video" },
    animation: { method: "sendAnimation", field: "animation" },
    audio: { method: "sendAudio", field: "audio" },
    voice: { method: "sendVoice", field: "voice" },
    document: { method: "sendDocument", field: "document" },
};

export function streamPlan({ kind, mime = "", size = 0 } = {}) {
    const send = METHODS[kind];
    if (!send) return { ok: false, reason: "type" };

    // SVG can run scripts, so it's never played, in the app or in the chat
    const playable = PLAYABLE.test(mime) && mime !== "image/svg+xml";
    if (!playable) return { ok: false, reason: "type" };

    const n = Number(size) || 0;
    const inApp = n > 0 && n <= APP_LIMIT;
    return {
        ok: true,
        mode: inApp ? "app" : "native",
        ...send,
    };
}

// The bytes that can't reach the in-app player, in readable form.
export function sizeLabel(bytes) {
    const n = Number(bytes) || 0;
    if (n >= 1024 * 1024 * 1024) return (n / 1024 / 1024 / 1024).toFixed(1) + " GB";
    return (n / 1024 / 1024).toFixed(1) + " MB";
}
