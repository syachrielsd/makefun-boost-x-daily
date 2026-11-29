// boost-x-daily-20261129-0000 entry program.
//
// The entry itself is up to four posts on X, each quoting or directly
// replying to a different one of @makefunai's newest posts. This program has
// exactly one job: take POSTS.json, the list of those posts' addresses that
// sits beside this file in the repository, check that the list is the shape
// the house accepts, and copy it into the output directory the grader names.
//
// Standard library only, no network. Runs on Node 22+ (runs .ts as-is).

import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The repository is wherever this file lives; never trust the caller's
// working directory. MAKEFUN_BOT_DIR overrides when the harness sets it.
const repoDir =
  process.env.MAKEFUN_BOT_DIR ?? dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const postsPath = join(repoDir, "POSTS.json");
if (!existsSync(postsPath)) {
  fail(`POSTS.json not found in repository dir: ${repoDir}`);
}

const rawText = readFileSync(postsPath, "utf8");
// The scorer caps the hand-in file at 16384 bytes; fail here with a clear
// message rather than at the gate.
if (Buffer.byteLength(rawText, "utf8") > 16384) {
  fail(`POSTS.json is over the 16384-byte cap: ${Buffer.byteLength(rawText, "utf8")} bytes`);
}

let parsed: unknown;
try {
  parsed = JSON.parse(rawText);
} catch (err) {
  fail(`POSTS.json is not valid JSON: ${(err as Error).message}`);
}

// The single-object form {"url": "..."} is refused by the house even for one
// post; name that mistake directly so a hand edit is easy to mend.
if (
  parsed !== null &&
  typeof parsed === "object" &&
  !Array.isArray((parsed as { posts?: unknown }).posts) &&
  typeof (parsed as { url?: unknown }).url === "string"
) {
  fail(
    `POSTS.json uses the {"url": ...} form; write the list form instead: {"posts": ["<address>", ...]}`,
  );
}

// The count is as written: a list of more than 4 items is refused even where
// some of them repeat, so the length check runs on the raw list, before the
// dedupe below.
const posts = (parsed as { posts?: unknown }).posts;
if (!Array.isArray(posts) || posts.length < 1 || posts.length > 4) {
  fail(
    `POSTS.json must hold a "posts" list of 1 to 4 addresses for this bounty`,
  );
}

// An X post address: x.com or twitter.com (www. or mobile. allowed), then
// <handle>/status/<id> or /i/web/status/<id>, the id digits only; a query or
// fragment after it is read past.
const addressRe =
  /^https:\/\/(www\.|mobile\.)?(x\.com|twitter\.com)\/(?:[^/]+\/status|i\/web\/status)\/(\d+)\/?([?#].*)?$/;

// The house reads a post named twice, in any form of its address, only once,
// so dedupe by post id and hand in the clean list, first form winning.
const seen = new Set<string>();
const clean: string[] = [];
for (const item of posts) {
  const match = typeof item === "string" ? addressRe.exec(item) : null;
  if (!match) {
    fail(`Not an X post address: ${String(item)}`);
  }
  if (!seen.has(match[3])) {
    seen.add(match[3]);
    clean.push(item as string);
  }
}

mkdirSync(outDir, { recursive: true });
const target = join(outDir, "POSTS.json");
// Write to a sibling temp file and rename, so the output is never seen
// half-copied.
const tmp = join(outDir, ".POSTS.json.tmp");
writeFileSync(tmp, JSON.stringify({ posts: clean }, null, 2) + "\n");
renameSync(tmp, target);
console.log(
  `Copied ${clean.length} post address(es) to ${target}: ${[...seen].join(", ")}`,
);
