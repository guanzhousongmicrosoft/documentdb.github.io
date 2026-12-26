// One small example for each name that MongoDB developers use, and the result it
// should give on the sample stores. scripts/check-support.mjs runs them.
//
//   kind, name   as in app/lib/support/types.ts
//   example      what a reader can copy. The answer is the value of the last statement.
//   test         the same, for names that are refused or do nothing, so nobody should copy it
//   show         what to look at, when that is not `answer` itself
//   expect       the result, or a function that works it out from all stores
//   refused      the server has to refuse the name itself, not an argument
//   ignored      the example proves that the name has no effect
//   server       refused as delivered, and gives `expect` after the SQL in `on`. `off` undoes it.
//   quiet        what the server answers as delivered is not worth showing
//   before, after, drops, restores   what to prepare and to clean up around it
//   last         ends the connection, so it runs after all others
//   note, aliases   go to the page as they are
//   differs      it works, and the note says where an app can still notice the change of database
//
// Two sets of stores appear in most examples:
//   Mertzfort has one store, "Trey Research | Tool Hub - Mertzfort": revenue 89902,
//   from Jigsaws 44046, Drills 3319 and Levels 42537, with 12 full-time and 20
//   part-time employees, opened 2024-10-02T04:09:42.983Z.
//   Marvinfort has three, with the revenues 25731, 63379 and 67020.

const setting = (...list) => ({
  on: list.map((name) => `ALTER SYSTEM SET ${name} = on`),
  off: list.map((name) => `ALTER SYSTEM RESET ${name}`),
});
/** The right to manage users, which the first user of a container does not have */
const manager = {
  on: ['ALTER ROLE admin CREATEROLE', 'GRANT documentdb_admin_role, documentdb_readonly_role, documentdb_readwrite_role TO admin WITH ADMIN OPTION'],
  off: ['REVOKE documentdb_readonly_role, documentdb_readwrite_role FROM admin', 'REVOKE ADMIN OPTION FOR documentdb_admin_role FROM admin', 'ALTER ROLE admin NOCREATEROLE'],
};
const roleManager = { on: [...setting('documentdb.enableRoleCrud').on, ...manager.on], off: [...setting('documentdb.enableRoleCrud').off, ...manager.off] };

const names = (list) => list.trim().split(/\s+/);

/** An expression, worked out for the store in Mertzfort */
const value = (name, code, expect, more = {}) => ({
  kind: 'expression', name,
  example: code.length > 60
    ? `db.stores.aggregate([\n  { $match: { city: "Mertzfort" } }, { $project: { answer:\n    ${code} } }\n])`
    : `db.stores.aggregate([\n  { $match: { city: "Mertzfort" } },\n  { $project: { answer: ${code} } }\n])`,
  show: 'answer[0].answer', expect, ...more,
});

/** A filter. The function does the same work in plain JavaScript. */
const find = (name, filter, matches, more = {}) => ({
  kind: 'query', name,
  example: `db.stores.find(${filter})`,
  show: 'answer.map((store) => store._id).sort()',
  expect: `(stores) => { const found = stores.filter(${matches}).map((store) => store._id).sort(); return found.length ? found : "The example should find something"; }`,
  ...more,
});

/** A change to the store in Mertzfort. `show` reads from the changed store. */
const change = (name, update, show, expect, more = {}) => ({
  kind: 'update', name, restores: true,
  example: `db.stores.updateOne(
  { city: "Mertzfort" },
  ${update}
)`,
  show: `((store) => ${show})(db.stores.findOne({ city: "Mertzfort" }))`, expect, ...more,
});

/** An accumulator over the three stores in Marvinfort, lowest revenue first */
const group = (name, code, expect, more = {}) => ({
  kind: 'accumulator', name,
  example: `db.stores.aggregate([
  { $match: { city: "Marvinfort" } }, { $sort: { "sales.revenue": 1 } },
  { $group: { _id: null, answer: ${code} } }
])`,
  show: 'answer[0].answer', expect, ...more,
});

/** A window operator over the same three stores */
const overWindow = (name, code, expect, more = {}) => ({
  kind: 'accumulator', name,
  example: `db.stores.aggregate([
  { $match: { city: "Marvinfort" } }, { $setWindowFields: { sortBy: { "sales.revenue": 1 },
    output: { answer: ${code} } } }
])`,
  show: 'answer.map((store) => store.answer)', expect,
  note: 'Works in $setWindowFields.', ...more,
});

const refused = (kind, name, test, more = {}) => ({ kind, name, test, refused: true, ...more });
const refusedCommand = (name, more = {}) => refused('command', name, `db.adminCommand({ ${name}: 1 })`, more);
const refusedStage = (name, more = {}) => refused('stage', name, `db.stores.aggregate([{ ${name}: {} }])`, more);
const refusedValue = (name, code = `{ ${name}: 1 }`, more = {}) => refused('expression', name, `db.stores.aggregate([{ $limit: 1 }, { $project: { answer: ${code} } }])`, more);

const revenues = [25731, 63379, 67020];
const mean = (list) => list.reduce((sum, x) => sum + x, 0) / list.length;
const squares = (list) => list.reduce((sum, x) => sum + (x - mean(list)) ** 2, 0);
const products = (a, b) => a.reduce((sum, x, i) => sum + (x - mean(a)) * (b[i] - mean(b)), 0);
const radians = (degrees) => (degrees * Math.PI) / 180;
const day = (text) => ({ $date: text });
const ok = { show: 'answer.ok', expect: 1 };

const noJavaScript = 'The server does not run JavaScript.';

const READER = 'admin.createUser({ user: "reader", pwd: "Reader-pass-1", roles: [{ role: "readAnyDatabase", db: "admin" }] });';
const ROLE = 'admin.createRole({ role: "storeReader", roles: ["readAnyDatabase"], privileges: [] });';

const commands = [
  { kind: 'command', name: 'aggregate', example: 'db.stores.aggregate([\n  { $match: { city: "Marvinfort" } },\n  { $count: "stores" }\n])', expect: [{ stores: 3 }] },
  { kind: 'command', name: 'count', example: 'db.runCommand({ count: "stores", query: { city: "Marvinfort" } })', show: 'answer.n', expect: 3, note: 'Without a query the number can be an estimate, also in estimatedDocumentCount. countDocuments is exact.', differs: true, aliases: ['countDocuments', 'estimatedDocumentCount'] },
  { kind: 'command', name: 'distinct', example: 'db.stores.distinct("company", { city: "Marvinfort" })', show: 'answer.sort()', expect: ['Adatum Corporation', 'First Up Consultants', 'Lakeshore Retail'], note: 'On a view that ends in $group it stops PostgreSQL for a moment and cuts every connection. Use aggregate there.', differs: true },
  { kind: 'command', name: 'find', example: 'db.stores.find({ city: "Mertzfort" }, { name: 1 })', expect: [{ _id: '9e335928-5cab-490b-b47f-2a8130030881', name: 'Trey Research | Tool Hub - Mertzfort' }], aliases: ['findOne', 'cursor'] },
  { kind: 'command', name: 'getMore', example: 'const first = db.runCommand({ find: "stores", batchSize: 2 })\ndb.runCommand({ getMore: first.cursor.id, collection: "stores", batchSize: 3 })', show: 'answer.cursor.nextBatch.length', expect: 3, aliases: ['cursor.next', 'batchSize'] },
  { kind: 'command', name: 'killCursors', example: 'const first = db.runCommand({ find: "stores", batchSize: 2 })\ndb.runCommand({ killCursors: "stores", cursors: [first.cursor.id] })', show: 'answer.cursorsKilled.length', expect: 1, aliases: ['cursor.close'] },
  { kind: 'command', name: 'insert', drops: ['notes'], example: 'db.notes.insertMany([{ _id: 1, text: "Call Mertzfort" }, { _id: 2, text: "Order drills" }])', show: 'db.notes.find().sort({ _id: 1 }).toArray()', expect: [{ _id: 1, text: 'Call Mertzfort' }, { _id: 2, text: 'Order drills' }], aliases: ['insertOne', 'insertMany'] },
  { kind: 'command', name: 'update', restores: true, example: 'db.stores.updateOne({ city: "Mertzfort" }, { $set: { visited: true } })', show: '[answer.matchedCount, answer.modifiedCount, db.stores.countDocuments({ visited: true })]', expect: [1, 1, 1], aliases: ['updateOne', 'updateMany', 'replaceOne'] },
  { kind: 'command', name: 'delete', drops: ['notes'], example: 'db.notes.insertMany([{ done: true }, { done: false }])\ndb.notes.deleteMany({ done: true })', show: '[answer.deletedCount, db.notes.countDocuments()]', expect: [1, 1], aliases: ['deleteOne', 'deleteMany', 'remove'] },
  { kind: 'command', name: 'findAndModify', restores: true, example: 'db.stores.findOneAndUpdate(\n  { city: "Mertzfort" }, { $inc: { "sales.revenue": 100 } },\n  { returnDocument: "after", projection: { _id: 0, "sales.revenue": 1 } }\n)', expect: { sales: { revenue: 90002 } }, aliases: ['findOneAndUpdate', 'findOneAndReplace', 'findOneAndDelete'] },
  { kind: 'command', name: 'explain', example: 'db.stores.find({ city: "Mertzfort" }).explain("executionStats")', show: 'answer.executionStats.nReturned', expect: 1, note: 'Works for find, aggregate, count and distinct.' },
  { kind: 'command', name: 'create', drops: ['notes'], example: 'db.createCollection("notes")', show: '[answer.ok, db.getCollectionNames().includes("notes")]', expect: [1, true], aliases: ['createCollection', 'createView'] },
  { kind: 'command', name: 'drop', example: 'db.createCollection("notes")\ndb.notes.drop()', show: '[answer, db.getCollectionNames().includes("notes")]', expect: [true, false], aliases: ['dropCollection'] },
  { kind: 'command', name: 'dropDatabase', example: 'db.getSiblingDB("Scratch").notes.insertOne({ text: "a" })\ndb.getSiblingDB("Scratch").dropDatabase()', show: '[answer.ok, db.adminCommand({ listDatabases: 1 }).databases.some(({ name }) => name === "Scratch")]', expect: [1, false] },
  { kind: 'command', name: 'renameCollection', drops: ['notes', 'reminders'], example: 'db.notes.insertOne({ text: "a" })\ndb.notes.renameCollection("reminders")', show: '[answer.ok, db.reminders.countDocuments(), db.notes.countDocuments()]', expect: [1, 1, 0] },
  { kind: 'command', name: 'listCollections', example: 'db.getCollectionInfos({ name: "stores" })', show: 'answer.map(({ name, type }) => [name, type])', expect: [['stores', 'collection']], aliases: ['show collections', 'getCollectionNames', 'getCollectionInfos'] },
  { kind: 'command', name: 'listDatabases', example: 'db.adminCommand({ listDatabases: 1 })', show: 'answer.databases.some(({ name }) => name === "StoreData")', expect: true, aliases: ['show dbs', 'getDBNames'] },
  { kind: 'command', name: 'collMod', drops: ['notes'], example: 'db.notes.createIndex({ at: 1 }, { expireAfterSeconds: 60 })\ndb.runCommand({ collMod: "notes", index: { keyPattern: { at: 1 }, expireAfterSeconds: 3600 } })', show: 'db.notes.getIndexes().find(({ key }) => key.at).expireAfterSeconds', expect: 3600 },
  { kind: 'command', name: 'createIndexes', example: 'db.stores.createIndex({ company: 1, city: 1 })', show: '[answer, db.stores.getIndexes().length]', expect: ['company_1_city_1', 2], after: 'db.stores.dropIndex("company_1_city_1")', note: 'On a collection that is there already, each call takes about a second.', aliases: ['createIndex', 'ensureIndex'] },
  { kind: 'command', name: 'dropIndexes', example: 'db.stores.createIndex({ company: 1 })\ndb.stores.dropIndex("company_1")', show: '[answer.ok, db.stores.getIndexes().length]', expect: [1, 1], aliases: ['dropIndex'] },
  { kind: 'command', name: 'listIndexes', example: 'db.stores.getIndexes()', show: 'answer.map(({ name }) => name)', expect: ['_id_'], aliases: ['getIndexes', 'getIndexKeys'] },
  refused('command', 'reIndex', 'db.runCommand({ reIndex: "stores" })', { note: 'Rebuild one index with collMod and index: { name, reindex: true }.' }),
  { kind: 'command', name: 'compact', example: 'db.runCommand({ compact: "stores" })', ...ok },
  { kind: 'command', name: 'validate', example: 'db.stores.validate()', show: 'answer.valid', expect: true, aliases: ['check'] },
  { kind: 'command', name: 'collStats', example: 'db.stores.stats()', show: '[answer.ns, Math.abs(answer.count - db.stores.countDocuments()) < 500, answer.nindexes]', expect: ['StoreData.stores', true, 1], note: 'After many writes the count is an estimate for a while. countDocuments is exact.', aliases: ['stats', 'totalSize', 'storageSize'] },
  refused('command', 'collstats', 'db.runCommand({ collstats: "stores" })', { note: 'Write collStats, with a large S.' }),
  { kind: 'command', name: 'dbStats', example: 'db.stats()', show: '[answer.db, answer.objects > 40000, answer.dataSize > 1e7]', expect: ['StoreData', true, true], aliases: ['db.stats'] },
  { kind: 'command', name: 'serverStatus', ignored: true, test: 'db.serverStatus()', show: '[answer.ok, Number(answer.opcounters.insert), Number(answer.opcounters.query)]', expect: [1, 0, 0], note: 'Answers, but its counters stay at 0, so monitoring made for MongoDB shows nothing. Use the metrics of the gateway and the statistics of PostgreSQL.', aliases: ['mongostat', 'opcounters', 'monitoring'] },
  { kind: 'command', name: 'buildInfo', example: 'db.serverBuildInfo()', show: '[answer.version, answer.version === db.version()]', expect: ['7.0.0', true], note: 'Gives the MongoDB version that drivers expect, 7.0.0. hello gives the DocumentDB version.', aliases: ['db.version', 'version'] },
  { kind: 'command', name: 'hello', example: 'db.hello()', show: '[answer.isWritablePrimary, answer.internal.documentdb_versions.length]', expect: [true, 2], note: 'internal.documentdb_versions has the DocumentDB version.', aliases: ['version'] },
  { kind: 'command', name: 'isMaster', example: 'db.runCommand({ isMaster: 1 })', show: 'answer.ismaster', expect: true },
  { kind: 'command', name: 'isdbgrid', example: 'db.adminCommand({ isdbgrid: 1 })', show: 'answer.isdbgrid', expect: 1 },
  { kind: 'command', name: 'ping', example: 'db.runCommand({ ping: 1 })', ...ok },
  { kind: 'command', name: 'connectionStatus', example: 'db.runCommand({ connectionStatus: 1 })', show: '[answer.authInfo.authenticatedUsers.length, answer.authInfo.authenticatedUserRoles.length > 0]', expect: [1, true] },
  { kind: 'command', name: 'listCommands', example: 'db.runCommand({ listCommands: 1 })', show: '["find", "aggregate"].every((name) => name in answer.commands)', expect: true },
  { kind: 'command', name: 'currentOp', example: 'db.currentOp()', show: 'answer.inprog.length > 0', expect: true },
  { kind: 'command', name: 'getDefaultRWConcern', example: 'db.adminCommand({ getDefaultRWConcern: 1 })', show: '[answer.defaultReadConcern.level, answer.defaultWriteConcern.w]', expect: ['majority', 'majority'], note: 'Always answers majority. The default cannot be changed.' },
  { kind: 'command', name: 'getCmdLineOpts', ignored: true, test: 'db.adminCommand({ getCmdLineOpts: 1 })', show: 'answer.argv', expect: [], note: 'Always answers with an empty list.' },
  { kind: 'command', name: 'getLog', ignored: true, test: 'db.adminCommand({ getLog: "global" })', show: '[answer.log, answer.totalLinesWritten]', expect: [[], 0], note: 'Always answers with an empty log. Read the log of the container or the service.' },
  { kind: 'command', name: 'hostInfo', ignored: true, test: 'db.hostInfo()', show: '[answer.system.memSizeMB, answer.os.name, answer.extra.cpuFrequencyMHz]', expect: [0, '', 0], note: 'Answers with zeros and empty names.' },
  { kind: 'command', name: 'whatsmyuri', ignored: true, test: 'db.runCommand({ whatsmyuri: 1 })', show: 'Object.keys(answer)', expect: ['ok'], note: 'Answers without an address.' },
  { kind: 'command', name: 'planCacheClear', ignored: true, test: 'db.runCommand({ planCacheClear: "stores" })', show: 'Object.keys(answer)', expect: ['ok'], note: 'There is no plan cache to clear: PostgreSQL plans the queries.' },
  { kind: 'command', name: 'planCacheSetFilter', ignored: true, test: 'db.runCommand({ planCacheSetFilter: "stores", query: { city: "a" }, indexes: [{ _id: 1 }] })', show: '[answer.ok, db.runCommand({ planCacheListFilters: "stores" }).filters]', expect: [1, []], note: 'The filter is not kept. Use hint() to choose an index.' },
  { kind: 'command', name: 'planCacheClearFilters', ignored: true, test: 'db.runCommand({ planCacheClearFilters: "stores" })', show: 'Object.keys(answer)', expect: ['ok'], note: 'There are no plan cache filters to clear.' },
  { kind: 'command', name: 'planCacheListFilters', ignored: true, test: 'db.runCommand({ planCacheListFilters: "stores" })', show: 'answer.filters', expect: [], note: 'The list is always empty, because plan cache filters are not kept.' },
  { kind: 'command', name: 'enableSharding', ignored: true, test: 'db.adminCommand({ enableSharding: "StoreData" })', show: 'Object.keys(answer)', expect: ['ok'], note: 'A database needs no preparation. shardCollection works without it.' },
  { kind: 'command', name: 'shardCollection', drops: ['notes'], example: 'db.notes.insertMany([{ _id: 1, author: "a" }, { _id: 2, author: "b" }])\ndb.adminCommand({ shardCollection: "StoreData.notes", key: { author: "hashed" } })', show: '[answer.ok, db.notes.find({ author: "b" }).toArray()]', expect: [1, [{ _id: 2, author: 'b' }]], note: 'The key has to be hashed. A key such as { author: 1 } is refused.', differs: true, aliases: ['sh.shardCollection', 'sharding'] },
  { kind: 'command', name: 'reshardCollection', drops: ['notes'], example: 'db.notes.insertMany([{ _id: 1, author: "a", room: 1 }, { _id: 2, author: "b", room: 2 }])\ndb.adminCommand({ shardCollection: "StoreData.notes", key: { author: "hashed" } })\ndb.adminCommand({ reshardCollection: "StoreData.notes", key: { room: "hashed" } })', show: '[answer.ok, db.notes.find({ room: 2 }).toArray()]', expect: [1, [{ _id: 2, author: 'b', room: 2 }]], note: 'For a collection that is sharded already. The new key has to be hashed.', differs: true },
  { kind: 'command', name: 'unshardCollection', drops: ['notes'], example: 'db.notes.insertOne({ author: "a" })\ndb.adminCommand({ shardCollection: "StoreData.notes", key: { author: "hashed" } })\ndb.adminCommand({ unshardCollection: "StoreData.notes" })', show: '[answer.ok, db.notes.countDocuments()]', expect: [1, 1] },
  refusedCommand('getShardMap'),
  refusedCommand('listShards', { note: 'A single server has no list of shards.' }),
  ...names('balancerStart balancerStatus balancerStop').map((name) => refusedCommand(name)),
  refused('command', 'moveCollection', 'db.adminCommand({ moveCollection: "StoreData.stores", toShard: "a" })'),

  { kind: 'command', name: 'createUser', server: manager, example: 'db.getSiblingDB("admin").createUser({\n  user: "reader", pwd: "<YOUR_PASSWORD>",\n  roles: [{ role: "readAnyDatabase", db: "admin" }]\n})', show: '[answer.ok, admin.getUser("reader").roles.map(({ role }) => role)]', expect: [1, ['readAnyDatabase']], after: 'admin.dropUser("reader")', note: 'The user that the container creates has no right to manage users. In psql, documentdb_api.create_user works.', aliases: ['db.createUser'] },
  { kind: 'command', name: 'updateUser', example: 'db.getSiblingDB("admin").updateUser("admin", { pwd: "<YOUR_NEW_PASSWORD>" })', ...ok, after: 'admin.updateUser("admin", { pwd: PASSWORD })', note: 'Changes your own password. The password of others needs the right to manage users, as createUser does.', aliases: ['changeUserPassword'] },
  { kind: 'command', name: 'dropUser', server: manager, quiet: true, before: READER, example: 'db.getSiblingDB("admin").dropUser("reader")', show: '[answer.ok, admin.runCommand({ usersInfo: 1 }).users.some(({ user }) => user === "reader")]', expect: [1, false], note: 'The user that the container creates has no right to manage users. In psql, documentdb_api.drop_user works.' },
  { kind: 'command', name: 'usersInfo', example: 'db.getSiblingDB("admin").getUsers()', show: 'answer.users.some(({ user }) => user === "admin")', expect: true, aliases: ['getUsers', 'getUser', 'show users'] },
  { kind: 'command', name: 'grantRolesToUser', server: manager, quiet: true, before: READER, example: 'db.getSiblingDB("admin").grantRolesToUser("reader", [\n  { role: "readWriteAnyDatabase", db: "admin" }, { role: "clusterAdmin", db: "admin" }\n])', show: '[answer.ok, admin.getUser("reader").roles.length]', expect: [1, 3], after: 'admin.dropUser("reader")', note: 'The user that the container creates has no right to manage users.' },
  { kind: 'command', name: 'revokeRolesFromUser', server: manager, quiet: true, before: `${READER} admin.grantRolesToUser("reader", [{ role: "readWriteAnyDatabase", db: "admin" }, { role: "clusterAdmin", db: "admin" }]);`, example: 'db.getSiblingDB("admin").revokeRolesFromUser("reader", [\n  { role: "readWriteAnyDatabase", db: "admin" }, { role: "clusterAdmin", db: "admin" }\n])', show: '[answer.ok, admin.getUser("reader").roles.length]', expect: [1, 1], after: 'admin.dropUser("reader")', note: 'The user that the container creates has no right to manage users.' },
  refused('command', 'dropAllUsersFromDatabase', 'db.adminCommand({ dropAllUsersFromDatabase: 1 })'),
  { kind: 'command', name: 'rolesInfo', server: setting('documentdb.enableRoleCrud'), example: 'db.adminCommand({ rolesInfo: 1, showBuiltInRoles: true })', show: 'answer.roles.some(({ role }) => role === "readAnyDatabase")', expect: true, note: 'Turn on documentdb.enableRoleCrud.', aliases: ['getRoles', 'getRole'] },
  { kind: 'command', name: 'createRole', server: roleManager, example: 'db.getSiblingDB("admin").createRole({\n  role: "storeReader", roles: ["readAnyDatabase"], privileges: []\n})', show: '[answer.ok, admin.runCommand({ rolesInfo: "storeReader" }).roles.length]', expect: [1, 1], after: 'admin.dropRole("storeReader")', note: 'Turn on documentdb.enableRoleCrud, and use a user with the right to manage users. Privileges on a database or a collection are refused.', aliases: ['custom role'] },
  { kind: 'command', name: 'dropRole', server: roleManager, before: ROLE, example: 'db.getSiblingDB("admin").dropRole("storeReader")', show: '[answer.ok, admin.runCommand({ rolesInfo: "storeReader" }).roles.length]', expect: [1, 0], note: 'Turn on documentdb.enableRoleCrud, and use a user with the right to manage users.' },
  { kind: 'command', name: 'grantRolesToRole', server: roleManager, before: `${ROLE} admin.createRole({ role: "auditor", roles: ["readAnyDatabase"], privileges: [] });`, example: 'db.adminCommand({ grantRolesToRole: "auditor", roles: ["storeReader"] })', show: '[answer.ok, admin.runCommand({ rolesInfo: "auditor" }).roles[0].roles.map((role) => role.role ?? role).sort()]', expect: [1, ['readAnyDatabase', 'storeReader']], after: 'admin.dropRole("auditor"); admin.dropRole("storeReader")', note: 'Turn on documentdb.enableRoleCrud, and use a user with the right to manage users.' },
  { kind: 'command', name: 'revokeRolesFromRole', server: roleManager, before: `${ROLE} admin.createRole({ role: "auditor", roles: ["readAnyDatabase"], privileges: [] }); db.adminCommand({ grantRolesToRole: "auditor", roles: ["storeReader"] });`, example: 'db.adminCommand({ revokeRolesFromRole: "auditor", roles: ["storeReader"] })', show: '[answer.ok, admin.runCommand({ rolesInfo: "auditor" }).roles[0].roles.map((role) => role.role ?? role)]', expect: [1, ['readAnyDatabase']], after: 'admin.dropRole("auditor"); admin.dropRole("storeReader")', note: 'Turn on documentdb.enableRoleCrud, and use a user with the right to manage users.' },
  refused('command', 'updateRole', 'db.adminCommand({ updateRole: "storeReader", roles: [] })'),
  refused('command', 'grantPrivilegesToRole', 'db.adminCommand({ grantPrivilegesToRole: "storeReader", privileges: [] })'),
  refused('command', 'revokePrivilegesFromRole', 'db.adminCommand({ revokePrivilegesFromRole: "storeReader", privileges: [] })'),

  { kind: 'command', name: 'commitTransaction', restores: true, example: 'const session = db.getMongo().startSession()\nsession.startTransaction()\nsession.getDatabase("StoreData").stores.updateOne({ city: "Mertzfort" }, { $set: { visited: true } })\nsession.commitTransaction()', show: 'db.stores.countDocuments({ visited: true })', expect: 1 },
  { kind: 'command', name: 'abortTransaction', restores: true, example: 'const session = db.getMongo().startSession()\nsession.startTransaction()\nsession.getDatabase("StoreData").stores.updateOne({ city: "Mertzfort" }, { $set: { visited: true } })\nsession.abortTransaction()', show: 'db.stores.countDocuments({ visited: true })', expect: 0, aliases: ['rollback'] },
  { kind: 'command', name: 'endSessions', example: 'const session = db.getMongo().startSession()\ndb.adminCommand({ endSessions: [session.id] })', ...ok },
  { kind: 'command', name: 'killSessions', example: 'const session = db.getMongo().startSession()\ndb.adminCommand({ killSessions: [session.id] })', ...ok },
  { kind: 'command', name: 'refreshSessions', ignored: true, test: 'db.runCommand({ refreshSessions: [{ id: UUID() }] })', show: 'Object.keys(answer)', expect: ['ok'], note: 'Answers ok and does nothing.' },
  { kind: 'command', name: 'killAllSessions', example: 'db.adminCommand({ killAllSessions: [] })', ...ok },
  { kind: 'command', name: 'killAllSessionsByPattern', ignored: true, test: 'db.adminCommand({ killAllSessionsByPattern: [] })', show: 'Object.keys(answer)', expect: ['ok'], note: 'Answers ok and does nothing.' },
  refusedCommand('startSession', { note: 'Drivers and the shell start sessions without this command, and those sessions work.' }),
  { kind: 'command', name: 'logout', last: true, example: 'db.runCommand({ logout: 1 })', show: '[answer.ok, (() => { try { db.stores.findOne(); return "still signed in"; } catch (error) { return error.code; } })()]', expect: [1, 13] },

  refused('command', 'bulkWrite', 'db.adminCommand({ bulkWrite: 1, ops: [{ insert: 0, document: {} }], nsInfo: [{ ns: "StoreData.notes" }] })', { note: 'This is the command for several collections. db.collection.bulkWrite() works.' }),
  refused('command', 'mapReduce', 'db.runCommand({ mapReduce: "stores", map: "function () {}", reduce: "function () {}", out: { inline: 1 } })', { note: `${noJavaScript} Use an aggregation with $group.`, aliases: ['map reduce'] }),
  refused('command', 'convertToCapped', 'db.runCommand({ convertToCapped: "stores", size: 100000 })'),
  refused('command', 'cloneCollectionAsCapped', 'db.runCommand({ cloneCollectionAsCapped: "stores", toCollection: "notes", size: 100000 })'),
  refused('command', 'filemd5', 'db.runCommand({ filemd5: 1, root: "fs" })'),
  refused('command', 'dataSize', 'db.runCommand({ dataSize: "StoreData.stores" })', { note: 'collStats gives the size of a collection.' }),
  refused('command', 'profile', 'db.runCommand({ profile: 1 })', { aliases: ['setProfilingLevel', 'profiler', 'system.profile'] }),
  refused('command', 'getParameter', 'db.adminCommand({ getParameter: "*" })'),
  refused('command', 'setParameter', 'db.adminCommand({ setParameter: 1, logLevel: 0 })', { note: 'Server settings are PostgreSQL settings that start with documentdb.' }),
  refused('command', 'setFeatureCompatibilityVersion', 'db.adminCommand({ setFeatureCompatibilityVersion: "7.0", confirm: true })', { aliases: ['fcv'] }),
  refused('command', 'createSearchIndexes', 'db.runCommand({ createSearchIndexes: "stores", indexes: [{ name: "a", definition: { mappings: { dynamic: true } } }] })', { note: 'Vector indexes are made with createIndexes and the type cosmosSearch, full text indexes with the type text.', aliases: ['createSearchIndex'] }),
  refusedCommand('eval', { note: noJavaScript }),
  refusedCommand('replSetGetStatus', { aliases: ['rs.status', 'replica set', 'replicaSet'], note: 'Leave replicaSet out of the connection string. With it, a driver finds no server.' }),
  refusedCommand('replSetGetConfig', { aliases: ['rs.conf'] }),
  refusedCommand('replSetInitiate', { aliases: ['rs.initiate'] }),
  refusedCommand('replSetReconfig', { aliases: ['rs.reconfig', 'rs.add', 'rs.remove'] }),
  refusedCommand('replSetStepDown', { aliases: ['rs.stepDown'] }),
  refusedCommand('replSetFreeze', { aliases: ['rs.freeze'] }),
  refusedCommand('replSetSyncFrom', { aliases: ['rs.syncFrom'] }),
  refusedCommand('getLastError', { note: 'Set a write concern on the write instead.' }),
  ...names(`appendOplogNote applyOps availableQueryOptions checkShardingIndex cleanupOrphaned clone cloneCollection connPoolStats connPoolSync
    copydb dbHash dropAllRolesFromDatabase features fsync fsyncUnlock geoNear geoSearch getFreeMonitoringStatus getPrevError getShardVersion group
    lockInfo logRotate mergeChunks moveChunk parallelCollectionScan planCacheListPlans planCacheListQueryShapes
    replSetAbortPrimaryCatchUp replSetMaintenance replSetResizeOplog resetError repairDatabase setFreeMonitoring
    shardConnPoolStats shardingState splitVector top touch`).map((name) => refusedCommand(name)),
  // MongoDB has these, and the server does not know the names
  ...names(`abortReshardCollection addShard addShardToZone analyzeShardKey autoCompact balancerCollectionStatus clearJumboFlag commitReshardCollection
    configureCollectionBalancing configureQueryAnalyzer dropConnections dropSearchIndex flushRouterConfig getAuditConfig getClusterParameter getnonce
    listSearchIndexes logApplicationMessage movePrimary netstat refineCollectionShardKey removeQuerySettings removeShard removeShardFromZone
    rotateCertificates setAllowMigrations setAuditConfig setClusterParameter setDefaultRWConcern setIndexCommitQuorum setQuerySettings
    setUserWriteBlockMode split transitionFromDedicatedConfigServer transitionToDedicatedConfigServer untrackUnshardedCollection
    updateSearchIndex updateZoneKeyRange validateDBMetadata`).map((name) => refusedCommand(name)),
  { kind: 'command', name: 'killOp', example: 'const [task] = db.currentOp().inprog\ndb.adminCommand({ killOp: 1, op: task.opid })', ...ok, note: 'The example ends the first operation in the list, so look at db.currentOp() before you run it.' },
];

const SEATTLE = 'db.places.insertOne({ _id: "Seattle", at: { type: "Point", coordinates: [-122.33, 47.61] } })';
const OTHER_PLACES = `db.places.insertMany([
  { _id: "Denver", at: { type: "Point", coordinates: [-104.99, 39.74] } },
  { _id: "Portland", at: { type: "Point", coordinates: [-122.68, 45.52] } }
]);`;

const VECTORS = 'db.shapes.insertMany([{ _id: "a", v: [1, 0.1] }, { _id: "b", v: [1, 1] }, { _id: "c", v: [0, 1] }])\ndb.runCommand({ createIndexes: "shapes", indexes: [{ name: "v_hnsw", key: { v: "cosmosSearch" },\n  cosmosSearchOptions: { kind: "vector-hnsw", similarity: "COS", dimensions: 2 } }] })';
const firstThree = '{ $match: { city: "Marvinfort" } }';
const stage = (name, lines, expect, more = {}) => ({ kind: 'stage', name, example: `db.stores.aggregate([\n${lines.map((line) => `  ${line}`).join(',\n')}\n])`, expect, ...more });

const stages = [
  stage('$addFields', [firstThree, '{ $addFields: { sold: "$sales.revenue" } }'], [...revenues], { show: 'answer.map(({ sold }) => sold).sort()' }),
  stage('$set', [firstThree, '{ $set: { sold: "$sales.revenue" } }'], [...revenues], { show: 'answer.map(({ sold }) => sold).sort()' }),
  stage('$bucket', ['{ $match: { "sales.revenue": { $type: "number" } } }', '{ $bucket: { groupBy: "$sales.revenue", boundaries: [0, 50000, 100000], default: "more" } }'], '(stores) => { const list = stores.map((s) => s.sales?.revenue).filter((x) => typeof x === "number"); return [{ _id: 0, count: list.filter((x) => x >= 0 && x < 50000).length }, { _id: 50000, count: list.filter((x) => x >= 50000 && x < 100000).length }, { _id: "more", count: list.filter((x) => x < 0 || x >= 100000).length }]; }', { show: 'answer.sort((a, b) => a._id === "more" ? 1 : b._id === "more" ? -1 : a._id - b._id)' }),
  stage('$bucketAuto', [firstThree, '{ $bucketAuto: { groupBy: "$sales.revenue", buckets: 3 } }'], [{ _id: { min: 25731, max: 63379 }, count: 1 }, { _id: { min: 63379, max: 67020 }, count: 1 }, { _id: { min: 67020, max: 67020 }, count: 1 }]),
  stage('$collStats', ['{ $collStats: { count: {} } }'], ['StoreData.stores', true], { show: '[answer[0].ns, Math.abs(answer[0].count - db.stores.countDocuments()) < 500]', note: 'count and storageStats work. latencyStats is refused. After many writes the count is an estimate for a while.' }),
  stage('$count', [firstThree, '{ $count: "stores" }'], [{ stores: 3 }]),
  { kind: 'stage', name: '$currentOp', example: 'db.getSiblingDB("admin").aggregate([\n  { $currentOp: { allUsers: true } }\n])', show: 'answer.length > 0', expect: true },
  { kind: 'stage', name: '$densify', example: 'db.aggregate([\n  { $documents: [{ hour: 1 }, { hour: 4 }] },\n  { $densify: { field: "hour", range: { step: 1, bounds: "full" } } }\n])', expect: [{ hour: 1 }, { hour: 2 }, { hour: 3 }, { hour: 4 }] },
  { kind: 'stage', name: '$documents', example: 'db.aggregate([\n  { $documents: [{ city: "Mertzfort" }, { city: "Marvinfort" }] }\n])', expect: [{ city: 'Mertzfort' }, { city: 'Marvinfort' }] },
  stage('$facet', ['{ $match: { city: "Marvinfort" } }, { $facet: {\n    total: [{ $count: "stores" }], best: [{ $sort: { "sales.revenue": -1 } }, { $limit: 1 }] } }'], [[{ stores: 3 }], 67020], { show: '[answer[0].total, answer[0].best[0].sales.revenue]' }),
  { kind: 'stage', name: '$fill', example: 'db.aggregate([\n  { $documents: [{ hour: 1, sold: 10 }, { hour: 2 }, { hour: 3, sold: 30 }] },\n  { $fill: { sortBy: { hour: 1 }, output: { sold: { method: "linear" } } } }\n])', expect: [{ hour: 1, sold: 10 }, { hour: 2, sold: 20 }, { hour: 3, sold: 30 }] },
  { kind: 'stage', name: '$geoNear', drops: ['places'], before: OTHER_PLACES, example: `db.places.createIndex({ at: "2dsphere" })\n${SEATTLE}\ndb.places.aggregate([{ $geoNear: {\n  near: { type: "Point", coordinates: [-122, 47] }, distanceField: "meters" } }])`, show: 'answer.map(({ _id, meters }) => [_id, Math.round(meters / 1000)])', expect: [['Seattle', 72], ['Portland', 173], ['Denver', 1589]], note: 'Needs a 2d or 2dsphere index on the field.' },
  { kind: 'stage', name: '$graphLookup', drops: ['staff'], example: 'db.staff.insertMany([{ _id: "Ann" }, { _id: "Ben", boss: "Ann" }, { _id: "Cleo", boss: "Ben" }])\ndb.staff.aggregate([{ $graphLookup: {\n  from: "staff", startWith: "$boss", connectFromField: "boss", connectToField: "_id", as: "above"\n} }])', show: 'answer.map(({ _id, above }) => [_id, above.map((x) => x._id).sort()]).sort()', expect: [['Ann', []], ['Ben', ['Ann']], ['Cleo', ['Ann', 'Ben']]] },
  stage('$group', [firstThree, '{ $group: { _id: "$city", revenue: { $sum: "$sales.revenue" } } }'], [{ _id: 'Marvinfort', revenue: 156130 }], { aliases: ['group by'] }),
  stage('$indexStats', ['{ $indexStats: {} }'], ['_id_'], { show: 'answer.map(({ name }) => name)' }),
  { kind: 'stage', name: '$inverseMatch', drops: ['alerts'], before: 'db.alerts.insertOne({ _id: "small", rule: { revenue: { $lt: 100 } } });', example: 'db.alerts.insertOne({ _id: "large", rule: { revenue: { $gt: 100 } } })\ndb.alerts.aggregate([{ $inverseMatch: { path: "rule", input: { revenue: 89902 } } }])', show: 'answer.map(({ _id }) => _id)', expect: ['large'], note: 'DocumentDB has this stage and MongoDB does not. It finds the stored queries that match a document.' },
  stage('$limit', ['{ $limit: 5 }'], 5, { show: 'answer.length' }),
  stage('$lookup', [firstThree, '{ $lookup: { from: "ratings", localField: "_id", foreignField: "_id", as: "ratings" } }'], [['Adatum Corporation', []], ['First Up Consultants', []], ['Lakeshore Retail', [3]]], { show: 'answer.map((store) => [store.company, store.ratings.map(({ rating }) => rating)]).sort()', aliases: ['join', 'left join', 'populate'], note: 'With a dot in as, and $limit or $project in its pipeline, the list can stay empty without an error. Use a name without a dot, then $set.', differs: true }),
  stage('$match', ['{ $match: { city: "Mertzfort" } }'], ['Trey Research'], { show: 'answer.map(({ company }) => company)', aliases: ['where'] }),
  { kind: 'stage', name: '$merge', drops: ['totals'], example: 'db.stores.aggregate([\n  { $group: { _id: "$city", revenue: { $sum: "$sales.revenue" } } },\n  { $merge: { into: "totals", on: "_id", whenMatched: "replace" } }\n])', show: 'db.totals.findOne({ _id: "Marvinfort" })', expect: { _id: 'Marvinfort', revenue: 156130 }, note: 'A pipeline in whenMatched and the option let are refused.', differs: true, aliases: ['materialized view'] },
  { kind: 'stage', name: '$out', drops: ['totals'], example: 'db.stores.aggregate([\n  { $group: { _id: "$city", revenue: { $sum: "$sales.revenue" } } },\n  { $out: "totals" }\n])', show: 'db.totals.findOne({ _id: "Marvinfort" })', expect: { _id: 'Marvinfort', revenue: 156130 }, note: 'The collection it reads from cannot be the target.', differs: true },
  stage('$project', ['{ $match: { city: "Mertzfort" } }', '{ $project: { _id: 0, name: 1, sold: "$sales.revenue" } }'], [{ name: 'Trey Research | Tool Hub - Mertzfort', sold: 89902 }], { aliases: ['select'] }),
  stage('$redact', ['{ $match: { city: "Marvinfort" } }, { $redact: {\n    $cond: [{ $gt: ["$sales.revenue", 60000] }, "$$KEEP", "$$PRUNE"] } }'], [63379, 67020], { show: 'answer.map(({ sales }) => sales.revenue).sort()' }),
  stage('$replaceRoot', ['{ $match: { city: "Mertzfort" } }', '{ $replaceRoot: { newRoot: "$staff.employeeCount" } }'], [{ fullTime: 12, partTime: 20 }], { note: 'In an update, leave _id out of the new document. With it, the _id is stored twice, and MongoDB does not take such a document back.', differs: true }),
  stage('$replaceWith', ['{ $match: { city: "Mertzfort" } }', '{ $replaceWith: "$staff.employeeCount" }'], [{ fullTime: 12, partTime: 20 }], { note: 'In an update, leave _id out of the new document. With it, the _id is stored twice, and MongoDB does not take such a document back.', differs: true }),
  stage('$sample', ['{ $sample: { size: 3 } }'], 3, { show: 'new Set(answer.map(({ _id }) => _id)).size' }),
  { kind: 'stage', name: '$setWindowFields', example: 'db.stores.aggregate([\n  { $match: { city: "Marvinfort" } },\n  { $setWindowFields: { sortBy: { "sales.revenue": 1 }, output: { place: { $rank: {} } } } }\n])', show: 'answer.map(({ sales, place }) => [sales.revenue, place])', expect: [[25731, 1], [63379, 2], [67020, 3]], aliases: ['window function', 'over'] },
  stage('$skip', [firstThree, '{ $sort: { "sales.revenue": 1 } }', '{ $skip: 2 }'], [67020], { show: 'answer.map(({ sales }) => sales.revenue)' , example: 'db.stores.aggregate([\n  { $match: { city: "Marvinfort" } },\n  { $sort: { "sales.revenue": 1 } }, { $skip: 2 }\n])' }),
  stage('$sort', [firstThree, '{ $sort: { "sales.revenue": -1 } }'], [67020, 63379, 25731], { show: 'answer.map(({ sales }) => sales.revenue)', aliases: ['order by'] }),
  stage('$sortByCount', ['{ $sortByCount: "$company" }'], '(stores) => { const counts = {}; for (const { company } of stores) if (company) counts[company] = (counts[company] ?? 0) + 1; return Object.values(counts).sort((a, b) => b - a); }', { show: 'answer.filter(({ _id }) => _id).map(({ count }) => count)' }),
  stage('$unionWith', [firstThree, '{ $unionWith: { coll: "ratings" } }'], [5, 2], { show: '[answer.length, answer.filter(({ rating }) => rating).length]', aliases: ['union'] }),
  stage('$unset', ['{ $match: { city: "Mertzfort" } }', '{ $unset: ["promotionEvents", "sales", "staff"] }'], ['_id', 'city', 'company', 'lastUpdated', 'location', 'name', 'storeOpeningDate'], { show: 'Object.keys(answer[0]).sort()' }),
  stage('$unwind', ['{ $match: { city: "Mertzfort" } }', '{ $unwind: "$sales.salesByCategory" }'], ['Jigsaws', 'Drills', 'Levels'], { show: 'answer.map(({ sales }) => sales.salesByCategory.categoryName)' }),
  { kind: 'stage', name: '$vectorSearch', drops: ['shapes'], example: `${VECTORS}\ndb.shapes.aggregate([{ $vectorSearch: { path: "v", queryVector: [1, 0.2], limit: 2 } }])`, show: 'answer.map(({ _id }) => _id)', expect: ['a', 'b'], note: 'Needs a vector index on the field.', aliases: ['knn', 'nearest neighbour'] },
  { kind: 'stage', name: '$search', drops: ['shapes'], example: `${VECTORS}\ndb.shapes.aggregate([{ $search: { cosmosSearch: { path: "v", vector: [1, 0.2], k: 2 } } }])`, show: 'answer.map(({ _id }) => _id)', expect: ['a', 'b'], note: 'Only for vectors, with cosmosSearch. Text operators such as text and autocomplete are refused. Use $text for words.', differs: true, aliases: ['cosmosSearch'] },
  refused('stage', '$changeStream', 'db.stores.aggregate([{ $changeStream: {} }])', { aliases: ['watch', 'change streams', 'triggers', 'Atlas triggers', 'resumeAfter', 'cdc', 'oplog'], note: 'There is no way to subscribe to changes yet. Ask for changed documents at intervals instead, by a field with the time of the last change and an index on it.' }),
  refusedStage('$changeStreamSplitLargeEvent'),
  refused('stage', '$listSearchIndexes', 'db.stores.aggregate([{ $listSearchIndexes: {} }])', { aliases: ['getSearchIndexes'] }),
  refused('stage', '$searchMeta', 'db.stores.aggregate([{ $searchMeta: {} }])'),
  refused('stage', '$listSessions', 'db.getSiblingDB("config").system.sessions.aggregate([{ $listSessions: {} }])'),
  refused('stage', '$listLocalSessions', 'db.getSiblingDB("admin").aggregate([{ $listLocalSessions: {} }])'),
  refusedStage('$planCacheStats'),
  ...names('$rankFusion $scoreFusion $score $listClusterCatalog').map((name) => refusedStage(name)),
  ...names('$queryStats $querySettings $listSampledQueries $shardedDataDistribution').map((name) => refused('stage', name, `db.getSiblingDB("admin").aggregate([{ ${name}: {} }])`)),
];

const categories = '(s) => (Array.isArray(s.sales?.salesByCategory) ? s.sales.salesByCategory : [])';
const inBox = (x1, y1, x2, y2) => `(s) => s.location && s.location.lat >= ${x1} && s.location.lat <= ${x2} && s.location.lon >= ${y1} && s.location.lon <= ${y2}`;
/** A question about places. The example brings Seattle, and two more cities make the check harder. */
const near = (name, filter, expect, { index = false, ...more } = {}) => ({ kind: 'query', name, drops: ['places'], before: OTHER_PLACES, example: `${index ? 'db.places.createIndex({ at: "2dsphere" })\n' : ''}${SEATTLE}\ndb.places.find({ at: ${filter} })`, show: 'answer.map(({ _id }) => _id)', expect, ...more });

const queries = [
  find('$eq', '{ city: { $eq: "Marvinfort" } }', '(s) => s.city === "Marvinfort"'),
  find('$gt', '{ "sales.revenue": { $gt: 200000 } }', '(s) => s.sales?.revenue > 200000'),
  find('$gte', '{ "sales.revenue": { $gte: 200000 } }', '(s) => s.sales?.revenue >= 200000'),
  find('$lt', '{ "sales.revenue": { $lt: 500 } }', '(s) => typeof s.sales?.revenue === "number" && s.sales.revenue < 500'),
  find('$lte', '{ "sales.revenue": { $lte: 500 } }', '(s) => typeof s.sales?.revenue === "number" && s.sales.revenue <= 500'),
  find('$in', '{ city: { $in: ["Mertzfort", "Marvinfort"] } }', '(s) => s.city === "Mertzfort" || s.city === "Marvinfort"'),
  find('$ne', '{ city: "Marvinfort", company: { $ne: "Lakeshore Retail" } }', '(s) => s.city === "Marvinfort" && s.company !== "Lakeshore Retail"'),
  find('$nin', '{ city: "Marvinfort", company: { $nin: ["Lakeshore Retail", "Relecloud"] } }', '(s) => s.city === "Marvinfort" && s.company !== "Lakeshore Retail" && s.company !== "Relecloud"'),
  find('$and', '{ $and: [{ company: "Relecloud" }, { "sales.revenue": { $gt: 180000 } }] }', '(s) => s.company === "Relecloud" && s.sales?.revenue > 180000'),
  find('$or', '{ $or: [{ city: "Mertzfort" }, { "sales.revenue": { $gt: 220000 } }] }', '(s) => s.city === "Mertzfort" || s.sales?.revenue > 220000'),
  find('$nor', '{ city: "Marvinfort", $nor: [{ company: "Relecloud" }, { "sales.revenue": { $gt: 65000 } }] }', '(s) => s.city === "Marvinfort" && s.company !== "Relecloud" && !(s.sales.revenue > 65000)'),
  find('$not', '{ city: "Marvinfort", "sales.revenue": { $not: { $gt: 65000 } } }', '(s) => s.city === "Marvinfort" && !(s.sales.revenue > 65000)'),
  find('$exists', '{ company: { $exists: false } }', '(s) => s.company === undefined'),
  find('$type', '{ "sales.revenue": { $type: "double" } }', '(s) => typeof s.sales?.revenue === "number" && !Number.isInteger(s.sales.revenue)'),
  find('$expr', '{\n  $expr: { $eq: [{ $add: ["$staff.employeeCount.fullTime", "$staff.employeeCount.partTime"] }, 2] }\n}', '(s) => s.staff?.employeeCount?.fullTime + s.staff?.employeeCount?.partTime === 2'),
  find('$jsonSchema', '{\n  $jsonSchema: { required: ["storeFeatures"], properties: { storeFeatures: { bsonType: "int", minimum: 250 } } }\n}', '(s) => s.storeFeatures >= 250', { note: 'Some of its words are refused, such as additionalProperties and anyOf.', differs: true }),
  find('$mod', '{ "sales.revenue": { $mod: [1000, 0] } }', '(s) => typeof s.sales?.revenue === "number" && Math.trunc(s.sales.revenue) % 1000 === 0'),
  find('$regex', '{ name: { $regex: "^trey.*mertz", $options: "i" } }', '(s) => /^trey.*mertz/i.test(s.name)', { aliases: ['like', 'regular expression', '$options'] }),
  { kind: 'query', name: '$text', example: 'db.stores.createIndex({ name: "text" })\ndb.stores.find({ $text: { $search: "mertzfort" } })', show: 'answer.map(({ city }) => city)', expect: ['Mertzfort'], after: 'db.stores.dropIndex("name_text")', note: 'Needs a text index. Next to a phrase in quotes, every other word has to match too. $caseSensitive: true and $diacriticSensitive: false are refused.', differs: true, aliases: ['full text search'] },
  find('$all', '{ "sales.salesByCategory.categoryName": { $all: ["Jigsaws", "Drills", "Levels"] } }', `(s) => ["Jigsaws", "Drills", "Levels"].every((name) => (${categories})(s).some((c) => c?.categoryName === name))`),
  find('$elemMatch', '{ "sales.salesByCategory": { $elemMatch: { categoryName: "Drills", totalSales: { $gt: 49000 } } } }', `(s) => (${categories})(s).some((c) => c?.categoryName === "Drills" && c.totalSales > 49000)`, { note: 'In a projection it works on a field at the top level only.' }),
  find('$size', '{ city: "Marvinfort", "sales.salesByCategory": { $size: 2 } }', `(s) => s.city === "Marvinfort" && (${categories})(s).length === 2`),
  find('$bitsAllSet', '{ storeFeatures: { $bitsAllSet: 63 } }', '(s) => typeof s.storeFeatures === "number" && (s.storeFeatures & 63) === 63'),
  find('$bitsAnySet', '{ city: "Marvinfort", storeFeatures: { $bitsAnySet: 6 } }', '(s) => s.city === "Marvinfort" && (s.storeFeatures & 6) !== 0'),
  find('$bitsAllClear', '{ storeFeatures: { $bitsAllClear: 63 } }', '(s) => typeof s.storeFeatures === "number" && (s.storeFeatures & 63) === 0'),
  find('$bitsAnyClear', '{ city: "Marvinfort", storeFeatures: { $bitsAnyClear: 1 } }', '(s) => s.city === "Marvinfort" && typeof s.storeFeatures === "number" && (s.storeFeatures & 1) === 0'),
  find('$comment', '{ city: "Marvinfort", $comment: "Holiday report" }', '(s) => s.city === "Marvinfort"'),
  { kind: 'query', name: '$sampleRate', example: 'db.stores.find({ $sampleRate: 0.1 })', show: 'answer.length > 3000 && answer.length < 5300', expect: true },
  find('$alwaysTrue', '{ city: "Marvinfort", $alwaysTrue: 1 }', '(s) => s.city === "Marvinfort"'),
  { kind: 'query', name: '$alwaysFalse', example: 'db.stores.find({ $alwaysFalse: 1 })', show: 'answer.length', expect: 0 },
  { kind: 'query', name: '$natural', drops: ['notes'], example: 'db.notes.insertMany([{ _id: 2 }, { _id: 1 }, { _id: 3 }])\ndb.notes.find().sort({ $natural: -1 })', show: 'answer.map(({ _id }) => _id)', expect: [3, 1, 2], note: 'Turns the order around in sort(), not in hint().', differs: true },
  { kind: 'query', name: '$meta', example: 'db.stores.createIndex({ name: "text" })\ndb.stores.find(\n  { $text: { $search: "mertzfort" } }, { city: 1, score: { $meta: "textScore" } }\n)', show: 'answer.map(({ city, score }) => [city, score > 0])', expect: [['Mertzfort', true]], after: 'db.stores.dropIndex("name_text")', aliases: ['textScore'], note: 'A projection with $meta alone gives _id and the score. Name the other fields you need.', differs: true },

  find('$geoWithin', '{ location: { $geoWithin: { $box: [[0, 0], [5, 5]] } } }', inBox(0, 0, 5, 5), { note: 'Polygons with holes are refused.', differs: true }),
  find('$within', '{ location: { $within: { $box: [[0, 0], [5, 5]] } } }', inBox(0, 0, 5, 5), { note: 'The old name of $geoWithin.' }),
  find('$box', '{ location: { $geoWithin: { $box: [[0, 0], [5, 5]] } } }', inBox(0, 0, 5, 5)),
  find('$polygon', '{ location: { $geoWithin: { $polygon: [[0, 0], [0, 6], [6, 6], [6, 0]] } } }', inBox(0, 0, 6, 6)),
  find('$center', '{ location: { $geoWithin: { $center: [[0, 0], 4] } } }', '(s) => s.location && Math.hypot(s.location.lat, s.location.lon) <= 4'),
  near('$centerSphere', '{ $geoWithin: { $centerSphere: [[-122, 47], 200 / 6378.1] } }', ['Portland', 'Seattle'], { show: 'answer.map(({ _id }) => _id).sort()' }),
  near('$geometry', '{ $geoWithin: { $geometry: { type: "Polygon",\n  coordinates: [[[-124, 47], [-121, 47], [-121, 49], [-124, 49], [-124, 47]]] } } }', ['Seattle']),
  near('$geoIntersects', '{ $geoIntersects: { $geometry: { type: "Polygon",\n  coordinates: [[[-124, 47], [-121, 47], [-121, 49], [-124, 49], [-124, 47]]] } } }', ['Seattle']),
  near('$near', '{ $near: { $geometry: { type: "Point", coordinates: [-122, 47] } } }', ['Seattle', 'Portland', 'Denver'], { index: true, note: 'Needs a 2d or 2dsphere index on the field.' }),
  near('$nearSphere', '{ $nearSphere: { $geometry: { type: "Point", coordinates: [-122, 47] } } }', ['Seattle', 'Portland', 'Denver'], { index: true, note: 'Needs a 2d or 2dsphere index on the field.' }),
  near('$maxDistance', '{ $near: {\n  $geometry: { type: "Point", coordinates: [-122, 47] }, $maxDistance: 100000 } }', ['Seattle'], { index: true, note: 'In meters. Goes inside $near or $nearSphere.' }),
  near('$minDistance', '{ $near: {\n  $geometry: { type: "Point", coordinates: [-122, 47] }, $minDistance: 50000 } }', ['Seattle', 'Portland', 'Denver'], { index: true, note: 'In meters. Goes inside $near or $nearSphere.' }),
  refused('query', '$where', 'db.stores.find({ $where: "this.city === \'Mertzfort\'" })', { note: `${noJavaScript} Use $expr.` }),
];

const S = '$staff.employeeCount';
const opened = '"$storeOpeningDate"';
const cats = '"$sales.salesByCategory.categoryName"';
const totals = '"$sales.salesByCategory.totalSales"';

const expressions = [
  value('$abs', '{ $abs: "$location.lon" }', 28.96),
  value('$add', `{ $add: ["${S}.fullTime", "${S}.partTime"] }`, 32, { aliases: ['plus'] }),
  value('$subtract', `{ $subtract: ["${S}.partTime", "${S}.fullTime"] }`, 8, { aliases: ['minus'] }),
  value('$multiply', `{ $multiply: ["${S}.fullTime", 40] }`, 480),
  value('$divide', `{ $divide: ["$sales.revenue", "${S}.partTime"] }`, 4495.1),
  value('$mod', `{ $mod: ["${S}.partTime", "${S}.fullTime"] }`, 8),
  value('$ceil', '{ $ceil: "$location.lat" }', 4),
  value('$floor', '{ $floor: "$location.lat" }', 3),
  value('$round', '{ $round: ["$location.lat", 2] }', 3.07),
  value('$trunc', '{ $trunc: ["$location.lat", 1] }', 3),
  value('$sqrt', '{ $sqrt: "$sales.revenue" }', Math.sqrt(89902)),
  value('$pow', `{ $pow: ["${S}.fullTime", 2] }`, 144),
  value('$exp', '{ $exp: 2 }', Math.exp(2)),
  value('$ln', '{ $ln: "$sales.revenue" }', Math.log(89902)),
  value('$log', '{ $log: ["$sales.revenue", 2] }', Math.log2(89902)),
  value('$log10', '{ $log10: "$sales.revenue" }', Math.log10(89902)),
  value('$rand', '{ $rand: {} }', true, { show: 'answer[0].answer >= 0 && answer[0].answer < 1' }),
  ...['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'asinh', 'atanh'].map((name) => value(`$${name}`, `{ $${name}: 0.5 }`, Math[name](0.5))),
  value('$acosh', '{ $acosh: 2 }', Math.acosh(2)),
  value('$atan2', '{ $atan2: ["$location.lon", "$location.lat"] }', Math.atan2(-28.96, 3.0714)),
  value('$degreesToRadians', '{ $degreesToRadians: "$location.lat" }', radians(3.0714)),
  value('$radiansToDegrees', '{ $radiansToDegrees: 1 }', 180 / Math.PI),
  value('$bitAnd', `{ $bitAnd: ["${S}.fullTime", "${S}.partTime"] }`, 12 & 20),
  value('$bitOr', `{ $bitOr: ["${S}.fullTime", "${S}.partTime"] }`, 12 | 20),
  value('$bitXor', `{ $bitXor: ["${S}.fullTime", "${S}.partTime"] }`, 12 ^ 20),
  value('$bitNot', `{ $bitNot: "${S}.fullTime" }`, ~12),

  value('$and', `{ $and: [{ $gt: ["${S}.fullTime", 10] }, { $eq: ["$city", "Mertzfort"] }] }`, true),
  value('$or', `{ $or: [{ $gt: ["${S}.fullTime", 50] }, { $eq: ["$city", "Mertzfort"] }] }`, true),
  value('$not', `{ $not: [{ $gt: ["${S}.fullTime", 10] }] }`, false),
  value('$cmp', `{ $cmp: ["${S}.fullTime", "${S}.partTime"] }`, -1),
  value('$eq', '{ $eq: ["$city", "Mertzfort"] }', true),
  value('$ne', '{ $ne: ["$city", "Mertzfort"] }', false),
  value('$gt', '{ $gt: ["$sales.revenue", 50000] }', true),
  value('$gte', '{ $gte: ["$sales.revenue", 89902] }', true),
  value('$lt', '{ $lt: ["$sales.revenue", 50000] }', false),
  value('$lte', '{ $lte: ["$sales.revenue", 89902] }', true),
  value('$cond', '{ $cond: [{ $gt: ["$sales.revenue", 50000] }, "large", "small"] }', 'large', { aliases: ['if', 'case when'] }),
  value('$ifNull', '{ $ifNull: ["$storeFeatures", 0] }', 0, { aliases: ['coalesce'] }),
  value('$switch', '{ $switch: { branches: [{ case: { $gt: ["$sales.revenue", 50000] }, then: "large" }], default: "small" } }', 'large'),
  value('$in', `{ $in: ["Drills", ${cats}] }`, true),
  value('$literal', '{ $literal: "$city" }', '$city'),
  value('$const', '{ $const: "$city" }', '$city'),
  value('$let', `{ $let: { vars: { sold: "$sales.revenue" }, in: { $multiply: ["$$sold", 2] } } }`, 179804),
  value('$type', '{ $type: "$sales.revenue" }', 'int'),
  value('$isNumber', '{ $isNumber: "$sales.revenue" }', true),
  value('$isArray', '{ $isArray: "$promotionEvents" }', true),

  value('$concat', '{ $concat: ["$company", " in ", "$city"] }', 'Trey Research in Mertzfort'),
  value('$toUpper', '{ $toUpper: "$city" }', 'MERTZFORT'),
  value('$toLower', '{ $toLower: "$city" }', 'mertzfort'),
  value('$split', '{ $split: ["$name", " | "] }', ['Trey Research', 'Tool Hub - Mertzfort']),
  value('$trim', '{ $trim: { input: "  Mertzfort " } }', 'Mertzfort'),
  value('$ltrim', '{ $ltrim: { input: "  Mertzfort " } }', 'Mertzfort '),
  value('$rtrim', '{ $rtrim: { input: "  Mertzfort " } }', '  Mertzfort'),
  value('$substr', '{ $substr: ["$city", 0, 5] }', 'Mertz'),
  value('$substrCP', '{ $substrCP: ["$city", 0, 5] }', 'Mertz', { aliases: ['substring'] }),
  value('$substrBytes', '{ $substrBytes: ["$city", 5, 4] }', 'fort'),
  value('$strLenCP', '{ $strLenCP: "Café" }', 4),
  value('$strLenBytes', '{ $strLenBytes: "Café" }', 5),
  value('$indexOfCP', '{ $indexOfCP: ["$city", "fort"] }', 5),
  value('$indexOfBytes', '{ $indexOfBytes: ["Café bar", "bar"] }', 6),
  value('$strcasecmp', '{ $strcasecmp: ["$city", "MERTZFORT"] }', 0),
  value('$replaceOne', '{ $replaceOne: { input: "$city", find: "t", replacement: "T" } }', 'MerTzfort'),
  value('$replaceAll', '{ $replaceAll: { input: "$city", find: "t", replacement: "T" } }', 'MerTzforT'),
  value('$regexMatch', '{ $regexMatch: { input: "$name", regex: /tool/i } }', true),
  value('$regexFind', '{ $regexFind: { input: "$name", regex: /Tool (\\w+)/ } }', { match: 'Tool Hub', idx: 16, captures: ['Hub'] }),
  value('$regexFindAll', '{ $regexFindAll: { input: "$city", regex: /r./ } }', [{ match: 'rt', idx: 2, captures: [] }, { match: 'rt', idx: 7, captures: [] }]),
  value('$binarySize', '{ $binarySize: "$city" }', 9),
  value('$bsonSize', '{ $bsonSize: { a: 1 } }', 12),

  value('$arrayElemAt', `{ $arrayElemAt: [${cats}, -1] }`, 'Levels'),
  value('$first', `{ $first: ${cats} }`, 'Jigsaws'),
  value('$last', `{ $last: ${cats} }`, 'Levels'),
  value('$firstN', `{ $firstN: { n: 2, input: ${cats} } }`, ['Jigsaws', 'Drills']),
  value('$lastN', `{ $lastN: { n: 2, input: ${cats} } }`, ['Drills', 'Levels']),
  value('$maxN', `{ $maxN: { n: 2, input: ${totals} } }`, [44046, 42537]),
  value('$minN', `{ $minN: { n: 2, input: ${totals} } }`, [3319, 42537]),
  value('$max', `{ $max: ${totals} }`, 44046),
  value('$min', `{ $min: ${totals} }`, 3319),
  value('$sum', `{ $sum: ${totals} }`, 89902),
  value('$avg', `{ $avg: ${totals} }`, 89902 / 3),
  value('$size', `{ $size: ${cats} }`, 3),
  value('$slice', `{ $slice: [${cats}, 1, 2] }`, ['Drills', 'Levels']),
  value('$concatArrays', `{ $concatArrays: [${cats}, ["Saws"]] }`, ['Jigsaws', 'Drills', 'Levels', 'Saws']),
  value('$filter', '{ $filter: { input: "$sales.salesByCategory", cond: { $gt: ["$$this.totalSales", 43000] } } }', [{ categoryName: 'Jigsaws', totalSales: 44046 }]),
  value('$map', `{ $map: { input: ${totals}, as: "sold", in: { $multiply: ["$$sold", 2] } } }`, [88092, 6638, 85074]),
  value('$reduce', `{ $reduce: { input: ${totals}, initialValue: 0, in: { $add: ["$$value", "$$this"] } } }`, 89902),
  value('$range', '{ $range: [0, 10, 3] }', [0, 3, 6, 9]),
  value('$indexOfArray', `{ $indexOfArray: [${cats}, "Drills"] }`, 1),
  value('$reverseArray', `{ $reverseArray: ${cats} }`, ['Levels', 'Drills', 'Jigsaws']),
  value('$sortArray', `{ $sortArray: { input: ${cats}, sortBy: 1 } }`, ['Drills', 'Jigsaws', 'Levels']),
  value('$zip', `{ $zip: { inputs: [${cats}, ${totals}] } }`, [['Jigsaws', 44046], ['Drills', 3319], ['Levels', 42537]]),
  value('$arrayToObject', '{ $arrayToObject: [[["Drills", 3319], ["Levels", 42537]]] }', { Drills: 3319, Levels: 42537 }),
  value('$objectToArray', `{ $objectToArray: "${S}" }`, [{ k: 'fullTime', v: 12 }, { k: 'partTime', v: 20 }]),
  value('$mergeObjects', `{ $mergeObjects: ["${S}", { interns: 2 }] }`, { fullTime: 12, partTime: 20, interns: 2 }),
  value('$getField', `{ $getField: { field: "fullTime", input: "${S}" } }`, 12),
  value('$setField', `{ $setField: { field: "interns", input: "${S}", value: 2 } }`, { fullTime: 12, partTime: 20, interns: 2 }),
  value('$unsetField', `{ $unsetField: { field: "partTime", input: "${S}" } }`, { fullTime: 12 }),
  value('$allElementsTrue', `{ $allElementsTrue: [${totals}] }`, true),
  value('$anyElementTrue', '{ $anyElementTrue: [[false, 0, null]] }', false),
  value('$setDifference', `{ $setDifference: [${cats}, ["Drills"]] }`, ['Jigsaws', 'Levels'], { show: `answer[0].answer.sort()` }),
  value('$setEquals', `{ $setEquals: [${cats}, ["Levels", "Drills", "Jigsaws"]] }`, true),
  value('$setIntersection', `{ $setIntersection: [${cats}, ["Drills", "Saws"]] }`, ['Drills']),
  value('$setIsSubset', `{ $setIsSubset: [["Drills"], ${cats}] }`, true),
  value('$setUnion', `{ $setUnion: [${cats}, ["Drills", "Saws"]] }`, ['Drills', 'Jigsaws', 'Levels', 'Saws'], { show: `answer[0].answer.sort()` }),

  value('$year', `{ $year: ${opened} }`, 2024),
  value('$month', `{ $month: ${opened} }`, 10),
  value('$dayOfMonth', `{ $dayOfMonth: ${opened} }`, 2),
  value('$dayOfWeek', `{ $dayOfWeek: ${opened} }`, 4),
  value('$dayOfYear', `{ $dayOfYear: ${opened} }`, 276),
  value('$hour', `{ $hour: ${opened} }`, 4),
  value('$minute', `{ $minute: ${opened} }`, 9),
  value('$second', `{ $second: ${opened} }`, 42),
  value('$millisecond', `{ $millisecond: ${opened} }`, 983),
  value('$week', `{ $week: ${opened} }`, 39),
  value('$isoWeek', `{ $isoWeek: ${opened} }`, 40),
  value('$isoWeekYear', `{ $isoWeekYear: ${opened} }`, 2024),
  value('$isoDayOfWeek', `{ $isoDayOfWeek: ${opened} }`, 3),
  value('$dateAdd', `{ $dateAdd: { startDate: ${opened}, unit: "month", amount: 1 } }`, day('2024-11-02T04:09:42.983Z')),
  value('$dateSubtract', `{ $dateSubtract: { startDate: ${opened}, unit: "day", amount: 2 } }`, day('2024-09-30T04:09:42.983Z')),
  value('$dateDiff', `{ $dateDiff: { startDate: ${opened}, endDate: ISODate("2024-12-26"), unit: "day" } }`, 85),
  value('$dateTrunc', `{ $dateTrunc: { date: ${opened}, unit: "month" } }`, day('2024-10-01T00:00:00Z'), { note: 'With unit: "week", the answer is one week too early for many dates.', differs: true }),
  value('$dateFromParts', '{ $dateFromParts: { year: 2024, month: 10, day: 2 } }', day('2024-10-02T00:00:00Z')),
  value('$dateToParts', `{ $dateToParts: { date: ${opened} } }`, { year: 2024, month: 10, day: 2, hour: 4, minute: 9, second: 42, millisecond: 983 }),
  value('$dateFromString', '{ $dateFromString: { dateString: "2024-10-02" } }', day('2024-10-02T00:00:00Z')),
  value('$dateToString', `{ $dateToString: { date: ${opened}, format: "%d.%m.%Y" } }`, '02.10.2024', { note: 'The formats %b and %B, for the names of months, are refused.', differs: true }),
  value('$tsSecond', '{ $tsSecond: "$lastUpdated" }', 1730520582),
  value('$tsIncrement', '{ $tsIncrement: "$lastUpdated" }', 1),

  value('$convert', '{ $convert: { input: "42", to: "int", onError: 0 } }', 42, { aliases: ['cast'] }),
  value('$toBool', `{ $toBool: "${S}.fullTime" }`, true),
  value('$toDate', '{ $toDate: "2024-10-02T00:00:00Z" }', day('2024-10-02T00:00:00Z')),
  value('$toDecimal', '{ $toDecimal: "9.99" }', '9.99', { show: 'String(answer[0].answer)' }),
  value('$toDouble', '{ $toDouble: "4.5" }', 4.5),
  value('$toInt', '{ $toInt: "42" }', 42),
  value('$toLong', '{ $toLong: "9000000000" }', 9000000000),
  value('$toObjectId', '{ $toObjectId: "66fcc8e6a1b2c3d4e5f60718" }', '66fcc8e6a1b2c3d4e5f60718', { show: 'answer[0].answer.toHexString()' }),
  value('$toString', '{ $toString: "$sales.revenue" }', '89902', { note: 'A UUID cannot be turned into a string.', differs: true }),
  value('$toUUID', '{ $toUUID: "$_id" }', '9e335928-5cab-490b-b47f-2a8130030881', { show: 'answer[0].answer.toString()' }),
  value('$toHashedIndexKey', '{ $toHashedIndexKey: "string to hash" }', '-2499080213152545510', { show: 'String(answer[0].answer)', note: 'DocumentDB has its own hash. Do not compare the number with one from another database.', differs: true }),
  { kind: 'expression', name: '$meta', example: 'db.stores.createIndex({ name: "text" })\ndb.stores.aggregate([\n  { $match: { $text: { $search: "mertzfort" } } }, { $project: { score: { $meta: "textScore" } } }\n])', show: 'answer.map(({ score }) => score > 0)', expect: [true], after: 'db.stores.dropIndex("name_text")' },

  value('$$ROOT', '{ $size: { $objectToArray: "$$ROOT" } }', 10),
  value('$$CURRENT', '"$$CURRENT.city"', 'Mertzfort'),
  value('$$NOW', '"$$NOW"', true, { show: 'Math.abs(answer[0].answer - Date.now()) < 60000' }),
  value('$$REMOVE', '{ $cond: [{ $eq: ["$city", "Mertzfort"] }, "$$REMOVE", "$city"] }', ['_id'], { show: 'Object.keys(answer[0])' }),
  ...[['$$KEEP', ['name', 'sales']], ['$$DESCEND', ['name']], ['$$PRUNE', null]].map(([name, left]) => ({
    kind: 'expression', name, example: `db.aggregate([
  { $documents: [{ name: "a", level: 1, sales: { level: 2 } }] },
  { $redact: { $cond: [{ $eq: ["$level", ${name === '$$PRUNE' ? 2 : 1}] }, ${name === '$$PRUNE' ? '"$$DESCEND", "$$PRUNE"' : `"${name}", "$$PRUNE"`}] } }
])`, show: 'answer.length ? Object.keys(answer[0]).filter((key) => key !== "level") : null', expect: left, note: 'Used in $redact.',
  })),
  refusedValue('$$CLUSTER_TIME', '"$$CLUSTER_TIME"', { note: '$$NOW works.' }),
  refusedValue('$$USER_ROLES', '"$$USER_ROLES"'),
  refusedValue('$$SEARCH_META', '"$$SEARCH_META"'),
  refusedValue('$function', '{ $function: { body: "function () { return 1 }", args: [], lang: "js" } }', { note: noJavaScript, aliases: ['server-side javascript'] }),
  refusedValue('$stdDevPop', '{ $stdDevPop: [1, 3] }', { note: 'Use it as an accumulator in $group or $setWindowFields.' }),
  refusedValue('$stdDevSamp', '{ $stdDevSamp: [1, 3] }', { note: 'Use it as an accumulator in $group or $setWindowFields.' }),
  refusedValue('$median', '{ $median: { input: [1, 2, 3], method: "approximate" } }', { note: 'Use it as an accumulator in $group or $bucket.' }),
  refusedValue('$percentile', '{ $percentile: { input: [1, 2, 3], p: [0.5], method: "approximate" } }', { note: 'Use it as an accumulator in $group or $bucket.' }),
  refusedValue('$subtype', '{ $subtype: UUID("9e335928-5cab-490b-b47f-2a8130030881") }'),
  refusedValue('$similarityCosine', '{ $similarityCosine: [[1, 0], [1, 0]] }'),
  refusedValue('$similarityDotProduct', '{ $similarityDotProduct: [[1, 0], [1, 0]] }'),
  refusedValue('$similarityEuclidean', '{ $similarityEuclidean: [[1, 0], [1, 0]] }'),
  ...names('$sigmoid $createObjectId $toArray $toObject $serializeEJSON $deserializeEJSON $hash $hexHash $encStrContains $encStrStartsWith $encStrEndsWith $encStrNormalizedEq').map((name) => refusedValue(name)),
];

const L = 'Lakeshore Retail';
const A = 'Adatum Corporation';
const F = 'First Up Consultants';
const sold = '"$sales.revenue"';
const full = [9, 18, 17];

const accumulators = [
  group('$sum', `{ $sum: ${sold} }`, 156130),
  group('$avg', `{ $avg: ${sold} }`, mean(revenues), { aliases: ['average'] }),
  group('$min', `{ $min: ${sold} }`, 25731),
  group('$max', `{ $max: ${sold} }`, 67020),
  group('$count', '{ $count: {} }', 3),
  group('$first', '{ $first: "$company" }', L),
  group('$last', '{ $last: "$company" }', F),
  group('$firstN', '{ $firstN: { n: 2, input: "$company" } }', [L, A]),
  group('$lastN', '{ $lastN: { n: 2, input: "$company" } }', [A, F]),
  group('$minN', `{ $minN: { n: 2, input: ${sold} } }`, [25731, 63379]),
  group('$maxN', `{ $maxN: { n: 2, input: ${sold} } }`, [67020, 63379]),
  group('$top', '{ $top: { sortBy: { "sales.revenue": -1 }, output: "$company" } }', F),
  group('$bottom', '{ $bottom: { sortBy: { "sales.revenue": -1 }, output: "$company" } }', L),
  group('$topN', '{ $topN: { n: 2, sortBy: { "sales.revenue": -1 }, output: "$company" } }', [F, A]),
  group('$bottomN', '{ $bottomN: { n: 2, sortBy: { "sales.revenue": -1 }, output: "$company" } }', [A, L]),
  group('$push', '{ $push: "$company" }', [L, A, F]),
  group('$addToSet', '{ $addToSet: "$company" }', [A, F, L], { show: `answer[0].answer.sort()` }),
  group('$mergeObjects', '{ $mergeObjects: "$staff.employeeCount" }', { fullTime: 17, partTime: 8 }),
  group('$stdDevPop', `{ $stdDevPop: ${sold} }`, Math.sqrt(squares(revenues) / 3), { aliases: ['standard deviation', 'stddev'] }),
  group('$stdDevSamp', `{ $stdDevSamp: ${sold} }`, Math.sqrt(squares(revenues) / 2)),
  group('$median', `{ $median: { input: ${sold}, method: "approximate" } }`, 63379, { note: 'Refused in $setWindowFields.', differs: true }),
  group('$percentile', `{ $percentile: { input: ${sold}, p: [0.5], method: "approximate" } }`, [63379], { note: 'Refused in $setWindowFields.', differs: true }),
  overWindow('$rank', '{ $rank: {} }', [1, 2, 3]),
  overWindow('$denseRank', '{ $denseRank: {} }', [1, 2, 3]),
  overWindow('$documentNumber', '{ $documentNumber: {} }', [1, 2, 3], { aliases: ['row_number'] }),
  overWindow('$shift', `{ $shift: { output: ${sold}, by: 1 } }`, [63379, 67020, null], { aliases: ['lag', 'lead'] }),
  overWindow('$expMovingAvg', `{ $expMovingAvg: { input: ${sold}, N: 2 } }`, [25731, 25731 / 3 + (63379 * 2) / 3, 25731 / 9 + (63379 * 2) / 9 + (67020 * 2) / 3]),
  overWindow('$covariancePop', `{ $covariancePop: [${sold}, "$staff.employeeCount.fullTime"] }`, Array(3).fill(products(revenues, full) / 3)),
  overWindow('$covarianceSamp', `{ $covarianceSamp: [${sold}, "$staff.employeeCount.fullTime"] }`, Array(3).fill(products(revenues, full) / 2)),
  overWindow('$locf', '{ $locf: "$storeFeatures" }', [38, 38, 38]),
  ...[
    ['$derivative', '{ $derivative: { input: "$y" }, window: { documents: [-1, 0] } }', [null, 10, 5]],
    ['$integral', '{ $integral: { input: "$y" }, window: { documents: ["unbounded", "current"] } }', [0, 15, 65]],
  ].map(([name, code, expect]) => ({
    kind: 'accumulator', name, note: 'Works in $setWindowFields.', show: 'answer.map((point) => point.answer)', expect,
    example: `db.aggregate([
  { $documents: [{ x: 1, y: 10 }, { x: 2, y: 20 }, { x: 4, y: 30 }] }, { $setWindowFields: {
    sortBy: { x: 1 }, output: { answer: ${code} } } }
])`,
  })),
  { kind: 'accumulator', name: '$linearFill', note: 'Works in $setWindowFields.', show: 'answer.map((point) => point.answer)', expect: [10, 20, 40],
    example: 'db.aggregate([\n  { $documents: [{ x: 1, y: 10 }, { x: 2 }, { x: 4, y: 40 }] },\n  { $setWindowFields: { sortBy: { x: 1 }, output: { answer: { $linearFill: "$y" } } } }\n])' },
  refused('accumulator', '$accumulator', 'db.stores.aggregate([{ $group: { _id: null, answer: { $accumulator: { init: "function () { return 0 }", accumulate: "function (n) { return n }", accumulateArgs: [], merge: "function (a) { return a }", lang: "js" } } } }])', { note: noJavaScript }),
  refused('accumulator', '$concatArrays', 'db.stores.aggregate([{ $group: { _id: null, answer: { $concatArrays: "$sales.salesByCategory" } } }])', { note: 'Works as an expression in $project.' }),
  refused('accumulator', '$setUnion', 'db.stores.aggregate([{ $group: { _id: null, answer: { $setUnion: "$sales.salesByCategory" } } }])', { note: 'Works as an expression in $project.' }),
  refused('accumulator', '$minMaxScaler', 'db.stores.aggregate([{ $setWindowFields: { sortBy: { _id: 1 }, output: { answer: { $minMaxScaler: { input: "$sales.revenue" } } } } }])'),
];

const soldOf = 'store.sales.salesByCategory.map((c) => c.totalSales)';
const updates = [
  change('$set', '{ $set: { "sales.revenue": 90000 } }', 'store.sales.revenue', 90000),
  change('$unset', '{ $unset: { promotionEvents: "" } }', '"promotionEvents" in store', false),
  change('$inc', '{ $inc: { "sales.revenue": 100 } }', 'store.sales.revenue', 90002),
  change('$mul', '{ $mul: { "sales.revenue": 2 } }', 'store.sales.revenue', 179804),
  change('$min', '{ $min: { "sales.revenue": 50000 } }', 'store.sales.revenue', 50000),
  change('$max', '{ $max: { "sales.revenue": 95000 } }', 'store.sales.revenue', 95000),
  change('$rename', '{ $rename: { company: "owner" } }', '[store.owner, "company" in store]', ['Trey Research', false]),
  change('$currentDate', '{ $currentDate: { lastVisit: true } }', 'Math.abs(store.lastVisit - Date.now()) < 60000', true),
  { kind: 'update', name: '$setOnInsert', drops: ['notes'], example: 'db.notes.updateOne(\n  { _id: 1 },\n  { $inc: { reads: 1 }, $setOnInsert: { text: "New" } }, { upsert: true }\n)', show: '(db.notes.updateOne({ _id: 1 }, { $inc: { reads: 1 }, $setOnInsert: { text: "Again" } }, { upsert: true }), db.notes.findOne())', expect: { _id: 1, reads: 2, text: 'New' } },
  change('$bit', '{ $bit: { "staff.employeeCount.fullTime": { or: 1 } } }', 'store.staff.employeeCount.fullTime', 13),
  change('$push', '{ $push: { tags: "tools" } }', 'store.tags', ['tools']),
  change('$addToSet', '{ $addToSet: { tags: { $each: ["tools", "tools", "saws"] } } }', 'store.tags', ['tools', 'saws']),
  change('$each', '{ $push: { tags: { $each: ["tools", "saws"] } } }', 'store.tags', ['tools', 'saws'], { note: 'Goes inside $push or $addToSet.' }),
  change('$position', '{ $push: { "sales.salesByCategory": { $each: [{ totalSales: 1 }], $position: 0 } } }', soldOf, [1, 44046, 3319, 42537], { note: 'Goes inside $push.' }),
  change('$slice', '{ $push: { "sales.salesByCategory": { $each: [{ totalSales: 1 }], $slice: -2 } } }', soldOf, [42537, 1], { note: 'Goes inside $push.' }),
  change('$sort', '{ $push: { "sales.salesByCategory": { $each: [], $sort: { totalSales: 1 } } } }', soldOf, [3319, 42537, 44046], { note: 'Goes inside $push.' }),
  change('$pop', '{ $pop: { "sales.salesByCategory": 1 } }', soldOf, [44046, 3319]),
  change('$pull', '{ $pull: { "sales.salesByCategory": { totalSales: { $lt: 5000 } } } }', soldOf, [44046, 42537]),
  { ...change('$pullAll', '{ $pullAll: { tags: ["tools"] } }', 'store.tags', ['saws']), before: 'db.stores.updateOne({ city: "Mertzfort" }, { $set: { tags: ["tools", "saws", "tools"] } });' },
  { kind: 'update', name: '$', restores: true, example: 'db.stores.updateOne(\n  { city: "Mertzfort", "sales.salesByCategory.categoryName": "Drills" },\n  { $set: { "sales.salesByCategory.$.totalSales": 5000 } }\n)', show: 'db.stores.findOne({ city: "Mertzfort" }).sales.salesByCategory.map((c) => c.totalSales)', expect: [44046, 5000, 42537], note: 'Also works in a projection.', aliases: ['positional'] },
  change('$[]', '{ $inc: { "sales.salesByCategory.$[].totalSales": 1 } }', soldOf, [44047, 3320, 42538], { aliases: ['all positional'] }),
  change('$[<identifier>]', '{ $set: { "sales.salesByCategory.$[small].totalSales": 0 } }, { arrayFilters: [{ "small.totalSales": { $lt: 5000 } }] }', soldOf, [44046, 0, 42537], { aliases: ['filtered positional', 'arrayFilters', '$[element]'] }),
  refused('update', '$pushAll', 'db.stores.updateOne({ city: "nowhere" }, { $pushAll: { tags: ["a"] } })', { note: 'Use $push with $each.' }),
];

const option = (name, example, show, expect, more = {}) => ({ kind: 'option', name, example, show, expect, ...more });
const planOf = (query) => `JSON.stringify(${query}.explain("executionStats"))`;
const dropIndex = (name) => `db.stores.dropIndex(${JSON.stringify(name)})`;

const optionChecks = [
  refused('option', 'Capped collections', 'db.createCollection("notes", { capped: true, size: 100000 })', { drops: ['notes'], note: 'Create an ordinary collection. A TTL index can remove old documents.', aliases: ['capped', 'capped: true', 'max documents'] }),
  refused('option', 'Time series collections', 'db.createCollection("notes", { timeseries: { timeField: "at" } })', { drops: ['notes'], note: 'An ordinary collection with an index on the time field works.', aliases: ['timeseries', 'timeField', 'granularity'] }),
  refused('option', 'Clustered collections', 'db.createCollection("notes", { clusteredIndex: { key: { _id: 1 }, unique: true } })', { drops: ['notes'], aliases: ['clusteredIndex'] }),
  refused('option', 'Encrypted fields', 'db.runCommand({ create: "notes", encryptedFields: { fields: [] } })', { drops: ['notes'], aliases: ['encryptedFields', 'queryable encryption'] }),
  option('Views', 'db.createView("toolShops", "stores", [{ $match: { name: /Tool/ } }])\ndb.toolShops.countDocuments({ city: "Mertzfort" })', 'answer', 1, { drops: ['toolShops'], aliases: ['createView', 'viewOn'] }),
  { ...option('Schema validation', 'db.createCollection("notes", {\n  validator: { $jsonSchema: { required: ["text"], properties: { text: { bsonType: "string" } } } }\n})', '[db.notes.insertOne({ text: "a" }).acknowledged, (() => { try { db.notes.insertOne({ text: 1 }); return "accepted"; } catch (error) { return error.code; } })()]', [true, 121], { drops: ['notes'], note: 'Some words of a schema are refused, such as additionalProperties and anyOf.', differs: true, aliases: ['validator', 'validationLevel', 'validationAction', 'Document failed validation'] }) },
  option('TTL indexes', 'db.notes.createIndex({ at: 1 }, { expireAfterSeconds: 3600 })', '[answer, db.notes.getIndexes()[1].expireAfterSeconds]', ['at_1', 3600], { drops: ['notes'], aliases: ['TTL', 'expireAfterSeconds', 'expire'] }),
  option('Unique indexes', 'db.notes.createIndex({ email: 1 }, { unique: true })', '[db.notes.insertOne({ email: "a" }).acknowledged, (() => { try { db.notes.insertOne({ email: "a" }); return "accepted"; } catch (error) { return error.code; } })()]', [true, 11000], { drops: ['notes'], note: 'Not for text, 2dsphere and 2d indexes.', aliases: ['unique', 'unique: true'] }),
  option('Partial indexes', 'db.stores.createIndex(\n  { company: 1 },\n  { partialFilterExpression: { "sales.revenue": { $gt: 200000 } } }\n)', '[db.stores.getIndexes()[1].partialFilterExpression, db.stores.find({ company: "Relecloud", "sales.revenue": { $gt: 200000 } }).hint("company_1").toArray().every((s) => s.sales.revenue > 200000)]', [{ 'sales.revenue': { $gt: 200000 } }, true], { after: dropIndex('company_1'), aliases: ['partialFilterExpression'] }),
  option('Sparse indexes', 'db.stores.createIndex({ storeFeatures: 1 }, { sparse: true })', '[db.stores.getIndexes()[1].sparse, db.stores.find({ storeFeatures: { $gte: 250 } }).toArray().length === db.stores.find({ storeFeatures: { $gte: 250 } }).hint({ $natural: 1 }).toArray().length]', [true, true], { after: dropIndex('storeFeatures_1'), aliases: ['sparse'] }),
  option('Compound indexes', 'db.stores.createIndex({ company: 1, "sales.revenue": -1 })', `[answer, ${planOf('db.stores.find({ company: "Relecloud", "sales.revenue": { $gt: 200000 } })')}.includes("company_1")]`, ['company_1_sales.revenue_-1', true], { after: dropIndex('company_1_sales.revenue_-1') }),
  option('Multikey indexes', 'db.stores.createIndex({ "sales.salesByCategory.categoryName": 1 })\ndb.stores.countDocuments({ "sales.salesByCategory.categoryName": "Drills" })', 'answer', `(stores) => stores.filter((s) => (${categories})(s).some((c) => c?.categoryName === "Drills")).length`, { after: dropIndex('sales.salesByCategory.categoryName_1'), aliases: ['index on an array'] }),
  option('Wildcard indexes', 'db.stores.createIndex({ "$**": 1 })\ndb.stores.find({ city: "Mertzfort" })', `[answer.length, ${planOf('db.stores.find({ city: "Mertzfort" })')}.includes("$**_1")]`, [1, true], { after: dropIndex('$**_1'), aliases: ['$**', 'wildcardProjection'] }),
  refused('option', 'additionalProperties in a schema', 'db.createCollection("notes", {\n  validator: { $jsonSchema: { required: ["text"], additionalProperties: false } }\n})', { drops: ['notes'], note: 'The same goes for patternProperties, minProperties, maxProperties, dependencies, allOf, anyOf, not, and the type "number". Leave them out, and check these things in your app.', aliases: ['additionalProperties', 'patternProperties', 'minProperties', 'maxProperties'] }),
  refused('option', 'Stored functions', 'db.system.js.insertOne({ _id: "twice", value: "function (x) { return 2 * x }" })', { note: noJavaScript, aliases: ['system.js', 'stored JavaScript'] }),
  refused('option', 'keyValue of a duplicate key', 'db.notes.createIndex({ email: 1 }, { unique: true })\ndb.notes.insertOne({ email: "a" })\ndb.notes.insertOne({ email: "a" })', { drops: ['notes'], note: 'The error has code 11000 as before, but no keyValue, no keyPattern, and no E11000 in its message. The message names the index, except after findOneAndUpdate.', aliases: ['keyValue', 'keyPattern', 'duplicate key', 'E11000', '11000'] }),
  option('Text indexes', 'db.stores.createIndex({ name: "text" })\ndb.stores.find({ $text: { $search: "mertzfort" } })', 'answer.length', 1, { after: dropIndex('name_text'), note: 'mongorestore cannot bring them, because MongoDB makes a newer version. Create them in DocumentDB.', differs: true, aliases: ['full text search', 'weights'] }),
  option('Hashed indexes', 'db.stores.createIndex({ city: "hashed" })\ndb.stores.find({ city: "Mertzfort" })', `[answer.length, ${planOf('db.stores.find({ city: "Mertzfort" })')}.includes("city_hashed")]`, [1, true], { after: dropIndex('city_hashed'), aliases: ['hashed'] }),
  option('2dsphere indexes', `db.places.createIndex({ at: "2dsphere" })\n${SEATTLE}\ndb.places.find({ at: { $near: { $geometry: { type: "Point", coordinates: [-122, 47] } } } })`, 'answer.map(({ _id }) => _id)', ['Seattle', 'Portland', 'Denver'], { drops: ['places'], before: OTHER_PLACES, aliases: ['geospatial', 'GeoJSON'] }),
  option('2d indexes', 'db.places.createIndex({ at: "2d" })\ndb.places.insertOne({ _id: "Seattle", at: [-122.33, 47.61] })\ndb.places.find({ at: { $near: [-122, 47] } })', 'answer.map(({ _id }) => _id)', ['Seattle', 'Portland', 'Denver'], { note: 'For one field. Together with other fields it is refused.', differs: true, drops: ['places'], before: 'db.places.insertMany([{ _id: "Denver", at: [-104.99, 39.74] }, { _id: "Portland", at: [-122.68, 45.52] }]);' }),
  option('Vector indexes', VECTORS, '[answer.ok, db.shapes.aggregate([{ $vectorSearch: { path: "v", queryVector: [1, 0.2], limit: 2 } }]).toArray().map(({ _id }) => _id)]', [1, ['a', 'b']], { drops: ['shapes'], note: 'Create the index with runCommand. The createIndex helper of mongosh leaves out cosmosSearchOptions.', aliases: ['cosmosSearch', 'hnsw', 'ivf', 'vector-hnsw', 'vector-ivf', 'embedding'] }),
  option('Hidden indexes', 'db.stores.createIndex({ city: 1 })\ndb.stores.hideIndex("city_1")', `[answer.ok, db.stores.getIndexes()[1].hidden, ${planOf('db.stores.find({ city: "Mertzfort" })')}.includes("city_1")]`, [1, true, false], { after: dropIndex('city_1'), note: 'Create the index first, then hide it. createIndex refuses hidden: true.', differs: true, aliases: ['hideIndex', 'unhideIndex', 'hidden: true'] }),

  { ...option('Collation', 'db.stores.find({ city: "MERTZFORT" }).collation({ locale: "en", strength: 2 })', 'answer.map(({ city }) => city)', ['Mertzfort'], { server: setting('documentdb_core.enableCollation'), note: 'Turn on documentdb_core.enableCollation. Indexes and collections with a collation need three more settings.', aliases: ['collation', 'case insensitive', 'locale', 'strength'] }) },
  { ...option('Indexes with a collation', 'db.stores.createIndex({ city: 1 }, { collation: { locale: "en", strength: 2 } })', '[answer, db.stores.getIndexes()[1].collation.locale, db.stores.find({ city: "MERTZFORT" }).collation({ locale: "en", strength: 2 }).toArray().length]', ['city_1', 'en', 1], { server: setting('documentdb_core.enableCollation', 'documentdb.enableCollationWithNonUniqueOrderedIndexes'), after: 'try { db.stores.dropIndex("city_1") } catch {}', note: 'Turn on documentdb_core.enableCollation and documentdb.enableCollationWithNonUniqueOrderedIndexes. Unique indexes also need documentdb.enable_collated_unique_indexes. Write a collation the same way each time, or it counts as another index.', aliases: ['case insensitive index'] }) },

  option('Transactions', 'const session = db.getMongo().startSession()\nsession.startTransaction()\nsession.getDatabase("StoreData").notes.insertOne({ text: "a" })\nsession.commitTransaction()', 'db.notes.countDocuments()', 1, { drops: ['notes'], before: 'db.createCollection("notes");', aliases: ['startTransaction', 'withTransaction', 'ACID'] }),
  option('Sessions', 'const session = db.getMongo().startSession()\nsession.getDatabase("StoreData").stores.countDocuments({ city: "Marvinfort" })', 'answer', 3, { aliases: ['startSession', 'lsid', 'ClientSession'] }),
  option('Update with a pipeline', 'db.stores.updateOne(\n  { city: "Mertzfort" },\n  [{ $set: { team: { $add: ["$staff.employeeCount.fullTime", "$staff.employeeCount.partTime"] } } }]\n)', 'db.stores.findOne({ city: "Mertzfort" }).team', 32, { restores: true, aliases: ['aggregation pipeline update'] }),
  option('Upserts', 'db.notes.updateOne({ _id: 1 }, { $set: { text: "a" } }, { upsert: true })', '[answer.upsertedCount, db.notes.findOne()]', [1, { _id: 1, text: 'a' }], { drops: ['notes'], aliases: ['upsert', 'upsert: true'] }),
  option('Bulk writes', 'db.notes.bulkWrite([\n  { insertOne: { document: { _id: 1 } } }, { insertOne: { document: { _id: 2 } } },\n  { updateOne: { filter: { _id: 1 }, update: { $set: { read: true } } } }\n])', '[answer.insertedCount, answer.modifiedCount, db.notes.find().sort({ _id: 1 }).toArray()]', [2, 1, [{ _id: 1, read: true }, { _id: 2 }]], { drops: ['notes'], note: 'For one collection. The command bulkWrite, for several, is refused.', aliases: ['bulkWrite', 'collection.bulkWrite', 'ordered: false'] }),
  { kind: 'option', name: 'Retryable writes', ignored: true, drops: ['notes'], before: 'db.notes.insertOne({ _id: 1, n: 0 }); const inSession = db.getMongo().startSession().getDatabase("StoreData"); const write = { update: "notes", updates: [{ q: { _id: 1 }, u: { $inc: { n: 1 } } }], txnNumber: Long(1) };', test: 'inSession.runCommand(write)\ninSession.runCommand(write)', show: 'db.notes.findOne().n', expect: 2, note: 'The option is accepted, and drivers send it by default. MongoDB notices when a driver sends a write a second time. DocumentDB applies it twice, for example an $inc. Set retryWrites=false.', aliases: ['retryWrites', 'retryWrites=true', 'txnNumber'] },
  option('hint', 'db.stores.createIndex({ company: 1 })\ndb.stores.find({ city: "Mertzfort", company: "Trey Research" }).hint("company_1")', `[answer.length, ${planOf('db.stores.find({ city: "Mertzfort", company: "Trey Research" }).hint("company_1")')}.includes("company_1")]`, [1, true], { after: dropIndex('company_1'), aliases: ['force index', 'use index'] }),
  option('maxTimeMS', 'db.stores.find({ name: /Hub/ }).maxTimeMS(5000)', '[answer.length > 0, (() => { try { db.stores.find({ name: /zzz(a|b)*c/ }).maxTimeMS(1).toArray(); return "no limit"; } catch (error) { return error.code; } })()]', [true, 50], { aliases: ['MaxTimeMSExpired'] }),
  option('let', 'db.stores.aggregate(\n  [{ $match: { $expr: { $eq: ["$city", "$$wanted"] } } }],\n  { let: { wanted: "Mertzfort" } }\n)', 'answer.map(({ city }) => city)', ['Mertzfort'], { aliases: ['variables'] }),
  { kind: 'option', name: 'allowDiskUse', ignored: true, test: 'db.stores.find().sort({ "sales.revenue": -1 }).allowDiskUse(false).explain("executionStats")', show: '[answer.executionStats.nReturned > 41000, JSON.stringify(answer).includes(\'"usedDisk":true\')]', expect: [true, true], note: 'Accepted, and changes nothing. A large sort uses the disk, also with allowDiskUse: false.', aliases: ['allowDiskUse: true'] },
  option('Projection', 'db.stores.find(\n  { city: "Mertzfort" },\n  { _id: 0, city: 1, "sales.salesByCategory": { $slice: 1 } }\n)', 'answer', [{ city: 'Mertzfort', sales: { salesByCategory: [{ categoryName: 'Jigsaws', totalSales: 44046 }] } }], { aliases: ['$slice', 'select fields'] }),
  { kind: 'option', name: 'Tailable cursors', ignored: true, test: 'const first = db.runCommand({ find: "ratings", tailable: true, awaitData: true, batchSize: 1 })\ndb.runCommand({ getMore: first.cursor.id, collection: "ratings" })', show: 'answer.cursor.id', expect: 0, note: 'Accepted, and the cursor ends after the last document like any other.', aliases: ['tailable', 'awaitData'] },
  { kind: 'option', name: 'min and max', ignored: true, drops: ['notes'], before: 'db.notes.insertMany([{ _id: 1, a: 1 }, { _id: 2, a: 2 }, { _id: 3, a: 3 }]); db.notes.createIndex({ a: 1 });', test: 'db.notes.find().hint({ a: 1 }).min({ a: 2 }).max({ a: 3 })', show: 'answer.length', expect: 3, note: 'The bounds are accepted and not applied. Use $gte and $lt in the filter.', aliases: ['cursor.min', 'cursor.max'] },
  refused('option', 'Text search with $search', 'db.stores.aggregate([{ $search: { index: "default", text: { query: "tool", path: "name" } } }])', { note: 'Create a text index and use $text.', aliases: ['atlas search', 'autocomplete', 'fuzzy search'] }),
  refused('option', 'Medians and percentiles in a window', 'db.stores.aggregate([\n  { $match: { city: "Marvinfort" } },\n  { $setWindowFields: { output: { answer: { $median: { input: "$sales.revenue", method: "approximate" } } } } }\n])', { note: '$median and $percentile work in $group and $bucket.' }),
  refused('option', 'returnKey', 'db.stores.find().returnKey(true)'),
  refused('option', 'showRecordId', 'db.stores.find().showRecordId(true)'),
  option('Read concern', 'db.stores.find({ city: "Marvinfort" }).readConcern("majority")', '[answer.length, ["local", "available", "linearizable"].map((level) => db.runCommand({ count: "ratings", readConcern: { level } }).n)]', [3, [2, 2, 2]], { note: 'local, available, majority and linearizable are accepted.', aliases: ['readConcern', 'majority', 'linearizable'] }),
  refused('option', 'Snapshot read concern', 'const session = db.getMongo().startSession()\nsession.startTransaction({ readConcern: { level: "snapshot" } })\nsession.getDatabase("StoreData").ratings.find().toArray()', { note: 'Refused in a transaction, which works without it.', aliases: ['snapshot', 'readConcern: snapshot'] }),
  refused('option', 'Causal consistency', 'db.runCommand({ find: "ratings", readConcern: { level: "majority", afterClusterTime: Timestamp(1, 1) } })', { note: 'Sessions work without it.', aliases: ['causalConsistency', 'afterClusterTime'] }),
  option('Write concern', 'db.notes.insertOne({ text: "a" }, { writeConcern: { w: "majority" } })', '[answer.acknowledged, db.notes.countDocuments()]', [true, 1], { drops: ['notes'], note: 'A number of servers larger than the cluster is refused, such as w: 5 on one server.', differs: true, aliases: ['writeConcern', 'w: majority', 'journal'] }),
  refused('option', 'Read from secondaries', 'db.ratings.find().readPref("secondary").toArray()', { note: 'primary, primaryPreferred, secondaryPreferred and nearest work.', aliases: ['readPreference', 'readPref', 'secondary'] }),
  option('Collections with a collation', 'db.createCollection("notes", { collation: { locale: "en", strength: 2 } })\ndb.notes.insertOne({ city: "Rome" })\ndb.notes.find({ city: "ROME" })', 'answer.map(({ city }) => city)', ['Rome'], { drops: ['notes'], server: setting('documentdb_core.enableCollation', 'documentdb.enable_collation_with_create_collection', 'documentdb.enableCollationWithNonUniqueOrderedIndexes', 'documentdb.enable_collated_unique_indexes'), note: 'Turn on documentdb_core.enableCollation, documentdb.enable_collation_with_create_collection, documentdb.enableCollationWithNonUniqueOrderedIndexes and documentdb.enable_collated_unique_indexes. Views are refused.', aliases: ['default collation'] }),
  { kind: 'option', name: 'Change stream pre-images', ignored: true, drops: ['notes'], test: 'db.createCollection("notes", { changeStreamPreAndPostImages: { enabled: true } })', show: 'db.getCollectionInfos({ name: "notes" })[0].options', expect: { changeStreamPreAndPostImages: { enabled: true } }, note: 'The collection keeps the option, and there are no change streams to use it.', aliases: ['changeStreamPreAndPostImages'] },
  { kind: 'option', name: 'Storage engine options', ignored: true, drops: ['notes'], test: 'db.createCollection("notes", { storageEngine: { wiredTiger: { configString: "block_compressor=zstd" } } })', show: 'db.getCollectionInfos({ name: "notes" })[0].options', expect: {}, note: 'Accepted for a collection and not kept. Refused for an index. The documents are in PostgreSQL tables.', aliases: ['storageEngine', 'wiredTiger'] },
  { kind: 'option', name: 'Network compression', ignored: true, test: 'db.adminCommand({ hello: 1, compression: ["zlib", "snappy", "zstd"] })', show: 'answer.compression', expect: null, note: 'The server agrees to no compressor, so connections work without compression.', aliases: ['compressors', 'zlib', 'snappy', 'zstd'] },
  { kind: 'option', name: 'Stable API', ignored: true, test: 'db.runCommand({ ping: 1, apiVersion: "2", apiStrict: true })', show: 'answer.ok', expect: 1, note: 'Accepted and not checked, so an unknown version is not refused.', aliases: ['apiVersion', 'apiStrict', 'serverApi', 'versioned api'] },
  refused('option', 'geoHaystack indexes', 'db.places.createIndex({ at: "geoHaystack" })', { drops: ['places'], before: OTHER_PLACES, note: 'Use a 2d index.' }),
  refused('option', 'Compound 2dsphere indexes', 'db.places.createIndex({ at: "2dsphere", kind: 1 })', { drops: ['places'], before: OTHER_PLACES, note: 'Create one index for the place and another for the other fields.' }),
  refused('option', 'Compound wildcard indexes', 'db.places.createIndex({ kind: 1, "at.$**": 1 })', { drops: ['places'], before: OTHER_PLACES }),
  refused('option', 'DiskANN vector indexes', 'db.runCommand({ createIndexes: "shapes", indexes: [{ name: "v", key: { v: "cosmosSearch" }, cosmosSearchOptions: { kind: "vector-diskann", similarity: "COS", dimensions: 2 } }] })', { drops: ['shapes'], note: 'The kinds vector-hnsw and vector-ivf work.', aliases: ['vector-diskann'] }),
  option('Decimal128 numbers', 'db.notes.insertMany([{ price: Decimal128("0.1") }, { price: Decimal128("0.2") }])\ndb.notes.aggregate([{ $group: { _id: null, total: { $sum: "$price" } } }])', 'String(answer[0].total)', '0.3', { drops: ['notes'], aliases: ['NumberDecimal', 'decimal'] }),
  option('Documents up to 16 MB', 'db.notes.insertOne({ text: "x".repeat(16 * 1024 * 1024 - 100) })', '[answer.acknowledged, db.notes.findOne().text.length, (() => { try { db.notes.insertOne({ text: "x".repeat(16 * 1024 * 1024) }); return "accepted"; } catch (error) { return error.code; } })()]', [true, 16 * 1024 * 1024 - 100, 2], { drops: ['notes'], aliases: ['max document size', '16 MB', 'maxBsonObjectSize', 'document size', 'BSONObjectTooLarge'] }),
  option('SCRAM-SHA-256', 'db.hello().saslSupportedMechs', 'answer', ['SCRAM-SHA-256'], { note: 'The one way to sign in.', aliases: ['authMechanism', 'authentication'] }),
  // Each of these ends the sign-in of the connection
  ...[['SCRAM-SHA-1', []], ['MONGODB-X509', ['x509', 'client certificate']], ['PLAIN', ['LDAP']], ['GSSAPI', ['Kerberos']], ['MONGODB-AWS', ['IAM']], ['MONGODB-OIDC', ['OIDC', 'OAuth']]].map(([name, aliases]) =>
    refused('option', name, `db.adminCommand({ saslStart: 1, mechanism: "${name}", payload: BinData(0, "") })`, { last: true, aliases, note: 'Sign in with SCRAM-SHA-256.' })),
];

export const checks = [...commands, ...stages, ...queries, ...expressions, ...accumulators, ...updates, ...optionChecks];
