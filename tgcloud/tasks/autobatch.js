import { kv, tasks } from "sdk";
import { api } from "../lib/helper/styledApi.js";
import { getConfigValue } from "../lib/config.js";
import { createPayload } from "../lib/helper/links.js";
import { getBotUsername } from "../lib/env.js";
import { logErrorOnly } from "../lib/helper/errorLog.js";
import { settleRuns } from "../lib/helper/autobatch.js";
import { autoBatchKey, autoBatchSettings } from "../lib/helper/autobatchStore.js";

const MAX_PAGES = 10; // 1000 pending posts per sweep at most
const esc = (v) =>
    String(v ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");

async function loadPending(channel) {
    const prefix = `ab:${channel}:`;
    const rows = [];
    let cursor;
    for (let page = 0; page < MAX_PAGES; page++) {
        const res = await kv.entries({ prefix, limit: 100, cursor });
        rows.push(...res.entries);
        cursor = res.cursor;
        if (!cursor) break;
    }
    return rows.map(([key, value]) => ({
        key,
        id: Number(key.slice(prefix.length)),
        base: value.base,
        quality: value.quality,
        ts: value.ts,
    }));
}

// Runs that are settled but not built: delete their records so they never retry.
async function forget(run) {
    await Promise.all(run.map((p) => kv.delete(p.key)));
}

export default async function ({ channel }) {
    try {
        const { enabled, window, minFiles, episodeMode } = await autoBatchSettings();
        if (!enabled) return;

        const now = Math.floor(Date.now() / 1000);
        const posts = await loadPending(channel);
        const { batches, expired, pending } = settleRuns(posts, {
            now,
            window,
            minFiles,
            episodeMode,
        });

        // Delete records before creating the link, so an overlapping sweep can't build it twice.
        for (const run of [...batches, ...expired]) await forget(run);

        if (batches.length) {
            const username = await getBotUsername();
            const logChannel = await getConfigValue("logChannel");
            for (const run of batches) {
                const first = run[0].id;
                const last = run.at(-1).id;
                const payload = await createPayload(channel, first, last, true);
                const link = `https://t.me/${username}?start=${payload}`;
                if (logChannel) {
                    await api
                        .sendMessage({
                            chat_id: logChannel,
                            parse_mode: "HTML",
                            link_preview_options: { is_disabled: true },
                            text:
                                `<b>Auto batch created</b>\n` +
                                `<b>Title:</b> ${esc(run[0].base)}\n` +
                                `<b>Files:</b> ${run.length} (${esc(run[0].quality)})\n` +
                                `<b>Link:</b> <code>${esc(link)}</code>`,
                        })
                        .catch(() => {});
                }
            }
        }

        // Runs still receiving posts need another look once the window passes.
        if (pending.length) await tasks.enqueue("autobatch", { channel }, { delay: window });
    } catch (e) {
        await logErrorOnly("autobatch", e, { extra: { channel } });
    }
}
