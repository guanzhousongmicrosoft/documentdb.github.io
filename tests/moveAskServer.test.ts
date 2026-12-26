import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { copyPlan, readServerAnswer, serverQuestion, serverReport, type AskedReport } from "../app/lib/move/askServer";
import { copyTime, size } from "../app/lib/move/sizes";
import type { SupportEntry } from "../app/lib/support/types";

const { entries }: { entries: SupportEntry[] } = JSON.parse(readFileSync("app/lib/support/support.json", "utf8"));

/*
 * Printed by three new servers after the same small app had run on each: 200 customers, 500 orders, queries, aggregations, a
 * transaction, a change stream, a text search. Then came mongodump, and mongosh with the question, pasted into a terminal.
 */
const mongo80 = '{"mongodb":"8.0.40","used":[12,{"<UNKNOWN>":5,"_refreshQueryAnalyzerConfiguration":1,"aggregate":25,"buildInfo":6,"commitTransaction":1,"count":14,"create":6,"createIndexes":13,"createUser":1,"delete":2,"distinct":1,"dropDatabase":1,"endSessions":2,"find":110,"findAndModify":1,"getLog":1,"getMore":4,"getParameter":4,"hello":12,"insert":12,"isMaster":24,"killCursors":1,"listCollections":1,"listIndexes":8,"mapReduce":1,"ping":3,"replSetInitiate":1,"saslContinue":25,"serverStatus":1,"update":45,"voteCommitIndexBuild":7},{"$addFields":1,"$changeStream":1,"$collStats":36,"$count":1,"$facet":1,"$group":17,"$limit":7,"$lookup":1,"$match":20,"$project":13,"$set":4,"$setWindowFields":2,"$sort":12,"$unset":2,"$unwind":12},{"expressions":{"$arrayElemAt":1,"$bsonSize":2,"$cond":1,"$dateToString":12,"$function":1,"$gt":1,"$multiply":12,"$round":12,"$size":12,"$sum":1,"$toHashedIndexKey":1,"$tsSecond":1},"groupAccumulators":{"$accumulator":1,"$addToSet":12,"$max":12,"$median":1,"$sum":16},"match":{"$all":1,"$and":8,"$elemMatch":2,"$eq":162,"$exists":14,"$geoWithin":1,"$gt":10,"$gte":42,"$in":56,"$jsonSchema":2,"$lt":3,"$lte":2,"$ne":5,"$near":1,"$not":3,"$or":10,"$regex":37,"$text":1,"$type":1,"$where":1},"windowAccumulators":{"$median":1,"$rank":1,"$sum":1}}],"dbs":[["admin",3,0,5,794,[]],["ask_shop",8,2,727,116050,[["weather",{"expireAfterSeconds":31536000,"timeseries":{"timeField":"at","metaField":"station","granularity":"minutes","bucketMaxSpanSeconds":86400}},[{"v":2,"key":{"station":1,"at":1},"name":"station_1_at_1"}]],["system.buckets.weather",{"validator":{"$jsonSchema":{"bsonType":"object","required":["_id","control","data"],"properties":{"_id":{"bsonType":"objectId"},"control":{"bsonType":"object","required":["version","min","max"],"properties":{"version":{"bsonType":"number"},"min":{"bsonType":"object","required":["at"],"properties":{"at":{"bsonType":"date"}}},"max":{"bsonType":"object","required":["at"],"properties":{"at":{"bsonType":"date"}}},"closed":{"bsonType":"bool"},"count":{"bsonType":"number","minimum":1}},"additionalProperties":false},"data":{"bsonType":"object"},"meta":{}},"additionalProperties":false}},"clusteredIndex":true,"expireAfterSeconds":31536000,"timeseries":{"timeField":"at","metaField":"station","granularity":"minutes","bucketMaxSpanSeconds":86400}},[{"v":2,"key":{"meta":1,"control.min.at":1,"control.max.at":1},"name":"station_1_at_1"}]],["log",{"capped":true,"size":100000},[{"v":2,"key":{"_id":1},"name":"_id_"}]],["coupons",{"collation":{"locale":"en","caseLevel":false,"caseFirst":"off","strength":2,"numericOrdering":false,"alternate":"non-ignorable","maxVariable":"punct","normalization":false,"backwards":false,"version":"57.1"}},[{"v":2,"key":{"_id":1},"name":"_id_","collation":{"locale":"en","caseLevel":false,"caseFirst":"off","strength":2,"numericOrdering":false,"alternate":"non-ignorable","maxVariable":"punct","normalization":false,"backwards":false,"version":"57.1"}}]],["orders",{"validator":{"$jsonSchema":{"bsonType":"object","required":["number","state"]}}},[{"v":2,"key":{"_id":1},"name":"_id_"},{"v":2,"key":{"state":1},"name":"state_1","hidden":true},{"v":2,"key":{"customer":1,"placed":-1},"name":"customer_1_placed_-1"},{"v":2,"key":{"placed":1},"name":"placed_1","expireAfterSeconds":315360000}]],["sessions",{"clusteredIndex":{"v":2,"key":{"_id":1},"name":"_id_","unique":true}},[{"v":2,"key":{"_id":1},"name":"_id_","unique":true,"clustered":true}]],["customers",{},[{"v":2,"key":{"_id":1},"name":"_id_"},{"v":2,"key":{"email":1},"name":"email_1","unique":true},{"v":2,"key":{"name":1},"name":"name_1","collation":{"locale":"en","caseLevel":false,"caseFirst":"off","strength":2,"numericOrdering":false,"alternate":"non-ignorable","maxVariable":"punct","normalization":false,"backwards":false,"version":"57.1"}},{"v":2,"key":{"_fts":"text","_ftsx":1},"name":"note_text","weights":{"note":1},"default_language":"english","language_override":"language","textIndexVersion":3},{"v":2,"key":{"place":"2dsphere","city":1},"name":"place_2dsphere_city_1","2dsphereIndexVersion":3}]],["products",{},[{"v":2,"key":{"_id":1},"name":"_id_"},{"v":2,"key":{"shop":1,"attributes.$**":1},"name":"shop_1_attributes.$**_1"},{"v":2,"key":{"sku":1},"name":"sku_1"}]]]],["config",7,0,3,692,[["system.preimages",{"clusteredIndex":true},[{"v":2,"key":{"_id":1},"name":"_id_","unique":true,"clustered":true}]]]],["local",9,1,135,237671,[["startup_log",{"capped":true,"size":10485760},[{"v":2,"key":{"_id":1},"name":"_id_"}]],["oplog.rs",{"capped":true,"size":1421946368,"autoIndexId":false},[]]]]]}';
const mongo50 = '{"mongodb":"5.0.33","used":[12,{"<UNKNOWN>":5,"aggregate":23,"buildInfo":6,"commitTransaction":1,"count":14,"create":5,"createIndexes":13,"createUser":1,"delete":2,"distinct":1,"dropDatabase":1,"endSessions":2,"find":111,"findAndModify":1,"getLog":1,"getMore":4,"getParameter":4,"hello":4,"insert":12,"isMaster":34,"killCursors":1,"listCollections":1,"listIndexes":8,"mapReduce":1,"ping":3,"replSetInitiate":1,"saslContinue":27,"serverStatus":1,"update":45,"voteCommitIndexBuild":7},{"$addFields":1,"$changeStream":1,"$count":1,"$facet":1,"$group":16,"$limit":3,"$lookup":1,"$match":16,"$project":12,"$set":2,"$setWindowFields":1,"$sort":12,"$unwind":12},{"expressions":{"$arrayElemAt":1,"$cond":1,"$dateToString":12,"$function":1,"$gt":1,"$multiply":12,"$round":12,"$size":12,"$sum":1},"groupAccumulators":{"$accumulator":1,"$addToSet":12,"$max":12,"$sum":16},"match":{"$all":1,"$and":4,"$elemMatch":1,"$eq":155,"$exists":3,"$geoWithin":1,"$gt":8,"$gte":42,"$in":53,"$jsonSchema":2,"$lt":2,"$ne":4,"$near":1,"$not":2,"$or":8,"$regex":4,"$text":1,"$type":1,"$where":1},"windowAccumulators":{"$rank":1,"$sum":1}}],"dbs":[["admin",3,0,5,794,[]],["ask_shop",8,2,727,116042,[["orders",{"validator":{"$jsonSchema":{"bsonType":"object","required":["number","state"]}}},[{"v":2,"key":{"_id":1},"name":"_id_"},{"v":2,"key":{"state":1},"name":"state_1","hidden":true},{"v":2,"key":{"customer":1,"placed":-1},"name":"customer_1_placed_-1"},{"v":2,"key":{"placed":1},"name":"placed_1","expireAfterSeconds":315360000}]],["coupons",{"collation":{"locale":"en","caseLevel":false,"caseFirst":"off","strength":2,"numericOrdering":false,"alternate":"non-ignorable","maxVariable":"punct","normalization":false,"backwards":false,"version":"57.1"}},[{"v":2,"key":{"_id":1},"name":"_id_","collation":{"locale":"en","caseLevel":false,"caseFirst":"off","strength":2,"numericOrdering":false,"alternate":"non-ignorable","maxVariable":"punct","normalization":false,"backwards":false,"version":"57.1"}}]],["customers",{},[{"v":2,"key":{"_id":1},"name":"_id_"},{"v":2,"key":{"email":1},"name":"email_1","unique":true},{"v":2,"key":{"name":1},"name":"name_1","collation":{"locale":"en","caseLevel":false,"caseFirst":"off","strength":2,"numericOrdering":false,"alternate":"non-ignorable","maxVariable":"punct","normalization":false,"backwards":false,"version":"57.1"}},{"v":2,"key":{"_fts":"text","_ftsx":1},"name":"note_text","weights":{"note":1},"default_language":"english","language_override":"language","textIndexVersion":3},{"v":2,"key":{"place":"2dsphere","city":1},"name":"place_2dsphere_city_1","2dsphereIndexVersion":3}]],["weather",{"expireAfterSeconds":31536000,"timeseries":{"timeField":"at","metaField":"station","granularity":"minutes","bucketMaxSpanSeconds":86400}},[]],["system.buckets.weather",{"validator":{"$jsonSchema":{"bsonType":"object","required":["_id","control","data"],"properties":{"_id":{"bsonType":"objectId"},"control":{"bsonType":"object","required":["version","min","max"],"properties":{"version":{"bsonType":"number"},"min":{"bsonType":"object","required":["at"],"properties":{"at":{"bsonType":"date"}}},"max":{"bsonType":"object","required":["at"],"properties":{"at":{"bsonType":"date"}}},"closed":{"bsonType":"bool"}}},"data":{"bsonType":"object"},"meta":{}},"additionalProperties":false}},"clusteredIndex":true,"expireAfterSeconds":31536000,"timeseries":{"timeField":"at","metaField":"station","granularity":"minutes","bucketMaxSpanSeconds":86400}},[]],["log",{"capped":true,"size":100096},[{"v":2,"key":{"_id":1},"name":"_id_"}]]]],["config",6,0,2,353,[]],["local",9,1,850,344630,[["startup_log",{"capped":true,"size":10485760},[{"v":2,"key":{"_id":1},"name":"_id_"}]],["oplog.rs",{"capped":true,"size":1406109696,"autoIndexId":false},[]]]]]}';
const mongo44 = '{"mongodb":"4.4.30","used":[11,{"<UNKNOWN>":3,"aggregate":21,"buildInfo":6,"commitTransaction":1,"count":17,"create":6,"createIndexes":10,"createUser":1,"delete":2,"distinct":1,"dropDatabase":1,"endSessions":2,"find":105,"findAndModify":1,"getLog":1,"getMore":4,"getParameter":4,"hello":4,"insert":12,"isMaster":26,"killCursors":1,"listCollections":1,"listIndexes":9,"mapReduce":1,"mapreduce":{},"ping":3,"replSetInitiate":1,"saslContinue":26,"serverStatus":1,"update":45,"voteCommitIndexBuild":7,"whatsmyuri":2},{"$addFields":1,"$changeStream":1,"$count":1,"$facet":1,"$group":16,"$limit":2,"$lookup":1,"$match":16,"$project":12,"$set":2,"$sort":12,"$unwind":12},{"expressions":{"$arrayElemAt":1,"$cond":1,"$dateToString":12,"$function":1,"$gt":1,"$multiply":12,"$round":12,"$size":12,"$sum":1},"match":{"$all":1,"$and":4,"$elemMatch":1,"$eq":147,"$exists":3,"$geoWithin":1,"$gt":3,"$gte":42,"$in":53,"$jsonSchema":1,"$lt":2,"$ne":4,"$near":1,"$not":2,"$or":7,"$regex":4,"$text":1,"$type":1,"$where":1}}],"dbs":[["admin",3,0,5,794,[]],["ask_shop",9,1,726,115499,[["coupons",{"collation":{"locale":"en","caseLevel":false,"caseFirst":"off","strength":2,"numericOrdering":false,"alternate":"non-ignorable","maxVariable":"punct","normalization":false,"backwards":false,"version":"57.1"}},[{"v":2,"key":{"_id":1},"name":"_id_","collation":{"locale":"en","caseLevel":false,"caseFirst":"off","strength":2,"numericOrdering":false,"alternate":"non-ignorable","maxVariable":"punct","normalization":false,"backwards":false,"version":"57.1"}}]],["customers",{},[{"v":2,"key":{"_id":1},"name":"_id_"},{"v":2,"unique":true,"key":{"email":1},"name":"email_1"},{"v":2,"key":{"name":1},"name":"name_1","collation":{"locale":"en","caseLevel":false,"caseFirst":"off","strength":2,"numericOrdering":false,"alternate":"non-ignorable","maxVariable":"punct","normalization":false,"backwards":false,"version":"57.1"}},{"v":2,"key":{"_fts":"text","_ftsx":1},"name":"note_text","weights":{"note":1},"default_language":"english","language_override":"language","textIndexVersion":3},{"v":2,"key":{"place":"2dsphere","city":1},"name":"place_2dsphere_city_1","2dsphereIndexVersion":3}]],["orders",{"validator":{"$jsonSchema":{"bsonType":"object","required":["number","state"]}}},[{"v":2,"key":{"_id":1},"name":"_id_"},{"v":2,"hidden":true,"key":{"state":1},"name":"state_1"},{"v":2,"key":{"customer":1,"placed":-1},"name":"customer_1_placed_-1"},{"v":2,"key":{"placed":1},"name":"placed_1","expireAfterSeconds":315360000}]],["log",{"capped":true,"size":100096},[{"v":2,"key":{"_id":1},"name":"_id_"}]],["stops",{},[{"v":2,"key":{"_id":1},"name":"_id_"},{"v":2,"key":{"at":"geoHaystack","line":1},"name":"at_line","bucketSize":1}]]]],["config",3,0,2,353,[]],["local",8,0,844,341866,[["startup_log",{"capped":true,"size":10485760},[{"v":2,"key":{"_id":1},"name":"_id_"}]],["oplog.rs",{"capped":true,"size":1390304768,"autoIndexId":false},[]]]]]}';

const report = (text: string) => serverReport(readServerAnswer(text)!, entries);
const names = ({ uses }: AskedReport) => uses.map(({ name }) => name);
const stateOf = ({ uses }: AskedReport, name: string) => uses.filter((use) => use.name === name).map((use) => [use.total, ...new Set(use.entries.map(({ state }) => state))]);

/** An answer with one database, shop, for the cases that no server above has */
const answerOf = (rows: unknown, { version = "8.0.40", used = [60, {}, {}, { expressions: {}, match: {}, groupAccumulators: {}, windowAccumulators: {} }] as unknown[] } = {}) =>
  JSON.stringify({ mongodb: version, used, dbs: [["shop", 3, 0, 10, 1000, rows]] });
const id = { v: 2, key: { _id: 1 }, name: "_id_" };
const collation = { locale: "en", strength: 2 };
const planOf = (...row: [collection: string, options: object, indexes?: object[]]) => copyPlan(report(answerOf([[row[0], row[1], [id, ...(row[2] ?? [])]]])), "shop").steps[0];

describe("serverQuestion", () => {
  it("is short enough to read before running it", () => {
    expect(serverQuestion.length).toBeLessThan(900);
    expect(serverQuestion.split("\n").length).toBeLessThanOrEqual(15);
    expect(serverQuestion).toMatch(/^\/\/ Reads only counters, sizes, options and indexes\. Changes nothing\.\n/);
  });

  it("calls nothing that writes, and nothing that reads documents", () => {
    const calls = [...serverQuestion.matchAll(/\.(\w+)\(/g)].map(([, call]) => call);
    expect(new Set(calls)).toEqual(new Set([
      "serverStatus", "version", "getMongo", "getDBNames", "getSiblingDB", "stats", "getCollectionInfos", "getCollection", "getIndexes",
      "map", "filter", "test", "parse", "stringify",
    ]));
  });

  it("is no answer to itself", () => expect(readServerAnswer(serverQuestion)).toBeNull());
});

describe("readServerAnswer", () => {
  const answer = readServerAnswer(mongo80);

  it("reads the line", () => {
    expect(answer).toMatchObject({ version: "8.0.40", seconds: 12, stages: { $lookup: 1 }, operators: { windowAccumulators: { $median: 1 } } });
    expect(answer!.databases).toMatchObject([{ name: "ask_shop", collections: 7, documents: 727, bytes: 116050 }]);
  });

  it.each<[string, (line: string) => string]>([
    ["with the question and the prompt around it", (line) => `rs0 [direct: primary] test> ${serverQuestion}\n${line}\n\nrs0 [direct: primary] test> `],
    ["in the quotes of a string", (line) => `'${line}'`],
    ["as JSON inside a string", (line) => JSON.stringify(line)],
    ["broken into lines by a terminal", (line) => line.replace(/.{80}/g, "$&\n")],
    ["broken into lines on Windows", (line) => line.replace(/.{61}/g, "$&\r\n")],
    ["quoted in a mail", (line) => line.replace(/.{70}/g, "$&\n> ")],
    ["with colors", (line) => `\u001b[32m${line}\u001b[39m`],
    ["with the quotes of a word processor", (line) => line.replaceAll('"', "\u201d")],
    ["with spaces between its parts", (line) => JSON.stringify(JSON.parse(line), null, 2)],
    ["after an older answer", (line) => `${mongo44}\n${line}`],
  ])("reads it %s", (_, change) => expect(readServerAnswer(change(mongo80))).toEqual(answer));

  it.each([
    ["nothing", ""],
    ["a query", 'db.orders.find({ mongodb: "8.0" })'],
    ["other JSON", '{"name":"shop","dependencies":{"mongodb":"^6.0.0"}}'],
    ["an answer that was cut off", mongo80.slice(0, 3000)],
    ["another object with the same first word", '{"mongodb":"8.0.40"}'],
    ["a version that is none", '{"mongodb":"latest","used":[],"dbs":[]}'],
  ])("returns null for %s", (_, text) => expect(readServerAnswer(text)).toBeNull());

  it("reads counters that are too large for JavaScript", () => {
    const text = answerOf([], { used: [{ $numberLong: "9007199254740993" }, { find: { $numberLong: "9007199254740993" }, mapreduce: {} }, {}, {}] });
    expect(readServerAnswer(text)).toMatchObject({ seconds: 9007199254740992, commands: { find: 9007199254740992 } });
  });
});

describe("serverReport", () => {
  it("names what an app uses, what is refused first", () => {
    const { uses, version, seconds, databases, unread, uncounted } = report(mongo80);
    expect({ version, seconds, databases, unread, uncounted }).toEqual({
      version: "8.0.40", seconds: 12, databases: [{ name: "ask_shop", collections: 7, documents: 727, bytes: 116050 }], unread: [], uncounted: [],
    });
    expect(uses.slice(0, 9).map(({ name, total }) => `${name} ${total}`)).toEqual([
      "$accumulator 1", "$changeStream 1", "$function 1", "$median 1", "$where 1", "mapReduce 1", "createUser 1", "$eq 162", "find 110",
    ]);
    expect(uses.every(({ places, entries: found }) => places.length === 0 && found.length > 0)).toBe(true);
  });

  it("knows whether the tools need a user", () => {
    const signsIn = (...used: unknown[]) => report(answerOf([], { used })).signsIn;
    expect(signsIn(60, { find: 3 }, {}, {})).toBe(false);
    expect(signsIn(60, { find: 3, saslContinue: 1 }, {}, {})).toBe(true);
    // Counters that the account may not read: it has one, so the server has users
    expect(signsIn()).toBe(true);
  });

  it("finds everything that the small app did", () => {
    expect(names(report(mongo80))).toEqual(expect.arrayContaining([
      "aggregate", "insert", "update", "delete", "distinct", "findAndModify", "createIndexes", "commitTransaction",
      "$match", "$unwind", "$group", "$project", "$sort", "$lookup", "$addFields", "$facet", "$count", "$limit", "$setWindowFields",
      "$in", "$gte", "$or", "$all", "$exists", "$regex", "$elemMatch", "$gt", "$ne", "$text", "$geoWithin", "$near",
      "$dateToString", "$multiply", "$sum", "$max", "$addToSet", "$round", "$size", "$arrayElemAt", "$cond", "$rank",
    ]));
  });

  it("leaves out what drivers, tools and the server do", () => {
    for (const line of [mongo80, mongo50, mongo44]) {
      expect(names(report(line)).filter((name) =>
        /^(<UNKNOWN>|_.*|buildInfo|endSessions|get.*|hello|isMaster|killCursors|list.*|ping|repl.*|sasl.*|serverStatus|voteCommitIndexBuild|\$collStats|\$jsonSchema)$/.test(name))).toEqual([]);
    }
  });

  it("keeps the two meanings of a name apart, and joins equal ones", () => {
    // A median works in $group, but not in a window
    expect(stateOf(report(mongo80), "$median")).toEqual([[1, "no"], [1, "works"]]);
    expect(report(mongo80).uses.find(({ name }) => name === "$median")!.entries.map(({ name }) => name)).toEqual(["Medians and percentiles in a window"]);
    // Once as an expression, 16 times in $group, once in a window
    expect(stateOf(report(mongo80), "$sum")).toEqual([[18, "works"]]);
  });

  it("puts names that nobody has checked after the refused ones", () => {
    const used = [60, { find: 9, mapreduce: 2, mapReduce: 1 }, { $brandNew: 4, $search: 3 }, { match: { $where: 1 }, laterGroup: { $add: 2 } }];
    expect(report(answerOf([], { used })).uses.map(({ name, total, entries: found }) => [name, total, found.map((entry) => entry.name).join()])).toEqual([
      ["$search", 3, "Text search with $search"], ["mapReduce", 3, "mapReduce"], ["$where", 1, "$where"], ["$brandNew", 4, ""], ["find", 9, "find"], ["$add", 2, "$add"],
    ]);
  });

  it("says what older versions do not count", () => {
    expect(report(mongo50).uncounted).toEqual([]);
    expect(report(mongo44).uncounted).toEqual(["accumulators"]);
    // The app used $accumulator there too
    expect(names(report(mongo44))).not.toContain("$accumulator");
    expect(report(answerOf([], { version: "4.2.24", used: [9, { find: 1 }, { $match: 1 }, { match: { $eq: 1 } }] })).uncounted).toEqual(["expressions", "accumulators"]);
    expect(report(answerOf([], { version: "4.0.28", used: [9, { find: 1 }, { $match: 1 }, null] })).uncounted).toEqual(["operators"]);
    // DocumentDB itself has no counters
    expect(report(answerOf([], { version: "7.0.0", used: [9, null, null, null] }))).toMatchObject({ uses: [], uncounted: ["commands", "stages", "operators"] });
  });

  it("says what the account may not read", () => {
    // Printed for an account with the role read on one database, then for one with clusterMonitor
    const nothing = [null, null, null, null];
    expect(report(answerOf([], { used: nothing })).unread).toEqual(["what your apps use (role clusterMonitor)"]);
    expect(report(answerOf("Unauthorized"))).toMatchObject({ unread: ["the collections of shop (role readAnyDatabase)"], databases: [{ name: "shop", unlisted: true }], obstacles: [] });
    const text = JSON.stringify({ mongodb: "8.0.40", used: nothing, dbs: ["a", "b", "c", "d", "e"].map((name) => [name, null, null, null, null, []]) });
    expect(report(text).unread[1]).toBe("the size of a, b, c and 2 more (role clusterMonitor)");
    expect(report(text).databases[0]).toEqual({ name: "a", collections: 0, documents: 0, bytes: 0, unsized: true });
    expect(report(answerOf([["orders", { capped: true }, "Unauthorized"]])).unread).toEqual(["the indexes of shop.orders"]);
  });

  it("finds the collections and indexes that DocumentDB refuses", () => {
    const refused = (line: string) => report(line).obstacles.map(({ database, collection, index, entry }) => `${database}.${collection}${index ? ` ${index}` : ""}: ${entry}`);
    expect(refused(mongo80)).toEqual([
      "ask_shop.coupons: Collections with a collation",
      "ask_shop.customers name_1: Indexes with a collation",
      "ask_shop.customers note_text: Text indexes",
      "ask_shop.customers place_2dsphere_city_1: Compound 2dsphere indexes",
      "ask_shop.log: Capped collections",
      "ask_shop.orders state_1: Hidden indexes",
      "ask_shop.products shop_1_attributes.$**_1: Compound wildcard indexes",
      "ask_shop.sessions: Clustered collections",
      "ask_shop.weather: Time series collections",
    ]);
    expect(refused(mongo44)).toContain("ask_shop.stops at_line: geoHaystack indexes");
  });

  it("names every obstacle as the list of the site does", () => {
    const optionNames = new Set(entries.map(({ name }) => name));
    for (const line of [mongo80, mongo50, mongo44]) {
      for (const { entry } of report(line).obstacles) expect(optionNames).toContain(entry);
    }
  });

  it("lets through what only looks unusual", () => {
    const rows = [
      ["contexts", {}, [id, { v: 2, key: { text: 1 }, name: "text_1" }]],
      ["places", {}, [id, { key: { p: "2dsphere", q: "2dsphere" }, name: "p", "2dsphereIndexVersion": 3 }, { key: { xy: "2d" }, name: "xy_2d" }]],
      ["free", {}, [id, { key: { "$**": 1 }, name: "all" }, { key: { "a.$**": 1 }, name: "a" }]],
      ["checked", { validator: { $jsonSchema: { required: ["a"], properties: { not: { enum: ["anyOf"] } }, oneOf: [{ required: ["b"] }] } } }, [id]],
      ["system.buckets.weather", { timeseries: { timeField: "at" } }, []],
    ];
    expect(report(answerOf(rows)).obstacles).toEqual([]);
  });
});

describe("copyPlan", () => {
  const plan = copyPlan(report(mongo80), "ask_shop");
  const step = (name: string) => plan.steps.find(({ collection }) => collection === name)!;

  it("leaves every collection with an obstacle out of the first run", () => {
    expect(plan.leaveOut).toEqual(["coupons", "customers", "log", "orders", "products", "sessions", "weather"]);
    expect(copyPlan(report(mongo80), "another")).toEqual({ leaveOut: [], steps: [] });
  });

  it("copies the documents without the options", () => {
    expect(step("log")).toMatchObject({
      copy: 'mongodump --uri "$OLD" --db ask_shop --collection log --archive \\\n  | mongorestore --uri "$NEW" --archive --noOptionsRestore',
      notes: ["It becomes an ordinary collection, which has no upper limit. A TTL index can remove old documents."],
    });
    expect(step("log").then).toBeUndefined();
  });

  it("copies a time series as JSON and gives its time an index", () => {
    expect(step("weather").copy).toBe('mongoexport --uri "$OLD" --db ask_shop --collection weather --jsonFormat canonical \\\n  | mongoimport --uri "$NEW" --db ask_shop --collection weather');
    expect(step("weather").then).toBe([
      'const c = db.getSiblingDB("ask_shop").getCollection("weather")',
      "c.createIndex({ station: 1, at: 1 })",
      "c.createIndex({ at: 1 }, { expireAfterSeconds: 31536000 })",
    ].join("\n"));
  });

  it("creates the indexes again", () => {
    expect(step("customers").copy).toMatch(/--archive --noIndexRestore$/);
    expect(step("customers").then).toBe([
      'const c = db.getSiblingDB("ask_shop").getCollection("customers")',
      "c.createIndex({ email: 1 }, { unique: true })",
      'c.createIndex({ note: "text" })',
      "c.createIndex({ name: 1 })",
      'c.createIndex({ place: "2dsphere" })',
      "c.createIndex({ city: 1 })",
    ].join("\n"));
    expect(step("orders").then).toContain('c.createIndex({ state: 1 })\nc.hideIndex("state_1")');
    expect(step("products").then).toContain('c.createIndex({ "attributes.$**": 1 })\nc.createIndex({ shop: 1 })');
    expect(copyPlan(report(mongo44), "ask_shop").steps.find(({ collection }) => collection === "stops")!.then).toContain('c.createIndex({ at: "2d" })\nc.createIndex({ line: 1 })');
  });

  it("keeps the details of a text index", () => {
    const text = { v: 2, key: { shop: 1, _fts: "text", _ftsx: 1 }, name: "words", weights: { title: 10, body: 1 }, default_language: "none", language_override: "tongue", textIndexVersion: 3 };
    expect(planOf("posts", {}, [text]).then).toContain(
      'c.createIndex({ shop: 1, title: "text", body: "text" }, { name: "words", weights: { title: 10, body: 1 }, default_language: "none", language_override: "tongue" })');
  });

  it("does not make a part of an index unique, or let it delete documents", () => {
    const place = { key: { place: "2dsphere", city: 1 }, name: "one", unique: true, "2dsphereIndexVersion": 3 };
    expect(planOf("stops", {}, [place])).toMatchObject({
      then: expect.stringMatching(/c\.createIndex\(\{ place: "2dsphere" \}\)\nc\.createIndex\(\{ city: 1 \}\)$/),
      notes: ["The index becomes two: one for the place, one for the other fields.", "The new index is not unique, so nothing stops duplicates."],
    });
    const near = { key: { at: 1 }, name: "at_1", expireAfterSeconds: 60, partialFilterExpression: { place: { $geoWithin: { $centerSphere: [[1, 2], 1] } } } };
    expect(planOf("stops", {}, [near])).toMatchObject({ then: expect.stringMatching(/c\.createIndex\(\{ at: 1 \}\)$/), notes: [expect.any(String), "The new index does not delete old documents."] });
  });

  it("makes no index twice, and drops none that differs", () => {
    const lines = planOf("people", {}, [
      { key: { name: 1 }, name: "no_case", collation },
      { key: { name: 1 }, name: "no_case_unique", unique: true, collation },
      { key: { name: 1 }, name: "name_1" },
      { key: { city: 1 }, name: "city_1", unique: true },
      { key: { place: "2dsphere", city: 1 }, name: "near", "2dsphereIndexVersion": 3 },
    ]).then!.split("\n").slice(1);
    expect(lines).toEqual([
      "c.createIndex({ name: 1 })",
      "c.createIndex({ city: 1 }, { unique: true })",
      'c.createIndex({ name: 1 }, { name: "no_case_unique", unique: true })',
      'c.createIndex({ place: "2dsphere" })',
    ]);
  });

  it("keeps collations when DocumentDB has them turned on", () => {
    const kept = copyPlan(report(mongo80), "ask_shop", { collations: true });
    expect(kept.before).toBe([
      "docker exec documentdb psql -p 9712 -U documentdb -d postgres",
      '-c "ALTER SYSTEM SET documentdb_core.enableCollation = on"',
      '-c "ALTER SYSTEM SET documentdb.enable_collation_with_create_collection = on"',
      '-c "ALTER SYSTEM SET documentdb.enableCollationWithNonUniqueOrderedIndexes = on"',
      '-c "ALTER SYSTEM SET documentdb.enable_collated_unique_indexes = on"',
      '-c "SELECT pg_reload_conf()"',
    ].join(" \\\n  "));
    // The coupons have nothing but a collation. The customers have a text index too.
    expect(kept.leaveOut).toEqual(["customers", "log", "orders", "products", "sessions", "weather"]);
    expect(kept.steps[0].then).toContain("c.createIndex({ name: 1 }, { collation: { locale: \"en\", strength: 2 } })\n");
    expect(kept.steps[0].notes.join()).not.toMatch(/collation/);

    expect(plan.before).toBeUndefined();
    expect(copyPlan(report(answerOf([["log", { capped: true }, [id]]])), "shop", { collations: true }).before).toBeUndefined();
  });

  it("deletes the copied indexes with a collation for an app that makes its own", () => {
    const asked = report(answerOf([
      ["people", {}, [id, { key: { name: 1 }, name: "name_1", collation }, { key: { city: 1 }, name: "city_1" }]],
      ["ring", { capped: true }, [id, { key: { a: 1 }, name: "a_1", collation }]],
      // This one is made in DocumentDB, in the short form
      ["notes", {}, [id, { key: { b: 1 }, name: "b_1", collation }, { key: { c: 1 }, name: "c_1", hidden: true }]],
      ["cities", { collation }, [{ ...id, collation }]],
    ]));
    expect(copyPlan(asked, "shop", { collations: true }).forOwnIndexes).toBe([
      'db.getSiblingDB("shop").getCollection("people").dropIndex("name_1")',
      'db.getSiblingDB("shop").getCollection("ring").dropIndex("a_1")',
    ].join("\n"));
    expect(copyPlan(asked, "shop").forOwnIndexes).toBeUndefined();
  });

  it("knows where the settings for collations do not help", () => {
    const hidden = { key: { a: 1 }, name: "a_1", hidden: true };
    const rows = [
      ["people", { collation }, [{ ...id, collation }, { ...hidden, collation }, { key: { b: 1 }, name: "b_1" }]],
      ["ring", { capped: true, collation }, [{ ...id, collation }, { key: { a: 1 }, name: "a_1", collation }]],
      ["view", { viewOn: "people", pipeline: [], collation }, []],
    ];
    const { before, steps: [people, ring, view] } = copyPlan(report(answerOf(rows)), "shop", { collations: true });
    expect(before).toBeDefined();
    // An index without a collation has to say so there
    expect(people.then).toContain('c.createIndex({ a: 1 }, { collation: { locale: "en", strength: 2 } })\nc.hideIndex("a_1")\nc.createIndex({ b: 1 }, { collation: { locale: "simple" } })');
    expect(people.copy).toMatch(/--archive --noIndexRestore$/);
    expect(ring.copy).toMatch(/--noOptionsRestore --noIndexRestore$/);
    expect(ring.then).toMatch(/\nc\.createIndex\(\{ a: 1 \}\)$/);
    expect(view.then).toBe('db.getSiblingDB("shop").createView("view", "people", [])');
  });

  it("takes the unknown words out of a schema", () => {
    const schema = { required: ["a"], additionalProperties: false, properties: { not: { bsonType: "number" }, list: { items: { minProperties: 1, bsonType: "object" } } } };
    expect(planOf("checked", { validator: { $jsonSchema: schema }, validationLevel: "moderate" })).toMatchObject({
      copy: expect.stringMatching(/--noOptionsRestore$/),
      then: 'db.getSiblingDB("shop").runCommand({ collMod: "checked", validator: { $jsonSchema: { required: ["a"], properties: { not: { bsonType: ["int", "long", "double", "decimal"] }, '
        + 'list: { items: { bsonType: "object" } } } } }, validationLevel: "moderate" })',
      notes: [
        "DocumentDB does not know additionalProperties and minProperties in a schema. The validator arrives without them.",
        'DocumentDB does not know the type "number" in a schema. The validator names int, long, double and decimal instead.',
      ],
    });
  });

  it("drops a oneOf that would refuse good documents", () => {
    const branch = (name: string) => ({ properties: { [name]: {} }, additionalProperties: false });
    const only = planOf("checked", { validator: { $jsonSchema: { oneOf: [branch("a"), branch("b")] } } });
    expect(only.then).toBeUndefined();
    expect(only.notes).toEqual(["DocumentDB does not know additionalProperties in a schema. The validator stays behind."]);
    const more = planOf("checked", { validator: { $jsonSchema: { required: ["a"], oneOf: [branch("a"), branch("b")] } } });
    expect(more.then).toContain('validator: { $jsonSchema: { required: ["a"] } }');
    expect(more.notes[0]).toMatch(/arrives without it, and without the oneOf around it\.$/);
  });

  it("creates a view with a collation by hand", () => {
    const pipeline = [{ $match: { at: { $gte: { $date: "2026-01-01T00:00:00Z" } }, owner: { $oid: "64b7f0c2a1b2c3d4e5f60718" }, name: { $regularExpression: { pattern: "^a", options: "i" } } } }];
    expect(planOf("open orders", { viewOn: "orders", pipeline, collation })).toMatchObject({
      then: 'db.getSiblingDB("shop").createView("open orders", "orders", [{ $match: { at: { $gte: ISODate("2026-01-01T00:00:00Z") }, '
        + 'owner: ObjectId("64b7f0c2a1b2c3d4e5f60718"), name: BSONRegExp("^a", "i") } }])',
    });
    expect(planOf("open orders", { viewOn: "orders", pipeline, collation }).copy).toBeUndefined();
  });

  it("has nothing to run for what only MongoDB needs", () => {
    for (const name of ["system.js", "enxcol_.people.esc"]) {
      expect(planOf(name, {})).toMatchObject({ collection: name, notes: [expect.any(String)] });
      expect(planOf(name, {}).copy).toBeUndefined();
    }
  });

  it("writes the commands for each terminal, with addresses and names that need quotes", () => {
    const rows = [["it's old", { capped: true }, [id]], ["weather", { timeseries: { timeField: "at" } }, []]];
    const choices = { from: "'mongodb://old'", to: "'mongodb://new'" };
    expect(copyPlan(report(answerOf(rows)), "shop", choices).steps[0].copy).toBe(
      "mongodump --uri 'mongodb://old' --db shop --collection 'it'\\''s old' --archive \\\n  | mongorestore --uri 'mongodb://new' --archive --noOptionsRestore");
    expect(copyPlan(report(answerOf(rows)), "shop", { ...choices, terminal: "powershell" }).steps.map(({ copy }) => copy)).toEqual([
      "mongodump --uri 'mongodb://old' --db shop --collection 'it''s old' --archive=copy.archive\nmongorestore --uri 'mongodb://new' --archive=copy.archive --noOptionsRestore",
      "mongoexport --uri 'mongodb://old' --db shop --collection weather --jsonFormat canonical --out copy.json\nmongoimport --uri 'mongodb://new' --db shop --collection weather --file copy.json",
    ]);
  });
});

describe("size of a database", () => {
  it.each([[70e6, "70 MB", ""], [2.03e9, "2 GB", "about 2 to 3 minutes"], [89e9, "89 GB", "about 1.5 to 2 hours"], [400e9, "400 GB", "about 6.5 to 9.5 hours"]])(
    "says how large %d bytes are, and how long the copy takes", (bytes, words, time) => {
      expect(size(bytes)).toBe(words);
      expect(copyTime(bytes)).toBe(time);
    });
});
