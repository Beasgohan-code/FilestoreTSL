// Filename quality helpers: detect 480p/720p/1080p/4K tags, strip them to a
// base name, and decide whether two files are variants of the same release.
// Pure functions with no SDK imports, so they run in the bot and in `node --test`.

// Order = display priority (lower sorts first). Token boundaries stop
// "4K" matching inside "4KB" and "720p" matching inside "1720p".
export const QUALITY_PATTERNS = [
    { label: "360p", re: /(?<![0-9a-z])360p(?![0-9a-z])/i, priority: 0 },
    { label: "480p", re: /(?<![0-9a-z])480p(?![0-9a-z])/i, priority: 1 },
    { label: "720p", re: /(?<![0-9a-z])720p(?![0-9a-z])/i, priority: 2 },
    { label: "1080p", re: /(?<![0-9a-z])1080p(?![0-9a-z])/i, priority: 3 },
    { label: "HDRip", re: /(?<![0-9a-z])HD[ -]?Rip(?![0-9a-z])/i, priority: 4 },
    { label: "4K", re: /(?<![0-9a-z])(?:4K|2160p)(?![0-9a-z])/i, priority: 5 },
];

const NOISE_PATTERNS = [
    /S\d+E\d+/gi, // S01E01
    /\bS\d+\b/gi, // S01 on its own
    /Season\s*\d+/gi,
    /Episode\s*\d+/gi,
    /\b(19|20)\d{2}\b/g, // release year
    /BluRay|BRRip|WEB-?Rip|WEB-?DL/gi,
    /x26[45]|HEVC/gi,
    /\b(Dual|Audio|Multi|mkv|mp4|avi)\b/gi,
    /\[[^\]]*\]/g, // [group]
    /\([^)]*\)/g, // (year)
];

/** Return the quality label found in a filename, or null. */
export function extractQuality(filename) {
    const name = String(filename ?? "");
    for (const { label, re } of QUALITY_PATTERNS) {
        if (re.test(name)) return label;
    }
    return null;
}

/** Sort key for a quality label; unknown labels sort last. */
export function qualityPriority(label) {
    return QUALITY_PATTERNS.find((q) => q.label === label)?.priority ?? 999;
}

/**
 * "Movie.Name.S01E01.1080p.mkv" -> "Movie Name".
 * Strips the extension, separators, quality tags, season/episode, years and brackets.
 */
export function getBaseName(filename) {
    let name = String(filename ?? "");
    const dot = name.lastIndexOf(".");
    if (dot > 0) name = name.slice(0, dot);
    name = name.replace(/[._\-/;:,\\]+/g, " ");
    for (const { re } of QUALITY_PATTERNS) name = name.replace(re, " ");
    for (const re of NOISE_PATTERNS) name = name.replace(re, " ");
    return name.replace(/\s+/g, " ").trim();
}

/** Like getBaseName but also drops leading or trailing episode numbers ("07 Title"). */
export function getSeriesName(filename) {
    let name = getBaseName(filename);
    name = name
        .replace(/\bE\d+\b/gi, " ")
        .replace(/\bEp\d+\b/gi, " ")
        .replace(/\bEpisode\s*\d+\b/gi, " ")
        .replace(/^\d+\s+/, " ")
        .replace(/\s+\d+$/, " ");
    return name.replace(/\s+/g, " ").trim();
}

/** Parse S01E02 / S01-E02 / S01_E02. Returns {season, episode} or nulls. */
export function parseEpisode(filename) {
    const m = /S(\d+)[._-]*E(\d+)/i.exec(String(filename ?? ""));
    return m
        ? { season: Number(m[1]), episode: Number(m[2]) }
        : { season: null, episode: null };
}

/**
 * Key for episode mode: the series name plus the episode, so every quality of one episode
 * shares it. Files without an episode number (movies) just use the base name.
 */
export function episodeKey(filename) {
    const base = getBaseName(filename);
    const { season, episode } = parseEpisode(filename);
    if (season === null) return base;
    return `${base} S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")}`;
}

/** True when two filenames are the same release at different qualities. */
export function isQualityVariant(a, b) {
    const qa = extractQuality(a);
    const qb = extractQuality(b);
    if (!qa || !qb || qa === qb) return false;
    // Base names drop the episode, so compare it separately: E01 != E02.
    const ea = parseEpisode(a);
    const eb = parseEpisode(b);
    if (ea.season !== eb.season || ea.episode !== eb.episode) return false;
    return getBaseName(a).toLowerCase() === getBaseName(b).toLowerCase();
}
