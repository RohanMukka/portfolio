// Writes src/data/proof/reviewguard-days.json: how many genuine and fake
// reviews the YelpCHI copy in ReviewGuard's repo holds for every day it
// covers, counted from the raw file itself. The page's claims about its
// dates and its businesses come from here.
//
//   npm run data:reviewguard-days               from GitHub, at COMMIT
//   npm run data:reviewguard-days -- <file.csv>  from a copy on disk
import fs from "node:fs";
import path from "node:path";

const REPO = "RohanMukka/ReviewGuard";
const COMMIT = "88bcfb8";
const FILE = "data/raw/yelpchi.csv";
const OUT = path.resolve("src/data/proof/reviewguard-days.json");

// Fields can be quoted, with commas, doubled quotes and line breaks inside.
const parseCsv = (text) => {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') field += text[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows;
};

const local = process.argv[2];
const text = local
  ? fs.readFileSync(local, "utf8")
  : await fetch(`https://raw.githubusercontent.com/${REPO}/${COMMIT}/${FILE}`).then((res) => {
      if (!res.ok) throw new Error(`${FILE}: HTTP ${res.status}`);
      return res.text();
    });

const [head, ...rows] = parseCsv(text);
const at = Object.fromEntries(["product_id", "label", "date"].map((name) => [name, head.indexOf(name)]));
if (Object.values(at).includes(-1)) throw new Error(`unexpected columns: ${head}`);

const byDay = new Map();
const byBusiness = new Map();
const count = (map, key, fake) => {
  const n = map.get(key) ?? [0, 0];
  n[fake ? 1 : 0]++;
  map.set(key, n);
};
for (const row of rows) {
  const label = row[at.label];
  const day = row[at.date].slice(0, 10);
  if (!/^[01]$/.test(label) || !/^\d{4}-\d\d-\d\d$/.test(day)) throw new Error(`unreadable row: ${row}`);
  count(byDay, day, label === "1");
  count(byBusiness, row[at.product_id], label === "1");
}

// Every calendar day from the first to the last, including empty ones.
const DAY = 86_400_000;
const first = [...byDay.keys()].sort()[0];
const last = [...byDay.keys()].sort().at(-1);
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const days = [];
for (let ms = Date.parse(first); ms <= Date.parse(last); ms += DAY) days.push(iso(ms));
const genuine = days.map((d) => byDay.get(d)?.[0] ?? 0);
const fake = days.map((d) => byDay.get(d)?.[1] ?? 0);

// The longest run of days in a row without one fake review.
let clean = { from: 0, to: -1 };
for (let i = 0, start = 0; i < days.length; i++) {
  if (fake[i] > 0) start = i + 1;
  else if (i - start > clean.to - clean.from) clean = { from: start, to: i };
}
const sum = (list, from = 0, to = list.length - 1) => list.slice(from, to + 1).reduce((a, b) => a + b, 0);
const businesses = [...byBusiness.values()];

const data = {
  source: `https://github.com/${REPO}/blob/${COMMIT}/${FILE}`,
  first,
  last,
  reviews: rows.length,
  fakes: sum(fake),
  clean: {
    first: days[clean.from],
    last: days[clean.to],
    from: clean.from,
    days: clean.to - clean.from + 1,
    reviews: sum(genuine, clean.from, clean.to),
  },
  before: { reviews: sum(genuine, 0, clean.from - 1) + sum(fake, 0, clean.from - 1), fakes: sum(fake, 0, clean.from - 1) },
  after: { reviews: sum(genuine, clean.to + 1) + sum(fake, clean.to + 1), fakes: sum(fake, clean.to + 1) },
  businesses: {
    all: businesses.length,
    noFakes: businesses.filter(([, f]) => f === 0).length,
    onlyFakes: businesses.filter(([g]) => g === 0).length,
  },
  genuine,
  fake,
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(data) + "\n");
const { genuine: _g, fake: _f, ...shown } = data;
console.log(shown);
