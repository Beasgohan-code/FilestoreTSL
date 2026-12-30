// Small caps for user-facing text. Words change; links, codes, mentions, commands,
// entities, tags and {placeholders} keep their spelling. Pure.
const SMALL_CAPS = "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ";
// Spans that keep their spelling: {placeholders}, <code>/<pre> blocks (links and IDs),
// other tags, HTML entities, URLs, @mentions and /commands. One capture group, so
// String.split returns the plain pieces at even indexes and the kept spans at odd ones.
const KEEP =
    /(\{[^}]*\}|<code\b[^>]*>[\s\S]*?<\/code>|<pre\b[^>]*>[\s\S]*?<\/pre>|<[^>]*>|&#?\w+;|https?:\/\/[^\s<]+|tg:\/\/[^\s<]+|(?<![\w/])@\w+|(?<![\w/])\/\w+)/;

export function trSmallCaps(text) {
    if (!text) return "";

    return String(text)
        .split(KEEP)
        .map((piece, i) =>
            i % 2 === 1
                ? piece
                : piece
                      .toLowerCase()
                      .replace(/[a-z]/g, (ch) => SMALL_CAPS[ch.charCodeAt(0) - 97]),
        )
        .join("");
}
