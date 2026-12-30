// One place for the bot's display timezone (user-facing dates and times).
export const TIMEZONE = "Asia/Kolkata"; // India, UTC+5:30
export const TZ_LABEL = "IST";

/** "30-12-2026 16:09:05 IST" (seconds optional). */
export function localTime(date = new Date(), { seconds = true } = {}) {
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat("en-GB", {
            timeZone: TIMEZONE,
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
        })
            .formatToParts(date)
            .map((p) => [p.type, p.value]),
    );
    const time = seconds
        ? `${parts.hour}:${parts.minute}:${parts.second}`
        : `${parts.hour}:${parts.minute}`;
    return `${parts.day}-${parts.month}-${parts.year} ${time} ${TZ_LABEL}`;
}
