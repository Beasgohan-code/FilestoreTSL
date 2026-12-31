// Copies files one by one. A flood limit (HTTP 429, with retry_after) stops the run,
// because every further call would be refused too. Other failures skip only that file.
export async function copyAll(ids, copy) {
    const sent = [];
    let limited = false;
    for (const id of ids) {
        try {
            sent.push(await copy(id));
        } catch (e) {
            if (e?.parameters?.retry_after) {
                limited = true;
                break;
            }
            // one bad file (deleted, not accessible) doesn't stop the rest
        }
    }
    return { sent, total: ids.length, limited, complete: sent.length === ids.length };
}

// What the user sees when only part of a link could be sent.
export function partialText({ sent, total, limited, refunded }) {
    const head = `Sent ${sent} of ${total} files.`;
    const why = limited
        ? "Telegram is limiting this bot for a moment."
        : "Some files could not be copied.";
    const again = "Tap the link again to get the rest.";
    const credit = refunded ? " Your credit was returned." : "";
    return `${head} ${why} ${again}${credit}`;
}
