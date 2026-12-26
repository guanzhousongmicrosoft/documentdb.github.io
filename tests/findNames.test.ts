import { describe, expect, it } from "vitest";
import { closest, findNames, lookUp, typedName } from "../app/lib/support/find";
import type { SupportEntry, SupportKind, SupportState } from "../app/lib/support/types";

const entry = (name: string, kind: SupportKind, state: SupportState = "works", aliases?: string[]): SupportEntry => ({ name, kind, state, aliases });

// A small list with every case: it stays the same when the real one grows
const entries: SupportEntry[] = [
  ...["$match", "$group", "$lookup", "$project", "$sort", "$limit", "$unwind", "$facet", "$addFields", "$set", "$count"].map((name) => entry(name, "stage")),
  entry("$changeStream", "stage", "no", ["watch"]),
  entry("$merge", "stage", "setting"),
  ...["$gt", "$gte", "$in", "$and", "$elemMatch", "$expr", "$size", "$regex", "$mod", "$exists"].map((name) => entry(name, "query")),
  entry("$where", "query", "no"),
  ...["$gt", "$gte", "$sum", "$multiply", "$size", "$cond", "$toUpper"].map((name) => entry(name, "expression")),
  entry("$function", "expression", "no"),
  ...["$sum", "$push", "$avg"].map((name) => entry(name, "accumulator")),
  entry("$accumulator", "accumulator", "no"),
  ...["$set", "$inc", "$push", "$each", "$[]", "$[<identifier>]"].map((name) => entry(name, "update")),
  ...["insert", "update", "delete", "find", "aggregate", "findAndModify", "count", "create", "listCollections", "ping"].map((name) => entry(name, "command")),
  entry("createIndexes", "command", "works", ["createIndex", "ensureIndex"]),
  entry("split", "command", "no"),
  entry("$$CLUSTER_TIME", "expression", "no"),
  entry("$$ROOT", "expression"),
  entry("replSetGetStatus", "command", "no", ["rs.status"]),
  entry("Wildcard indexes", "option", "works", ["$**"]),
  entry("Bulk writes", "option", "works", ["bulkWrite", "ordered: false"]),
  entry("bulkWrite", "command", "no"),
  entry("Transactions", "option", "works", ["startTransaction", "ACID"]),
  entry("Vector indexes", "option", "works", ["cosmosSearch", "vector"]),
  entry("Schema validation", "option", "works", ["validator", "validationLevel"]),
  entry("mapReduce", "command", "no"),
  entry("planCacheClear", "command", "ignored"),
  entry("Capped collections", "option", "no", ["capped", "capped: true"]),
  entry("Collections with a collation", "option", "no"),
  entry("Compound 2dsphere indexes", "option", "no"),
  entry("Compound wildcard indexes", "option", "no"),
  entry("DiskANN vector indexes", "option", "no", ["vector-diskann"]),
  entry("Read from secondaries", "option", "no", ["readPreference"]),
  entry("Read concern", "option", "works", ["readConcern"]),
  entry("Snapshot read concern", "option", "no", ["snapshot"]),
  entry("createUser", "command", "setting"),
  entry("Time series collections", "option", "no", ["timeseries"]),
  entry("Clustered collections", "option", "no", ["clusteredIndex"]),
  entry("Collation", "option", "setting", ["collation"]),
  entry("TTL indexes", "option", "works", ["expireAfterSeconds"]),
  entry("2dsphere indexes", "option", "works", ["2dsphere"]),
  ...["reIndex", "fsync", "replSetInitiate"].map((name) => entry(name, "command", "no")),
  entry("$search", "stage"),
  entry("$setWindowFields", "stage"),
  entry("$setUnion", "expression"),
  entry("$setUnion", "accumulator", "no"),
  entry("$median", "accumulator"),
  entry("Text search with $search", "option", "no"),
  entry("Medians and percentiles in a window", "option", "no"),
];

/** "name state kind lines", in the order of the answer */
const read = (text: string) => findNames(text, entries).map(({ name, lines, entries: matches }) =>
  `${name} ${matches[0]?.state ?? "unknown"}${matches.length ? ` ${matches.map(({ kind }) => kind).join("+")}` : ""} ${lines.join(",")}`);

describe("names in a pasted query", () => {
  it("reads a pipeline from the shell, what does not work first", () => {
    expect(read(`db.orders.aggregate([
  { $match: { total: { $gt: 100 } } },
  { $lookup: { from: "stores", localField: "storeId", foreignField: "_id", as: "store" } },
  { $group: { _id: "$store.city", sales: { $sum: "$total" }, all: { $accumulator: {} } } },
  { $sort: { sales: -1 } },
])`)).toEqual([
      "$accumulator no accumulator 4",
      "aggregate works command 1",
      "$match works stage 2",
      "$gt works query 2",
      "$lookup works stage 3",
      "$group works stage 4",
      "$sum works accumulator 4",
      "$sort works stage 5",
    ]);
  });

  it("does not take field paths and variables for operators", () => {
    expect(read(`{ $project: { name: "$company", doc: "$$ROOT", total: { $multiply: ["$price", "$count"] }, when: "$$NOW" } }`))
      .toEqual(["$project works stage 1", "$multiply works expression 1"]);
    expect(read(`{ $match: { a: big ? "$sum" : "$push" } }`)).toEqual(["$match works stage 1"]);
  });

  it("reads PyMongo, with keyword arguments and comments", () => {
    expect(read(`# Orders of the last week, not $where
pipeline = [
    {"$match": {"day": {"$gte": start}}},  # {"$function": {}}
    {"$group": {"_id": "$day", "n": {"$sum": 1}}},
]
for row in db.orders.aggregate(pipeline, collation=Collation("de")):
    print(row)
db.create_collection("log", capped=True, size=100_000)
db.log.insert_many(rows)
db.command("ping")`)).toEqual([
      "capped no option 8",
      "collation setting option 6",
      "$match works stage 3",
      "$gte works query 3",
      "$group works stage 4",
      "$sum works accumulator 4",
      "aggregate works command 6",
      "create_collection works command 8",
      "insert_many works command 9",
      "ping works command 10",
    ]);
  });

  it("reads Node.js code and leaves array methods alone", () => {
    expect(read(`const stores = client.db("shop").collection("stores");
// watch() needs a replica set
const stream = stores.watch([{ $match: { operationType: "insert" } }]);
const one = list.find((store) => store.id === 5);
const two = list.find(store => store.id === 5);
const label = ["$push", "$set"].join(", ");
await stores.findOneAndUpdate({ _id }, { $set: { open: true }, $inc: { visits: 1 } }, { upsert: true });`)).toEqual([
      "watch no stage 3",
      "$match works stage 3",
      "findOneAndUpdate works command 7",
      "$set works update 7",
      "$inc works update 7",
    ]);
  });

  it("tells a stage, an update operator and an expression with the same name apart", () => {
    expect(read(`db.a.updateOne({ n: { $gt: 1 } }, { $set: { a: 1 }, $push: { b: { $each: [1] } } })`))
      .toEqual(["updateOne works command 1", "$gt works query 1", "$set works update 1", "$push works update 1", "$each works update 1"]);
    expect(read(`db.a.updateOne({}, [{ $set: { a: { $sum: ["$b", 1] } } }])`))
      .toEqual(["updateOne works command 1", "$set works stage 1", "$sum works expression 1"]);
    expect(read(`[{ $match: { $expr: { $gt: ["$a", "$b"] } } }]`))
      .toEqual(["$match works stage 1", "$expr works query 1", "$gt works expression 1"]);
    expect(read(`[{ $group: { _id: { $toUpper: "$a" }, n: { $sum: { $size: "$tags" } } } }]`))
      .toEqual(["$group works stage 1", "$toUpper works expression 1", "$sum works accumulator 1", "$size works expression 1"]);
  });

  it("names both kinds when the text does not say which it is", () => {
    expect(read(`{ $set: { a: 1 } }`)).toEqual(["$set works stage+update 1"]);
  });

  it("reads the stages inside $facet", () => {
    expect(read(`[{ $facet: { byCity: [{ $set: { a: 1 } }, { $count: "n" }], all: [{ $merge: "x" }] } }]`))
      .toEqual(["$merge setting stage 1", "$facet works stage 1", "$set works stage 1", "$count works stage 1"]);
  });

  it("reads the options of a collection and of an index", () => {
    expect(read(`db.createCollection("events", {
  timeseries: { timeField: "at" },
  clusteredIndex: { key: { _id: 1 }, unique: true },
  capped: true,
})
db.createCollection("plain", { capped: false })
db.places.createIndex({ at: "2dsphere" }, { expireAfterSeconds: 60 })`)).toEqual([
      "timeseries no option 2",
      "clusteredIndex no option 3",
      "capped no option 4",
      "createCollection works command 1,6",
      "createIndex works command 7",
      "2dsphere works option 7",
      "expireAfterSeconds works option 7",
    ]);
  });

  it("takes an option that is off for one only when that is what the list names", () => {
    expect(read(`db.a.insertMany(rows, { ordered: false })`)).toEqual(["insertMany works command 1", "ordered works option 1"]);
    expect(read(`db.a.insertMany(rows, { ordered: true })`)).toEqual(["insertMany works command 1"]);
  });

  it("names an option once when several keys belong to it", () => {
    expect(read(`db.createCollection("a", {\n  validator: { $and: [] },\n  validationLevel: "strict",\n})\ndb.a.createIndex({ "$**": 1 })`))
      .toEqual(["createCollection works command 1", "validator works option 2,3", "$and works query 2", "createIndex works command 5", "$** works option 5"]);
  });

  it("tells an index of several fields from one of a single field", () => {
    expect(read(`db.a.createIndex({ at: "2dsphere", kind: 1 })\ndb.a.createIndex({ kind: 1, at: "2dsphere" })`))
      .toEqual(["2dsphere no option 1,2", "createIndex works command 1,2"]);
    expect(read(`db.a.createIndex({ "at.$**": -1 })`)).toEqual(["createIndex works command 1", "$** works option 1"]);
    expect(read(`db.a.createIndex({ "at.$**": -1, kind: 1 })`)).toEqual(["$** no option 1", "createIndex works command 1"]);
    expect(read(`db.a.createIndex({ v: "cosmosSearch" }, { cosmosSearchOptions: { kind: "vector-diskann" } })`))
      .toEqual(["vector-diskann no option 1", "createIndex works command 1", "cosmosSearch works option 1"]);
  });

  it("looks at the value or the place of an option where that decides", () => {
    expect(read(`db.createCollection("a", { collation: { locale: "de" } })`)).toEqual(["collation no option 1", "createCollection works command 1"]);
    expect(read(`new MongoClient(uri, { readPreference: "nearest" })`)).toEqual([]);
    expect(read(`new MongoClient(uri, { readPreference: "secondary" })`)).toEqual(["readPreference no option 1"]);
    expect(read(`session.startTransaction({ readConcern: { level: "snapshot" } })`))
      .toEqual(["snapshot no option 1", "startTransaction works option 1", "readConcern works option 1"]);
    expect(read(`db.createUser({ user: "a" }); accounts.createUser({ name: "b" });\naccounts.createUser({})`)).toEqual(["createUser setting command 1"]);
  });

  it("leaves methods of text, matches and other objects alone", () => {
    expect(read(`const [a, b] = "a b".split(" "); m.group(1); const doc = { vector: [1, 2] }; copy.clone();`)).toEqual([]);
    expect(read(`rs.status()\nclient.bulkWrite(all)\ndb.a.bulkWrite(all)`)).toEqual(["rs.status no command 1", "bulkWrite no command 2", "bulkWrite works option 3"]);
  });

  it("mentions a variable only when it does not work", () => {
    expect(read(`{ $project: { at: "$$CLUSTER_TIME", all: "$$ROOT.a" } }`)).toEqual(["$$CLUSTER_TIME no expression 1", "$project works stage 1"]);
  });

  it("does not take the fields of a document for options", () => {
    expect(read(`db.a.insertOne({ capped: true, collation: "x" })`)).toEqual(["insertOne works command 1"]);
    expect(read(`db.a.replaceOne({ capped: true }, { capped: true })`)).toEqual(["replaceOne works command 1"]);
  });

  it("reads a line of a log, with the command and without what the driver adds", () => {
    const line = `{"t":{"$date":"2026-12-26T10:00:00.000Z"},"s":"I","c":"COMMAND","ctx":"conn12","msg":"Slow query","attr":{"ns":"shop.orders","command":{"aggregate":"orders","pipeline":[{"$match":{"total":{"$gt":{"$numberInt":"5"}}}},{"$changeStream":{}}],"collation":{"locale":"de"},"$db":"shop","lsid":{"id":{"$uuid":"aa"}}},"durationMillis":143}}`;
    expect(read(line)).toEqual([
      "$changeStream no stage 1", "collation setting option 1", "aggregate works command 1", "$match works stage 1", "$gt works query 1",
    ]);
    expect(read(`2026-12-26T10:00:00.000+0000 I COMMAND [conn12] command shop.orders command: aggregate { aggregate: "orders", pipeline: [ { $match: { a: { $exists: true } } } ], cursor: {} } planSummary: IXSCAN 43ms`))
      .toEqual(["aggregate works command 1", "$match works stage 1", "$exists works query 1"]);
  });

  it("reads a command that runs by its name", () => {
    expect(read(`db.runCommand({ planCacheClear: "stores" })`)).toEqual(["planCacheClear ignored command 1"]);
    expect(read(`db.adminCommand({ setParameter: 1, find: "x" })`)).toEqual(["setParameter unknown 1"]);
    expect(read(`{ "createIndexes": "stores", "indexes": [{ "key": { "a": 1 }, "expireAfterSeconds": 5 }] }`))
      .toEqual(["createIndexes works command 1", "expireAfterSeconds works option 1"]);
  });

  it("reads Java, Go, PHP and C#", () => {
    expect(read(`orders.aggregate(List.of(
    new Document("$match", new Document("total", new Document("$gt", 5))),
    new Document("$merge", "copy")))`)).toEqual([
      "$merge setting stage 3", "aggregate works command 1", "$match works stage 2", "$gt works query 2",
    ]);
    expect(read(`cursor, err := coll.Aggregate(ctx, mongo.Pipeline{{{"$match", bson.D{{"n", bson.D{{"$gte", 5}}}}}}})`))
      .toEqual(["Aggregate works command 1", "$match works stage 1", "$gte works query 1"]);
    expect(read(`$orders->updateOne(['a' => 1], ['$set' => ['b' => '$c']]);`)).toEqual(["updateOne works command 1", "$set works update 1"]);
    expect(read(`await orders.InsertManyAsync(rows);`)).toEqual(["InsertManyAsync works command 1"]);
  });

  it("tells an operator from an accumulator in Java and Go", () => {
    expect(read(`orders.aggregate(List.of(new Document("$project", new Document("u", new Document("$setUnion", List.of("$a", "$b"))))))`))
      .toEqual(["aggregate works command 1", "$project works stage 1", "$setUnion works expression 1"]);
    expect(read(`orders.aggregate(List.of(new Document("$group", new Document("_id", "$c").append("all", new Document("$setUnion", "$a")))))`))
      .toEqual(["$setUnion no accumulator 1", "aggregate works command 1", "$group works stage 1"]);
  });

  it("reads options that a method or a property sets", () => {
    expect(read(`db.CreateCollection(ctx, "log", options.CreateCollection().SetCapped(true))`)).toEqual(["capped no option 1", "CreateCollection works command 1"]);
    expect(read(`db.createCollection("log", new CreateCollectionOptions().capped(true))`)[0]).toBe("capped no option 1");
    expect(read(`db.CreateCollection("log", new CreateCollectionOptions { Capped = true })`)[0]).toBe("Capped no option 1");
    expect(read(`cache.setUnique(true); list.setCapped(false)`)).toEqual([]);
  });

  it("knows the helpers of the shell and Mongoose", () => {
    expect(read(`rs.initiate()\ndb.fsyncLock()\ndb.a.reIndex()`)).toEqual(["rs.initiate no command 1", "db.fsyncLock no command 2", "reIndex no command 3"]);
    expect(read(`db.a.mapReduce(function() { emit(1, 1); }, function(k, v) { return 1; }, { out: "b" })`)).toEqual(["mapReduce no command 1"]);
    expect(read(`shopSchema.index({ location: "2dsphere", kind: 1 })`)).toEqual(["2dsphere no option 1"]);
    expect(read(`names.index("2dsphere")`)).toEqual([]);
  });

  it("tells a change stream from a program that watches files", () => {
    expect(read(`fs.watch(path, cb); chokidar.watch("src"); gulp.watch(["*.js"], build)`)).toEqual([]);
    expect(read(`User.watch(pipeline)\ndb.a.watch([{ $match: {} }])\nclient.watch()`)[0]).toBe("watch no stage 1,2,3");
  });

  it("finds what is refused only in one place", () => {
    expect(read(`db.a.aggregate([{ $search: { index: "default", text: { query: "x", path: "y" } } }])`)[0]).toBe("$search no option 1");
    expect(read(`db.a.aggregate([{ $search: { cosmosSearch: { vector: [1], path: "v", k: 1 } } }])`)).toEqual(["aggregate works command 1", "$search works stage 1"]);
    expect(read(`db.a.aggregate([{ $setWindowFields: { output: { m: { $median: { input: "$n", method: "approximate" } } } } }])`)[0]).toBe("$median no option 1");
    expect(read(`db.a.aggregate([{ $group: { _id: 1, m: { $median: { input: "$n", method: "approximate" } } } }])`).at(-1)).toBe("$median works accumulator 1");
  });

  it("does not take the filter of an update in a log for a command", () => {
    expect(read(`{"type":"update","ns":"shop.a","command":{"q":{"_id":1},"u":{"$set":{"b":2}},"multi":false}}`)).toEqual(["$set works update 1"]);
  });

  it("skips comments and strings, and survives apostrophes, addresses and patterns", () => {
    expect(read(`/* { $where: "x" }
   { $function: {} } */
const url = "mongodb://localhost:10260"; // { $where: 1 }
// It's fine
db.a.find({ name: /it's \\/ "$where: {"/i, note: "use { braces }", n: { $mod: [4, 0] } })`))
      .toEqual(["find works command 5", "$mod works query 5"]);
    expect(read(`Error at mongodb://localhost:10260 { $where: 1 }`)).toEqual(["$where no query 1"]);
  });

  it("reads a query inside a string", () => {
    expect(read(`curl -d '{"filter": {"a": {"$where": "1"}}}' https://example.com`)).toEqual(["$where no query 1"]);
    expect(read(String.raw`body = "{\"$lookup\": {\"from\": \"b\"}}"`)).toEqual(["$lookup works stage 1"]);
  });

  it("finds a name in an error message", () => {
    expect(read("MongoServerError: Stage $changeStream is not supported yet in native pipeline")).toEqual(["$changeStream no stage 1"]);
  });

  it("says that it does not know an operator, and orders it before those that work", () => {
    expect(read(`[\n{ $match: {} },\n{ $brandNew: {} },\n{ $merge: "x" }]`))
      .toEqual(["$merge setting stage 4", "$brandNew unknown 3", "$match works stage 2"]);
  });

  it("finds the operators for array places", () => {
    expect(read(`db.a.updateMany({}, { $inc: { "grades.$[].n": 1, "grades.$[found].n": 1 } }, { arrayFilters: [{ "found.n": { $gte: 5 } }] })`))
      .toEqual(["updateMany works command 1", "$inc works update 1", "$[] works update 1", "$[<identifier>] works update 1", "$gte works query 1"]);
  });

  it("reads commands in languages without objects", () => {
    const status = "replSetGetStatus no command 1";
    for (const command of [
      `db.runCommand(new Document("replSetGetStatus", 1))`,
      `db.runCommand(Document.parse("{ replSetGetStatus: 1 }"))`,
      `db.RunCommand<BsonDocument>("{ replSetGetStatus: 1 }")`,
      `db.RunCommand(ctx, bson.D{{"replSetGetStatus", 1}})`,
      `db.RunCommand(ctx, bson.D{{Key: "replSetGetStatus", Value: 1}, {Key: "count", Value: 0}})`,
      `db.RunCommand(ctx, bson.M{"replSetGetStatus": 1})`,
      `$db->command(['replSetGetStatus' => 1])`,
      `db.command(replSetGetStatus: 1)`,
      `db.command(SON([("replSetGetStatus", 1), ("count", 0)]))`,
      `db.run_command(doc! { "replSetGetStatus": 1 })`,
    ]) expect(read(command), command).toEqual([status]);
    expect(read(`db.command({ ping: 1 }, { count: 5 })`)).toEqual(["ping works command 1"]);
    expect(read(`$manager->executeCommand('admin', new Command(['ping' => 1]))`)).toEqual(["ping works command 1"]);
    // Old spellings that the server still takes
    expect(read(`db.command("findandmodify")`)).toEqual(["findandmodify works command 1"]);
  });

  it("reads operators that are set one by one", () => {
    expect(read(`query["$where"] = code\nquery.$and = [{ a: 1 }]`)).toEqual(["$where no query 1", "$and works query 2"]);
    expect(read(`Model.$where = function () {}; Document.prototype.$where = function () {}; if (key === "$where") {}`)).toEqual([]);
    expect(read(`if op == "$where":\n    pass\nelif op in ("$and", "$in"):\n    pass`)).toEqual([]);
  });

  it("reads calls with type arguments", () => {
    expect(read(`orders.watch<Change>([{ $match: {} }])`)).toEqual(["watch no stage 1", "$match works stage 1"]);
    expect(read(`orders.find::<Order>(doc! { "a": { "$gt": 1 } })`)).toEqual(["find works command 1", "$gt works query 1"]);
    expect(read(`if (a.count < b && c > (d)) {}`)).toEqual([]);
  });

  it("reads the constants of drivers", () => {
    expect(read(`db.a.create_index([("at", GEOSPHERE)])`)).toEqual(["create_index works command 1", "2dsphere works option 1"]);
    expect(read(`db.a.create_index([("at", GEOSPHERE), ("kind", 1)])`)).toEqual(["2dsphere no option 1", "create_index works command 1"]);
    for (const line of [
      `coll.with_options(read_preference=ReadPreference.SECONDARY)`, `options.Client().SetReadPreference(readpref.Secondary())`, `Order.find().read("secondary")`,
    ]) expect(read(line)[0], line).toMatch(/ no option 1$/);
    expect(read(`coll.with_options(read_preference=ReadPreference.SECONDARY_PREFERRED)`)).toEqual([]);
    expect(read(`client.start_session(snapshot=True); txn = ReadConcern("snapshot")`)[0]).toBe("snapshot no option 1");
  });

  it("reads the options of collections in other languages", () => {
    for (const line of [
      `options.capped = true`, `options["capped"] = True`, `await db.createCollection("log", { max: 5, capped: true })`,
      `op.create_collection("log", capped=True)`, `TimeSeriesConfig(time_field="at")`, `new CreateCollectionOptions().timeSeriesOptions(new TimeSeriesOptions("at"))`,
    ]) expect(read(line)[0], line).toMatch(/^(capped|timeseries) no option 1$/);
    expect(read(`if self.capped:\n    self.capped = False`)).toEqual([]);
  });

  it("does not take a docstring for code", () => {
    expect(read(`def a():\n    """Like {"$where": "x"} or {"$and": []}"""\n    return db.a.find()`)).toEqual(["find works command 3"]);
    expect(read(`body = """{"filter": {"$where": "x"}}"""`)).toEqual(["$where no query 1"]);
  });

  it("does not take the words of a text search for the search of Atlas", () => {
    expect(read(`db.a.find({ $text: { $search: "coffee" } })`)).toEqual(["$text unknown 1", "find works command 1"]);
  });

  it("collects the lines of a name that comes back", () => {
    expect(read(`db.a.insertMany([])\ndb.b.insertMany([])\n\ndb.c.insertMany([])`)).toEqual(["insertMany works command 1,2,4"]);
  });

  it("finds nothing in plain text, and does not stop at half a query", () => {
    expect(read("Which stores earn over $100,000? It's 65 of 1,000.")).toEqual([]);
    expect(read(`db.a.aggregate([{ $match: { a: "unfinished`)).toEqual(["aggregate works command 1", "$match works stage 1"]);
    expect(read(")]}}")).toEqual([]);
  });
});

describe("one typed name", () => {
  const found = (name: string) => {
    const { exact, similar } = lookUp(name, entries);
    return [exact.map((one) => one.name), similar.map((one) => one.name)];
  };

  it("tells a name from code", () => {
    expect(typedName(" $lookup ")).toBe("$lookup");
    expect(typedName("db.stores.createIndex(")).toBe("createIndex");
    expect(typedName("capped: true")).toBe("capped: true");
    expect(typedName("time series")).toBe("time series");
    expect(typedName("$[]")).toBe("$[]");
    expect(typedName("{ $match: 1 }")).toBeNull();
    expect(typedName("$match\n$group")).toBeNull();
  });

  it("finds a name without its dollar sign, by another name and by the helper of a driver", () => {
    expect(found("LOOKUP")).toEqual([["$lookup"], []]);
    expect(found("createIndex")).toEqual([["createIndexes"], []]);
    expect(found("capped: true")).toEqual([["Capped collections"], []]);
    expect(found("watch")[0]).toEqual(["$changeStream"]);
    expect(found("insert_many")[0]).toEqual(["insert"]);
    expect(found("size")[0]).toEqual(["$size", "$size"]);
  });

  it("puts the names that begin with it before those that contain it", () => {
    expect(found("mat")).toEqual([[], ["$match", "$elemMatch"]]);
  });

  it("suggests a name after a typing error, and none for something else", () => {
    expect(closest("$lokup", entries)).toBe("$lookup");
    expect(closest("$agregate", entries)).toBe("aggregate");
    expect(closest("kubernetes", entries)).toBeUndefined();
  });
});
