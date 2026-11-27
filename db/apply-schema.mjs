// Applies db/schema.sql using the direct (unpooled) connection, as Neon recommends for schema changes.
import fs from "node:fs";
import pg from "pg";

const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) throw new Error("Missing environment variable DATABASE_URL_UNPOOLED");
const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query(fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
const { rows } = await client.query("select table_name from information_schema.tables where table_schema = 'public' order by 1");
console.log("schema applied; tables:", rows.map((r) => r.table_name).join(", "));
await client.end();
