import { cache, kv, tasks } from "sdk";
import { getConfigValue } from "../lib/config.js";
import { extractQuality, getBaseName } from "../lib/helper/quality.js";
import { logErrorOnly } from "../lib/helper/errorLog.js";
import { autoBatchKey, autoBatchSettings } from "../lib/helper/autobatchStore.js";

// Records quality-tagged files posted to the DB channel for the auto-batch sweep.
export default async function (post) {
    try {
        const { enabled, window } = await autoBatchSettings();
        if (!enabled) return;

        const source = Number(await getConfigValue("dbChannel"));
        if (!source || post.chat?.id !== source) return;

        const file = post.document || post.video;
        const name = file?.file_name;
        if (!name) return;

        const quality = extractQuality(name);
        if (!quality) return;

        const base = getBaseName(name);
        if (!base) return;

        const now = Math.floor(Date.now() / 1000);
        await kv.set(autoBatchKey(post.chat.id, post.message_id), {
            base,
            quality,
            ts: now,
        });

        // One sweep per window is enough; the sweep re-schedules itself while runs are still open.
        if (await cache.add(`ab:sweep:${post.chat.id}`, 1, { ttl: window })) {
            await tasks.enqueue("autobatch", { channel: post.chat.id }, { delay: window });
        }
    } catch (e) {
        await logErrorOnly("channel_post", e, { extra: { chatId: post.chat?.id } });
    }
}
