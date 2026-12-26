import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { idOf } from "../src/lib/identity";
import {
  encode,
  MARKER,
  markerOf,
  normalize,
  shift,
  unfold,
} from "../src/lib/phase";

// Your journal stays under local/, which git ignores; --demo works on the public sample instead.
const demo = process.argv.includes("--demo");
const SOURCE = demo ? "demo" : "local/diario";
const DEST = demo ? "src/data/texture.json" : "local/texture.json";

type Stratum = { id: string; phase: string; grain: string };
type LegacyStratum = { file: string; salt: string; cipher: string };
type Earlier = { sal: string; trama: string };

const USAGE =
  'Usage: npm run weave -- <file.md> "<phrase>" [--new | --check] [--demo]';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

let tracked = "";
try {
  tracked = execFileSync("git", ["ls-files", "local"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
} catch {
  /* not a git repo yet */
}
if (tracked.trim())
  fail(
    `git is tracking files under local/. Do not push:\n${tracked}\nRemove them with: git rm -r --cached local`,
  );

const args = process.argv.slice(2);
const newPhrase = args.includes("--new");
const check = args.includes("--check");
const rest = args.filter((a) => !["--new", "--check", "--demo"].includes(a));
const [givenFile, phrase = ""] = rest;
if (!givenFile || !phrase || rest.length !== 2) fail(USAGE);

const file = givenFile.replace(/^.*\//, "");
if (!existsSync(join(SOURCE, file)) || !file.endsWith(".md")) {
  const available = readdirSync(SOURCE)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .join(", ");
  fail(`No such entry: ${givenFile}. Available: ${available}`);
}

const id = idOf(file);
const nameOf = (key: string) =>
  readdirSync(SOURCE).find((f) => idOf(f) === key) ?? key;
let strata: Stratum[] = [];
try {
  const data = JSON.parse(readFileSync(DEST, "utf8")) as
    Stratum[] | LegacyStratum[] | Earlier;
  strata = Array.isArray(data)
    ? data.map((row) => {
        const r = row as Partial<Stratum & LegacyStratum>;
        return {
          id: r.id ?? (r.file ? idOf(r.file) : "root"),
          phase: r.phase ?? r.salt ?? "",
          grain: r.grain ?? r.cipher ?? "",
        };
      })
    : [{ id: "root", phase: data.sal, grain: data.trama }];
} catch {
  /* first run */
}

// Check mode: verifies a phrase against the woven stratum without changing anything.
if (check) {
  const entry = strata.find((s) => s.id === id);
  if (!entry)
    fail(
      `No woven entry for ${file}. Run: npm run weave -- ${file} "<phrase>"`,
    );
  const opened = await shift(entry.grain, phrase, entry.phase, -1);
  console.log(
    markerOf(opened) !== null
      ? `Match: this phrase unlocks ${file}.`
      : `No match for ${file}.`,
  );
  process.exit(0);
}

if (normalize(phrase).length < 10)
  fail("Too short: use 5 or 6 random words (minimum 20 characters).");

const prev = strata.find((s) => s.id === id);
if (prev && !newPhrase) {
  const opened = await shift(prev.grain, phrase, prev.phase, -1);
  if (markerOf(opened) === null)
    fail(
      `Phrase does not match the previous one for ${file}. To change it on purpose: ${USAGE} --new`,
    );
}

// A phrase must not unlock any other entry.
for (const other of strata) {
  if (other.id === id) continue;
  const opened = await shift(other.grain, phrase, other.phase, -1);
  if (markerOf(opened) !== null)
    fail(
      `That phrase already unlocks ${nameOf(other.id)}. Use a different one.`,
    );
}

const original = readFileSync(join(SOURCE, file), "utf8")
  .trim()
  .normalize("NFC")
  .replace(/\r\n?/g, "\n")
  .replace(/\t/g, "    ");

// Padding hides the exact length, and a fresh phase on every run is required.
const content = MARKER + encode(original);
const padded = content.padEnd(
  Math.ceil((content.length + 1) / 2000) * 2000,
  " ",
);
const phase = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString(
  "hex",
);
const grain = await shift(padded, phrase, phase, 1);

if (unfold(await shift(grain, phrase, phase, -1)) !== MARKER + original)
  fail("Verification failed; nothing was written.");

const updated = [
  ...strata.filter((s) => s.id !== id),
  { id, phase, grain },
].sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(DEST, JSON.stringify(updated, null, 2) + "\n");
console.log(
  `Done: ${file} (${updated.length} entr${updated.length === 1 ? "y" : "ies"} in ${DEST})`,
);
