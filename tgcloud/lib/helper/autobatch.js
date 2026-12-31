// Auto-batch decisions, kept free of SDK calls so they can be unit-tested.
//
// A channel post with a quality tag ("Show.S01E01.1080p.mkv") is stored as a
// pending record. Two modes group the records into "runs":
//   season (default): same base name and quality, so one quality of many episodes.
//   episode: same episode key with different qualities, so all qualities of one episode.
// A run becomes a batch link once it has enough files and nothing new
// has arrived for `window` seconds. Smaller runs are dropped after the window.

export const MAX_RUN = 100; // same cap as the batch link resolver
export const MAX_GAP = 3; // max message-id distance inside one run (skips text posts)

/**
 * posts: [{ id, base, quality, ts }] for one channel.
 * Returns runs (arrays of posts) in id order.
 */
export function buildRuns(posts, { maxRun = MAX_RUN, maxGap = MAX_GAP, episodeMode = false } = {}) {
    const sorted = [...posts].sort((a, b) => a.id - b.id);
    const runs = [];
    let current = null;
    for (const post of sorted) {
        const last = current?.at(-1);
        const sameGroup = episodeMode
            ? !current?.some((p) => p.quality === post.quality) // each quality once per episode
            : last?.quality === post.quality;
        const continues =
            last &&
            last.base === post.base &&
            sameGroup &&
            post.id - last.id <= maxGap &&
            post.id - current[0].id < maxRun &&
            current.length < maxRun;
        if (continues) {
            current.push(post);
        } else {
            current = [post];
            runs.push(current);
        }
    }
    return runs;
}

/**
 * Split runs into what to do now:
 *   batches: settled and big enough -> build a batch link
 *   expired: settled but too small  -> drop the pending records
 *   pending: still receiving posts  -> check again later
 */
export function settleRuns(posts, { now, window, minFiles, episodeMode = false }) {
    const batches = [];
    const expired = [];
    const pending = [];
    for (const run of buildRuns(posts, { episodeMode })) {
        const newest = Math.max(...run.map((p) => p.ts));
        if (now - newest < window) pending.push(run);
        else if (run.length >= minFiles) batches.push(run);
        else expired.push(run);
    }
    return { batches, expired, pending };
}
