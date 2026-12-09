"use strict";

function pad(value, width) {
  const text = String(value == null ? "" : value);
  if (text.length >= width) return text.slice(0, width - 1) + "…";
  return text + " ".repeat(width - text.length);
}

function formatPreview(event, pieces, warnings) {
  const lines = [];
  lines.push("EVENT");
  lines.push("  date:      " + (event.date || "—"));
  lines.push("  venue:     " + (event.venue || "—"));
  lines.push("  city:      " + (event.city || "—"));
  lines.push("  soloists:  " + (event.soloists || "—"));
  lines.push("  type:      " + (event.event_type || "Concert"));
  lines.push("  notes:     " + (event.notes || "—"));
  lines.push("");
  lines.push("PIECES");
  lines.push("  #   composer_full                    work_title                                      opus/catalog   period         weight  confidence");
  pieces.forEach(function (piece, index) {
    lines.push(
      "  " + String(index + 1).padStart(2) + "  " +
      pad(piece.composer_full, 31) + " " +
      pad(piece.work_title, 45) + " " +
      pad(piece.opus || piece.catalog || "", 13) + " " +
      pad(piece.period || "", 14) + " " +
      pad(String(piece.weight == null ? "" : piece.weight), 6) + " " +
      (piece._confidence || "")
    );
  });
  const total = pieces.reduce(function (sum, p) { return sum + Number(p.weight || 0); }, 0);
  const excerpts = pieces.filter(function (p) { return Number(p.weight) === 0.1; }).length;
  lines.push("");
  lines.push("Total weight: " + (Math.round(total * 10) / 10) + " (" + excerpts + " at 0.1)");
  if (warnings && warnings.length) {
    lines.push("");
    lines.push("WARNINGS");
    warnings.forEach(function (warning) { lines.push("  - " + warning); });
  }
  return lines.join("\n");
}

function toJSON(event, pieces, warnings) {
  return {
    event: event,
    pieces: pieces.map(function (piece) {
      return Object.assign({}, piece);
    }),
    warnings: warnings || []
  };
}

module.exports = { formatPreview, toJSON };
