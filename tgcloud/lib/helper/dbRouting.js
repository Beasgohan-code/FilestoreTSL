// Multi-DB routing: spreads new files round-robin over the DB channels.
// Pure. The counter itself is kept with kv.incr in the plugin.

/** Channel ids from free text ("-1001 -1002, -1003"). Only -100… ids are kept. */
export function parseChannelIds(text = "") {
    const ids = [];
    for (const token of String(text).split(/[\s,]+/).filter(Boolean)) {
        if (!/^-100\d{5,}$/.test(token)) continue;
        const id = Number(token);
        if (!ids.includes(id)) ids.push(id);
    }
    return ids;
}

/** The main DB channel first, then the extras, without duplicates or empties. */
export function dbPool(main, extras = []) {
    const pool = [];
    for (const id of [main, ...extras]) {
        if (id && !pool.includes(id)) pool.push(id);
    }
    return pool;
}

/**
 * The pool rotated to start at index: the routed channel first, then the rest in order.
 * Used as the fallback order when a copy fails.
 */
export function candidateOrder(pool, index) {
    if (!pool.length) return [];
    const start = index < 0 ? 0 : index;
    return pool.map((_, i) => pool[(start + i) % pool.length]);
}

/** counter is the value kv.incr returned (1 for the first file). Returns an index into the pool. */
export function routeIndex(counter, size) {
    if (size <= 0) return -1;
    return (Math.max(Number(counter) || 1, 1) - 1) % size;
}
