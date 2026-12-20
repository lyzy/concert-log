"use strict";

// Read/write helpers for the local admin editor.
// Keeps the CSVs as the source of truth: parse -> edit -> serialize with the
// same BOM + LF + quoting rules used everywhere else.

const fs = require("fs");
const path = require("path");
const { parseCSV, normalizeDate, csvEscape } = require("./parse");
const appleMusic = require("./apple-music");
const { workKey } = require("./recordings");

const ALLOWED_TYPES = ["Concert", "Opera", "Ballet", "World"];

function readTable(dataDir, name) {
  const p = path.join(dataDir, name);
  let t = fs.readFileSync(p, "utf8");
  if (t.charCodeAt(0) === 0xfeff) t = t.slice(1);
  const rows = parseCSV(t);
  const header = rows[0].map(function (h) { return h.trim().toLowerCase(); });
  return { header: header, rows: rows.slice(1) };
}

function writeTable(dataDir, name, header, rows) {
  const p = path.join(dataDir, name);
  const body = [header]
    .concat(rows)
    .map(function (r) { return r.map(csvEscape).join(","); })
    .join("\n") + "\n";
  fs.writeFileSync(p, "\uFEFF" + body, "utf8");
}

function rowToObject(header, row) {
  const o = {};
  header.forEach(function (h, i) {
    o[h] = (row[i] == null ? "" : String(row[i])).trim();
  });
  return o;
}

function objectToRow(header, obj) {
  return header.map(function (h) {
    const v = obj[h];
    return v == null ? "" : String(v).trim();
  });
}

function backup(dataDir, names) {
  const dir = path.join(dataDir, "..", ".backups");
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  names.forEach(function (name) {
    const src = path.join(dataDir, name);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dir, stamp + "-" + name));
  });
}

function validateEvent(event) {
  const date = String(event.date || "").trim();
  if (!date) throw new Error("date is required");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalizeDate(date))) {
    throw new Error("date '" + date + "' is not a valid date (use YYYY-MM-DD)");
  }
  const type = String(event.event_type || "").trim() || "Concert";
  if (ALLOWED_TYPES.indexOf(type) === -1) {
    throw new Error("event_type must be Concert, Opera, Ballet or World");
  }
}

function saveEvent(dataDir, event, pieces) {
  validateEvent(event);

  const c = readTable(dataDir, "concerts.csv");
  const p = readTable(dataDir, "programmes.csv");

  let id = String(event.concert_id || "").trim();
  if (!id) {
    const max = c.rows.reduce(function (m, r) { return Math.max(m, parseInt(r[0], 10) || 0); }, 0);
    id = String(max + 1);
  }
  if (!/^\d+$/.test(id)) throw new Error("concert_id must be a number");

  const existingIdx = c.rows.findIndex(function (r) { return r[0] === id; });
  const base = existingIdx >= 0 ? rowToObject(c.header, c.rows[existingIdx]) : {};
  const evObj = Object.assign({}, base, event, {
    concert_id: id,
    date: normalizeDate(event.date),
    event_type: String(event.event_type || "").trim() || "Concert"
  });
  const evRow = objectToRow(c.header, evObj);

  if (existingIdx >= 0) c.rows[existingIdx] = evRow;
  else c.rows.push(evRow);

  const list = (pieces || [])
    .filter(function (piece) { return String(piece.work_title || "").trim() !== ""; })
    .map(function (piece, i) {
      const obj = Object.assign({}, piece, { concert_id: id, piece_order: String(i + 1) });
      obj.rating = String(obj.rating == null ? "" : obj.rating).trim();
      if (obj.rating !== "" && isNaN(parseFloat(obj.rating))) {
        throw new Error("rating '" + obj.rating + "' is not numeric");
      }
      return objectToRow(p.header, obj);
    });

  const firstIdx = p.rows.findIndex(function (r) { return r[0] === id; });
  const filtered = p.rows.filter(function (r) { return r[0] !== id; });
  let insertAt;
  if (firstIdx >= 0) {
    insertAt = 0;
    for (let i = 0; i < firstIdx; i++) if (p.rows[i][0] !== id) insertAt++;
  } else {
    insertAt = filtered.length;
  }
  const newRows = filtered.slice(0, insertAt).concat(list, filtered.slice(insertAt));

  backup(dataDir, ["concerts.csv", "programmes.csv"]);
  writeTable(dataDir, "concerts.csv", c.header, c.rows);
  writeTable(dataDir, "programmes.csv", p.header, newRows);

  return { concert_id: id };
}

function deleteEvent(dataDir, id) {
  const c = readTable(dataDir, "concerts.csv");
  const p = readTable(dataDir, "programmes.csv");
  const before = c.rows.length;
  c.rows = c.rows.filter(function (r) { return r[0] !== String(id); });
  p.rows = p.rows.filter(function (r) { return r[0] !== String(id); });
  if (c.rows.length === before) return false;

  backup(dataDir, ["concerts.csv", "programmes.csv"]);
  writeTable(dataDir, "concerts.csv", c.header, c.rows);
  writeTable(dataDir, "programmes.csv", p.header, p.rows);
  return true;
}

function validateRecording(rec) {
  const composer = String(rec.composer || "").trim();
  const work = String(rec.work_title || "").trim();
  if (!composer) throw new Error("composer is required");
  if (!work) throw new Error("work_title is required");
  if (!String(rec.composer_full || "").trim()) throw new Error("composer_full is required");
  appleMusic.parseAlbumUrl(rec.apple_music_url);
  const orderRaw = String(rec.order == null ? "" : rec.order).trim();
  if (orderRaw !== "" && (!/^\d+$/.test(orderRaw) || parseInt(orderRaw, 10) <= 0)) {
    throw new Error("order must be a positive integer");
  }
  const weightRaw = String(rec.weight == null ? "" : rec.weight).trim();
  if (weightRaw !== "" && !/^\d+(\.\d+)?$/.test(weightRaw)) {
    throw new Error("weight must be a non-negative number (0 hides from the homepage)");
  }
  const cover = String(rec.cover || "").trim();
  if (cover && (path.isAbsolute(cover) || cover.split(/[\\/]/).indexOf("..") !== -1)) {
    throw new Error("cover must be a relative path inside docs/");
  }
}

function normalizeRecording(rec) {
  return Object.assign({}, rec, {
    recording_id: String(rec.recording_id == null ? "" : rec.recording_id).trim(),
    order: String(rec.order == null ? "" : rec.order).trim(),
    weight: String(rec.weight == null ? "" : rec.weight).trim() || "1",
    composer: String(rec.composer || "").trim(),
    composer_full: String(rec.composer_full || "").trim(),
    work_title: String(rec.work_title || "").trim(),
    album_title: String(rec.album_title || "").trim(),
    album_artist: String(rec.album_artist || "").trim(),
    album_year: String(rec.album_year || "").trim(),
    apple_music_url: String(rec.apple_music_url || "").trim(),
    cover: String(rec.cover || "").trim(),
    note: String(rec.note || "").trim(),
    tags: Array.isArray(rec.tags) ? rec.tags.join("; ") : String(rec.tags || "").trim()
  });
}

// Keep order a unique contiguous 1..N sequence. Ties/blank orders are resolved
// by recording_id; rows are also stored in order so the CSV stays readable.
function normalizeOrderRows(t) {
  const oi = t.header.indexOf("order");
  if (oi === -1) return t.rows.slice();
  const rows = t.rows.slice().sort(function (a, b) {
    const an = parseInt(a[oi], 10), bn = parseInt(b[oi], 10);
    const av = isNaN(an) ? Infinity : an;
    const bv = isNaN(bn) ? Infinity : bn;
    if (av !== bv) return av - bv;
    return (parseInt(a[0], 10) || 0) - (parseInt(b[0], 10) || 0);
  });
  return rows.map(function (r, i) {
    const row = r.slice();
    row[oi] = String(i + 1);
    return row;
  });
}

function saveRecording(dataDir, recording) {
  const rec = normalizeRecording(recording || {});
  validateRecording(rec);

  const t = readTable(dataDir, "recordings.csv");
  let id = rec.recording_id;
  if (!id) {
    const max = t.rows.reduce(function (m, r) { return Math.max(m, parseInt(r[0], 10) || 0); }, 0);
    id = String(max + 1);
  }
  if (!/^\d+$/.test(id)) throw new Error("recording_id must be a number");

  const existingIdx = t.rows.findIndex(function (r) { return r[0] === id; });
  const base = existingIdx >= 0 ? rowToObject(t.header, t.rows[existingIdx]) : {};
  const key = workKey(rec.composer || rec.composer_full, rec.work_title);
  t.rows.forEach(function (r, idx) {
    if (existingIdx >= 0 && idx === existingIdx) return;
    const other = rowToObject(t.header, r);
    if (workKey(other.composer || other.composer_full, other.work_title) === key) {
      throw new Error("a recording for this work already exists (recording_id " + other.recording_id + ")");
    }
  });

  let order = rec.order;
  if (existingIdx >= 0 && !order) order = base.order;
  if (!order) {
    const maxOrder = t.rows.reduce(function (m, r) {
      const o = rowToObject(t.header, r);
      const n = parseInt(o.order, 10);
      return isNaN(n) ? m : Math.max(m, n);
    }, 0);
    order = String(maxOrder + 1);
  }

  const obj = Object.assign({}, base, rec, { recording_id: id, order: order });
  const row = objectToRow(t.header, obj);
  if (existingIdx >= 0) t.rows[existingIdx] = row;
  else t.rows.push(row);
  t.rows = normalizeOrderRows(t);

  backup(dataDir, ["recordings.csv"]);
  writeTable(dataDir, "recordings.csv", t.header, t.rows);
  const saved = t.rows.filter(function (r) { return r[0] === id; })[0];
  const savedObj = saved ? rowToObject(t.header, saved) : { order: order };
  return { recording_id: id, order: savedObj.order };
}

function reorderRecordings(dataDir, ids) {
  const t = readTable(dataDir, "recordings.csv");
  const wanted = Array.isArray(ids) ? ids.map(function (x) { return String(x); }) : [];
  if (wanted.length !== t.rows.length) {
    throw new Error("ids must list every recording exactly once");
  }
  const byId = {};
  t.rows.forEach(function (r) { byId[String(r[0])] = r; });
  const seen = new Set();
  const ordered = wanted.map(function (id) {
    if (seen.has(id) || !byId[id]) throw new Error("ids must list every recording exactly once");
    seen.add(id);
    return byId[id].slice();
  });
  const oi = t.header.indexOf("order");
  if (oi === -1) throw new Error("recordings.csv is missing the order column");
  ordered.forEach(function (r, i) { r[oi] = String(i + 1); });

  backup(dataDir, ["recordings.csv"]);
  writeTable(dataDir, "recordings.csv", t.header, ordered);
  return true;
}

function deleteRecording(dataDir, id) {
  const t = readTable(dataDir, "recordings.csv");
  const before = t.rows.length;
  t.rows = t.rows.filter(function (r) { return r[0] !== String(id); });
  if (t.rows.length === before) return false;
  t.rows = normalizeOrderRows(t);

  backup(dataDir, ["recordings.csv"]);
  writeTable(dataDir, "recordings.csv", t.header, t.rows);
  return true;
}

function csvText(dataDir, name) {
  const map = {
    concerts: "concerts.csv",
    programmes: "programmes.csv",
    recordings: "recordings.csv"
  };
  const file = map[name];
  if (!file) return null;
  return fs.readFileSync(path.join(dataDir, file), "utf8");
}

module.exports = {
  readTable: readTable,
  rowToObject: rowToObject,
  objectToRow: objectToRow,
  saveEvent: saveEvent,
  deleteEvent: deleteEvent,
  saveRecording: saveRecording,
  reorderRecordings: reorderRecordings,
  deleteRecording: deleteRecording,
  csvText: csvText,
  backup: backup
};
