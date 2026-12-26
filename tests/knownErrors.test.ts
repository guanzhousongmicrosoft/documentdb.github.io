import { describe, expect, it } from 'vitest';
import { buildSearchIndex } from '../app/lib/search/buildIndex';
import errors from '../app/lib/support/errors.json';
import type { KnownError } from '../app/lib/support/types';

const known = errors as KnownError[];
const patterns = known.map(({ id, match }) => ({ id, match: match.map((pattern) => new RegExp(pattern, 'i')) }));
const found = (text: string) => patterns.filter(({ match }) => match.some((pattern) => pattern.test(text))).map(({ id }) => id);

// What DocumentDB 1.3.0, Docker, mongosh 2, the Node.js driver 8 and PyMongo 4 printed. Long lists are cut at the end.
const outputs: Record<string, string[]> = {
  'no-password': [
    `[ENTRYPOINT] Log streaming will be enabled for PostgreSQL logs
Error: no password was supplied. Set PASSWORD_FILE to a mounted secret file, set PASSWORD (docker run -e PASSWORD=<password> ...), or pass --password <password>.
On an existing data volume, the supplied password replaces the user's current one.
For short-lived local evaluation only, DOCUMENTDB_ALLOW_DEFAULT_PASSWORD=true gives a newly created user the public built-in password.`,
  ],
  'reserved-user-name': [
    `Error: username 'root' is reserved by PostgreSQL or DocumentDB.
If this volume already has that user, start with --create-user false to keep it.`,
    `Error: username 'pguser' uses reserved prefix 'pg'.
Choose a username that does not begin with any of: documentdb, citus, pg, internal_role.`,
    "Error: username 'none' is reserved by PostgreSQL.",
  ],
  'port-in-use': [
    'docker: Error response from daemon: failed to set up container networking: driver failed programming external connectivity on endpoint documentdb-errors-d (a3b66c0d51e2f105578c29187ab02db79d914978adfd8610dc7310347e106449): Bind for 127.0.0.1:10271 failed: port is already allocated',
    'docker: Error response from daemon: failed to set up container networking: driver failed programming external connectivity on endpoint documentdb-errors-x (ebef5868e7d01ce314c873e0f27a8a1cb2b134bbf5702531f9b6fdda08f117d6): failed to bind host port 127.0.0.1:10279/tcp: address already in use',
  ],
  'container-name-in-use': [
    'docker: Error response from daemon: Conflict. The container name "/documentdb-errors" is already in use by container "99285908d5c784979d67cbf6abcf3517aad090564e262b2a84a3530d12e88f35". You have to remove (or rename) that container to be able to reuse that name.',
  ],
  'connection-refused': [
    'MongoNetworkError: connect ECONNREFUSED 127.0.0.1:10279',
    "pymongo.errors.ServerSelectionTimeoutError: 127.0.0.1:10279: [Errno 111] Connection refused (configured timeouts: socketTimeoutMS: 20000.0ms, connectTimeoutMS: 20000.0ms), Timeout: 3.0s, Topology Description: <TopologyDescription id: 6b2f30ade33baf443cde3add, topology_type: Unknown, servers: [<ServerDescription ('127.0.0.1', 10279) server_type: Unknown, rtt: None, error=AutoReconnect('127.0.0.1:10279: [Errno 111] Connection refused (configured timeouts: socketTimeoutMS: 20000.0ms, connectTimeoutMS: 20000.0ms)')>]>",
  ],
  'still-starting': ['MongoServerSelectionError: Client network socket disconnected before secure TLS connection was established'],
  'tls-missing': [
    'MongoServerSelectionError: connection <monitor> to 127.0.0.1:10272 closed',
    'MongoServerSelectionError: read ECONNRESET',
    "pymongo.errors.ServerSelectionTimeoutError: localhost:10272: connection closed (configured timeouts: socketTimeoutMS: 20000.0ms, connectTimeoutMS: 20000.0ms), Timeout: 2.5s, Topology Description: <TopologyDescription id: 6b2f3181e8294feb26c91f0f, topology_type: Unknown, servers: [<ServerDescription ('localhost', 10272) server_type: Unknown, rtt: None, error=AutoReconnect('localhost:10272: connection closed (configured timeouts: socketTimeoutMS: 20000.0ms, connectTimeoutMS: 20000.0ms)')>]>",
  ],
  'self-signed-certificate': [
    'MongoNetworkError: self-signed certificate; if the root CA is installed locally, try running Node.js with --use-system-ca',
    'pymongo.errors.ServerSelectionTimeoutError: localhost:10271: [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed: self-signed certificate (_ssl.c:1035) (configured timeouts: socketTimeoutMS: 20000.0ms, connectTimeoutMS: 20000.0ms), Timeout: 3.0s',
  ],
  'authentication-failed': [
    "MongoServerError: Authentication failed: either the user name doesn't exist, the password is invalid or the password expired.",
    "pymongo.errors.OperationFailure: Authentication failed: either the user name doesn't exist, the password is invalid or the password expired., full error: {'ok': 0.0, 'code': 18, 'codeName': 'AuthenticationFailed', 'errmsg': \"Authentication failed: either the user name doesn't exist, the password is invalid or the password expired.\"}",
    `2026-12-26T16:50:20.584+0000	error connecting to host: failed to connect to mongodb://[**REDACTED**]@localhost:10260/?tls=true&tlsInsecure=true: connection() error occurred during connection handshake: auth error: sasl conversation error: unable to authenticate using mechanism "SCRAM-SHA-256": (AuthenticationFailed) Authentication failed: either the user name doesn't exist, the password is invalid or the password expired.`,
  ],
  'mechanism-not-supported': [
    `MongoServerError: 'SCRAM-SHA-1' is not a supported authentication scheme.
  errorLabelSet: Set(2) { 'HandshakeError', 'ResetPool' },
  errorResponse: {
    ok: 0,
    code: 18,
    codeName: 'AuthenticationFailed',
    errmsg: "'SCRAM-SHA-1' is not a supported authentication scheme."
  },`,
  ],
  'not-signed-in': [
    'MongoServerError: Command find is not allowed as the connection is not authenticated yet.',
    "pymongo.errors.OperationFailure: Command aggregate is not allowed as the connection is not authenticated yet., full error: {'ok': 0.0, 'code': 13, 'codeName': 'Unauthorized', 'errmsg': 'Command aggregate is not allowed as the connection is not authenticated yet.'}",
  ],
  'server-selection-timeout': [
    'MongoServerSelectionError: Server selection timed out after 3000 ms',
    'pymongo.errors.ServerSelectionTimeoutError: No replica set members available for replica set name "rs0", Timeout: 3.0s, Topology Description: <TopologyDescription id: 6b2f30b0e33baf443cde3ade, topology_type: ReplicaSetNoPrimary, servers: []>',
    '2026-12-26T16:50:50.521+0000	error connecting to host: failed to connect to mongodb://[**REDACTED**]@localhost:10260/?tls=true&tlsInsecure=true&replicaSet=rs0: server selection error: context deadline exceeded, current topology: { Type: ReplicaSetNoPrimary, Servers: [] }',
  ],
  'host-not-found': [
    'MongoServerSelectionError: getaddrinfo ENOTFOUND cd',
    'MongoNetworkError: getaddrinfo ENOTFOUND documentdb.nope',
    'MongoServerSelectionError: getaddrinfo EAI_AGAIN documentdb',
    'pymongo.errors.ServerSelectionTimeoutError: documentdb.nope:10271: [Errno -2] Name or service not known (configured timeouts: socketTimeoutMS: 20000.0ms, connectTimeoutMS: 20000.0ms), Timeout: 3.0s',
  ],
  'connection-string-invalid': [
    'MongoParseError: Invalid connection string',
    'MongoParseError: URI malformed',
    'pymongo.errors.InvalidURI: Username and password must be escaped according to RFC 3986, use urllib.parse.quote_plus',
  ],
  // MongoDB Database Tools 100, from MongoDB 8.0.40 to DocumentDB 1.3.0 and back
  'restore-version-warning': [
    '2026-12-26T16:49:42.807+0000	WARNING: This archive came from MongoDB `8.0.40`, but you are restoring to `7.0.0`. Cross-version dump & restore is unsupported. The restored data may be corrupted.',
  ],
  'restore-stopped': [
    '2026-12-26T16:49:43.080+0000	Failed: shop.log: error creating collection shop.log: error running create command: (CommandNotSupported) Capped collections not supported yet',
    '2026-12-26T16:49:42.897+0000	Failed: shop.temps: error creating collection shop.temps: error running create command: (CommandNotSupported) Time series data collections are currently not supported',
    '2026-12-26T16:49:43.053+0000	Failed: shop.cl: error creating collection shop.cl: error running create command: (CommandNotSupported) clusteredIndex not supported yet',
  ],
  'restore-indexes': [
    '2026-12-26T16:49:43.107+0000	Failed: shop.people: error creating indexes for shop.people: createIndex error: (CommandNotSupported) Error in specification { "key" : { "name" : 1 }, "name" : "name_1", "collation" : { "locale" : "en", "strength" : 2 }, "ns" : "shop.people" }:createIndex.collation is not implemented yet',
  ],
  'archive-corrupt': [
    "Failed: corruption found in archive; ParserConsumer.BodyBSON() ( corruption found in archive; bson (size: 260, byte: 110) doesn't end with a null byte )",
  ],
  'two-ids': ["Failed: back.orders: error restoring from archive on stdin: bulk write exception: write errors: [can't have multiple _id fields in one document]"],
  'restore-twice': [`2026-12-26T16:49:44.122+0000	continuing through error: Duplicate key violation on the requested collection: Index '_id_'`],
  'tools-certificate': [
    `2026-12-26T16:50:20.565+0000	WARNING: ignoring unsupported URI parameter \`tlsallowinvalidcertificates\`
2026-12-26T16:50:50.567+0000	error connecting to host: failed to connect to mongodb://[**REDACTED**]@localhost:10260/?tls=true&tlsAllowInvalidCertificates=true: server selection error: context deadline exceeded, current topology: { Type: Single, Servers: [{ Addr: localhost:10260, Type: Unknown, Last error: tls: failed to verify certificate: x509: certificate is not valid for any names, but wanted to match localhost }, ] }`,
  ],
  'tools-login': [
    `2026-12-26T16:50:20.546+0000	Failed: can't create session: failed to connect to mongodb://[**REDACTED**]@db.example.com:27017/: connection() error occurred during connection handshake: auth error: sasl conversation error: unable to authenticate using mechanism "SCRAM-SHA-1": (AuthenticationFailed) Authentication failed.`,
  ],
  'indexes-back-to-mongodb': [
    `2026-12-26T16:49:56.612+0000	Failed: shop.a: error creating indexes for shop.a: createIndex error: (BadValue) 'storageEngine.enableOrderedIndex' has to be an embedded document.`,
  ],
  'unknown-stage': [
    'MongoServerError[UnrecognizedCommand]: Pipeline stage name not recognized: $foo',
    "pymongo.errors.OperationFailure: Pipeline stage name not recognized: $foo, full error: {'ok': 0.0, 'code': 40324, 'codeName': 'UnrecognizedCommand', 'errmsg': 'Pipeline stage name not recognized: $foo'}",
    'MongoServerError[CommandNotSupported]: Stage $searchMeta is not supported yet in native pipeline',
  ],
  'unknown-operator': [
    'MongoServerError[BadValue]: Unrecognized operator specified: $foo',
    "MongoServerError[BadValue]: unknown top level operator: $where. If you have a field name that starts with a '$' symbol, consider using $getField or $setField.",
  ],
  'unknown-expression': [
    'MongoServerError[FailedToParse]: Unrecognized window function, $minMaxScaler',
    'MongoServerError[Location31325]: Unrecognized expression format: $foo',
    'MongoServerError[Location15952]: Unrecognized group operator $foo',
    'MongoServerError[CommandNotSupported]: Operator $function is currently not supported',
  ],
  'division-by-zero': [
    'MongoServerError[BadValue]: $divide by zero is not allowed',
    "pymongo.errors.OperationFailure: $divide by zero is not allowed, full error: {'ok': 0.0, 'code': 2, 'codeName': 'BadValue', 'errmsg': '$divide by zero is not allowed'}",
  ],
  'not-a-number': [
    'MongoServerError[Location28765]: $abs operator only accepts numeric data types, not string',
    'MongoServerError[Location51081]: $round works exclusively with numeric data types, not with string',
    'MongoServerError[Location16611]: $mod only supports numeric types',
    'MongoServerError[TypeMismatch]: $add can only process numeric or date types, not string',
    'MongoServerError[TypeMismatch]: $multiply works exclusively with numeric data types, not with string',
    'MongoServerError[TypeMismatch]: $divide only supports numeric types',
    "MongoServerError[TypeMismatch]: can't $subtract int from string",
  ],
  'text-index-missing': [
    'MongoServerError[IndexNotFound]: A text index is necessary to perform a $text query.',
    "pymongo.errors.OperationFailure: A text index is necessary to perform a $text query., full error: {'ok': 0.0, 'code': 27, 'codeName': 'IndexNotFound', 'errmsg': 'A text index is necessary to perform a $text query.'}",
  ],
  'geo-index-missing': [
    'MongoServerError[UnableToFindIndex]: unable to find index for $geoNear query',
    'MongoServerError[IndexNotFound]: The $geoNear operator needs either a 2d or 2dsphere index, but no such index exists',
  ],
  'time-limit': [
    'MongoServerError[ExceededTimeLimit]: Query exceeded command timeout of 1ms',
    "pymongo.errors.ExecutionTimeout: Query exceeded command timeout of 1ms (configured timeouts: connectTimeoutMS: 20000.0ms), full error: {'ok': 0.0, 'code': 50, 'codeName': 'ExceededTimeLimit', 'errmsg': 'Query exceeded command timeout of 1ms'}",
  ],
  'duplicate-key': [
    "MongoServerError[DuplicateKey]: Duplicate key violation on the requested collection: Index 'email_1'",
    `Uncaught:
MongoBulkWriteError: Duplicate key violation on the requested collection: Index '_id_'
Result: BulkWriteResult {
  insertedCount: 0,
  matchedCount: 0,
  modifiedCount: 0,
  deletedCount: 0,
  upsertedCount: 0,
  upsertedIds: {},
  insertedIds: {}
}`,
    "pymongo.errors.BulkWriteError: batch op errors occurred, full error: {'writeErrors': [{'index': 0, 'code': 11000, 'errmsg': \"Duplicate key violation on the requested collection: Index '_id_'\", 'op': {'_id': 1}}], 'writeConcernErrors': [], 'nInserted': 0, 'nUpserted': 0, 'nMatched': 0, 'nModified': 0, 'nRemoved': 0, 'upserted': []}",
  ],
  'change-id': [
    "MongoServerError: Updating the path '_id' is not allowed because it would change the immutable field '_id'",
    "MongoServerError: Cannot modify '_id' field as part of the operation",
  ],
  'path-crosses-value': [
    `MongoServerError: Failed to create the field 'name' within the element specified by {name : "Desk"}`,
    `pymongo.errors.WriteError: Failed to create the field 'name' within the element specified by {name : "Desk"}, full error: {'index': 0, 'code': 28, 'errmsg': 'Failed to create the field \\'name\\' within the element specified by {name : "Desk"}'}`,
  ],
  'increment-not-numeric': [
    "MongoServerError: Operation $inc cannot be performed because the target value is not numeric. Document { _id: 1 } contains the field 'name' which is of non-numeric type string.",
    "MongoServerError: Unable to use the $mul operator on values that are not numeric. The document { _id: 1 } contains the field 'name', which has a non-numeric type string.",
  ],
  'array-operator-on-value': [
    'MongoServerError: Unable to use $pullAll on a value that is not an array',
    "MongoServerError: The field 'name' is required to be an array, however it is currently of type string in document { _id: 1 }",
    "MongoServerError: Expected 'array' type for $addToSet but field 'name' has 'string' type",
    'MongoServerError: $pull cannot be used on values that are not arrays',
    "MongoServerError: The specified path 'name' within $pop includes an element that is not of an array data type 'string'",
  ],
  'update-without-operator': [
    'MongoInvalidArgumentError: Update document requires atomic operators',
    'ValueError: update only works with $ operators',
  ],
  'document-too-large': [
    'MongoServerError[BadValue]: Size 16777228 is larger than MaxDocumentSize 16777216',
    'MongoServerError[BsonObjectTooLarge]: Size 34788910 is larger than MaxDocumentSize 16777216',
    'MongoServerError: BSONObj size: 17825792 (0x1100000) is invalid. Size must be between 0 and 16793600(16MB)',
    'RangeError: The value of "offset" is out of range. It must be >= 0 && <= 17825792. Received 17825794',
    'pymongo.errors.DocumentTooLarge: BSON document too large (17825940 bytes) - the connected server supports BSON document sizes up to 16793598 bytes.',
  ],
  'validation-failed': [
    'MongoServerError: Document failed validation',
    "pymongo.errors.WriteError: Document failed validation, full error: {'index': 0, 'code': 121, 'errmsg': 'Document failed validation'}",
  ],
  'collection-exists': [
    'MongoServerError[NamespaceExists]: Namespace shop.val already exists but with different configuration options: { "validator" : { "$jsonSchema" : { "required" : [ "n" ] } }, "validationLevel" : "strict", "validationAction" : "error" }',
    'MongoServerError[NamespaceExists]: The collection shop.val is already present in the system',
    'pymongo.errors.CollectionInvalid: collection items already exists',
  ],
  'collection-not-found': [
    'MongoServerError[NamespaceNotFound]: Collection [shop.nothere] not found.',
    "MongoServerError[NamespaceNotFound]: The collection 'shop.nothere' cannot be validated because it does not exist.",
    'MongoServerError[NamespaceNotFound]: The specified namespace does not exist',
    'MongoServerError[NamespaceNotFound]: collection shop.nothere does not exist',
    'MongoServerError[NamespaceNotFound]: Namespace shop.nothere could not be located',
    'MongoServerError[NamespaceNotFound]: Namespace does not currently exist: shop.nothere',
  ],
  'index-name-conflict': [
    'MongoServerError[IndexKeySpecsConflict]: An existing index has the same name as the requested index. When index names are not specified, they are auto generated and can cause conflicts. Please refer to our documentation. Requested index: { "v" : 2, "key" : { "name" : 1 }, "name" : "name_1", "unique" : true, "enableOrderedIndex" : 1 }, existing index: { "v" : 2, "key" : { "name" : 1 }, "name" : "name_1", "enableOrderedIndex" : 1 }',
  ],
  'index-options-conflict': [
    'MongoServerError[IndexOptionsConflict]: An equivalent index already exists with the same name but different options. Requested index: { "v" : 2, "key" : { "a" : 1 }, "name" : "a_1", "expireAfterSeconds" : 5 }, existing index: { "v" : 2, "key" : { "a" : 1 }, "name" : "a_1" }',
    'MongoServerError[IndexOptionsConflict]: Index already exists with a different name: name_1',
    "pymongo.errors.OperationFailure: Index already exists with a different name: name_1, full error: {'ok': 0.0, 'code': 85, 'codeName': 'IndexOptionsConflict', 'errmsg': 'Index already exists with a different name: name_1'}",
  ],
  'index-not-found': [
    'MongoServerError[IndexNotFound]: Unable to locate index using the provided key: { "q" : 1 }',
    'MongoServerError[IndexNotFound]: cannot find index q for ns shop.stores',
    'MongoServerError[IndexNotFound]: index not found with name [nope_1]',
    "pymongo.errors.OperationFailure: index not found with name [nope_1], full error: {'ok': 0.0, 'code': 27, 'codeName': 'IndexNotFound', 'errmsg': 'index not found with name [nope_1]'}",
  ],
  'drop-id-index': ['MongoServerError[InvalidOptions]: cannot drop _id index'],
  'capped-collection': ['MongoServerError[CommandNotSupported]: Capped collections not supported yet'],
  'time-series': ['MongoServerError[CommandNotSupported]: Time series data collections are currently not supported'],
  'change-stream': [
    'MongoServerError[CommandNotSupported]: Stage $changeStream is not supported yet in native pipeline',
    "pymongo.errors.OperationFailure: Stage $changeStream is not supported yet in native pipeline, full error: {'ok': 0.0, 'code': 115, 'codeName': 'CommandNotSupported', 'errmsg': 'Stage $changeStream is not supported yet in native pipeline'}",
  ],
  collation: [
    "MongoServerError[CommandNotSupported]: BSON field 'update.updates.collation' is not yet supported",
    'MongoServerError[CommandNotSupported]: findAndModify.collation is not implemented yet',
    'MongoServerError[CommandNotSupported]: collation is not supported in the find command yet.',
    'MongoServerError[CommandNotSupported]: Error in specification { "collation" : { "locale" : "en", "strength" : 2 }, "name" : "name_1", "key" : { "name" : 1 } }:createIndex.collation is not implemented yet',
    'MongoServerError[CommandNotSupported]: Collation is currently not supported',
  ],
  'command-not-supported': [
    "MongoServerError[CommandNotFound]: Command 'moveChunks' not found.",
    "MongoServerError[CommandNotSupported]: Command 'mapReduce' not supported.",
    "pymongo.errors.OperationFailure: Command 'mapReduce' not supported., full error: {'ok': 0.0, 'code': 115, 'codeName': 'CommandNotSupported', 'errmsg': \"Command 'mapReduce' not supported.\"}",
  ],
  'cursor-not-found': [
    'MongoServerError: Cursor could not be located',
    'MongoServerError[CursorNotFound]: Cursor not found in server',
  ],
  'write-conflict': [
    'MongoServerError[WriteConflict]: canceling statement due to lock timeout',
    "pymongo.errors.OperationFailure: canceling statement due to lock timeout, full error: {'ok': 0.0, 'code': 112, 'codeName': 'WriteConflict', 'errmsg': 'canceling statement due to lock timeout'}",
  ],
  'transaction-ended': ['MongoServerError[NoSuchTransaction]: Cannot continue transaction 4'],
  'mongoose-buffering': ['MongooseError: Operation `users.find()` buffering timed out after 10000ms'],
  'old-server-needs-user': [
    '2026-12-26T18:07:16.384+0000	Failed: error creating intents to dump: error getting collections for database `shop`: (Unauthorized) Command listCollections requires authentication',
    'MongoServerError[Unauthorized]: Command find requires authentication',
  ],
  'psql-too-early': [
    'psql: error: connection to server on socket "/var/run/postgresql/.s.PGSQL.9712" failed: No such file or directory\n\tIs the server running locally and accepting connections on that socket?',
  ],
  'group-needs-accumulator': ["MongoServerError[Location40234]: The field 'a' is required to be an accumulator-type object"],
  'unknown-update-operator': ['MongoServerError: Unknown modifier: $pushAll. Please use a valid update modifier or pipeline-style update specified as an array'],
  'not-in-transaction': ["MongoServerError[OperationNotSupportedInTransaction]: Cannot run 'CreateIndexes' in a multi-document transaction."],
  'not-authorized': [
    'MongoServerError[Unauthorized]: User is not authorized to perform this action',
    "pymongo.errors.OperationFailure: User is not authorized to perform this action, full error: {'ok': 0.0, 'code': 13, 'codeName': 'Unauthorized', 'errmsg': 'User is not authorized to perform this action'}",
  ],
  'role-invalid': [
    "MongoServerError[RoleNotFound]: The specified value for the role is invalid: 'readWrite'.",
    'MongoServerError[RoleNotFound]: Roles specified are invalid. Only readAnyDatabase or readWriteAnyDatabase+clusterAdmin are allowed built-in roles.',
  ],
};

const ordinarySearches = [
  'index', 'group by', '$lookup', 'docker', 'connection string', 'duplicate', 'unique index', 'password', 'port', 'tls', 'certificate',
  'authentication', 'replica set', 'timeout', 'transaction', 'capped collections', 'time series', 'change streams', '$changeStream', 'collation',
  'validation', '$inc', '$push', '$near', 'text index', '_id', 'roles', 'createUser', 'mapReduce', '$divide', 'drop index', 'mongodump', 'mongorestore', 'tlsInsecure', 'migrate', 'connect to 127.0.0.1:10260', '2dsphere', '1.3.0', '27017',
];

const barePairs: [string, string][] = [
  ['11000', 'duplicate-key'], ['E11000', 'duplicate-key'], ['DuplicateKey', 'duplicate-key'], ['E11000 duplicate key error', 'duplicate-key'],
  ['ECONNREFUSED', 'connection-refused'], ['code: 18', 'authentication-failed'], ['AuthenticationFailed', 'authentication-failed'],
  ['40324', 'unknown-stage'], ['43', 'cursor-not-found'], ['115', 'command-not-supported'], ['CommandNotSupported', 'command-not-supported'], ['WriteConflict', 'write-conflict'],
  ['NoSuchTransaction', 'transaction-ended'], ['121', 'validation-failed'], ['50', 'time-limit'], ['NamespaceNotFound', 'collection-not-found'],
  ['59', 'command-not-supported'], ['CommandNotFound', 'command-not-supported'], ['40234', 'group-needs-accumulator'],
];

describe('known errors', () => {
  it('has a complete entry for each error', () => {
    expect(new Set(known.map(({ id }) => id)).size).toBe(known.length);
    for (const { id, title, cause, fix, match, command } of known) {
      expect(title, id).not.toMatch(/\.$/);
      expect(cause, id).toMatch(/\.$/);
      expect(fix, id).toMatch(/\.$/);
      expect(match.length, id).toBeGreaterThan(0);
      expect(command ?? 'none', id).toBeTruthy();
      expect(`${cause} ${fix}`, id).not.toMatch(/\b(simply|just|please|sorry|oops)\b|\u2014/i);
    }
  });

  it('has raw output for each entry', () => {
    expect(Object.keys(outputs).sort()).toEqual(known.map(({ id }) => id).sort());
  });

  it.each(Object.entries(outputs).flatMap(([id, texts]) => texts.map((text) => [id, text])))('finds %s, and only that, in %s', (id, text) => {
    expect(found(text)).toEqual([id]);
  });

  it.each(known.map(({ id, title }) => [id, title]))('finds %s by its own title', (id, title) => {
    expect(found(title)).toEqual([id]);
  });

  it.each(barePairs)('understands %s typed alone', (text, id) => {
    expect(found(text)).toEqual([id]);
  });

  it.each(ordinarySearches)('leaves an ordinary search for "%s" alone', (text) => {
    expect(found(text)).toEqual([]);
  });

  it('links to pages and sections that exist', () => {
    const anchors = new Map(buildSearchIndex().map(({ url, sections }) => [url, (sections ?? []).map(({ anchor }) => anchor)]));
    const broken = known.flatMap(({ page }) => {
      if (!page) return [];
      const [url, anchor] = page.url.split('#');
      const known = anchors.get(url);
      return known && (!anchor || known.includes(anchor)) ? [] : [page.url];
    });
    expect(broken).toEqual([]);
  });
});
