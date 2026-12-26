import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { exampleOf, sampleDatabase } from "../app/lib/docs/examples";
import { changesBetween } from "../app/lib/docs/examplesChanges";
import { highlightBlock, nameOf } from "../app/lib/docs/examplesHighlight";

// The documentation itself is fetched when the site is built, so these tests bring their own examples

const STORE = "0fcc0bf0-ed18-4ab8-b558-9848e18058f4";
const runs = (code: string, language = "javascript") => exampleOf(code, language) !== null;
const last = (code: string) => sampleDatabase().runAll(code).at(-1)!;

describe("which examples get a Run button", () => {
  it("offers what runs and finds something", () => {
    expect(runs(`db.stores.find({ _id: "${STORE}" })`)).toBe(true);
    expect(runs("db.stores.countDocuments({})", "mongosh")).toBe(true);
  });

  it.each([
    ["finds nothing", 'db.stores.find({ _id: "not-there" })'],
    ["changes nothing", 'db.stores.updateOne({ _id: "not-there" }, { $set: { a: 1 } })'],
    ["asks for a field that no store has", "db.stores.find({}, { _id: 0, noSuchField: 1 })"],
    ["uses an operator that does not exist", "db.stores.aggregate([{ $noSuchStage: {} }])"],
    ["needs a server", "db.stores.createIndex({ name: 1 })"],
    ["is only a pattern of a call", "db.collection.find(<query>, <projection>)"],
    ["reads a collection that nobody filled", "db.unheardOf.find({})"],
  ])("leaves out an example that %s", (_, code) => {
    expect(runs(code)).toBe(false);
  });

  it("never offers a block without a query on db", () => {
    expect(runs("{ $match: { name: 1 } }")).toBe(false);
    expect(runs('const client = new MongoClient("mongodb://localhost");')).toBe(false);
  });

  it("steps over an index that is made before a query", () => {
    const code = 'db.films.insertOne({ title: "Dune" })\ndb.films.createIndex({ title: 1 })\ndb.films.find({ title: "Dune" })';
    expect(runs(code)).toBe(true);
  });

  it("goes by the language too", () => {
    for (const language of ["json", "bash", "sql", "python", "output"]) {
      expect(runs("db.stores.countDocuments({})", language)).toBe(false);
    }
  });
});

describe("examples do not touch each other", () => {
  it("keeps a write away from the next example", () => {
    expect(runs('db.stores.deleteMany({})')).toBe(true);
    expect(runs("db.stores.countDocuments({})")).toBe(true);
    expect(last("db.stores.countDocuments({})").value).toBe(1117);
  });

  it("keeps changed fields away too", () => {
    const read = `db.stores.findOne({ _id: "${STORE}" })`;
    const before = JSON.stringify(last(read).documents);
    last(`db.stores.updateOne({ _id: "${STORE}" }, { $push: { "sales.salesByCategory": { categoryName: "Tea" } }, $set: { "location.lat": 0 } })`);
    expect(JSON.stringify(last(read).documents)).toBe(before);
  });
});

describe("collections that a page brings along", () => {
  let folder = "";
  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(folder, { recursive: true, force: true });
  });

  it("runs the page's own insert before an example that needs it", () => {
    folder = mkdtempSync(join(tmpdir(), "examples-"));
    symlinkSync(join(process.cwd(), "public"), join(folder, "public"));
    mkdirSync(join(folder, "reference/operators"), { recursive: true });
    const insert = 'db.ratings.insertMany([{ _id: 1, stars: 5 }, { _id: 2, stars: 3 }])';
    const find = "db.ratings.find({ stars: 5 })";
    writeFileSync(join(folder, "reference/operators/rate.md"), `\`\`\`javascript\n${insert}\n\`\`\`\n\n\`\`\`javascript\n${find}\n\`\`\`\n`);
    vi.spyOn(process, "cwd").mockReturnValue(folder);

    const page = "/docs/reference/operators/rate.md";
    expect(exampleOf(find, "javascript", page)?.setup).toBe(insert);
    expect(exampleOf(insert, "javascript", page)?.setup).toBe("");
    expect(exampleOf(find, "javascript", "/docs/reference/operators/other.md")).toBeNull();
  });
});

// DocumentDB gives the same numbers for the same 1,117 stores
describe("known answers", () => {
  it.each([
    ['db.stores.find({ "sales.totalSales": { $gt: 35000 } }, { name: 1 })', 2],
    ['db.stores.aggregate([{ $match: { company: "First Up Consultants" } }, { $group: { _id: "$company", n: { $sum: 1 } } }])', 1],
  ])("%s", (query, length) => {
    expect(last(query).documents).toHaveLength(length);
  });

  it("counts the stores of a company", () => {
    expect(last('db.stores.countDocuments({ company: "First Up Consultants" })').value).toBe(103);
  });

  it("rounds half to even, as the server does", () => {
    const query = `db.stores.aggregate([{ $match: { _id: "${STORE}" } }, { $project: { _id: 0, a: { $round: [2.5, 0] }, b: { $round: [3.5, 0] } } }])`;
    expect(last(query).documents).toEqual([{ a: 2, b: 4 }]);
  });

  it("refuses a second document with the same _id", () => {
    expect(() => last(`db.stores.insertOne({ _id: "${STORE}" })`)).toThrow(/already exists/);
  });
});

describe("what a write changed", () => {
  it("names the deepest field with its old and new value", () => {
    expect(changesBetween({ a: { b: 1, c: 2 }, d: 3 }, { a: { b: 1, c: 5 }, d: 3 })).toEqual([{ path: "a.c", before: 2, after: 5 }]);
  });

  it("tells added and removed entries of a list apart from moved ones", () => {
    expect(changesBetween({ list: [1, 2, 3] }, { list: [2, 3] })).toEqual([{ path: "list", before: 1, after: undefined }]);
    expect(changesBetween({ list: [1] }, { list: [1, 2] })).toEqual([{ path: "list", before: undefined, after: 2 }]);
  });
});

describe("highlighting", () => {
  const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

  it.each([
    ["javascript", 'db.stores.find({ "a<b": { $gt: 1 } }) // <none> & more'],
    ["json", '{ "name": "A & <b>", "n": -1.5, "ok": true }'],
    ["bash", "docker run -p 10260:10260 \\\n  --name db 'x<y'"],
    ["powershell", "docker run `\n  --name db\n\nmongosh"],
    ["text", "mongodb://localhost:27017/shop\nmongodb://a:b@localhost:10260/?tls=true&x=<y>"],
    ["python", "client = MongoClient('a', tls=True)  # <x>"],
    ["sql", "SELECT 1 FROM t WHERE a < 'b';"],
    ["output", "<html> & text"],
    ["unknown", "<script>alert(1)</script>"],
  ])("keeps the text of %s as it is", (language, code) => {
    const html = highlightBlock(code, language);
    expect(text(html)).toBe(code);
    expect(html.replace(/<\/?span[^>]*>|<wbr>/g, "")).not.toMatch(/[<>]/);
  });

  it("breaks long names where their parts meet, and keeps the mark at the end with the last part", () => {
    const [, image] = highlightBlock("docker run \\\n  ghcr.io/documentdb/documentdb/documentdb-local:latest \\\n  --init-data true", "bash").split("\n");
    expect(text(image.replace(/<wbr>/g, "|"))).toBe("  ghcr.io/|documentdb/|documentdb/|documentdb-local:|latest \\");
  });

  it("tells the names in JSON from the values", () => {
    expect(highlightBlock('{"a": "b"}', "json")).toBe('{<span class="tok-key">"a"</span>: <span class="tok-string">"b"</span>}');
  });

  it("names a block by what it holds", () => {
    expect(nameOf("db.stores.find({})", "javascript")).toBe("stores.find example");
    expect(nameOf("{}", "json")).toBe("JSON");
  });
});
