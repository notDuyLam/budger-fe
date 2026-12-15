// `npm run test:db:staging [file...]`: chạy file pgTAP (supabase/tests) trên Supabase STAGING, không cần Docker.
// Mỗi file tự mở `begin;` và kết thúc `rollback;`: không để lại dữ liệu, kể cả extension pgtap.
// Tự dừng nếu STAGING_DB_URL không phải staging hoặc trùng production.
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";

process.loadEnvFile(".env.staging");
const { STAGING_DB_URL: dbUrl, PRODUCTION_DB_URL: prodDb, NEXT_PUBLIC_SUPABASE_URL: url, PRODUCTION_SUPABASE_URL: prod } = process.env;
const ref = url && new URL(url).host.split(".")[0];
const prodRef = prod && new URL(prod).host.split(".")[0];
if (!dbUrl || !ref || !prodRef || ref === prodRef || !dbUrl.includes(ref) || dbUrl.includes(prodRef) || dbUrl === prodDb) {
  console.error("Dừng: STAGING_DB_URL thiếu, không chứa ref staging, hoặc trỏ vào production.");
  process.exit(1);
}

const dir = "supabase/tests";
const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().map((f) => `${dir}/${f}`);

let failed = 0;
for (const file of files) {
  const sql = readFileSync(file, "utf8");
  // Chỉ chạy file tự hoàn tác: phải mở bằng begin và đóng bằng rollback.
  const body = sql.replace(/--.*$/gm, "").trim().toLowerCase();
  // Và không có commit / end transaction ở giữa (sẽ để lại dữ liệu trên staging).
  if (!body.startsWith("begin;") || !body.endsWith("rollback;") || /^\s*(commit\b|end\s+(transaction|work)\b)/m.test(body)) {
    console.log(`SKIP ${file}: không bọc trong begin; ... rollback; hoặc có commit ở giữa`);
    failed++;
    continue;
  }
  const client = new pg.Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    const results = [].concat(await client.query(sql));
    const tap = results.flatMap((r) => (r.rows || []).map((row) => Object.values(row)[0])).filter((v) => typeof v === "string");
    const bad = tap.filter((l) => /^\s*not ok/.test(l) || /^# Looks like/.test(l));
    console.log(`${bad.length ? "FAIL" : "ok  "} ${file} (${tap.filter((l) => /^\s*ok/.test(l)).length} ok)`);
    for (const l of bad) console.log("   " + l.split("\n").join("\n   "));
    if (bad.length) failed++;
  } catch (e) {
    console.log(`FAIL ${file}: ${e.message}`);
    failed++;
    await client.query("rollback").catch(() => {});
  } finally {
    await client.end();
  }
}
process.exit(failed ? 1 : 0);
