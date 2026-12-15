// Fastest Nested JSON Flattener to Dotted CSV
// JSON.parse does the decoding; each row is flattened in one walk into a
// flat [columnIndex, value, ...] array while column names are registered
// in a prototype-less object (so __proto__/constructor keys are ordinary).
// Columns are then sorted with JavaScript's default string order, old
// indices are remapped to sorted positions, and rows are emitted either
// dense (holey array + join) or sparse (sorted pairs + comma runs),
// whichever suits the table shape. Output is flushed in ~64 KiB pieces.

import { readFileSync, readdirSync, openSync, writeSync, closeSync, mkdirSync } from 'node:fs';

const NEED_QUOTE = /[",\r\n]/;
const QUOTES = /"/g;
// Flush threshold for the output buffer: large enough that write calls
// stay rare, small enough that the buffer never holds a whole table.
const FLUSH_SIZE = 65536;

// Quote a field exactly when it holds a comma, quote, LF or CR; double
// any inner quotes. The indexOf guard skips the replace scan entirely
// for the common comma/newline-only case.
function cellText(s) {
  if (!NEED_QUOTE.test(s)) return s;
  return s.indexOf('"') < 0 ? '"' + s + '"' : '"' + s.replace(QUOTES, '""') + '"';
}

function solve(text, fd) {
  const rows = JSON.parse(text);
  const colIndex = Object.create(null);
  const colNames = [];
  const rowData = new Array(rows.length);

  function walk(obj, prefix, out) {
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = obj[k];
      const name = prefix + k;
      let value;
      if (v !== null && typeof v === 'object') {
        if (!Array.isArray(v)) {
          walk(v, name + '.', out);
          continue;
        }
        value = cellText(JSON.stringify(v));
      } else if (typeof v === 'string') {
        value = cellText(v);
      } else {
        // number / boolean keep their raw form (join and += render them
        // exactly as JSON.stringify would); null is an empty cell that
        // still names its column.
        value = v === null ? '' : v;
      }
      let idx = colIndex[name];
      if (idx === undefined) {
        idx = colNames.length;
        colIndex[name] = idx;
        colNames.push(name);
      }
      out.push(idx, value);
    }
  }

  for (let r = 0; r < rows.length; r++) {
    const out = [];
    walk(rows[r], '', out);
    rowData[r] = out;
  }

  // Default sort: UTF-16 code-unit order over the whole dotted name.
  const sorted = colNames.slice().sort();
  const ncols = sorted.length;
  const remap = new Int32Array(ncols);
  for (let i = 0; i < ncols; i++) remap[colIndex[sorted[i]]] = i;

  let buf = sorted.map(cellText).join(',') + '\n';

  for (let r = 0; r < rowData.length; r++) {
    const out = rowData[r];
    const cells = out.length >> 1;
    let line;
    if (cells <= 40 && cells * 4 < ncols) {
      // Sparse row: sort its few pairs by sorted position (insertion
      // sort, no comparator calls) and fill the gaps with comma runs.
      for (let j = 0; j < out.length; j += 2) out[j] = remap[out[j]];
      for (let i = 2; i < out.length; i += 2) {
        const idx = out[i];
        const val = out[i + 1];
        let j = i - 2;
        while (j >= 0 && out[j] > idx) {
          out[j + 2] = out[j];
          out[j + 3] = out[j + 1];
          j -= 2;
        }
        out[j + 2] = idx;
        out[j + 3] = val;
      }
      if (cells === 0) {
        line = ','.repeat(ncols - 1);
      } else {
        let s = ','.repeat(out[0]) + out[1];
        let prev = out[0];
        for (let j = 2; j < out.length; j += 2) {
          s += ','.repeat(out[j] - prev) + out[j + 1];
          prev = out[j];
        }
        line = s + ','.repeat(ncols - 1 - prev);
      }
    } else if (ncols === 0) {
      line = '';
    } else {
      // Dense row: holes join as empty cells, so no fill is needed.
      const arr = new Array(ncols);
      for (let j = 0; j < out.length; j += 2) arr[remap[out[j]]] = out[j + 1];
      line = arr.join(',');
    }
    buf += line;
    buf += '\n';
    // Emit in FLUSH_SIZE pieces (see above); the remainder, if any,
    // is written once after the loop, so no row is ever split here.
    if (buf.length >= FLUSH_SIZE) {
      if (fd === 1) process.stdout.write(buf);
      else writeSync(fd, buf);
      buf = '';
    }
  }
  if (buf.length > 0) {
    if (fd === 1) process.stdout.write(buf);
    else writeSync(fd, buf);
  }
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

let names = [];
try {
  names = readdirSync(inDir).filter((n) => n.endsWith('.in'));
} catch {
  names = [];
}

if (names.length === 0) {
  // No input files: stdin -> stdout (the public sample check pipes here).
  const text = readFileSync(0, 'utf8');
  solve(text === '' ? '[]' : text, 1);
} else {
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    const text = readFileSync(inDir + '/' + name, 'utf8');
    const outPath = outDir + '/' + name.slice(0, -3) + '.out';
    let fd;
    try {
      fd = openSync(outPath, 'w');
    } catch {
      mkdirSync(outDir, { recursive: true });
      fd = openSync(outPath, 'w');
    }
    solve(text, fd);
    closeSync(fd);
  }
}
