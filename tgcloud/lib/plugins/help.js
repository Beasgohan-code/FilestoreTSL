// /help lists the commands you can use. /about shows the About page.
import { api } from "sdk";
import { trSmallCaps } from "../config.js";
import { changeFormat } from "../helper/emoji.js";
import { OWNER_ID } from "../env.js";
import { Database } from "../database.js";
import { PUBLIC, UPLOADER, STAFF } from "./commands.js";
import { sendAbout } from "./menu.js";

const fmt = (text) => trSmallCaps(changeFormat(text));

const block = (title, list) =>
    `<b>${fmt(title)}</b>\n` +
    list.map((c) => `/${c.command} — ${c.description}`).join("\n");

export async function helpCommand(message) {
    const id = message.from.id;
    const isStaff = id === OWNER_ID || (await Database.isAdmin(id));
    const isUploader = isStaff || (await Database.isUploader(id));

    const parts = [`<b>${fmt("{TG:info|ℹ️} Commands")}</b>\n{LINE}`, block("General", PUBLIC)];
    if (isUploader) parts.push(block("Uploaders", UPLOADER));
    if (isStaff) parts.push(block("Staff", STAFF));
    parts.push(
        fmt("<i>Send a file here to get a link straight away (uploaders).</i>"),
    );

    await api.sendMessage({
        chat_id: message.chat.id,
        text: parts.join("\n\n"),
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
    });
}

export const helpCommands = {
    help: helpCommand,
    about: sendAbout,
};
