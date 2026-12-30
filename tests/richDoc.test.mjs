// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createDoc, esc, MAX_RICH_CHARS } from "../tgcloud/lib/helper/richDoc.js";

test("escapes user text in both renderings", () => {
    assert.equal(esc("<b>&</b>"), "&lt;b&gt;&amp;&lt;/b&gt;");
    const d = createDoc().para("<script>x</script>").pairs([["<k>", "a&b"]]);
    assert.ok(!d.rich().includes("<script>"));
    assert.ok(!d.classic().includes("<k>"));
    assert.ok(d.classic().includes("&lt;k&gt;"));
});

test("rich rendering uses headings, tables and lists", () => {
    const d = createDoc()
        .heading("Wallet", 2)
        .pairs([["Balance", "10"], ["Spent", "3"]], ["Field", "Amount"])
        .list(["one", "two"]);
    const html = d.rich();
    assert.match(html, /<h2>Wallet<\/h2>/);
    assert.match(html, /<table bordered><tr><th>Field<\/th><th>Amount<\/th><\/tr>/);
    assert.match(html, /<td>Balance<\/td><td>10<\/td>/);
    assert.match(html, /<ul><li>one<\/li><li>two<\/li><\/ul>/);
});

test("classic rendering has no rich-only tags", () => {
    const d = createDoc()
        .heading("Wallet")
        .pairs([["Balance", "10"]])
        .list(["a"])
        .quote("q");
    const plain = d.classic();
    assert.ok(!/<(h[1-6]|table|tr|td|th|ul|li)[\s>]/.test(plain), plain);
    assert.match(plain, /<b>Wallet<\/b>/);
    assert.match(plain, /<code>10<\/code>/);
});

test("heading level is clamped to 1-6", () => {
    assert.match(createDoc().heading("x", 9).rich(), /<h6>x<\/h6>/);
    assert.match(createDoc().heading("x", 0).rich(), /<h1>x<\/h1>/);
});

test("the size limit is the documented one", () => {
    assert.equal(MAX_RICH_CHARS, 32768);
});
