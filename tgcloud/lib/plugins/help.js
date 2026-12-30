// /help lists the commands you can use, grouped by role. /about shows the About page.
import { Database } from "../database.js";
import { OWNER_ID } from "../env.js";
import { createDoc } from "../helper/richDoc.js";
import { sendRich } from "../helper/richSend.js";
import { PUBLIC, UPLOADER, STAFF } from "./commands.js";
import { sendAbout } from "./menu.js";

// one list per role; the list is shown as "/command: description"
// the command stays exact; the description (emoji removed) is set in small caps
const section = (doc, title, list) => {
    doc.heading(title, 3);
    doc.list(
        list.map((c) => ({
            lead: `/${c.command}`,
            text: c.description.replace(/^\S+\s/, ""),
        })),
    );
};

export async function helpCommand(message) {
    const id = message.from.id;
    const isStaff = id === OWNER_ID || (await Database.isAdmin(id));
    const isUploader = isStaff || (await Database.isUploader(id));

    const doc = createDoc().heading("❓ Commands", 2);
    section(doc, "General", PUBLIC);
    if (isUploader) section(doc, "Uploaders", UPLOADER);
    if (isStaff) section(doc, "Staff", STAFF);
    doc.quote("Send a file here to get a link straight away (uploaders).");

    await sendRich(message.chat.id, doc);
}

export const helpCommands = {
    help: helpCommand,
    about: sendAbout,
};
