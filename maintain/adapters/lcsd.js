"use strict";

const {
  stripTags,
  parseLcsdDate,
  canonicalVenue
} = require("../normalize");

function matchUrl(url) {
  return /lcsd\.gov\.hk\/CE\/CulturalService\/Programme\/.*\/programs_\d+\.html/i.test(String(url || ""));
}

function extractProgramTable(html) {
  const tables = String(html || "").match(/<table\b[^>]*>[\s\S]*?<\/table>/gi) || [];
  for (let i = 0; i < tables.length; i++) {
    if (/Trois Danses/i.test(tables[i])) return tables[i];
  }
  return "";
}

function extractProgramRows(html) {
  const table = extractProgramTable(html);
  if (!table) return [];
  const rows = [];
  const trs = table.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
  trs.forEach(function (tr) {
    const cells = tr.match(/<td\b[^>]*>[\s\S]*?<\/td>/gi) || [];
    if (cells.length < 2) return;
    const composer = stripTags(cells[0]);
    const work = stripTags(cells[1]);
    if (!composer && !work) return;
    rows.push({ composer: composer, work: work, source: composer + " — " + work });
  });
  return rows;
}

function extractEvent(html) {
  const text = stripTags(html);
  const titleMatch = String(html || "").match(/<h1[^>]*class="[^"]*festival-title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i);
  const title = titleMatch ? stripTags(titleMatch[1]) : "";

  const date = parseLcsdDate(text);
  const venueMatch = text.match(/(Concert Hall,\s*Hong Kong City Hall|Hong Kong City Hall Concert Hall|Concert Hall,\s*Hong Kong Cultural Centre|Hong Kong Cultural Centre Concert Hall|Grand Theatre,\s*Hong Kong Cultural Centre|Hong Kong Cultural Centre Grand Theatre|Sha Tin Town Hall|Shenzhen Concert Hall)/i);
  const venue = canonicalVenue(venueMatch ? venueMatch[1] : "");
  const isHongKong = /Hong Kong|Sha Tin/i.test(venue);
  const priceMatch = text.match(/\$(\d{2,4}(?:\s*,\s*\$\d{2,4})*)/);
  const price = priceMatch ? priceMatch[0] : "";
  const durationMatch = text.match(/(\d+)\s*hours?\s*(?:(\d+)\s*minutes?)?\s*including\s*(?:a\s*)?(\d+)-minute\s*intermission/i);

  const notes = ["Piano recital"];
  if (durationMatch) {
    notes.push("about " + durationMatch[1] + "h" + (durationMatch[2] ? durationMatch[2] + "m" : "") + " including a " + durationMatch[3] + "-minute interval");
  } else {
    notes.push("programme from LCSD");
  }
  if (price) notes.push("tickets " + price);

  const soloistMatch = title.match(/\bby\s+(.+)$/i);
  let soloists = "";
  if (soloistMatch) {
    const name = soloistMatch[1].replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (name) soloists = name + (/piano/i.test(title) ? " (piano)" : "");
  }

  return {
    date: date || "",
    venue: venue || "",
    city: isHongKong ? "Hong Kong" : (/Shenzhen/i.test(venue) ? "Shenzhen" : ""),
    orchestra: "",
    conductor: "",
    soloists: soloists,
    event_type: "Concert",
    ticket_price: "",
    currency: isHongKong ? "HKD" : "",
    companion: "",
    notes: notes.join("; ") + ".",
    review: ""
  };
}

function parseLcsd(html) {
  const event = extractEvent(html);
  const rows = extractProgramRows(html);
  const warnings = [];
  if (!rows.length) warnings.push("no programme table found");
  if (!event.date) warnings.push("date not found");
  if (!event.venue) warnings.push("venue not found");
  if (!event.soloists) warnings.push("soloist not found");
  return { event: event, rows: rows, warnings: warnings };
}

module.exports = {
  matchUrl,
  extractProgramTable,
  extractProgramRows,
  extractEvent,
  parseLcsd
};
