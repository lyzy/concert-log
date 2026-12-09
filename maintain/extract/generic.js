"use strict";

const {
  stripTags,
  decodeEntities,
  canonicalVenue,
  parseLcsdDate
} = require("../normalize");
const { findComposer } = require("../lexicon");
const { parseRows, parseText } = require("../parse-program");
const { extractStructured } = require("./structured");

function extractLines(html) {
  let text = String(html || "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6]|section|article|header|footer|nav|table|td)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  text = decodeEntities(text);
  return text
    .split(/\n/)
    .map(function (line) { return line.replace(/\s+/g, " ").trim(); })
    .filter(Boolean);
}

function extractTables(html) {
  const tables = String(html || "").match(/<table\b[^>]*>[\s\S]*?<\/table>/gi) || [];
  return tables.map(function (table) {
    const rows = [];
    const trs = table.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
    trs.forEach(function (tr) {
      const cells = tr.match(/<td\b[^>]*>[\s\S]*?<\/td>/gi) || [];
      if (cells.length < 2) return;
      rows.push({ composer: stripTags(cells[0]), work: stripTags(cells[1]), source: "table" });
    });
    return rows;
  }).filter(function (rows) { return rows.length; });
}

function bestTable(tables, lexicon) {
  let best = null;
  tables.forEach(function (rows) {
    let score = 0;
    rows.forEach(function (row) {
      if (findComposer(lexicon, row.composer)) score++;
    });
    if (!best || score > best.score) best = { rows: rows, score: score };
  });
  return best && best.score >= 2 ? best : null;
}

function eventWarnings(event) {
  const warnings = [];
  if (!event.date) warnings.push("date not found");
  if (!event.venue) warnings.push("venue not found");
  if (!event.soloists) warnings.push("soloist not found");
  return warnings;
}

function extractEvent(html, structured, text) {
  const meta = structured.meta;
  const base = structured.event || {};
  const title = base.title || meta.h1 || meta.ogTitle || meta.title || "";
  const timeMatch = String(html || "").match(/<time[^>]+datetime=["']([^"']+)["']/i);
  const isoMatch = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  const dotMatch = text.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
  const date = base.date || (timeMatch ? timeMatch[1].slice(0, 10) : "") || (isoMatch ? isoMatch[1] : "") || (dotMatch ? parseLcsdDate(dotMatch[0]) : "");

  const venueMatch = text.match(/(Concert Hall,\s*Hong Kong City Hall|Hong Kong City Hall Concert Hall|Concert Hall,\s*Hong Kong Cultural Centre|Hong Kong Cultural Centre Concert Hall|Grand Theatre,\s*Hong Kong Cultural Centre|Hong Kong Cultural Centre Grand Theatre|Sha Tin Town Hall|Shenzhen Concert Hall)/i);
  const venue = base.venue || canonicalVenue(venueMatch ? venueMatch[1] : "");
  const isHongKong = /Hong Kong|Sha Tin/i.test(venue);
  const city = base.city || (isHongKong ? "Hong Kong" : (/Shenzhen/i.test(venue) ? "Shenzhen" : ""));

  const priceMatch = text.match(/\$(\d{2,4}(?:\s*,\s*\$\d{2,4})*)/);
  const price = base.ticket_price || (priceMatch ? priceMatch[1] : "");
  const currency = base.currency || (isHongKong ? "HKD" : "");

  const soloistMatch = title.match(/\bby\s+(.+)$/i);
  let soloists = base.soloists || "";
  if (!soloists && soloistMatch) {
    const name = soloistMatch[1].replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (name) soloists = name + (/piano/i.test(title) ? " (piano)" : "");
  }

  const durationMatch = text.match(/(\d+)\s*hours?\s*(?:(\d+)\s*minutes?)?\s*including\s*(?:a\s*)?(\d+)-minute\s*intermission/i);
  const notes = base.notes || (durationMatch
    ? "about " + durationMatch[1] + "h" + (durationMatch[2] ? durationMatch[2] + "m" : "") + " including a " + durationMatch[3] + "-minute interval"
    : "");

  return {
    title: title,
    date: date,
    venue: venue,
    city: city,
    orchestra: base.orchestra || "",
    conductor: base.conductor || "",
    soloists: soloists,
    event_type: "Concert",
    ticket_price: price,
    currency: currency,
    companion: base.companion || "",
    notes: notes || "Imported from a generic page.",
    review: base.review || ""
  };
}

function confidenceFor(event, pieces) {
  if (event.date && event.venue && pieces.length) return "medium";
  if (pieces.length) return "low";
  return "none";
}

function selectProgramLines(lines, lexicon) {
  const pattern = /\b(Op\.|No\.|K\.|BWV|D\.|H\.|Sz\.|M\.|RV|from|arr\.|Symphony|Concerto|Sonata|Suite|Dances|Waltz|Polonaise|Rhapsody|Overture|Quartet|Trio|Boléro)\b/i;
  const picked = lines.filter(function (line) {
    return !!findComposer(lexicon, line) || pattern.test(line);
  });
  return picked.length ? picked : lines;
}

function extractGeneric(html, lexicon) {
  const structured = extractStructured(html);
  const text = stripTags(html);
  const lines = extractLines(html);
  const tables = extractTables(html);
  const table = bestTable(tables, lexicon);
  const event = extractEvent(html, structured, text);
  const eventWarningsList = eventWarnings(event);

  let rows = [];
  let pieces = [];
  let warnings = [];
  let programSource = "";

  if (structured.rows.length) {
    rows = structured.rows;
    programSource = "jsonld-workPerformed";
    const parsed = parseRows(rows, lexicon);
    pieces = parsed.pieces;
    warnings = parsed.warnings.slice();
  } else if (table) {
    rows = table.rows;
    programSource = "table";
    const parsed = parseRows(rows, lexicon);
    pieces = parsed.pieces;
    warnings = parsed.warnings.slice();
  } else {
    const programText = structured.description || selectProgramLines(lines, lexicon).join("\n");
    programSource = structured.description ? "jsonld-description" : "text";
    const parsed = parseText(programText, lexicon);
    pieces = parsed.pieces;
    warnings = parsed.warnings.slice();
  }

  warnings = warnings.concat(eventWarningsList);
  return {
    event: event,
    rows: rows,
    pieces: pieces,
    warnings: warnings,
    adapter: "generic",
    programSource: programSource,
    confidence: confidenceFor(event, pieces)
  };
}

module.exports = {
  extractGeneric,
  extractLines,
  extractTables,
  bestTable,
  extractEvent
};
