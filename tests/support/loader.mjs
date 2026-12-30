// Redirects `sdk` and `sdk/*` imports to the in-memory fake.
export async function resolve(specifier, context, next) {
    if (specifier === "sdk/db") {
        return { url: new URL("./fake-sdk-db.mjs", import.meta.url).href, shortCircuit: true };
    }
    if (specifier === "sdk" || specifier.startsWith("sdk/")) {
        return { url: new URL("./fake-sdk.mjs", import.meta.url).href, shortCircuit: true };
    }
    return next(specifier, context);
}
