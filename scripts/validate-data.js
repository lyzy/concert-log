"use strict";

// Validates the CSV sources in data/.
//   node scripts/validate-data.js
//
// Checks encoding (BOM, UTF-8), line endings, column counts, trailing empty
// fields, date format, and referential integrity. Exits non-zero on errors.

const fs = require("fs");
const path = require("path");
const { parseCSV, normalizeDate } = require("../lib/parse");
const appleMusic = require("../lib/apple-music");
const { workKey } = require("../lib/recordings");

const DATA_DIR = path.join(__dirname, "..", "data");
const DOCS_DIR = path.join(__dirname, "..", "docs");

let errors = 0;
let warnings = 0;
const err = m => { errors++; console.log("  ERROR  " + m); };
const warn = m => { warnings++; console.log("  WARN   " + m); };
const ok = m => console.log("  ok     " + m);

function checkEncoding(name, buf) {
  console.log("\n" + name);
  const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  if (hasBom) ok("UTF-8 BOM present");
  else err("UTF-8 BOM missing (Excel may misread non-ASCII characters)");

  try {
    new TextDecoder("utf-8", { fatal: true }).decode(buf);
    ok("valid UTF-8");
  } catch (e) {
    err("invalid UTF-8 bytes");
  }

  let crlf = 0, lf = 0;
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 10) { if (i > 0 && buf[i - 1] === 13) crlf++; else lf++; }
  }
  if (crlf > 0 && lf > 0) warn("mixed line endings (CRLF=" + crlf + ", LF=" + lf + ")");
  else if (crlf > 0) warn("CRLF line endings (" + crlf + ") - .gitattributes normalizes to LF on commit");
  else ok("LF line endings");
}

function checkStructure(name, rows, expectedCols, uniqueFirst) {
  const header = rows[0].map(h => h.trim());
  if (header[header.length - 1] === "") err("header has a trailing empty column (trailing comma)");
  const named = header.filter(h => h !== "").length;
  if (expectedCols && named !== expectedCols) err("header has " + named + " named columns, expected " + expectedCols);
  else ok(named + " columns");

  const seen = new Set();
  rows.slice(1).forEach((r, idx) => {
    const line = idx + 2;
    if (r.length > header.length) {
      const extra = r.slice(header.length);
      if (extra.some(x => x !== "")) err("line " + line + ": extra non-empty field(s) " + JSON.stringify(extra));
      else warn("line " + line + ": trailing empty field");
    } else if (r.length < header.length) {
      warn("line " + line + ": fewer fields (" + r.length + "/" + header.length + ")");
    }
    if (uniqueFirst) {
      const key = r[0];
      if (seen.has(key)) err("line " + line + ": duplicate " + header[0] + "=" + key);
      seen.add(key);
    }
  });
  return { header, data: rows.slice(1) };
}

function colIndex(header, name) { return header.indexOf(name); }

function main() {
  console.log("Validating CSVs in " + DATA_DIR);

  const cBuf = fs.readFileSync(path.join(DATA_DIR, "concerts.csv"));
  const pBuf = fs.readFileSync(path.join(DATA_DIR, "programmes.csv"));

  checkEncoding("concerts.csv", cBuf);
  checkEncoding("programmes.csv", pBuf);

  console.log("\nconcerts.csv structure");
  const concerts = checkStructure("concerts.csv", parseCSV(cBuf.toString("utf8")), 13, true);
  const dIdx = colIndex(concerts.header, "date");
  concerts.data.forEach((r, i) => {
    const raw = r[dIdx];
    if (raw && normalizeDate(raw) !== raw) warn("line " + (i + 2) + ": date '" + raw + "' is not ISO (normalized to " + normalizeDate(raw) + " at runtime)");
  });

  const tIdx = colIndex(concerts.header, "event_type");
  const ALLOWED_TYPES = ["Concert", "Opera", "Ballet", "World"];
  concerts.data.forEach((r, i) => {
    const t = (r[tIdx] || "").trim();
    if (!t) warn("line " + (i + 2) + ": event_type empty (shown as Concert)");
    else if (ALLOWED_TYPES.indexOf(t) === -1) warn("line " + (i + 2) + ": event_type '" + t + "' is not one of " + ALLOWED_TYPES.join("/"));
  });

  console.log("\nprogrammes.csv structure");
  const programmes = checkStructure("programmes.csv", parseCSV(pBuf.toString("utf8")), 16, false);
  const rIdx = colIndex(programmes.header, "rating");
  programmes.data.forEach((r, i) => {
    const raw = (r[rIdx] || "").trim();
    if (raw && isNaN(parseFloat(raw))) warn("line " + (i + 2) + ": rating '" + raw + "' is not numeric");
  });
  const sIdx = colIndex(programmes.header, "section");
  programmes.data.forEach((r, i) => {
    const s = (r[sIdx] || "").trim();
    if (s && !/^encore\b/i.test(s)) warn("line " + (i + 2) + ": section '" + s + "' is neither blank nor 'Encore...'");
  });
  const wIdx = colIndex(programmes.header, "weight");
  programmes.data.forEach((r, i) => {
    const w = (r[wIdx] || "").trim();
    if (w !== "" && (isNaN(parseFloat(w)) || parseFloat(w) <= 0 || parseFloat(w) > 1)) {
      warn("line " + (i + 2) + ": weight '" + w + "' should be empty or a number between 0 and 1");
    }
  });

  console.log("\nreferential integrity");
  const cIds = new Set(concerts.data.map(r => r[0]));
  programmes.data.forEach((r, i) => {
    if (!cIds.has(r[0])) err("programmes.csv line " + (i + 2) + ": concert_id " + r[0] + " not found in concerts.csv");
  });
  ok(concerts.data.length + " concerts, " + programmes.data.length + " programmes");

  const rPath = path.join(DATA_DIR, "recordings.csv");
  if (fs.existsSync(rPath)) {
    const rBuf = fs.readFileSync(rPath);
    checkEncoding("recordings.csv", rBuf);
    console.log("\nrecordings.csv structure");
    const recordings = checkStructure("recordings.csv", parseCSV(rBuf.toString("utf8")), 13, true);
    const ridx = name => colIndex(recordings.header, name);
    const iOrder = ridx("order");
    const iWeight = ridx("weight");
    const iComposer = ridx("composer");
    const iComposerFull = ridx("composer_full");
    const iWork = ridx("work_title");
    const iAlbum = ridx("album_title");
    const iArtist = ridx("album_artist");
    const iUrl = ridx("apple_music_url");
    const iCover = ridx("cover");

    const pH = programmes.header;
    const pc = colIndex(pH, "composer");
    const pcf = colIndex(pH, "composer_full");
    const pwt = colIndex(pH, "work_title");
    const psec = colIndex(pH, "section");
    const heardKeys = new Set(programmes.data
      .filter(r => !/^encore\b/i.test(String(r[psec] || "").trim()))
      .map(r => workKey(r[pc] || r[pcf], r[pwt]))
      .filter(Boolean));

    const seenWork = new Map();
    const seenOrder = new Map();
    const orderNums = [];
    recordings.data.forEach((r, i) => {
      const line = i + 2;
      const order = String(r[iOrder] || "").trim();
      if (!/^[1-9]\d*$/.test(order)) {
        err("line " + line + ": order '" + order + "' must be a positive integer");
      } else {
        const n = parseInt(order, 10);
        if (seenOrder.has(n)) {
          err("line " + line + ": duplicate order " + n + " (already used on line " + seenOrder.get(n) + ")");
        } else {
          seenOrder.set(n, line);
        }
        orderNums.push(n);
      }
      const weight = String(r[iWeight] || "").trim();
      if (weight !== "" && !/^\d+(\.\d+)?$/.test(weight)) {
        warn("line " + line + ": weight '" + weight + "' should be a non-negative number (0 hides from the homepage)");
      }
      const composer = String(r[iComposer] || "").trim();
      const composerFull = String(r[iComposerFull] || "").trim();
      const work = String(r[iWork] || "").trim();
      if (!composer || !work) err("line " + line + ": composer and work_title are required");
      if (!composerFull) warn("line " + line + ": composer_full is empty");
      if (!String(r[iAlbum] || "").trim()) warn("line " + line + ": album_title is empty");
      if (!String(r[iArtist] || "").trim()) warn("line " + line + ": album_artist is empty");

      const url = String(r[iUrl] || "").trim();
      try {
        appleMusic.parseAlbumUrl(url);
      } catch (e) {
        err("line " + line + ": " + e.message);
      }

      if (composer && work) {
        const key = workKey(composer, work);
        if (seenWork.has(key)) {
          err("line " + line + ": duplicate work key (already in recordings.csv line " + seenWork.get(key) + ")");
        } else {
          seenWork.set(key, line);
        }
        if (!heardKeys.has(key)) {
          warn("line " + line + ": '" + composer + " — " + work + "' does not match any non-encore programme (not heard live)");
        }
      }

      const cover = String(r[iCover] || "").trim();
      if (cover) {
        if (path.isAbsolute(cover) || cover.split(/[\\/]/).indexOf("..") !== -1) {
          err("line " + line + ": cover must be a relative path inside docs/");
        } else if (!fs.existsSync(path.join(DOCS_DIR, cover))) {
          err("line " + line + ": cover file not found: docs/" + cover);
        }
      }
    });
    if (recordings.data.length) {
      const sortedOrders = orderNums.slice().sort((a, b) => a - b);
      const contiguous = sortedOrders.length === recordings.data.length &&
        sortedOrders.every((v, i) => v === i + 1);
      if (!contiguous) {
        err("recordings.csv: order values must be a contiguous 1..N sequence");
      }
    }
    ok(recordings.data.length + " recordings");
  } else {
    warn("recordings.csv not found (skipped)");
  }

  console.log("\n----------------------------------------");
  console.log(errors + " error(s), " + warnings + " warning(s)");
  process.exit(errors ? 1 : 0);
}

main();
