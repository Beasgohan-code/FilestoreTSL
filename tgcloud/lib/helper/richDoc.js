// Builds one document as two renderings: rich HTML for sendRichMessage (Bot API 10.1+)
// and classic HTML for sendMessage. Pure apart from trSmallCaps, so the same calls give both.
//
// Words (headings, labels, sentences) are set in small caps. Values, codes and links are data,
// so they are shown exactly as given. Every string is escaped here: pass raw text, not markup.
import { trSmallCaps } from "../config.js";

export const MAX_RICH_CHARS = 32_768;

export const esc = (value) =>
    String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");

// words in small caps, then escaped (order matters: small caps keeps entities whole)
const word = (value) => esc(trSmallCaps(String(value ?? "")));

export function createDoc() {
    const rich = [];
    const plain = [];

    const doc = {
        heading(text, level = 2) {
            const n = Math.min(Math.max(level, 1), 6);
            rich.push(`<h${n}>${word(text)}</h${n}>`);
            plain.push(`<b>${word(text)}</b>`);
            return doc;
        },
        para(text) {
            rich.push(`<p>${word(text)}</p>`);
            plain.push(word(text));
            return doc;
        },
        // rows of [label, value]. Labels are words; values are data, shown as given.
        pairs(rows, [head = "Item", value = "Value"] = []) {
            const cells = (cols, tag, labels) =>
                `<tr>${cols
                    .map((c, i) => `<${tag}>${labels[i] ? word(c) : esc(c)}</${tag}>`)
                    .join("")}</tr>`;
            rich.push(
                `<table bordered>${cells([head, value], "th", [1, 1])}${rows
                    .map((r) => cells(r, "td", [1, 0]))
                    .join("")}</table>`,
            );
            plain.push(
                `<blockquote>${rows
                    .map(([k, v]) => `${word(k)}: <code>${esc(v)}</code>`)
                    .join("\n")}</blockquote>`,
            );
            return doc;
        },
        // items: a string, or { lead, text } where lead is a code such as /credits (kept exact)
        list(items) {
            const line = (item) =>
                typeof item === "string"
                    ? word(item)
                    : `<code>${esc(item.lead)}</code> ${item.text ? `— ${word(item.text)}` : ""}`.trim();
            rich.push(`<ul>${items.map((i) => `<li>${line(i)}</li>`).join("")}</ul>`);
            plain.push(items.map((i) => `• ${line(i)}`).join("\n"));
            return doc;
        },
        // raw: true keeps the text exact (links and IDs); the default sets it in small caps
        quote(text, { raw = false } = {}) {
            const shown = raw ? esc(text) : word(text);
            rich.push(`<blockquote>${shown}</blockquote>`);
            plain.push(`<blockquote>${shown}</blockquote>`);
            return doc;
        },
        rich: () => rich.join("\n"),
        classic: () => plain.join("\n"),
    };
    return doc;
}
