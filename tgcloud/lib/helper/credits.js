// Credit reports for staff. Pure: takes plain user rows.

const num = (v) => Number(v) || 0;

/** Users with a balance, richest first. */
export function topHolders(users, limit = 10) {
    return users
        .filter((u) => num(u.credits) > 0)
        .sort((a, b) => num(b.credits) - num(a.credits) || a.id - b.id)
        .slice(0, limit)
        .map((u) => ({ id: u.id, credits: num(u.credits) }));
}

export function creditTotals(users) {
    let holders = 0;
    let balance = 0;
    let earned = 0;
    let spent = 0;
    for (const u of users) {
        if (num(u.credits) > 0) holders++;
        balance += num(u.credits);
        earned += num(u.totalCredits);
        spent += num(u.usedCredits);
    }
    return { holders, balance, earned, spent };
}
