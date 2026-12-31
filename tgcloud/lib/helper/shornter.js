import { fetch, kv } from "sdk";
import { api } from "./styledApi.js";
import { STAT, bump, reasonKey } from "./stats.js";
import { button, markup } from "../keyboard.js";
import { getEmojiId, changeFormat } from "./emoji.js";
import { getConfigValue, trSmallCaps } from "../config.js";
import { Tutorial } from "../env.js";
import { logErrorOnly } from "./errorLog.js";
import { randomChoice, pySplit, safeFormat, formatDuration } from "./helper.js";
import { Database } from "../database.js";
import {
    BYPASS_TXT,
    SHORNTER_CREDIT_FORMAT,
    SHORNTER_TIME_FORMAT,
    SHORNTER_MSG_FORMAT,
} from "../messages.js";
import { simpleEncode } from "./crypto.js";
import {
    failureKey,
    isBlocked,
    isTokenExpired,
    normalizePolicy,
} from "./tokenPolicy.js";

const BYPASS_WINDOW_MS = 70_000;

const HEADERS = {
    "User-Agent":
        "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.12.45 Mobile Safari/537.36",
};

const styled = (text) => trSmallCaps(changeFormat(text));

const TXT_TOKEN_INVALID = styled(
    "<b><i>{TG:cross|❌} This token is not valid! {TG:cross|❌}</i></b>",
);
const TXT_TOKEN_NOT_YOURS = styled(
    "<b><i>{TG:lock|🔒} This token is not for you!</i></b>",
);
const TXT_TOKEN_EXPIRED = styled(
    "<b><i>{TG:time|⏳} This link has expired. Start again to get a new one.</i></b>",
);
const txtTokenBlocked = (hours) =>
    styled(
        `<b><i>{TG:lock|🔒} Too many invalid attempts. Try again in ${hours} hour(s).</i></b>`,
    );

const esc = (v) =>
    String(v ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");

const btn = (label, icon, style, action) =>
    button(trSmallCaps(label), {
        ...action,
        style,
        icon_custom_emoji_id: getEmojiId(icon),
    });

const closeBtn = () =>
    btn("✕ Close", "cross", "danger", { callback_data: "close" });

let botUsername = null;
async function startLink(payload) {
    botUsername ??= (await api.getMe()).username;
    return `https://t.me/${botUsername}?start=${payload}`;
}

const editText = (msg, text, reply_markup) =>
    api.editMessageText({
        chat_id: msg.chat.id,
        message_id: msg.message_id,
        text,
        parse_mode: "HTML",
        ...(reply_markup && { reply_markup }),
    });

export const deleteMsg = (msg) =>
    api.deleteMessage({ chat_id: msg.chat.id, message_id: msg.message_id });

// ---------------------------------------------------------------------------
// Shortener
// ---------------------------------------------------------------------------
async function shortenUrl(url) {
    try {
        const links = await getConfigValue("shortenerLinks");
        if (!links.length) return url;

        // template such as https://site.com/api?api=KEY&url={}
        const apiUrl = randomChoice(links).replace(
            /\{(url)?\}/,
            encodeURIComponent(url),
        );
        const safeName = apiUrl.split("?")[0]; // keeps the API key out of logs

        const res = await fetch(apiUrl, { method: "GET", headers: HEADERS });
        if (!res.ok) throw new Error(`Got ${res.status} from ${safeName}`);

        const shortUrl = (await res.json()).shortenedUrl;
        if (!shortUrl) throw new Error(`No shortenedUrl from ${safeName}`);

        const antiBypassUrl = await getConfigValue("antiBypassUrl");
        const adminKey = await getConfigValue("adminKey");
        if (!antiBypassUrl || !adminKey) return shortUrl;

        const protectRes = await fetch(`${antiBypassUrl}/api/protect`, {
            method: "POST",
            headers: {
                "x-admin-key": adminKey,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ url: shortUrl }),
        });
        if (!protectRes.ok) {
            await logErrorOnly(
                "shortenUrl",
                `Protect API returned ${protectRes.status}`,
            );
            return shortUrl;
        }

        const { code } = await protectRes.json();
        return code ? `${antiBypassUrl}/view?c=${code}` : shortUrl;
    } catch (e) {
        await logErrorOnly("shortenUrl", e);
        return url;
    }
}

async function sendShortenerMsg(message, shortLink, didBypass = false) {
    const mode = await getConfigValue("shortenerMode");
    const timeLimit = await getConfigValue("shortenerTimeLimit");
    const credits = await getConfigValue("shortenerCredits");

    let template = SHORNTER_MSG_FORMAT;
    if (didBypass) template = BYPASS_TXT;
    else if (mode === "credit") template = SHORNTER_CREDIT_FORMAT;
    else if (mode === "time") template = SHORNTER_TIME_FORMAT;

    const user = message.from;
    // small caps first, so names are not converted
    const text = safeFormat(trSmallCaps(template), {
        first: esc(user.first_name),
        last: esc(user.last_name),
        username: user.username ? `@${user.username}` : "N/A",
        mention: `<a href="tg://user?id=${user.id}">${esc(user.first_name)}</a>`,
        id: user.id,
        time_limit: timeLimit ? formatDuration(timeLimit) : "0",
        credit: credits,
    });

    const tutorial = (await getConfigValue("tutorial")) || Tutorial;
    const pics = await getConfigValue("shortenerPics");

    await api.sendMessage({
        chat_id: message.chat.id,
        text,
        parse_mode: "HTML",
        reply_markup: markup([
            [btn("• Click Here •", "gift", "primary", { url: shortLink })],
            [
                btn("• Membership •", "vip", "success", {
                    callback_data: "buy_premuim",
                }),
                ...tutorialButton(tutorial),
            ],
            [closeBtn()],
        ]),
        link_preview_options: pics.length
            ? {
                  url: randomChoice(pics),
                  show_above_text: true,
                  prefer_large_media: true,
              }
            : { is_disabled: true },
    });
}

// ---------------------------------------------------------------------------
// Bypass protection
// ---------------------------------------------------------------------------
async function tokenPolicy() {
    return normalizePolicy({
        expiryMinutes: await getConfigValue("tokenExpiryMinutes"),
        maxInvalid: await getConfigValue("tokenMaxInvalid"),
        blockHours: await getConfigValue("tokenBlockHours"),
    });
}

// Counts an invalid or too-fast token attempt. Returns the new count.
async function recordBypassAttempt(message, reason, policy) {
    await bump(STAT.bypassTotal);
    await bump(reasonKey(reason));
    if (!policy.maxInvalid) return 0;
    const count = await kv.incr(failureKey(message.from.id), 1, {
        ttl: policy.blockHours * 3600,
    });
    // counts each block once: the attempt that reaches the limit
    if (count === policy.maxInvalid) await bump(STAT.bypassBlocked);

    const logChannel = await getConfigValue("logChannel");
    if (logChannel) {
        const user = message.from;
        await api
            .sendMessage({
                chat_id: logChannel,
                parse_mode: "HTML",
                link_preview_options: { is_disabled: true },
                text:
                    `<b>Bypass attempt</b>\n` +
                    `<b>Reason:</b> ${esc(reason)}\n` +
                    `<b>User:</b> <a href="tg://user?id=${user.id}">${esc(user.first_name)}</a> <code>${user.id}</code>\n` +
                    `<b>Attempts:</b> ${count}/${policy.maxInvalid}`,
            })
            .catch(() => {});
    }
    return count;
}

async function isUserBlocked(userId, policy) {
    const failures = Number(await kv.get(failureKey(userId))) || 0;
    return isBlocked(failures, policy.maxInvalid);
}

// ---------------------------------------------------------------------------
// Token lifecycle
// ---------------------------------------------------------------------------
async function issueToken(userId, referLink, timeUse = 0) {
    const tokenId = await Database.generateNewToken();
    const shortLink = await shortenUrl(
        await startLink(simpleEncode(`tk:${tokenId}`)),
    );
    await Database.addToken(tokenId, userId, shortLink, referLink, timeUse);
    return shortLink;
}

async function refreshToken(message, tokenData, didBypass = false) {
    const timeUse = (tokenData.timeUse ?? 0) + (didBypass ? 0 : 1);
    const shortLink = await issueToken(
        message.from.id,
        tokenData.referLink,
        timeUse,
    );
    await sendShortenerMsg(message, shortLink, didBypass);
    await Database.deleteToken(tokenData.tokenId);
}

// The Tutorial button, or nothing. An empty URL would make Telegram reject the whole message.
export function tutorialButton(url) {
    const link = String(url ?? "").trim();
    if (!/^https:\/\//.test(link)) return [];
    return [btn("• Tutorial •", "gift", "primary", { url: link })];
}

export async function createToken(message, decoded) {
    const referLink = simpleEncode(decoded.replace("s-", "do-"));
    const existing = await Database.getTokenByRefer(message.from.id, referLink);

    let shortLink = existing?.shortenerLink;
    if (shortLink) await Database.updateTokenTime(existing.tokenId);
    else shortLink = await issueToken(message.from.id, referLink);

    await sendShortenerMsg(message, shortLink);
}

// Returns the refer payload when files should be sent now (keep tempMsg then).
// Returns null when this function has already answered the user.
export async function tokenSystem(message, decoded, tempMsg) {
    const policy = await tokenPolicy();
    const userId = message.from.id;

    if (await isUserBlocked(userId, policy)) {
        await editText(tempMsg, txtTokenBlocked(policy.blockHours));
        return null;
    }

    const [, tokenId] = pySplit(decoded, ":", 1);
    const tokenData = tokenId ? await Database.getToken(tokenId) : null;

    if (!tokenData) {
        await recordBypassAttempt(message, "invalid or reused token", policy);
        await editText(tempMsg, TXT_TOKEN_INVALID);
        return null;
    }
    if (tokenData.userId !== userId) {
        await recordBypassAttempt(message, "token belongs to another user", policy);
        await editText(tempMsg, TXT_TOKEN_NOT_YOURS);
        return null;
    }

    const createdAt = tokenData.createdAt?.getTime() ?? 0;
    if (isTokenExpired(createdAt, Date.now(), policy.expiryMinutes)) {
        await Database.deleteToken(tokenData.tokenId);
        await editText(tempMsg, TXT_TOKEN_EXPIRED);
        return null;
    }

    if (Date.now() - createdAt < BYPASS_WINDOW_MS) {
        await recordBypassAttempt(message, "token used too fast", policy);
        await refreshToken(message, tokenData, true);
        await deleteMsg(tempMsg);
        return null;
    }

    const needed = (await getConfigValue("multiShortener")) || 1;
    if ((tokenData.timeUse ?? 0) + 1 < needed) {
        await refreshToken(message, tokenData);
        await deleteMsg(tempMsg);
        return null;
    }

    // one reward per token: only the request that claims it gets paid
    if (!(await Database.claimToken(tokenData.tokenId))) {
        await editText(tempMsg, TXT_TOKEN_INVALID);
        return null;
    }
    await bump(STAT.shortDone);

    const mode = await getConfigValue("shortenerMode");
    let reward = null;

    if (mode === "credit") {
        const credits = (await getConfigValue("shortenerCredits")) || 3;
        await Database.addCredits(message.from.id, credits, "verify");
        reward = `{TG:gift|🎁} You received ${credits} credits for completing the shortener link!`;
    } else if (mode === "time") {
        const seconds = (await getConfigValue("shortenerTimeLimit")) || 3600;
        await Database.setVerify(message.from.id, seconds);
        reward = `{TG:time|⏳} You received ${formatDuration(seconds)} access for completing the shortener link!`;
    }

    if (!reward) return tokenData.referLink;

    await editText(
        tempMsg,
        styled(`<b><i>${reward}</i></b>`),
        markup([
            [
                button(trSmallCaps("Click Here to Get your Files"), {
                    url: await startLink(tokenData.referLink),
                    style: "success",
                }),
                closeBtn(),
            ],
        ]),
    );
    return null;
}
