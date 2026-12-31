import { getConfigValue } from "../config.js";

export const AUTO_BATCH_MIN_WINDOW = 10;
export const AUTO_BATCH_MAX_WINDOW = 600;

// Zero-padded ids so kv.entries (sorted by key) returns posts in id order.
export const autoBatchKey = (channel, messageId) =>
    `ab:${channel}:${String(messageId).padStart(12, "0")}`;

export async function autoBatchSettings() {
    const enabled = Boolean(await getConfigValue("autoBatch"));
    const window = Math.min(
        Math.max(Number(await getConfigValue("autoBatchWindow")) || 60, AUTO_BATCH_MIN_WINDOW),
        AUTO_BATCH_MAX_WINDOW,
    );
    const minFiles = Math.min(Math.max(Number(await getConfigValue("autoBatchMin")) || 2, 2), 100);
    const episodeMode = Boolean(await getConfigValue("autoBatchEpisode"));
    return { enabled, window, minFiles, episodeMode };
}
