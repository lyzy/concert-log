"use strict";

const { stripTags, canonicalVenue } = require("../normalize");
const { findComposer, findWork } = require("../lexicon");
const { splitWorkParts, inferWeight } = require("../rules");
const { runOpencode } = require("../ai/opencode");

function normalizeEvent(raw) {
  const event = raw && raw.event ? raw.event : (raw || {});
  return {
    title: String(event.title || ""),
    date: String(event.date || "").slice(0, 10),
    venue: canonicalVenue(event.venue || ""),
    city: String(event.city || ""),
    orchestra: String(event.orchestra || ""),
    conductor: String(event.conductor || ""),
    soloists: String(event.soloists || ""),
    event_type: /^(Concert|Opera|Ballet|World)$/i.test(String(event.event_type || "").trim())
      ? String(event.event_type).trim()
      : "Concert",
    ticket_price: String(event.ticket_price || ""),
    currency: String(event.currency || ""),
    companion: "",
    notes: String(event.notes || "Imported from AI."),
    review: ""
  };
}

function normalizePieces(rawPieces, lexicon) {
  const pieces = [];
  const warnings = [];

  (rawPieces || []).forEach(function (raw) {
    const composer = findComposer(lexicon, raw.composer_full || raw.composer || "");
    const parts = splitWorkParts(raw.work_title || "");
    parts.forEach(function (part) {
      const matched = findWork(lexicon, composer, part);
      const weight = inferWeight(matched ? matched.work_title : part, {
        section: raw.section || "",
        tag: raw.tag || (matched ? matched.tag : ""),
        existingWeight: matched ? matched.weight : ""
      });
      pieces.push({
        composer: matched ? matched.composer : (raw.composer || ""),
        composer_full: matched ? matched.composer_full : (raw.composer_full || raw.composer || ""),
        work_title: matched ? matched.work_title : part,
        opus: matched ? matched.opus : (raw.opus || ""),
        catalog: matched ? matched.catalog : (raw.catalog || ""),
        period: matched ? matched.period : (raw.period || ""),
        conductor: "",
        soloists: "",
        performers: "",
        rating: "",
        notes: matched ? matched.notes : (raw.notes || ""),
        tag: raw.tag || (matched ? matched.tag : ""),
        section: raw.section || "",
        weight: weight,
        _source: raw.source_line || "",
        _confidence: matched ? "high" : "low",
        _ai: true
      });
      if (!matched) warnings.push("AI work not in lexicon: " + part);
      if (!composer) warnings.push("AI composer not in lexicon: " + (raw.composer_full || raw.composer || ""));
    });
  });

  return { pieces: pieces, warnings: warnings };
}

async function extractWithAi(text, options) {
  const opts = options || {};
  const cleaned = stripTags(text);
  const result = await runOpencode({
    text: cleaned,
    model: opts.model,
    agent: opts.agent,
    cwd: opts.cwd,
    timeoutMs: opts.timeoutMs
  });
  const event = normalizeEvent(result.json);
  const normalized = normalizePieces(result.json.pieces || [], opts.lexicon);
  const cost = (result.events || [])
    .filter(function (eventItem) { return eventItem && eventItem.type === "step_finish"; })
    .map(function (eventItem) { return eventItem.part && eventItem.part.cost; })
    .filter(function (value) { return typeof value === "number"; });

  return {
    event: event,
    rows: [],
    pieces: normalized.pieces,
    warnings: (result.json.warnings || []).concat(normalized.warnings),
    adapter: "opencode",
    confidence: normalized.pieces.length ? "medium" : "none",
    programSource: "ai",
    raw: result.json,
    cost: cost
  };
}

module.exports = {
  extractWithAi,
  normalizeEvent,
  normalizePieces
};
