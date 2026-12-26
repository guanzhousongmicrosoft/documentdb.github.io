import { describe, expect, it, vi } from "vitest";
import { filesFromDrop, filesFromInput, scanFiles, wantsFile, wantsFolder, type ScanOptions, type SourceFile } from "../app/lib/move/scanCode";
import { worst } from "../app/lib/support/find";
import type { SupportEntry, SupportKind, SupportState } from "../app/lib/support/types";

const entry = (name: string, kind: SupportKind, state: SupportState = "works", aliases?: string[]): SupportEntry => ({ name, kind, state, aliases });

// Its own list, so that the next version of DocumentDB does not change these tests
const entries: SupportEntry[] = [
  ...["$match", "$group", "$lookup", "$project", "$search", "$set"].map((name) => entry(name, "stage")),
  entry("$changeStream", "stage", "no", ["watch"]),
  entry("$listSearchIndexes", "stage", "no"),
  ...["$gt", "$in", "$and", "$or", "$like", "$text"].map((name) => entry(name, "query")),
  entry("$where", "query", "no"),
  entry("$function", "expression", "no"),
  ...["$sum", "$gt"].map((name) => entry(name, "expression")),
  entry("$sum", "accumulator"),
  ...["$set", "$inc"].map((name) => entry(name, "update")),
  ...["find", "insert", "update", "delete", "aggregate", "count", "distinct", "create", "drop", "ping", "validate", "explain", "collStats"].map((name) => entry(name, "command")),
  entry("createIndexes", "command", "works", ["createIndex"]),
  entry("bulkWrite", "command", "no"),
  entry("Bulk writes", "option", "works", ["bulkWrite"]),
  entry("replSetGetStatus", "command", "no", ["rs.status"]),
  entry("getParameter", "command", "no"),
  entry("createUser", "command", "setting"),
  entry("hostInfo", "command", "ignored"),
  entry("hint", "option"),
  entry("Collation", "option", "setting", ["collation"]),
  entry("Capped collections", "option", "no", ["capped"]),
  entry("Time series collections", "option", "no", ["timeseries"]),
  entry("Read from secondaries", "option", "no", ["readPreference"]),
  entry("MONGODB-X509", "option", "no"),
  entry("Network compression", "option", "ignored", ["compressors"]),
  entry("Text search with $search", "option", "no"),
  entry("additionalProperties in a schema", "option", "no", ["additionalProperties", "patternProperties"]),
  entry("keyValue of a duplicate key", "option", "no", ["keyValue", "keyPattern", "duplicate key", "E11000", "11000"]),
];

const file = (path: string, text: string): SourceFile => ({ path, size: text.length, text: async () => text });
const scan = (files: Record<string, string>, options?: ScanOptions) =>
  scanFiles(Object.entries(files).map(([path, text]) => file(path, text)), entries, options);
/** "watch no src/a.ts:3" for each name, in the order of the report */
const read = async (files: Record<string, string>) => (await scan(files)).uses.map(({ name, entries: matches, places }) =>
  `${name} ${worst(matches) ?? "unknown"} ${places.map((place) => `${place.file}:${place.line}`).join(" ")}`);
/** The names in one file */
const names = async (path: string, text: string) => (await scan({ [path]: text })).uses.map(({ name, entries: matches }) => `${name} ${worst(matches) ?? "unknown"}`);

describe("which files are read", () => {
  const wanted = (paths: string) => paths.split(" ").filter((path) => wantsFile(path, 100));

  it("reads every language that has a driver", () => {
    const all = "a.js src/a.ts src/a.tsx a.mjs a.cjs a.py a.java a.kt a.scala a.go a.cs a.vb a.rb a.php a.rs a.swift a.ex a.exs a.c a.cpp a.dart a.vue a.svelte";
    expect(wanted(all)).toEqual(all.split(" "));
    expect(wanted("README.md a.css a.html a.png Dockerfile a.sql")).toEqual([]);
  });

  it("leaves out dependencies, what was built and what was generated", () => {
    expect(wanted("node_modules/a/index.js vendor/a.php venv/lib/a.py dist/a.js web/build/a.js target/a.java .git/a.js .next/server/a.js obj/a.cs src/__pycache__/a.py")).toEqual([]);
    expect(wanted("public/jquery.min.js src/types.d.ts api/order.pb.go lib/order.g.dart")).toEqual([]);
    // Node keeps scripts in bin, and .NET what it builds
    expect(wanted("bin/seed.js bin/Release/net9.0/a.cs")).toEqual(["bin/seed.js"]);
    expect(wantsFolder("packages/api/node_modules")).toBe(false);
    expect(wantsFolder("packages/api/src")).toBe(true);
  });

  it("reads JSON and YAML only where a query can be", () => {
    expect(wanted("queries/top.json reports/sales.yaml package.json package-lock.json pnpm-lock.yaml tsconfig.build.json locales/en.json docker-compose.yml .eslintrc.json")).toEqual(["queries/top.json", "reports/sales.yaml", "docker-compose.yml"]);
  });

  it("leaves out empty files and files over 1 MB", () => {
    expect(wantsFile("a.js", 0)).toBe(false);
    expect(wantsFile("a.js", 1_000_000)).toBe(true);
    expect(wantsFile("a.js", 1_000_001)).toBe(false);
  });
});

describe("MongoDB in each language", () => {
  it.each([
    ["a.ts", `import { MongoClient } from "mongodb";\nconst orders = db.collection<Order>("orders");\nconst stream = orders.watch<Change>([], { fullDocument: "updateLookup" });\nawait orders.insertOne({ a: 1 });`, ["watch no", "insertOne works"]],
    ["a.js", `const mongoose = require("mongoose");\nconst Order = mongoose.model("Order", schema);\nOrder.watch().on("change", print);\nOrder.find({ $where: "this.a" }).collation({ locale: "de" });`, ["$where no", "watch no", "collation setting", "find works"]],
    ["a.py", `from pymongo import MongoClient\nwith db.orders.watch() as stream:\n    pass\ndb.create_collection("log", capped=True, size=1000)\ndb.orders.insert_many(rows)`, ["capped no", "watch no", "create_collection works", "insert_many works"]],
    ["A.java", `import com.mongodb.client.MongoCollection;\nclass A {\n  void a() {\n    orders.watch();\n    MongoCollection<Document> orders = db.getCollection("orders");\n    db.runCommand(new Document("replSetGetStatus", 1));\n  }\n}`, ["replSetGetStatus no", "watch no"]],
    ["B.java", `import org.springframework.data.mongodb.core.ReactiveMongoTemplate;\nFlux<Order> all = template.changeStream(Order.class).listen();`, ["changeStream no"]],
    ["a.go", `import (\n\t"go.mongodb.org/mongo-driver/mongo"\n)\nstream, err := coll.Watch(ctx, mongo.Pipeline{})\ndb.RunCommand(ctx, bson.D{{"ping", 1}})\ndb.CreateCollection(ctx, "log", options.CreateCollection().SetCapped(true))`, ["capped no", "Watch no", "CreateCollection works", "ping works"]],
    ["A.cs", `using MongoDB.Driver;\nvar orders = db.GetCollection<Order>("orders");\nusing var cursor = await orders.WatchAsync();\nawait orders.InsertManyAsync(rows);\ndb.RunCommand<BsonDocument>("{ getParameter: 1 }");`, ["getParameter no", "WatchAsync no", "InsertManyAsync works"]],
    ["a.rb", `require "mongo"\nclient[:orders].watch.each { |change| puts change }\nclient[:orders].insert_one(a: 1)`, ["watch no", "insert_one works"]],
    ["a.php", `<?php\nuse MongoDB\\Client;\n$orders = $client->shop->orders;\n$stream = $orders->watch([], ['fullDocument' => 'updateLookup']);\n$client->shop->orders->insertOne(['a' => 1]);\n$client->admin->command(['replSetGetStatus' => 1]);`, ["replSetGetStatus no", "watch no", "insertOne works"]],
    ["a.rs", `use mongodb::{Client, Collection};\nlet orders: Collection<Order> = db.collection("orders");\nlet stream = orders.watch().await?;\norders.find(doc! { "a": { "$gt": 1 } }).await?;`, ["watch no", "$gt works", "find works"]],
    ["a.ex", `alias Mongo.Collection\nMongo.watch_collection(:mongo, "orders", [], fn doc -> doc end)\nMongo.insert_one(:mongo, "orders", %{a: 1})`, ["Mongo.watch_collection no", "insert_one works"]],
    ["a.c", `#include <mongoc/mongoc.h>\nstream = mongoc_collection_watch (coll, pipeline, NULL);\nmongoc_collection_insert_one (coll, doc, NULL, NULL, &error);\nmongoc_collection_destroy (coll);`, ["mongoc_collection_watch no", "mongoc_collection_insert_one works"]],
    ["A.kt", `import com.mongodb.kotlin.client.coroutine.MongoCollection\nval orders = db.getCollection<Order>("orders")\norders.watch().collect { println(it) }`, ["watch no"]],
    ["a.dart", `import 'package:mongo_dart/mongo_dart.dart';\nfinal orders = db.collection('orders');\nawait orders.insertOne({'a': 1});`, ["insertOne works"]],
    ["a.vue", `<template><p :title="$t('a')">{{ $where }}</p></template>\n<script>\nimport { ObjectId } from "bson";\nexport default { data: () => ({ filter: { $or: [] } }) };\n</script>`, ["$or works"]],
    ["queries/top.json", `[{ "$match": { "a": 1 } }, { "$group": { "_id": "$b", "n": { "$sum": 1 } } }]`, ["$group works", "$match works", "$sum works"]],
  ])("reads %s", async (path, text, expected) => {
    expect(await names(path, text)).toEqual(expected);
  });

  it("knows a model by its name in the other files", async () => {
    expect(await read({
      "models/order.js": `const mongoose = require("mongoose");\nmodule.exports = mongoose.model("Order", schema);`,
      "jobs/live.js": `const Order = require("../models/order");\nOrder.watch().on("change", print);\nOrder.distinct("city");`,
      "jobs/other.js": `Order.count();\nStock.count();`,
    })).toEqual(["watch no jobs/live.js:2", "count works jobs/other.js:1", "distinct works jobs/live.js:3"]);
  });

  it("knows projects that take the driver in without an import", async () => {
    // Ruby with Bundler, and a model of Mongoid
    expect(await read({ "config/mongo.rb": `$mongo = Mongo::Client.new(ENV["DB"])`, "app/feed.rb": `$mongo[:orders].watch.each { |change| puts change }` })).toEqual(["watch no app/feed.rb:1"]);
    expect(await read({ "order.rb": `class Order\n  include Mongoid::Document\nend`, "feed.rb": `Order.collection.watch.each { |change| puts change }` })).toEqual(["watch no feed.rb:1"]);
    expect(await read({ "mix.exs": `defp deps, do: [{:mongodb_driver, "~> 1.4"}]`, "lib/feed.ex": `Mongo.watch_collection(:mongo, "orders", [], &handle/1)` })).toEqual(["Mongo.watch_collection no lib/feed.ex:1"]);
    expect(await read({ "lib/repo.ex": `use Ecto.Repo, otp_app: :shop, adapter: Mongo.Ecto`, "priv/1.exs": `create table(:log, options: [capped: true, size: 1024])` })).toEqual(["capped no priv/1.exs:1"]);
    expect(await read({ "index.php": `<?php\n$orders = (new MongoDB\\Client("mongodb://db"))->shop->orders;\nforeach ($orders->watch() as $change) {}` })).toEqual(["watch no index.php:3"]);
    expect(await read({ "settings.py": `DATABASES = {"default": {"ENGINE": "django_mongodb_backend"}}`, "views.py": `Order.objects.raw_aggregate([{"$search": {"index": "a"}}])` })).toEqual(["$search no views.py:1"]);
    expect(await read({ "db.ts": `new DataSource({ type: "mongodb", url })`, "feed.ts": `const orders = db.getMongoRepository(Order);\norders.watch([]);` })).toEqual(["watch no feed.ts:2"]);
    expect(await read({ "models/order.ts": `export const Order = defineMongooseModel({ name: "Order" });`, "api/feed.ts": `Order.watch()` })).toEqual(["watch no api/feed.ts:1"]);
    expect(await read({ "schema.prisma": `datasource db {\n  provider = "mongodb"\n}`, "a.ts": `prisma.order.count();\nprisma.$runCommandRaw({ replSetGetStatus: 1 });` })).toEqual(["replSetGetStatus no a.ts:2"]);
    expect(await read({ "schema.prisma": `datasource db {\n  provider = "postgresql"\n}`, "a.ts": `prisma.order.count({ where: { open: true } });` })).toEqual([]);
  });

  it("reads what stands in an address", async () => {
    expect(await names("config.js", `require("mongodb");\nconst url = "mongodb://a:b@c:27017/shop?replicaSet=rs0&readPreference=secondary&compressors=zlib";`))
      .toEqual(["readPreference no", "replicaSet no", "compressors ignored"]);
    expect(await names("config.js", `require("mongodb");\nconst url = "mongodb+srv://c/shop?readPreference=nearest&authMechanism=MONGODB-X509&replicaSet=";`)).toEqual(["authMechanism no"]);
    expect(await names("config.py", `from pymongo import MongoClient\nMongoClient(host, replicaSet="rs0")`)).toEqual(["replicaSet no"]);
    expect(await read({ "app.js": `require("mongodb");`, "config/default.json": `{\n"db": { "url": "mongodb://a/shop?replicaSet=rs0" },\n"ns": "local.oplog.rs", "capped": true }`, "docker-compose.yml": "services:\n  api:\n    environment:\n      DB: mongodb://db:27017/?replicaSet=rs0" }))
      .toEqual(["replicaSet no config/default.json:2 docker-compose.yml:4"]);
    // An address alone is no app: the settings of a monitor have it too
    expect((await scan({ "config/default.json": `{ "url": "mongodb://a/shop?replicaSet=rs0" }` })).uses).toEqual([]);
  });

  it("finds those who read the oplog, and Atlas search", async () => {
    expect(await names("a.js", `require("mongodb");\nclient.db("local").collection("oplog.rs").find({ ts: { $gt: last } });`)).toEqual(["oplog.rs no", "$gt works", "find works"]);
    expect(await names("a.js", `require("mongodb");\norders.aggregate([{ $search: { text: {} } }]);\ndb.collection("a").listSearchIndexes();`)).toEqual(["$search no", "listSearchIndexes no"]);
    expect(await names("a.js", `require("mongodb");\ndb.collection("a").find({ $text: { $search: "coffee" } });`)).toEqual(["$text works", "find works"]);
  });

  it("reports a stage that nobody has checked, but no other name with a dollar sign", async () => {
    expect(await names("a.js", `require("mongodb");\ndb.collection("a").aggregate([{ $match: {} }, { $brandNew: {} }]);\nconst x = { $mine: 1 };`))
      .toEqual(["$brandNew unknown", "$match works", "aggregate works"]);
  });

  it("leaves the private methods of an app out, and counts the call in them", async () => {
    const code = `from pymongo import MongoClient\nclass Store:\n    def _watch(self, pipeline):\n        return self.collection.watch(pipeline)\n    def run(self):\n        field._validate(value)\n        self._collection._aggregate([])\n        return self._watch([])`;
    expect(await read({ "store.py": code })).toEqual(["watch no store.py:4"]);
  });

  it("tells the bulkWrite of a client from a collection that is called client", async () => {
    expect(await names("a.js", `require("mongodb");\nclient.bulkWrite([{ namespace: "shop.a", name: "insertOne", document: {} }]);`)).toEqual(["bulkWrite no"]);
    expect(await names("a.py", `import pymongo\nself.client.bulk_write(operations)`)).toEqual(["bulk_write works"]);
  });
});

describe("details of a duplicate key error", () => {
  const model = { "models/user.js": 'const mongoose = require("mongoose");\nmodule.exports = mongoose.model("User", schema);' };

  it("finds them in an error handler that says nothing of MongoDB", async () => {
    const handler = 'module.exports = (err, req, res, next) => {\n  if (err.code === 11000) {\n    const field = Object.keys(err.keyValue)[0];\n  }\n};';
    expect(await read({ ...model, "middleware/error.js": handler })).toEqual(["keyValue no middleware/error.js:3"]);
    // Without a driver in the project, the same words belong to something else
    expect(await read({ "middleware/error.js": handler })).toEqual([]);
  });

  it.each([
    ["a.ts", 'if (error?.code === 11000) return error.keyPattern?.email;', "keyPattern"],
    ["a.ts", "if (e.code === 11000) {\n  const { keyValue } = e;\n}", "keyValue"],
    ["a.ts", 'if (/E11000/.test(error.message)) throw new Conflict();', "E11000"],
    ["a.js", 'const isTaken = (err) => err.message.includes("E11000");', "E11000"],
    ["a.py", 'except DuplicateKeyError as e:\n    field = e.details["keyValue"]', "keyValue"],
    ["a.py", 'except pymongo.errors.DuplicateKeyError as e:\n    field = e.details.get("keyPattern", {})', "keyPattern"],
    ["a.php", "if (strpos($e->getMessage(), 'E11000') !== false) {}", "E11000"],
  ])("reads %s: %s", async (path, code, name) => {
    expect((await scan({ ...model, [path]: code })).uses.map((use) => [use.name, worst(use.entries)])).toEqual([[name, "no"]]);
  });

  it("leaves alone what works as before", async () => {
    expect(await read({
      ...model,
      "code.js": "if (err.code === 11000) return res.status(409).end();",
      "mock.js": 'save.mockRejectedValue({ code: 11000, keyValue: { email: "a" }, keyPattern: { email: 1 } });',
      "types.ts": "interface DuplicateKey { code: 11000; keyValue?: Record<string, string>; keyPattern: Record<string, 1> }",
      "store.js": "// E11000 is what MongoDB says\nconst kv = await redis.keyValue(name);",
    })).toEqual([]);
    expect(await names("hide.js", 'const { MongoClient } = require("mongodb");\ndb.runCommand({ collMod: "a", index: { keyPattern: { b: 1 }, hidden: true } });')).not.toContain("keyPattern no");
  });
});

it("finds words in a validator that DocumentDB does not know, and leaves the checks of requests alone", async () => {
  const validator = 'const { MongoClient } = require("mongodb");\nawait db.createCollection("a", { validator: { $jsonSchema: { required: ["b"], additionalProperties: false } } });';
  expect(await names("create.js", validator)).toContain("additionalProperties no");
  const request = 'const { MongoClient } = require("mongodb");\nconst body = buildSchema({ type: "object", additionalProperties: false });\nawait db.collection("a").find({});';
  expect((await names("route.js", request)).join()).not.toContain("additionalProperties");
});

describe("what is not MongoDB", () => {
  const driver = `const { MongoClient } = require("mongodb");\n`;

  it("finds nothing in a project that does not use it", async () => {
    const report = await scan({
      "webpack.config.js": `module.exports = { watch: true, plugins: [new webpack.DefinePlugin({ $set: 1 })] };\ncompiler.watch({ aggregateTimeout: 300 }, done);`,
      "gulpfile.js": `gulp.watch(["src/*.js"], build);\nfs.watch(path, print);`,
      "src/App.vue": `<template><input :value="$attrs.value" @input="$emit('input')"></template>\n<script>\nexport default { watch: { a() {} }, computed: { n: () => rows.find((row) => row.$el).count } };\n</script>`,
      "src/plugin.js": `const $el = $("#a"); $.extend({ $el: $el, $match: $("b"), $where: { a: 1 } }); list.insert(1); model.count();`,
      "src/orders.php": `<?php\nforeach ($matches as $match => $group) { $this->db->update($match, $group); }\n$collection->find(function ($a) { return $a; });`,
      "src/orders.py": `from sqlalchemy import Column\nrows = session.query(Order).count()\nname = Column(String(collation="utf8_bin"))\ndb.func.count(Order.id)`,
      "src/orders.ts": `const rows = await prisma.order.count({ where: {} });\nawait Order.findOne({ where: { a: { $gt: 1, $like: "b" } } });`,
      "src/orders.graphql.js": "const query = gql`query ($slug: String!, $where: OrderFilter) { orders(where: $where) { id } }`;",
      "k8s/pods.go": `import "k8s.io/client-go/kubernetes"\nw, err := client.CoreV1().Pods("a").Watch(ctx, options)`,
      "cli.py": `@click.command("validate")\ndef validate(): run_command("find . -name a")`,
      "server.c": `#include "mongoose.h"\n#include "mongoose.c"\n#include "mongoose_config.h"\nmg_http_listen(&mgr, url, handle, NULL);`,
      "schema.json": `{ "$schema": "a", "$defs": { "a": { "$ref": "#/b" } }, "distinct": 1 }`,
    });
    expect(report.uses).toEqual([]);
    expect(report).toMatchObject({ files: 12, matching: 0 });
  });

  it("does not count mongo-knex, a copy of the query language for SQL", async () => {
    expect(await names("a.js", `const knexify = require("@tryghost/mongo-knex");\nmodels.Label.findOne({ slug });`)).toEqual([]);
  });

  // In a file that does use MongoDB
  it.each([
    ["watchers of files, keys and data", `fs.watch(path, cb); watcher.watch({ files }); chokidar.watch("src"); redis.watch(key); this.watch({ a: 1 }); app.watch();`],
    ["commands of a program", `program.command("ping"); yargs.command("drop"); cli.command({ command: "count" });`],
    ["users of the app", `accounts.createUser({ name }); db.createUser(email, password); getRequest().getParameter("id");`],
    ["lists and strings", `list.find((one) => one.id === id); rows.count(); set.insert(1); text.explain(); form.validate(); map.delete(key); seen.distinct();`],
    ["fields of a document", `orders.insertOne({ capped: true }); const row = { hint: "a", unique: true, collation: "utf8" };`],
    ["types", `interface Options { capped?: boolean; timeseries: TimeSeriesOptions; collation: Collation | null }`],
    ["comments", `// orders.watch() and { $where: 1 }\n/* mongodb://a?replicaSet=b */`],
    ["helpers under the names of the shell", `const rs = new Set(); rs.add(1); rs.status();`],
  ])("leaves %s alone", async (_, text) => {
    expect((await names("a.js", driver + text)).filter((name) => name !== "insertOne works")).toEqual([]);
  });

  it("leaves the docstrings of Python alone", async () => {
    expect(await names("a.py", `import pymongo\n\ndef a():\n    """Ends with\n    >>> db.orders.watch()\n    {"replicaSet": "rs0"} and "mongodb://a?replicaSet=b"\n    """\n    text = """\n    a"""\n    return db.orders.count_documents({"$where": x // 2, "$or": []})`))
      .toEqual(["$where no", "$or works", "count_documents works"]);
  });

  it("leaves the documentation in Elixir and Ruby alone", async () => {
    const elixir = `defmodule Shop.Repo do\n  @moduledoc """\n  Migrations:\n\n      create table(:events, options: [capped: true, size: 1024])\n  """\n  @doc ~S"""\n  Mongo.watch_collection(conn, "orders", [], nil)\n  """\n  def total(conn), do: Mongo.aggregate(conn, "orders", [])\n  def up do\n    create table(:log, options: [capped: true, size: 1024])\n  end\nend`;
    expect(await read({ "lib/repo.ex": elixir })).toEqual(["capped no lib/repo.ex:12", "aggregate works lib/repo.ex:10"]);
    const ruby = `require "mongo"\n=begin\nclient[:orders].watch.each { |change| puts change }\n=end\nclient[:orders].find(open: true)`;
    expect(await read({ "app.rb": ruby })).toEqual(["find works app.rb:5"]);
  });

  it("leaves the numbers of a server alone", async () => {
    expect(await names("a.go", `import "go.mongodb.org/mongo-driver/mongo"\nvar names = []string{"local.oplog.rs.stats", "$changeStream"}`)).toEqual([]);
    expect(await names("status.json", `{ "aggStageCounters": { "$changeStream": 0, "$match": 5, "$group": 1 }, "capped": true }`)).toEqual([]);
  });

  it("leaves bundles alone", async () => {
    expect(await names("public/app.js", `require("mongodb");orders.watch([]);${"a();".repeat(2_000)}`)).toEqual([]);
  });
});

describe("the report", () => {
  const driver = `require("mongodb");\nconst a = db.collection("a");\n`;

  it("adds up all files, and puts first what does not work", async () => {
    const report = await scan({
      "src/a.js": `${driver}a.find({});\na.find({});\na.insertOne({});\na.watch();\ndb.command({ hostInfo: 1 });`,
      "src/b.js": `${driver}a.find({}).collation({ locale: "de" });\na.find({ $where: "1" });\na.find({ $where: "2" });\ndb.command({ brandNew: 1 });`,
      "README.md": "a.watch()",
      "src/c.js": "export const c = 1;",
    });
    expect(report).toMatchObject({ from: "code", files: 3, matching: 2 });
    expect(report.uses.map(({ name, total }) => `${name} ${total}`)).toEqual([
      "$where 2", "watch 1", "brandNew 1", "collation 1", "hostInfo 1", "find 5", "insertOne 1",
    ]);
    expect(report.uses[0].places).toEqual([{ file: "src/b.js", line: 4 }, { file: "src/b.js", line: 5 }]);
  });

  it("takes insert_many and InsertManyAsync for one name", async () => {
    const { uses } = await scan({ "a.py": `import pymongo\ndb.a.insert_many(rows)`, "a.cs": `using MongoDB.Driver;\ndb.GetCollection<A>("a").InsertManyAsync(rows);` });
    expect(uses.map(({ name, total }) => [name, total])).toEqual([["insert_many", 2]]);
  });

  it("names the code of the app before its tests, and keeps the first 20 places", async () => {
    const { uses: [find] } = await scan({ "test/a.test.js": driver + "a.find({});\n".repeat(30), "src/z.js": `${driver}a.find({});` });
    expect(find).toMatchObject({ name: "find", total: 31 });
    expect(find.places).toHaveLength(20);
    expect(find.places[0]).toEqual({ file: "src/z.js", line: 3 });
  });

  it("counts compiled code only when its source is not there", async () => {
    const compiled = `${driver}a.watch();\n//# sourceMappingURL=a.js.map`;
    expect(await read({ "lib/a.js": compiled, "src/a.ts": `${driver}a.watch();` })).toEqual(["watch no src/a.ts:3"]);
    expect(await read({ "lib/a.js": compiled, "src/b.ts": `${driver}a.find();` })).toEqual(["watch no lib/a.js:3", "find works src/b.ts:3"]);
  });

  it("counts a file that only takes the driver in, and says when no name was found", async () => {
    const report = await scan({ "a.js": `import { ObjectId } from "mongodb";\nexport const id = new ObjectId();`, "b.js": "a.find();" });
    expect(report).toMatchObject({ files: 2, matching: 1, uses: [] });
  });

  it("goes on when a file cannot be read", async () => {
    const gone: SourceFile = { path: "b.js", size: 5, text: () => Promise.reject(new Error("gone")) };
    const report = await scanFiles([gone, file("a.js", `${driver}a.watch();`)], entries);
    expect(report).toMatchObject({ files: 1, matching: 1 });
  });

  it("says how far it is, and lets the page draw", async () => {
    const files = Array.from({ length: 400 }, (_, i) => file(`src/${i}.js`, `${driver}${"a.find({ a: { $gt: 1 } });\n".repeat(60)}`));
    const seen: { files: number; matching: number }[] = [];
    let drawn = 0;
    const timer = setInterval(() => (drawn += 1));
    const report = await scanFiles(files, entries, { onProgress: (progress) => seen.push(progress) });
    clearInterval(timer);
    expect(seen.length).toBeGreaterThan(2);
    expect(drawn).toBeGreaterThan(2);
    expect(seen.at(-1)).toEqual({ files: 400, matching: 400 });
    // The numbers on the page only go up
    seen.forEach(({ files: read, matching }, i) => {
      expect(read).toBeGreaterThanOrEqual(seen[i - 1]?.files ?? 0);
      expect(matching).toBeGreaterThanOrEqual(seen[i - 1]?.matching ?? 0);
    });
    expect(report.uses[0].total).toBe(24_000);
  });

  it("stops when it is told to", async () => {
    await expect(scan({ "a.js": driver }, { signal: AbortSignal.abort() })).rejects.toThrow(/abort/i);
    const stop = new AbortController();
    const opened = vi.fn(async () => {
      if (opened.mock.calls.length === 5) stop.abort();
      return driver;
    });
    const files = Array.from({ length: 200 }, (_, i) => ({ path: `${i}.js`, size: 9, text: opened }));
    await expect(scanFiles(files, entries, { signal: stop.signal })).rejects.toThrow(/abort/i);
    expect(opened.mock.calls.length).toBeLessThan(40);
  });
});

describe("files of the browser", () => {
  const text = `require("mongodb");\ndb.collection("a").watch();`;

  it("takes the folder of a file input off the paths", async () => {
    const list = ["shop/src/a.js", "shop/node_modules/b/index.js"].map((path) =>
      ({ name: path.split("/").at(-1)!, webkitRelativePath: path, size: text.length, text: async () => text }));
    const report = await scanFiles(filesFromInput(list), entries);
    expect(report).toMatchObject({ folder: "shop", files: 1 });
    expect(report.uses[0].places).toEqual([{ file: "src/a.js", line: 2 }]);
  });

  type Tree = { [name: string]: Tree | string };
  /** What a browser gives for a folder: 100 entries at a time, then an empty list */
  const opened: string[] = [];
  const entryOf = (name: string, tree: Tree | string): FileSystemEntry => (typeof tree === "string"
    ? { name, isFile: true, isDirectory: false, file: (done: (file: File) => void) => done(new File([tree], name)) }
    : {
      name, isFile: false, isDirectory: true,
      createReader: () => {
        opened.push(name);
        const left = Object.entries(tree).map(([child, inside]) => entryOf(child, inside));
        return { readEntries: (done: (some: FileSystemEntry[]) => void) => done(left.splice(0, 100)) };
      },
    }) as unknown as FileSystemEntry;
  const drop = (trees: Tree) => ({
    items: [{ kind: "string" }, ...Object.entries(trees).map(([name, tree]) => ({ kind: "file", webkitGetAsEntry: () => entryOf(name, tree) }))],
  }) as unknown as DataTransfer;
  const many = Object.fromEntries(Array.from({ length: 250 }, (_, i) => [`${i}.js`, text]));

  it("walks a dropped folder, but not its dependencies", async () => {
    opened.length = 0;
    const report = await scanFiles(filesFromDrop(drop({ shop: { src: many, node_modules: { a: many }, ".git": many, "README.md": text } })), entries);
    expect(report).toMatchObject({ folder: "shop", files: 250, matching: 250 });
    expect(report.uses[0].places[0]).toEqual({ file: "src/0.js", line: 2 });
    expect(opened).toEqual(["shop", "src"]);
  });

  it("keeps the names of several folders in the paths", async () => {
    const report = await scanFiles(filesFromDrop(drop({ api: { "a.js": text }, web: { "b.js": text }, node_modules: many, "c.js": text })), entries);
    expect(report.folder).toBeUndefined();
    expect(report.uses[0].places.map((place) => place.file)).toEqual(["api/a.js", "web/b.js", "c.js"]);
  });

  it("reads a folder that is called like one that is left out, when it is the one that was dropped", async () => {
    const report = await scanFiles(filesFromDrop(drop({ build: { "a.js": text } })), entries);
    expect(report).toMatchObject({ folder: "build", files: 1, matching: 1 });
  });

  it("asks for the dropped entries at once, because the browser forgets them", async () => {
    const transfer = drop({ shop: { "a.js": text } });
    const files = filesFromDrop(transfer);
    (transfer as unknown as { items: unknown[] }).items = [];
    expect((await scanFiles(files, entries)).files).toBe(1);
  });
});
