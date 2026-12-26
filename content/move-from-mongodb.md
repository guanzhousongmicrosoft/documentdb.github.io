# Move from MongoDB

Your app keeps its MongoDB driver. You copy the data, change the connection string and compare both sides. The copy only reads the old database, so you can go back to it.

The commands on this page were run on Linux with DocumentDB 1.3.0, MongoDB 8.0 and version 100.20.1 of the MongoDB tools. Copies from MongoDB 4.4, 5.0, 6.0 and 7.0 worked in the same way.

In the examples, the database is called `shop` and the old MongoDB on port 27017 has no users. If yours has users, use the connection string of your app, such as `mongodb://<USER>:<PASSWORD>@localhost:27017/shop?authSource=admin`. For a cluster on Atlas, use its address with `mongodb+srv://`, and add your computer to the IP access list of the project.

## Before you start

This page is about the data. For your app, open the [home page](/#check) on a computer and drop its folder there: it names every operator and command that DocumentDB refuses, with the line where it stands. The folder stays on your computer. You can also [look up a single name](/compatibility).

DocumentDB refuses these, so change them in your app first:

| What your app uses | What to use instead |
| --- | --- |
| Change streams (`watch`), Atlas triggers | Ask for changed documents at intervals, by an indexed field with the time of the last change |
| Atlas Search (`$search`) | A text index and `$text` |
| JavaScript on the server (`$where`, `$function`, `mapReduce`) | `$expr`, or an aggregation |
| `keyValue` and `keyPattern` of a duplicate key error, `E11000` in its message | The code 11000. The message names the index: `Duplicate key violation on the requested collection: Index 'email_1'`. After `findOneAndUpdate` and `findOneAndReplace` it does not. |
| X.509, LDAP or Kerberos logins | A user name and a password |

Documents of every BSON type arrive unchanged, with one rare exception. So do views and most indexes: unique, compound, partial, TTL, sparse, hashed, wildcard, `2d` and `2dsphere`. These things need your attention:

| What you have | What happens | What to do |
| --- | --- | --- |
| Capped or clustered collection | The copy stops | [Make an ordinary collection first](#make-a-collection-first) |
| Schema with `additionalProperties`, `patternProperties`, `minProperties`, `maxProperties`, `dependencies`, `allOf`, `anyOf`, `not` or `bsonType: "number"` | The copy stops | [Make the collection first](#make-a-collection-first), with a schema that DocumentDB accepts |
| Collection or index with a collation | The copy stops | [Turn on collations](#turn-on-collations) |
| View with a collation | The copy stops | [Make the view first](#make-a-collection-first), without the collation |
| Time series collection | The copy stops | [Copy it on its own](#copy-a-time-series) |
| Encrypted collection (`encryptedFields`) | The copy stops | It cannot move yet. Leave it out, and `shop.enxcol_.*` with it |
| Stored JavaScript in `system.js` | The copy stops | Leave it out |
| Text index | The documents arrive, indexes are missing | [Make the indexes with a script](#make-the-indexes) |
| Hidden index, or an index that combines `2d`, `2dsphere` or `$**` with other fields | The documents arrive, indexes are missing | [Make the indexes with a script](#make-the-indexes) |
| An empty timestamp, `Timestamp(0, 0)`, inside a document | The document arrives with its `_id` stored twice, and MongoDB does not take it back | Change any field of it with `$set` |
| Users and roles | They are not copied | [Make them again](#users) |

To leave a collection out, add `--nsExclude="shop.NAME"` to `mongorestore`. You can use it more than once.

Run this in `mongosh` on the old database. It prints the collections that have options, so that you can look them up in the table:

```javascript
for (const { name, type, options } of db.getCollectionInfos()) {
  const special = Object.keys(options)
    .filter((key) => key !== "viewOn" && key !== "pipeline")
  if (name.startsWith("system.") || special.length === 0) continue
  print(name, type, special.join(", "))
}
```

## Copy the data

Start DocumentDB next to the old database. Choose a password of letters and digits. Characters such as `@` or `/` would have to be escaped in every address.

```bash
docker run -dt --name documentdb -p 127.0.0.1:10260:10260 \
  -v documentdb-data:/data \
  -e USERNAME='admin' -e PASSWORD='<YOUR_PASSWORD>' \
  ghcr.io/documentdb/documentdb/documentdb-local:latest
```

The image reports its version and platform once an hour, and [nothing about your data](/docs/documentdb-local#usage-telemetry). To turn that off, add `-e DOCUMENTDB_USAGE_TELEMETRY=false`.

Wait until this prints a line:

```bash
docker logs documentdb 2>&1 | grep "DocumentDB is ready"
```

You can also install it from [Linux packages](/docs/getting-started/packages). The [Docker Quick Start](/docs/getting-started/docker) has the options of the image.

Then copy the database with the [MongoDB Database Tools](https://www.mongodb.com/try/download/database-tools):

```bash
mongodump --uri="mongodb://localhost:27017/shop" --archive | mongorestore --uri="mongodb://admin:<YOUR_PASSWORD>@localhost:10260" --archive
```

The last line says how many documents arrived, for example `1050 document(s) restored successfully. 0 document(s) failed to restore.` If you see `Failed:`, look up the message [below](#messages-you-may-see).

Both databases are on your computer here, so the commands do without TLS. For a DocumentDB on another computer, see [the address](#change-the-connection-string).

### With nothing but Docker

The tools are in the `mongo` image. On macOS and Windows, containers reach your computer as `host.docker.internal`:

```bash
docker run --rm mongo:8.0 sh -c "mongodump --uri=mongodb://host.docker.internal:27017/shop --archive | mongorestore --uri=mongodb://admin:<YOUR_PASSWORD>@host.docker.internal:10260 --archive"
```

On Linux, use the network of the computer:

```bash
docker run --rm --network host mongo:8.0 sh -c "mongodump --uri=mongodb://localhost:27017/shop --archive | mongorestore --uri=mongodb://admin:<YOUR_PASSWORD>@localhost:10260 --archive"
```

If an address contains `&`, put it in single quotes.

Your MongoDB may run in a Docker network, without a port on your computer. Then connect DocumentDB to that network, and use the names of the containers:

```bash
docker network connect NETWORK documentdb
docker run --rm --network NETWORK mongo:8.0 sh -c "mongodump --uri=mongodb://MONGO_CONTAINER:27017/shop --archive | mongorestore --uri=mongodb://admin:<YOUR_PASSWORD>@documentdb:10260 --archive"
```

### In PowerShell

PowerShell before 7.4 damages the data in a pipe. Use a file there:

```powershell
mongodump --uri="mongodb://localhost:27017/shop" --archive=shop.archive
mongorestore --uri="mongodb://admin:<YOUR_PASSWORD>@localhost:10260" --archive=shop.archive
```

### How long it takes

Expect 0.7 to 1 GB a minute on 4 cores, so 100 GB take about two hours. What counts is the `dataSize` in `db.stats()`, not the size on disk. We copied 2 GB, 2 million documents with four indexes, in 150 to 173 seconds. Half of that time went into the indexes.

Add `--numInsertionWorkersPerCollection=4` to `mongorestore` to send the documents over four connections. The same copy then took 110 to 122 seconds. Eight connections were no faster on 4 cores.

Your app has to stop for the last copy. If it cannot stop for that long, move one database at a time, the smallest first, or copy the old documents in advance.

### Copy old documents in advance

This works for a collection whose old documents no longer change. It needs a field that tells them apart, such as a date that is set once. After your trial, delete the trial copy and copy the old documents:

```bash
mongodump --uri="mongodb://localhost:27017/shop" --collection=orders --query='{"placed": {"$lt": {"$date": "2026-12-01T00:00:00Z"}}}' --archive | mongorestore --uri="mongodb://admin:<YOUR_PASSWORD>@localhost:10260" --archive
```

On the day you [go live](#go-live), do not delete this copy. Instead of the whole database, copy the rest of this collection, then all the others:

```bash
mongodump --uri="mongodb://localhost:27017/shop" --collection=orders --query='{"placed": {"$gte": {"$date": "2026-12-01T00:00:00Z"}}}' --archive | mongorestore --uri="mongodb://admin:<YOUR_PASSWORD>@localhost:10260" --archive
mongodump --uri="mongodb://localhost:27017/shop" --excludeCollection=orders --archive | mongorestore --uri="mongodb://admin:<YOUR_PASSWORD>@localhost:10260" --archive
```

[Compare the contents](#compare-both-sides) of such a collection too, not only the numbers. A document without the field is in neither part.

### Make a collection first

When a collection is already there, `mongorestore` fills it and does not look at its old options. So make it by hand, under the same name, and then run the copy:

```bash
mongosh "mongodb://admin:<YOUR_PASSWORD>@localhost:10260/shop" --eval "db.createCollection('log')"
```

For a collection with a schema, leave out the words that DocumentDB does not know, and write `type: "number"` for `bsonType: "number"`:

```javascript
db.createCollection("customers", {
  validator: {
    $jsonSchema: {
      required: ["email"],
      properties: {
        email: { bsonType: "string" },
        credit: { type: "number" },
      },
    },
  },
})
```

For a view, use `db.createView("names", "customers", [])` with the old pipeline and without the collation.

An ordinary collection does not remove old documents by itself. If they have a date, a TTL index does it:

```javascript
db.log.createIndex({ at: 1 }, { expireAfterSeconds: 2592000 })
```

> [!WARNING]
> `mongorestore` has an option `--noOptionsRestore`. Do not use it for a whole database: every view arrives as an empty collection.

### Turn on collations

DocumentDB has collations, but they are switched off. Turn on these four settings before the copy:

```bash
docker exec documentdb psql -p 9712 -U documentdb -d postgres \
  -c "ALTER SYSTEM SET documentdb_core.enableCollation = on" \
  -c "ALTER SYSTEM SET documentdb.enable_collation_with_create_collection = on" \
  -c "ALTER SYSTEM SET documentdb.enableCollationWithNonUniqueOrderedIndexes = on" \
  -c "ALTER SYSTEM SET documentdb.enable_collated_unique_indexes = on" \
  -c "SELECT pg_reload_conf()"
```

Collections and indexes with a collation are then copied like all others. Test the queries that use them. A unique index that ignores case still refuses `ANN@example.com` next to `ann@example.com`.

Does your app create its indexes itself, as Mongoose does? Then delete the copied ones that have a collation, before the app starts. MongoDB wrote out every part of the collation, and DocumentDB takes the short form in your code for another index. It answers `An existing index has the same name`. In `mongosh`, connected to DocumentDB:

```javascript
use shop

for (const { name } of db.getCollectionInfos({ type: "collection" })) {
  const c = db.getCollection(name)
  for (const { name: index, collation } of c.getIndexes()) {
    if (collation && index !== "_id_") c.dropIndex(index)
  }
}
```

### Copy a time series

Leave it out of the copy, then export and import it. It becomes an ordinary collection.

```bash
mongodump --uri="mongodb://localhost:27017/shop" --archive | mongorestore --uri="mongodb://admin:<YOUR_PASSWORD>@localhost:10260" --nsExclude="shop.weather" --archive
mongoexport --uri="mongodb://localhost:27017/shop" --collection=weather --jsonFormat=canonical | mongoimport --uri="mongodb://admin:<YOUR_PASSWORD>@localhost:10260/shop" --collection=weather --numInsertionWorkers=4
```

`--jsonFormat=canonical` keeps the type of every value. [Make the indexes](#make-the-indexes) afterwards. If the old collection had `expireAfterSeconds`, make a TTL index on its time field.

### Make the indexes

`mongorestore` makes the indexes last, in no fixed order. The first one that DocumentDB refuses ends the work, and other collections stay without their indexes, unique ones too. The documents have all arrived by then.

Save this script as `indexes.js`. It makes the missing indexes and prints those that DocumentDB refuses, with the reason. You can run it again at any time.

```javascript
const from = connect("mongodb://localhost:27017/shop")
const to = connect(
  "mongodb://admin:<YOUR_PASSWORD>@localhost:10260/shop",
)

function makeIndexes(from, to) {
  for (const { name, type } of from.getCollectionInfos()) {
    if (type === "view" || name.startsWith("system.")) continue
    const make = (indexes) =>
      to.runCommand({ createIndexes: name, indexes })
    const indexes = from.getCollection(name).getIndexes()
      .filter((index) => index.name !== "_id_" && !index.clustered)
      .map(({
        v, textIndexVersion, storageEngine, hidden, ...index
      }) => index)
    if (indexes.length === 0) continue
    try {
      make(indexes)
    } catch {
      for (const index of indexes) {
        try {
          make([index])
        } catch (error) {
          print(from.getName(), name, index.name, error.message)
        }
      }
    }
  }
}

makeIndexes(from, to)
```

```bash
mongosh --quiet --nodb indexes.js
```

Text indexes are made with their weights and languages. A hidden index is made as an ordinary one. Hide it again with `db.orders.hideIndex("state_1")`. For an index that combines `2dsphere` with other fields, make one index for the place and one for the other fields.

### Copy all databases

Leave the name out of the address to copy every database. Leave out `admin` too: it holds the users, and DocumentDB cannot take them over.

```bash
mongodump --uri="mongodb://localhost:27017" --archive | mongorestore --uri="mongodb://admin:<YOUR_PASSWORD>@localhost:10260" --nsExclude="admin.*" --archive
```

`config` and `local` are not part of the dump.

The scripts [indexes.js](#make-the-indexes) and [compare.js](#compare-both-sides) look at the database in their two addresses. To go through all of them, write this instead of their last line, with `makeIndexes` or `compare` as in that line:

```javascript
for (const name of from.getMongo().getDBNames()) {
  if (["admin", "config", "local"].includes(name)) continue
  compare(from.getSiblingDB(name), to.getSiblingDB(name))
}
```

### Users

The user that you gave the container may read and write every database, and your app can use it. DocumentDB has only two kinds of users: those who read and write everything, and those who read everything. There are no rights for a single database or collection, so give two apps that must not see each other's data a DocumentDB each. This makes a user who reads:

```bash
docker exec documentdb psql -p 9712 -U documentdb -d postgres -c "SELECT documentdb_api.create_user('{\"createUser\": \"reports\", \"pwd\": \"<YOUR_PASSWORD>\", \"roles\": [{\"role\": \"readAnyDatabase\", \"db\": \"admin\"}]}')"
```

## Change the connection string

The first line is the old address, the second one the new:

```text
mongodb://localhost:27017/shop
mongodb://admin:<YOUR_PASSWORD>@localhost:10260/shop?retryWrites=false
```

> [!WARNING]
> Do not leave out `retryWrites=false`. When a connection breaks, drivers send a write again, and MongoDB notices that it has it already. DocumentDB applies it twice: an `$inc` counts two times. Without the retry, your app gets the error and can look before it writes again.

When DocumentDB runs on another computer, use TLS. This accepts the certificate that the container makes for itself, without checking it:

```text
mongodb://admin:<YOUR_PASSWORD>@db.example.com:10260/shop?retryWrites=false&tls=true&tlsInsecure=true
```

With [your own certificate](/docs/documentdb-local#installing-certificates), the client makes sure that it talks to the right server. The certificate has to name the host:

```text
mongodb://admin:<YOUR_PASSWORD>@db.example.com:10260/shop?retryWrites=false&tls=true&tlsCAFile=cert.pem
```

The MongoDB tools, `mongosh`, Node.js and Python take the same options.

These options have to change or go:

| In the old address | In the new address |
| --- | --- |
| `retryWrites=true`, or nothing about it | `retryWrites=false` |
| `mongodb+srv://` | `mongodb://`, because `+srv` takes no port |
| `replicaSet=rs0` | Leave it out. The driver would wait for this replica set and give up |
| `authMechanism=SCRAM-SHA-1` | Leave it out. DocumentDB uses SCRAM-SHA-256 |
| `readPreference=secondary` or `w=2` | Leave them out when you have one server |

`w=majority`, `compressors` and `maxPoolSize` can stay.

See also the pages for [Node.js](/docs/getting-started/nodejs-setup), [Python](/docs/getting-started/python-setup) and the [shell](/docs/getting-started/mongo-shell-quickstart).

## Compare both sides

Save this script as `compare.js`. It counts the documents and indexes of each collection on both servers.

```javascript
const from = connect("mongodb://localhost:27017/shop")
const to = connect(
  "mongodb://admin:<YOUR_PASSWORD>@localhost:10260/shop",
)

function count(side, name) {
  const [found] = side.getCollectionInfos({ name })
  if (!found) return "missing"
  const data = side.getCollection(name)
  const isView = found.type === "view"
  const indexes = isView ? 0 : data.getIndexes().length
  return `${data.countDocuments()} documents, ${indexes} indexes`
}

function compare(from, to) {
  for (const name of from.getCollectionNames().sort()) {
    if (name.startsWith("system.")) continue
    const [a, b] = [count(from, name), count(to, name)]
    const title = `${from.getName()}.${name}`.padEnd(25)
    print(a === b ? "same     " : "DIFFERENT", title, a)
    if (a !== b) print(" ".repeat(35), b)
  }
}

compare(from, to)
```

```bash
mongosh --quiet --nodb compare.js
```

It prints one line for each collection, and a second one with the new side where they differ:

```output
same      shop.articles             40 documents, 2 indexes
DIFFERENT shop.orders               1000 documents, 4 indexes
                                    1000 documents, 3 indexes
```

A time series shows one index more on the new side, the one on `_id`. A collection with a TTL index can show different numbers for a minute or two, because each side deletes expired documents by itself.

It counts, so it does not see that a document has changed. To compare the contents too, print a checksum of a collection on both sides. The two lines are the same when all documents are the same:

```bash
mongoexport --quiet --uri="mongodb://localhost:27017/shop" --collection=orders --jsonFormat=canonical --sort="{_id: 1}" | cksum
mongoexport --quiet --uri="mongodb://admin:<YOUR_PASSWORD>@localhost:10260/shop" --collection=orders --jsonFormat=canonical --sort="{_id: 1}" | cksum
```

## Go live

Do a trial first. Copy, compare, and run your app and its tests on DocumentDB. Note how long the copy takes: your app has to stop for that long, because nothing keeps the two sides in step while it writes. For 2 GB, that was 2 to 3 minutes here, and 10 seconds more for `compare.js`.

Then, on the day:

1. Stop everything that writes to the old database: the app, its jobs, its scripts.
2. Run this twice on the old server, a minute apart. It counts the writes to each collection, so the numbers stay the same when nobody writes. The user needs the role `clusterMonitor`. Keep the numbers for step 5.

   ```bash
   mongosh --quiet "mongodb://localhost:27017" --eval "const t = db.adminCommand({ top: 1 }).totals; for (const name in t) if (name.startsWith('shop.')) print(name, t[name].writeLock.count)"
   ```

3. Delete the trial copy. This command looks first whether it talks to DocumentDB. If it does not, it deletes nothing.

   ```bash
   mongosh "mongodb://admin:<YOUR_PASSWORD>@localhost:10260/shop" --eval "if (db.hello().internal?.documentdb_versions) db.dropDatabase(); else print('This is not DocumentDB. Nothing was deleted.')"
   ```

   If you copied all databases, delete them all:

   ```bash
   mongosh "mongodb://admin:<YOUR_PASSWORD>@localhost:10260" --eval "if (db.hello().internal?.documentdb_versions) db.getMongo().getDBNames().forEach((name) => db.getSiblingDB(name).dropDatabase()); else print('This is not DocumentDB. Nothing was deleted.')"
   ```

4. Copy again, with the same commands as in the trial.
5. Compare both sides, and run the command of step 2 once more. Its numbers have to be the same as before the copy. If one is higher, something still writes to the old database, and that is missing in the new one.
6. Start the app with the new connection string.

Do not leave out step 3. A copy on top of an earlier one adds what is new, but it keeps the old values of documents that have changed, and `compare.js` finds nothing wrong.

Keep the old database until you are sure.

## Backups

Make the first one before your app writes to DocumentDB. For the whole server, with its users and settings, use `pg_basebackup`. It works while the database runs, and writes one file:

```bash
docker exec documentdb pg_basebackup -p 9712 -U documentdb -D - -Ft -X fetch --checkpoint=fast > documentdb.tar
```

To get everything back, unpack the file into a new volume and start a container with it:

```bash
docker run --rm -i -v documentdb-restored:/data --entrypoint tar ghcr.io/documentdb/documentdb/documentdb-local:latest -xf - -C /data < documentdb.tar
docker run -dt --name documentdb-restored -p 127.0.0.1:10261:10260 \
  -v documentdb-restored:/data \
  -e USERNAME='admin' -e PASSWORD='<YOUR_PASSWORD>' \
  ghcr.io/documentdb/documentdb/documentdb-local:latest
```

The other users come back with it too. The file fits images with the same version of PostgreSQL, which is 17 in this one.

For a single database, `mongodump` and `mongorestore` work as before, indexes included:

```bash
mongodump --uri="mongodb://admin:<YOUR_PASSWORD>@localhost:10260/shop" --gzip --archive=shop.gz
mongorestore --uri="mongodb://admin:<YOUR_PASSWORD>@localhost:10260" --gzip --archive=shop.gz
```

> [!WARNING]
> Do not use `pg_dump`. It ends without an error, but it leaves out the names of the collections. After `pg_restore`, your databases are not there.

Monitoring made for MongoDB shows nothing, because the counters in `serverStatus` stay at 0. The gateway [sends metrics](/docs/getting-started/docker#persistence-and-initialization) once you turn that on, and PostgreSQL has its own statistics.

## Go back

If you do not need what was written since the switch, put the old connection string back. The old database is as you left it.

To take the new documents with you, stop the app and copy in the other direction. This puts them into a new database next to the old one:

```bash
mongodump --uri="mongodb://admin:<YOUR_PASSWORD>@localhost:10260/shop" --archive | mongorestore --uri="mongodb://localhost:27017" --noIndexRestore --nsFrom="shop.*" --nsTo="shop_back.*" --archive
```

MongoDB refuses the indexes as DocumentDB writes them down, so they are made by [indexes.js](#make-the-indexes). Exchange the two addresses in its first lines:

```javascript
const from = connect(
  "mongodb://admin:<YOUR_PASSWORD>@localhost:10260/shop",
)
const to = connect("mongodb://localhost:27017/shop_back")
```

Then use `shop_back` in the connection string of your app. What you changed for DocumentDB stays changed: a capped collection comes back as an ordinary one.

## Messages you may see

After `Failed:`, `mongorestore` says that 0 documents were restored, even when some have arrived. If it stopped at a collection, [delete the copy](#go-live) and start again. If it stopped at an index, the documents are all there.

| Message | What it means | What to do |
| --- | --- | --- |
| `Cross-version dump & restore is unsupported. The restored data may be corrupted.` | DocumentDB reports itself as MongoDB 7.0.0, and your server has another version | Go on, and [compare both sides](#compare-both-sides) |
| `error creating collection shop.log: error running create command: (CommandNotSupported) Capped collections not supported yet` | The copy stopped at this collection. `clusteredIndex not supported yet`, `Time series data collections are currently not supported` and `Collation is currently not supported` are the same | See the [table](#before-you-start) |
| `Unknown $jsonSchema keyword: additionalProperties`, `Unrecognized data type alias: number` | DocumentDB does not know this word in a schema | [Make the collection first](#make-a-collection-first) |
| `error creating indexes for shop.articles: createIndex error: (CommandNotSupported) Currently only textIndexVersion 2 is supported, not 3` | All documents are there. This index and others are missing | [Make the indexes](#make-the-indexes) |
| `continuing through error: Duplicate key violation on the requested collection: Index '_id_'` | The document is there from an earlier copy, and keeps its old value | [Delete the copy](#go-live) and start again |
| `continuing through error: Document failed validation` | A document breaks the rule of its own collection and was not copied | Start again with `--bypassDocumentValidation` |
| `timeseries collection shop.weather already exists on the destination` | You made the collection first. That does not work for a time series | [Copy it on its own](#copy-a-time-series) |
| `Unable to write data to specified location shop.system.js` | The database holds stored JavaScript | Add `--nsExclude="shop.system.js"` to `mongorestore` |
| `error getting auth version of server: (CommandNotSupported) Command 'getParameter' not supported.` | The dump contains users | Add `--nsExclude="admin.*"` to `mongorestore` |
| `unable to authenticate using mechanism "SCRAM-SHA-1": (AuthenticationFailed) Authentication failed.` | `mongodump` looks for your user in the database that you copy | Add `?authSource=admin` to the old address |
| `certificate relies on legacy Common Name field, use SANs instead` | The tool cannot check the certificate that the container makes for itself | Use `tls=true&tlsInsecure=true` in the address |
| ``WARNING: ignoring unsupported URI parameter `tlsallowinvalidcertificates` `` | Drivers and `mongosh` know this option, the MongoDB tools do not | Use `tlsInsecure=true` |
| `Failed: archive writer: error writing data for collection` ... `broken pipe` | `mongodump` could not go on, because `mongorestore` had stopped | Look for the `Failed:` line of `mongorestore` above it |
| `Failed: corruption found in archive` | The pipe changed the data | [Use a file](#in-powershell) |
| `'storageEngine.enableOrderedIndex' has to be an embedded document.` | You are copying back to MongoDB without `--noIndexRestore` | See [Go back](#go-back) |
| `can't have multiple _id fields in one document` | You are copying back. DocumentDB stores the `_id` twice after an update with `$replaceWith`, and for a document with an empty timestamp | Run `db.orders.updateMany({}, { $set: { moved: 1 } })` and the same with `$unset` on DocumentDB. Then copy again |
