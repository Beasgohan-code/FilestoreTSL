import { api } from "../helper/styledApi.js";
import { Database } from "../database.js";
import { logErrorOnly } from "../helper/errorLog.js";
import { OWNER_ID } from "../env.js";
import { trSmallCaps } from "../config.js";

const list = (entries) =>
    entries.map(([command, description]) => ({ command, description }));

export const PUBLIC = list([
    ["start", "🚀 Start the bot"],
    ["premium", "💎 View premium plans"],
    ["info", "👤 Your account and plan"],
    ["credits", "🪙 Your wallet and balance"],
    ["buycredits", "🛒 Buy a credit pack"],
    ["referral", "🎁 Your invite link"],
    ["app", "📱 Open the Mini App"],
    ["style", "✨ Turn text into fancy fonts"],
    ["img", "🖼 Reply to an image to upload it"],
    ["req", "🔗 Create a channel request link"],
    ["help", "❓ List the commands"],
    ["about", "🤖 About this bot"],
]);

export const UPLOADER = list([
    ["genlink", "📎 Link for one post (or send a file)"],
    ["batch", "📚 Link for a range of posts"],
    ["flink", "🎬 Links grouped by quality"],
    ["cancelbatch", "❌ Cancel the current step"],
]);

export const STAFF = list([
    ["settings", "⚙️ Bot settings"],
    ["security", "🔒 Security and token panel"],
    ["shortstats", "🛡 Shortener and bypass stats"],
    ["errors", "🚨 Error logs"],
    ["admins", "👑 Manage admins"],
    ["uploaders", "📤 Manage uploaders"],
    ["channels", "📢 Manage channels"],
    ["premium_users", "📊 Premium user list"],
    ["addpremium", "➕ Give premium: id time"],
    ["rm_premium", "➖ Remove premium: id"],
    ["checkpremium", "🔎 Check a user's premium"],
    ["approvepayment", "✅ Approve a payment: id plan"],
    ["addcredit", "➕ Add credits: id amount"],
    ["removecredit", "➖ Remove credits: id amount"],
    ["setcredit", "🎯 Set credits: id amount"],
    ["creditstats", "📈 Credit totals"],
    ["listcredits", "🏆 Top credit holders"],
    ["ban", "🚫 Ban users: id …"],
    ["unban", "♻️ Unban users: id …"],
    ["usage", "📊 Bot usage"],
    ["autobatch", "🧩 Auto batch on, off or status"],
    ["set_forward_config", "🔀 Set forward source and target (owner)"],
    ["forward_old", "📤 Copy old posts: start end (owner)"],
    ["b", "📢 Broadcast the replied message"],
    ["users", "👥 User stats and live check"],
    ["setcommands", "📋 Refresh the command menu"],
]);

// each person sees only the commands they can use
// the menu shows descriptions in small caps too; command names stay as they are
const styled = (commands) =>
    commands.map((c) => ({ ...c, description: trSmallCaps(c.description) }));

export async function setBotCommands() {
    await api.setMyCommands({
        commands: styled(PUBLIC),
        scope: { type: "all_private_chats" },
    });

    const roles = new Map();
    for (const u of await Database.allUploaders())
        roles.set(u.id, styled([...PUBLIC, ...UPLOADER]));
    const admins = (await Database.allAdmins()).map((u) => u.id);
    for (const id of [OWNER_ID, ...admins].filter(Boolean))
        roles.set(id, styled([...PUBLIC, ...UPLOADER, ...STAFF]));

    let done = 0;
    for (const [chatId, commands] of roles) {
        try {
            await api.setMyCommands({
                commands,
                scope: { type: "chat", chat_id: chatId },
            });
            done++;
        } catch (e) {
            await logErrorOnly("setBotCommands", e, { target: chatId });
        }
    }
    return { done, total: roles.size };
}

export const commandSetup = {
    setcommands: async (message) => {
        const { done, total } = await setBotCommands();
        await api.sendMessage({
            chat_id: message.chat.id,
            parse_mode: "HTML",
            text: `✅ <b>Command menu updated.</b>\nStaff menus set: <code>${done}/${total}</code>`,
        });
    },
};
