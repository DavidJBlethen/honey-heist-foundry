// Turns positioned text runs (see extract.mjs) into a rulebook: journal pages made of headings,
// paragraphs and tables, plus the tables themselves ready to become RollTables.
// It knows nothing about any particular game. It reads layout only:
//   - the font with the most text is the body font;
//   - a body-font line starting "N:" is a numbered entry, and entries that count up together
//     (down a column, across a row, or on into the next column) form one table;
//   - a line in another font, or larger than body text, is a heading;
//   - everything else is a paragraph, read column by column.
// Nothing here touches Foundry.

const ENTRY = /^(\d{1,2})\s*:\s*(\S.*)$/;

/**
 * @typedef {object} Rulebook
 * @property {{name: string|null, blocks: Block[]}[]} pages
 * @property {Table[]} tables
 *
 * @typedef {{type: "heading", level: 2|3, text: string}
 *   | {type: "paragraph", parts: {text: string, strong: boolean}[]}
 *   | {type: "table", key: string}} Block
 *
 * @typedef {object} Table
 * @property {string} key           Stable id built from the title, for re-imports
 * @property {string|null} name     Heading above the table, if one was found
 * @property {number|null} part     1, 2, ... when several tables share one heading
 * @property {string} description   Smaller text between the heading and the first entry
 * @property {string} formula       e.g. "1d6"
 * @property {string[]} results     Entry text, in order from 1
 */

/**
 * @param {{width: number, height: number, runs: import("./extract.mjs").TextRun[]}[]} pages
 * @returns {Rulebook}
 */
export function parseRulebook(pages) {
  const body = bodyStyle(pages);
  const tables = [];
  const parsedPages = pages.map((page, index) => {
    const segments = buildSegments(page.runs, body);
    for (const segment of segments) segment.page = index;
    return { page, segments };
  });

  for (const { segments } of parsedPages) {
    for (const s of segments) classify(s, body);
    mergeHeadingLines(segments);
  }

  for (const { page, segments } of parsedPages) {
    for (const table of findTables(segments.filter(s => !s.merged), page, body)) tables.push(table);
  }
  nameTables(tables);

  const seen = new Set();
  const repeated = repeatedHeadings(parsedPages);
  const result = parsedPages.map(({ segments }) => {
    const live = segments.filter(s => !s.merged);
    const name = pageName(live, body, repeated);
    // Drop the page's own title and anything an earlier page already said (running headers).
    const fresh = live.filter(s => {
      if (s.table) return true;
      const key = normalize(s.text);
      const skip = seen.has(key) || (name && cleanTitle(s.text) === name);
      return !skip;
    });
    for (const s of fresh) if (!s.table) seen.add(normalize(s.text));
    const units = readingOrder(buildUnits(fresh, body), body.size);
    return { name, blocks: units.map(unit => unit.block) };
  });

  return {
    pages: result,
    tables: tables.map(({ key, name, part, description, results }) => ({
      key, name, part: part ?? null, description, formula: `1d${results.length}`, results
    }))
  };
}

/* -------------------------------------------- */
/*  Fonts                                       */
/* -------------------------------------------- */

/** The font and size used for the most characters. */
function bodyStyle(pages) {
  const fonts = new Map();
  const sizes = new Map();
  for (const { runs } of pages) {
    for (const run of runs) {
      const n = run.text.replace(/\s/g, "").length;
      fonts.set(run.font, (fonts.get(run.font) ?? 0) + n);
      const size = Math.round(run.size * 2) / 2;
      sizes.set(size, (sizes.get(size) ?? 0) + n);
    }
  }
  const top = map => [...map].sort((a, b) => b[1] - a[1])[0]?.[0];
  return { font: top(fonts) ?? "", size: top(sizes) ?? 11 };
}

/* -------------------------------------------- */
/*  Lines                                       */
/* -------------------------------------------- */

/**
 * Join runs that sit on one baseline into segments. A wide gap, or a run that starts a numbered
 * entry, starts a new segment, so side-by-side columns stay apart.
 */
function buildSegments(runs, body) {
  const sorted = runs
    .map(r => ({ ...r, text: r.text.replace(/\s+/g, " ") }))
    .filter(r => r.text.trim())
    .sort((a, b) => (b.y - a.y) || (a.x0 - b.x0));

  const lines = [];
  for (const run of sorted) {
    const line = lines.find(l => Math.abs(l.y - run.y) <= 0.35 * Math.max(l.size, run.size, body.size * 0.8));
    if (line) line.runs.push(run);
    else lines.push({ y: run.y, size: run.size, runs: [run] });
  }

  const segments = [];
  for (const line of lines) {
    line.runs.sort((a, b) => a.x0 - b.x0);
    let current = null;
    for (const run of line.runs) {
      const em = Math.max(run.size, body.size);
      const gap = current ? run.x0 - current.x1 : Infinity;
      const startsEntry = ENTRY.test(run.text.trim()) && run.font === body.font;
      const sizeJump = current && Math.max(run.size, current.size) / Math.min(run.size, current.size) > 1.4;
      const joins = current && !startsEntry && gap < (sizeJump ? 0.6 : 1.5) * em;
      if (joins) {
        const needsSpace = gap > 0.12 * em && !current.text.endsWith(" ") && !/^[\s:;,.!?)\]}”’]/.test(run.text);
        current.parts.push({ text: (needsSpace ? " " : "") + run.text, font: run.font, size: run.size });
        current.text += (needsSpace ? " " : "") + run.text;
        current.x1 = Math.max(current.x1, run.x1);
        current.size = Math.max(current.size, run.size);
      } else {
        current = {
          text: run.text, x0: run.x0, x1: run.x1, y: line.y, size: run.size,
          parts: [{ text: run.text, font: run.font, size: run.size }]
        };
        segments.push(current);
      }
    }
  }

  for (const s of segments) {
    s.text = s.text.trim();
    const weight = new Map();
    for (const p of s.parts) weight.set(p.font, (weight.get(p.font) ?? 0) + p.text.trim().length);
    s.font = [...weight].sort((a, b) => b[1] - a[1])[0][0];
  }
  return segments.flatMap(s => splitPackedEntries(s, body));
}

/**
 * "1: Red 2: Blue 3: Green" can arrive as one run. Split it where the next number follows on,
 * placing each piece by its share of the characters.
 */
function splitPackedEntries(segment, body) {
  const first = ENTRY.exec(segment.text);
  if (!first || segment.font !== body.font) return [segment];
  const cuts = [];
  let expected = Number(first[1]) + 1;
  for (const m of segment.text.matchAll(/\s(\d{1,2})\s*:\s+(?=\S)/g)) {
    if (Number(m[1]) !== expected) continue;
    cuts.push(m.index + 1);
    expected++;
  }
  if (!cuts.length) return [segment];
  const bounds = [0, ...cuts, segment.text.length];
  const perChar = (segment.x1 - segment.x0) / segment.text.length;
  return bounds.slice(0, -1).map((start, i) => {
    const text = segment.text.slice(start, bounds[i + 1]).trim();
    return {
      ...segment,
      text,
      x0: segment.x0 + start * perChar,
      x1: segment.x0 + bounds[i + 1] * perChar,
      parts: [{ text, font: segment.font, size: segment.size }]
    };
  });
}

/* -------------------------------------------- */
/*  Classification                              */
/* -------------------------------------------- */

function classify(segment, body) {
  const match = segment.font === body.font ? ENTRY.exec(segment.text) : null;
  if (match) {
    segment.kind = "entry";
    segment.number = Number(match[1]);
    segment.entry = match[2].trim();
    return;
  }
  const letters = segment.text.replace(/[^A-Za-z]/g, "");
  const shouting = letters.length > 2 && letters === letters.toUpperCase();
  const otherFont = segment.parts.every(p => p.font !== body.font || !p.text.trim());
  const larger = segment.size > body.size * 1.1;
  const big = segment.size >= body.size * 0.95;
  // Headings are short and don't end like a sentence ("..." is fine: "Meanwhile...").
  const words = segment.text.split(/\s+/).length;
  const sentence = words > 12 || (words > 4 && /[^.][.!?]["”’)]?$/.test(segment.text));
  if ((otherFont || larger || shouting) && big && !sentence) segment.kind = "heading";
  else if (otherFont || shouting) segment.kind = "note";
  else segment.kind = "text";
}

/**
 * A heading that wraps onto a second line becomes one heading. A stack of three or more lines, or
 * one that adds up to a long sentence, is a paragraph set in another font, not a heading.
 */
function mergeHeadingLines(segments) {
  const headings = segments.filter(s => s.kind === "heading").sort((a, b) => b.y - a.y);
  const follows = (above, below) => {
    const drop = above.y - below.y;
    return below.font === above.font && Math.abs(below.size - above.size) < 0.5
      && below.x0 >= above.x0 - above.size && below.x0 <= above.x0 + 2 * above.size
      && drop > 0.6 * above.size && drop < 1.8 * above.size;
  };
  const claimed = new Set();
  for (const first of headings) {
    if (claimed.has(first)) continue;
    const stack = [first];
    for (;;) {
      const next = headings.find(h => !claimed.has(h) && !stack.includes(h) && follows(stack.at(-1), h));
      if (!next) break;
      stack.push(next);
    }
    for (const s of stack) claimed.add(s);
    const text = stack.map(s => s.text).join(" ");
    if (stack.length >= 3 || text.split(/\s+/).length > 12) {
      for (const s of stack) s.kind = "text";
      continue;
    }
    for (const next of stack.slice(1)) {
      first.text += ` ${next.text}`;
      first.x1 = Math.max(first.x1, next.x1);
      first.bottom = next.y;
      next.merged = true;
    }
  }
}

/* -------------------------------------------- */
/*  Tables                                      */
/* -------------------------------------------- */

function findTables(segments, page, body) {
  const entries = segments.filter(s => s.kind === "entry").sort((a, b) => (b.y - a.y) || (a.x0 - b.x0));
  const headings = segments.filter(s => s.kind === "heading");
  const reach = Math.max(page.width * 0.4, body.size * 12);
  const tables = [];

  // A table doesn't run on past a heading: "6: ..." in one table won't continue at "7: ..." in the
  // next one down.
  const headingBetween = (a, b) => headings.some(h => {
    const top = Math.max(a.y, b.y);
    const bottom = Math.min(a.y, b.y);
    const left = Math.min(a.x0, b.x0);
    const right = Math.max(a.x0, b.x0);
    return h.y < top && h.y > bottom && h.x1 >= left && h.x0 <= right + body.size;
  });

  for (const start of entries) {
    if (start.used || start.number !== 1) continue;
    const chain = [start];
    start.used = true;
    for (;;) {
      const last = chain.at(-1);
      let best = null;
      let bestDistance = reach;
      for (const candidate of entries) {
        if (candidate.used || candidate.number !== last.number + 1 || headingBetween(last, candidate)) continue;
        const distance = Math.hypot(candidate.x0 - last.x0, candidate.y - last.y);
        if (distance < bestDistance) { best = candidate; bestDistance = distance; }
      }
      if (!best) break;
      best.used = true;
      chain.push(best);
    }
    if (chain.length < 2) {
      start.used = false;
      continue;
    }
    tables.push(describeTable(chain, segments, body));
  }

  for (const s of entries) if (!s.used) s.kind = "text";
  return tables;
}

/** Find the heading above a run of entries, and any small print in between. */
function describeTable(chain, segments, body) {
  const first = chain[0];

  // Text a little to the right of an entry on its line belongs to it: "1: Wolf    (Howl)".
  // Not if it's one line of a paragraph in the next column: that has lines above or below it at
  // the same indent that don't sit beside any entry.
  const onEntryLine = s => chain.some(e => Math.abs(e.y - s.y) <= 0.35 * body.size);
  const inParagraph = t => segments.some(s => s !== t && !s.table && s.kind !== "entry"
    && Math.abs(s.x0 - t.x0) < 2 && Math.abs(s.y - t.y) < 1.8 * body.size && !onEntryLine(s));
  for (const entry of chain) {
    const trailers = segments
      .filter(s => !s.table && !s.used && (s.kind === "text" || s.kind === "note")
        && Math.abs(s.y - entry.y) <= 0.35 * body.size
        && s.x0 > entry.x0 && s.x0 - entry.x1 < 4 * body.size)
      .sort((a, b) => a.x0 - b.x0);
    for (const t of trailers) {
      if (inParagraph(t)) continue;
      if (segments.some(s => s.kind === "entry" && s !== entry && Math.abs(s.y - entry.y) <= 0.35 * body.size
        && s.x0 > entry.x0 && s.x0 < t.x0)) continue;
      entry.entry = `${entry.entry} ${t.text}`;
      entry.x1 = Math.max(entry.x1, t.x1);
      t.used = true;
      t.trailer = entry;
    }
  }
  const left = Math.min(...chain.map(s => s.x0));
  const right = Math.max(...chain.map(s => s.x1));
  const top = Math.max(...chain.map(s => s.y));
  const overlaps = s => s.x0 - body.size <= left && left <= s.x1 + body.size;
  const above = s => s.x1 >= left && s.x0 <= right;

  let title = null;
  for (const s of segments) {
    if (s.kind !== "heading" || s.y <= top || s.y - top > body.size * 9 || !overlaps(s)) continue;
    if (!title || s.y < title.y) title = s;
  }

  const floor = title ? (title.bottom ?? title.y) : top + body.size * 3;
  const notes = segments
    .filter(s => s !== title && !s.used && !s.table && s.kind !== "entry" && s.y > top && s.y < floor
      && above(s) && (title || s.kind === "note"))
    .sort((a, b) => b.y - a.y);

  const trailers = segments.filter(s => chain.includes(s.trailer));
  const table = {
    title: title ? cleanTitle(title.text) : null,
    description: notes.map(s => s.text).join(" "),
    results: chain.map(s => s.entry),
    members: [title, ...notes, ...chain, ...trailers].filter(Boolean)
  };
  // A heading shared by two side-by-side tables stays with the first, so they're read in order.
  for (const member of table.members) member.table ??= table;
  return table;
}

/** Give each table its name and key; repeated headings become "Name (1)", "Name (2)". */
function nameTables(tables) {
  const counts = new Map();
  for (const t of tables) if (t.title) counts.set(t.title, (counts.get(t.title) ?? 0) + 1);
  const seen = new Map();
  const keys = new Set();
  tables.forEach((t, i) => {
    let name = t.title;
    if (name && counts.get(name) > 1) {
      const n = (seen.get(name) ?? 0) + 1;
      seen.set(name, n);
      t.part = n;
    }
    t.name = name;
    let key = slug(name ?? `table-${i + 1}`) + (t.part ? `-${t.part}` : "");
    while (keys.has(key)) key += "-x";
    keys.add(key);
    t.key = key;
  });
}

/* -------------------------------------------- */
/*  Blocks                                      */
/* -------------------------------------------- */

/**
 * Group a page's segments into units, each becoming one block: a heading, a paragraph (lines
 * stacked in one column), or a table (its heading, small print, entries).
 */
function buildUnits(segments, body) {
  const units = [];
  const boxOf = list => ({
    left: Math.min(...list.map(s => s.x0)),
    right: Math.max(...list.map(s => s.x1)),
    top: Math.max(...list.map(s => s.y + 0.8 * s.size)),
    bottom: Math.min(...list.map(s => (s.bottom ?? s.y) - 0.25 * s.size))
  });

  const tables = new Map();
  for (const s of segments) {
    if (!s.table) continue;
    if (!tables.has(s.table)) tables.set(s.table, []);
    tables.get(s.table).push(s);
  }
  for (const [table, members] of tables) {
    units.push({ ...boxOf(members), block: { type: "table", key: table.key } });
  }

  for (const s of segments) {
    if (s.table || s.kind !== "heading") continue;
    const level = s.size >= body.size * 1.3 ? 2 : 3;
    units.push({ ...boxOf([s]), block: { type: "heading", level, text: cleanTitle(s.text) } });
  }

  const paragraphs = [];
  const lines = segments.filter(s => !s.table && s.kind !== "heading").sort((a, b) => (b.y - a.y) || (a.x0 - b.x0));
  for (const line of lines) {
    const hasBody = line.parts.some(p => p.font === body.font && /\w/.test(p.text));
    const parts = line.parts.map(p => ({ text: p.text, strong: hasBody && p.font !== body.font && /\w/.test(p.text) }));
    const leadIn = parts[0]?.strong;
    const em = Math.max(line.size, body.size);
    let into = null;
    if (!leadIn) {
      for (const p of paragraphs) {
        const last = p.lines.at(-1);
        const drop = last.y - line.y;
        const under = line.x0 >= p.left - 2 * em && line.x0 <= last.x1 && line.x1 > p.left;
        if (drop > 0.5 * em && drop < 1.8 * em && under && (!into || last.y < into.lines.at(-1).y)) into = p;
      }
    }
    if (into) {
      const tail = into.parts.at(-1);
      if (/-$/.test(tail.text.trim())) tail.text = tail.text.trimEnd();
      else parts[0] = { ...parts[0], text: ` ${parts[0].text.trimStart()}` };
      into.parts.push(...parts);
      into.lines.push(line);
    } else {
      paragraphs.push({ left: line.x0, lines: [line], parts });
    }
  }
  for (const p of paragraphs) {
    units.push({ ...boxOf(p.lines), block: { type: "paragraph", parts: mergeParts(p.parts) } });
  }
  return units;
}

/** Join neighbouring parts with the same emphasis, and tidy spacing. */
function mergeParts(parts) {
  const merged = [];
  for (const part of parts) {
    const last = merged.at(-1);
    if (last && last.strong === part.strong) last.text += part.text;
    else merged.push({ ...part });
  }
  for (const part of merged) part.text = part.text.replace(/\s+/g, " ");
  // Keep spaces outside the emphasis: "If your <strong>Bear</strong> stat", not "<strong> Bear</strong>".
  merged.forEach((part, i) => {
    if (!part.strong) return;
    if (i > 0 && part.text.startsWith(" ")) {
      merged[i - 1].text = `${merged[i - 1].text.trimEnd()} `;
      part.text = part.text.trimStart();
    }
    if (i < merged.length - 1 && part.text.endsWith(" ")) {
      merged[i + 1].text = ` ${merged[i + 1].text.trimStart()}`;
      part.text = part.text.trimEnd();
    }
  });
  if (merged.length) {
    merged[0].text = merged[0].text.trimStart();
    merged.at(-1).text = merged.at(-1).text.trimEnd();
  }
  return merged.filter(p => p.text);
}

/* -------------------------------------------- */
/*  Reading order                               */
/* -------------------------------------------- */

/**
 * Recursive XY-cut over units: split at the widest empty strip, vertical (columns, read left to
 * right) or horizontal (bands, read top to bottom), whichever is wider.
 */
function readingOrder(units, bodySize) {
  if (units.length <= 1) return units;
  const minGap = 0.5 * bodySize;
  const columns = splitAt(units, u => u.left, u => u.right, minGap);
  const bands = splitAt(units, u => -u.top, u => -u.bottom, minGap);
  const split = columns && (!bands || columns.gap >= bands.gap) ? columns : bands;
  if (split) return split.groups.flatMap(group => readingOrder(group, bodySize));
  return [...units].sort((a, b) => (b.top - a.top) || (a.left - b.left));
}

/** Split boxes in two at the widest gap along one axis, or return null if there is none. */
function splitAt(boxes, start, end, minGap) {
  const sorted = [...boxes].sort((a, b) => start(a) - start(b));
  let reach = end(sorted[0]);
  let best = null;
  for (let i = 1; i < sorted.length; i++) {
    const gap = start(sorted[i]) - reach;
    if (gap >= minGap && (!best || gap > best.gap)) best = { gap, index: i };
    reach = Math.max(reach, end(sorted[i]));
  }
  if (!best) return null;
  return { gap: best.gap, groups: [sorted.slice(0, best.index), sorted.slice(best.index)] };
}

/* -------------------------------------------- */
/*  Page names                                  */
/* -------------------------------------------- */

/** Headings that appear on more than one page, like a running header. */
function repeatedHeadings(parsedPages) {
  const pagesWith = new Map();
  for (const { segments } of parsedPages) {
    for (const text of new Set(segments.map(s => normalize(s.text)))) {
      pagesWith.set(text, (pagesWith.get(text) ?? 0) + 1);
    }
  }
  return new Set([...pagesWith].filter(([, n]) => n > 1).map(([text]) => text));
}

/** The page's own title: its biggest heading that no other page shares. */
function pageName(segments, body, repeated) {
  const candidates = segments
    .filter(s => s.kind === "heading" && !s.table && s.size >= body.size * 1.8 && !repeated.has(normalize(s.text)))
    .sort((a, b) => b.size - a.size);
  return candidates.length ? cleanTitle(candidates[0].text) : null;
}

/* -------------------------------------------- */
/*  Text helpers                                */
/* -------------------------------------------- */

const normalize = text => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Tidy a heading: "1 : CHARACTER" -> "1: Character", drop a trailing colon or comma. */
export function cleanTitle(text) {
  let t = text.replace(/\s+/g, " ").replace(/\s+([:,.!?])/g, "$1").trim().replace(/[\s:,;–—-]+$/, "");
  const letters = t.replace(/[^A-Za-z]/g, "");
  if (letters && (letters === letters.toUpperCase() || letters === letters.toLowerCase())) {
    t = t.toLowerCase();
  }
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function slug(text) {
  return text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "table";
}
