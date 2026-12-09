"use strict";

const lcsd = require("./adapters/lcsd");
const { parseRows } = require("./parse-program");
const { extractGeneric } = require("./extract/generic");

const ADAPTERS = [
  {
    name: "lcsd",
    matchUrl: lcsd.matchUrl,
    parse: function (html, lexicon) {
      const parsed = lcsd.parseLcsd(html);
      const result = parseRows(parsed.rows, lexicon);
      return {
        event: parsed.event,
        rows: parsed.rows,
        pieces: result.pieces,
        warnings: parsed.warnings.concat(result.warnings),
        adapter: "lcsd",
        confidence: "high",
        programSource: "lcsd-table"
      };
    }
  }
];

function parseHtml(html, url, lexicon) {
  const adapter = ADAPTERS.find(function (item) { return item.matchUrl(url); });
  if (adapter) return adapter.parse(html, lexicon);
  return extractGeneric(html, lexicon);
}

module.exports = { ADAPTERS, parseHtml };
