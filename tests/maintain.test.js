"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { loadLexicon } = require("../maintain/lexicon");
const { parseLcsd } = require("../maintain/adapters/lcsd");
const { parseRows } = require("../maintain/parse-program");
const { parseGeneric } = require("../maintain/adapters/generic");
const { normalizeEvent, normalizePieces } = require("../maintain/extract/ai");
const { extractGeneric } = require("../maintain/extract/generic");

const ROOT = path.join(__dirname, "..");
const DATA = path.join(ROOT, "data");
const FIXTURES = path.join(__dirname, "fixtures");

test("LCSD 1949 programme parses to the expected event and pieces", function () {
  const html = fs.readFileSync(path.join(FIXTURES, "lcsd-1949.html"), "utf8");
  const lexicon = loadLexicon(DATA);
  const parsed = parseLcsd(html);

  assert.equal(parsed.event.date, "2026-12-06");
  assert.equal(parsed.event.venue, "Hong Kong City Hall Concert Hall");
  assert.equal(parsed.event.city, "Hong Kong");
  assert.equal(parsed.event.soloists, "Jan Lisiecki (piano)");
  assert.equal(parsed.event.event_type, "Concert");
  assert.equal(parsed.rows.length, 15);

  const result = parseRows(parsed.rows, lexicon);
  const pieces = result.pieces;
  assert.equal(pieces.length, 16);
  assert.equal(pieces.filter(function (p) { return Number(p.weight) === 0.1; }).length, 8);
  assert.equal(pieces.filter(function (p) { return Number(p.weight) === 1; }).length, 8);

  assert.equal(pieces[0].composer_full, "Bohuslav Martinů");
  assert.equal(pieces[0].work_title, "Trois Danses Tchèques");
  assert.equal(pieces[0].catalog, "H. 154");
  assert.equal(pieces[0].period, "20th Century");
  assert.equal(pieces[0].weight, 1);

  assert.equal(pieces[1].work_title, "La vida breve: Danza Española No. 2");
  assert.equal(pieces[2].work_title, "La vida breve: Danza Española No. 1");
  assert.equal(pieces[1].weight, 0.1);
  assert.equal(pieces[2].weight, 0.1);

  assert.equal(pieces[13].work_title, "España: Tango");
  assert.equal(pieces[13].weight, 0.1);
  assert.equal(pieces[15].work_title, "Polonaise in A-flat");
  assert.equal(pieces[15].weight, 1);
  assert.equal(result.warnings.length, 0);
});

test("generic text parses composer/work pairs", function () {
  const lexicon = loadLexicon(DATA);
  const result = parseGeneric("Chopin: Polonaise in A-flat, Op. 53; Ravel: Boléro", lexicon);
  assert.equal(result.pieces.length, 2);
  assert.equal(result.pieces[0].composer_full, "Fryderyk Chopin");
  assert.equal(result.pieces[0].work_title, "Polonaise in A-flat");
  assert.equal(result.pieces[0].weight, 1);
  assert.equal(result.pieces[1].composer_full, "Maurice Ravel");
  assert.equal(result.pieces[1].work_title, "Boléro");
});

test("generic extractor handles the LCSD table without an adapter", function () {
  const html = fs.readFileSync(path.join(FIXTURES, "lcsd-1949.html"), "utf8");
  const lexicon = loadLexicon(DATA);
  const result = extractGeneric(html, lexicon);

  assert.equal(result.adapter, "generic");
  assert.equal(result.programSource, "table");
  assert.equal(result.event.date, "2026-12-06");
  assert.equal(result.event.venue, "Hong Kong City Hall Concert Hall");
  assert.equal(result.event.soloists, "Jan Lisiecki (piano)");
  assert.equal(result.pieces.length, 16);
  assert.equal(result.pieces.filter(function (p) { return Number(p.weight) === 0.1; }).length, 8);
  assert.equal(result.pieces[0].composer_full, "Bohuslav Martinů");
  assert.equal(result.warnings.length, 0);
});

test("generic extractor reads JSON-LD", function () {
  const html = fs.readFileSync(path.join(FIXTURES, "generic-jsonld.html"), "utf8");
  const lexicon = loadLexicon(DATA);
  const result = extractGeneric(html, lexicon);

  assert.equal(result.event.date, "2027-03-15");
  assert.equal(result.event.venue, "Hong Kong City Hall Concert Hall");
  assert.equal(result.event.soloists, "Jane Doe");
  assert.equal(result.event.ticket_price, "320");
  assert.equal(result.event.currency, "HKD");
  assert.equal(result.programSource, "jsonld-workPerformed");
  assert.equal(result.pieces.length, 2);
  assert.equal(result.pieces[0].composer_full, "Fryderyk Chopin");
  assert.equal(result.pieces[1].work_title, "Boléro");
});

test("generic extractor reads a plain text programme", function () {
  const html = fs.readFileSync(path.join(FIXTURES, "generic-text.html"), "utf8");
  const lexicon = loadLexicon(DATA);
  const result = extractGeneric(html, lexicon);

  assert.equal(result.event.date, "2027-04-01");
  assert.equal(result.event.venue, "Hong Kong City Hall Concert Hall");
  assert.equal(result.programSource, "text");
  assert.equal(result.pieces.length, 2);
  assert.equal(result.pieces[0].work_title, "Polonaise in A-flat");
  assert.equal(result.pieces[1].work_title, "El amor brujo: Ritual Fire Dance");
  assert.equal(result.pieces[1].weight, 0.1);
  assert.ok(result.warnings.some(function (w) { return w.includes("soloist"); }));
});

test("AI normalization splits the Falla pair and reuses lexicon metadata", function () {
  const lexicon = loadLexicon(DATA);
  const aiJson = {
    event: {
      title: "Piano Recital by Jan Lisiecki",
      date: "2026-12-06",
      venue: "Concert Hall, Hong Kong City Hall",
      city: "Hong Kong",
      soloists: "Jan Lisiecki (piano)",
      ticket_price: "$550, $450, $350, $250",
      currency: "HKD",
      notes: "Test"
    },
    pieces: [
      { composer: "Falla", composer_full: "Manuel de Falla", work_title: "Danza Española No. 2 & No. 1 (from La vida breve)", weight: 0.1, tag: "Dance" },
      { composer: "Chopin", composer_full: "Frédéric Chopin", work_title: "Grande Valse Brillante in E-flat", opus: "Op. 18", weight: 0.1 },
      { composer: "Chopin", composer_full: "Frédéric Chopin", work_title: "Polonaise in A-flat", opus: "Op. 53", weight: 1 }
    ]
  };

  const event = normalizeEvent(aiJson);
  assert.equal(event.venue, "Hong Kong City Hall Concert Hall");

  const result = normalizePieces(aiJson.pieces, lexicon);
  assert.equal(result.pieces.length, 4);
  assert.equal(result.pieces[0].work_title, "La vida breve: Danza Española No. 2");
  assert.equal(result.pieces[1].work_title, "La vida breve: Danza Española No. 1");
  assert.equal(result.pieces[2].work_title, "Grande Valse Brillante in E-flat");
  assert.equal(result.pieces[2].weight, 1);
  assert.equal(result.pieces[2].composer_full, "Fryderyk Chopin");
  assert.equal(result.pieces[3].work_title, "Polonaise in A-flat");
  assert.equal(result.pieces[3].weight, 1);
});
