// Stub for `sdk/db`: modules import it at load time (schema declarations, query
// builders). Every call returns a chainable no-op so the imports succeed.
const chain = new Proxy(function () {}, {
    get: (_t, key) => (key === "then" ? undefined : chain),
    apply: () => chain,
    construct: () => chain,
});
const stub = chain;
export const table = stub, integer = stub, text = stub, boolean = stub, json = stub, index = stub,
    check = stub, real = stub, numeric = stub, blob = stub;
export const eq = stub, ne = stub, gt = stub, gte = stub, lt = stub, lte = stub, and = stub, or = stub,
    not = stub, asc = stub, desc = stub, sql = stub, inArray = stub, like = stub, isNull = stub;
export default chain;
