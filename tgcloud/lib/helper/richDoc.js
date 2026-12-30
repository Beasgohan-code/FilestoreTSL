// Builds one document as two renderings: rich HTML for sendRichMessage (Bot API 10.1+)
// and classic HTML for sendMessage. Pure, so the same calls give both.
// Every string passed in is escaped here, so pass raw text, not markup.

export const MAX_RICH_CHARS = 32_768;

export const esc = (value) =>
    String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");

export function createDoc() {
    const rich = [];
    const plain = [];

    const doc = {
        heading(text, level = 2) {
            const n = Math.min(Math.max(level, 1), 6);
            rich.push(`<h${n}>${esc(text)}</h${n}>`);
            plain.push(`<b>${esc(text)}</b>`);
            return doc;
        },
        para(text) {
            rich.push(`<p>${esc(text)}</p>`);
            plain.push(esc(text));
            return doc;
        },
        // rows of [label, value]; values are shown in code style
        pairs(rows, [head = "Item", value = "Value"] = []) {
            const cells = (cols, tag) =>
                `<tr>${cols.map((c) => `<${tag}>${esc(c)}</${tag}>`).join("")}</tr>`;
            rich.push(
                `<table bordered>${cells([head, value], "th")}${rows
                    .map((r) => cells(r, "td"))
                    .join("")}</table>`,
            );
            plain.push(
                `<blockquote>${rows
                    .map(([k, v]) => `${esc(k)}: <code>${esc(v)}</code>`)
                    .join("\n")}</blockquote>`,
            );
            return doc;
        },
        list(items) {
            rich.push(`<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`);
            plain.push(items.map((i) => `• ${esc(i)}`).join("\n"));
            return doc;
        },
        quote(text) {
            rich.push(`<blockquote>${esc(text)}</blockquote>`);
            plain.push(`<blockquote>${esc(text)}</blockquote>`);
            return doc;
        },
        // a line of plain text in both renderings, for things like the emoji rules
        line(text) {
            rich.push(`<p>${esc(text)}</p>`);
            plain.push(esc(text));
            return doc;
        },
        rich: () => rich.join("\n"),
        classic: () => plain.join("\n"),
    };
    return doc;
}
