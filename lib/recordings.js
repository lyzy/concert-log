"use strict";

// Work-level helpers for the "Record Shelf" (data/recordings.csv).
// Shared by the dataset builder, the admin editor, and validation so the
// matching rules stay identical everywhere.

function workBase(title) {
  const s = String(title || "");
  const i = s.indexOf(":");
  return (i >= 0 ? s.slice(0, i) : s).trim();
}

function workKey(composer, workTitle) {
  return String(composer || "").trim() + "|" + workBase(workTitle);
}

function parseTags(value) {
  return String(value == null ? "" : value)
    .split(/[;；]/)
    .map(function (s) { return s.trim(); })
    .filter(Boolean);
}

function isEncore(p) {
  return /^encore\b/i.test(String((p && p.section) || "").trim());
}

function toRating(value) {
  const s = String(value == null ? "" : value).trim();
  if (s === "") return null;
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

// Collect the works heard live (non-encore), deduplicated per event. Ratings
// stay per performance: the best one is exposed as a hint, never a filter.
function collectHeard(concerts, programmes) {
  const concertById = {};
  (concerts || []).forEach(function (c) { concertById[c.concert_id] = c; });

  const byKey = new Map();
  (programmes || []).forEach(function (p) {
    if (isEncore(p)) return;
    const composer = p.composer || p.composer_full || "";
    const key = workKey(composer, p.work_title);
    if (!key || key === "|") return;

    let o = byKey.get(key);
    if (!o) {
      o = {
        key: key,
        composer: composer,
        composer_full: p.composer_full || p.composer || "",
        work_title: p.work_title || "",
        period: p.period || "",
        events: new Map(),
        best_rating: null,
        has_notes: false
      };
      byKey.set(key, o);
    }
    if (!o.period && p.period) o.period = p.period;
    if (String(p.notes || "").trim()) o.has_notes = true;

    const rating = toRating(p.rating);
    if (rating != null && (o.best_rating == null || rating > o.best_rating)) {
      o.best_rating = rating;
    }

    const c = concertById[p.concert_id] || {};
    const event = o.events.get(p.concert_id) || {
      concert_id: p.concert_id,
      date: c.date || "",
      conductor: p.conductor || c.conductor || "",
      rating: null
    };
    if (rating != null && (event.rating == null || rating > event.rating)) {
      event.rating = rating;
    }
    o.events.set(p.concert_id, event);
  });

  return byKey;
}

function heardWorks(concerts, programmes) {
  return Array.from(collectHeard(concerts, programmes).values()).map(function (o) {
    const dates = Array.from(o.events.values())
      .map(function (e) { return e.date; })
      .filter(Boolean)
      .sort();
    return {
      key: o.key,
      composer: o.composer,
      composer_full: o.composer_full,
      work_title: o.work_title,
      period: o.period,
      heard_count: o.events.size,
      best_rating: o.best_rating,
      last_date: dates.length ? dates[dates.length - 1] : "",
      has_notes: o.has_notes
    };
  }).sort(function (a, b) {
    const ar = a.best_rating == null ? -1 : a.best_rating;
    const br = b.best_rating == null ? -1 : b.best_rating;
    if (br !== ar) return br - ar;
    if (b.heard_count !== a.heard_count) return b.heard_count - a.heard_count;
    const d = String(b.last_date).localeCompare(String(a.last_date));
    if (d) return d;
    return String(a.composer_full || a.composer).localeCompare(String(b.composer_full || b.composer)) ||
      String(a.work_title).localeCompare(String(b.work_title));
  });
}

function buildRecordings(rawRecordings, concerts, programmes) {
  const byKey = collectHeard(concerts, programmes);
  const list = (rawRecordings || []).map(function (r) {
    const key = workKey(r.composer || r.composer_full, r.work_title);
    const h = byKey.get(key) || null;
    const order = parseInt(r.order, 10);
    const weightRaw = String(r.weight == null ? "" : r.weight).trim();
    const weight = weightRaw === "" || isNaN(parseFloat(weightRaw)) ? 1 : parseFloat(weightRaw);
    return Object.assign({}, r, {
      recording_id: String(r.recording_id == null ? "" : r.recording_id).trim(),
      order: isNaN(order) ? null : order,
      weight: weight,
      tags: parseTags(r.tags),
      heard_count: h ? h.events.size : 0,
      best_rating: h ? h.best_rating : null,
      period: h ? h.period : "",
      performances: h
        ? Array.from(h.events.values()).sort(function (a, b) {
            return String(a.date).localeCompare(String(b.date));
          })
        : []
    });
  });

  return list.sort(function (a, b) {
    const ao = a.order == null ? Infinity : a.order;
    const bo = b.order == null ? Infinity : b.order;
    if (ao !== bo) return ao - bo;
    return (parseInt(a.recording_id, 10) || 0) - (parseInt(b.recording_id, 10) || 0);
  });
}

module.exports = {
  workBase: workBase,
  workKey: workKey,
  parseTags: parseTags,
  heardWorks: heardWorks,
  buildRecordings: buildRecordings
};
