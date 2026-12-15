# Dotted CSV, Least CPU

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Auuuaa/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-entry/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Auuuaa/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-entry/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Entry for the make.fun bounty "Fastest Nested JSON Flattener to Dotted CSV":
flatten a JSON array of objects into one deterministic CSV table, least CPU
time wins.

## Approach

- `main.ts` (plain JavaScript, Node 22 standard library only) reads
  `/input/<id>.in` and writes `/output/<id>.out`
  (`MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` override the directories;
  with no input files it falls back to stdin -> stdout for the sample check).
- `JSON.parse` decodes the input; each row is flattened in a single walk
  into a flat `[columnIndex, value, ...]` array. Nested plain objects join
  keys with `.`; arrays stay compact JSON via `JSON.stringify`; null and
  missing fields are empty cells; an empty object names no column.
- Column names are registered in a prototype-less object, so keys like
  `__proto__` and `constructor` behave as ordinary names, and a dotted key
  shares its column with the same nested path in other rows.
- The header is every column name sorted with JavaScript's default string
  order (UTF-16 code units). Old column indices are remapped to sorted
  positions once, then each row is emitted dense (holey array + `join`)
  or sparse (insertion-sorted pairs + comma runs) depending on shape.
- Fields are quoted exactly when they hold a comma, double quote, LF or
  CR, with inner quotes doubled; every line ends with one LF, including
  the last. Output is flushed in ~64 KiB pieces.
