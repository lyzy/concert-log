"use strict";

const { parseText } = require("../parse-program");

function parseGeneric(text, lexicon) {
  const result = parseText(text, lexicon);
  return {
    event: {
      date: "",
      venue: "",
      city: "",
      orchestra: "",
      conductor: "",
      soloists: "",
      event_type: "Concert",
      ticket_price: "",
      currency: "",
      companion: "",
      notes: "Programme parsed from pasted text.",
      review: ""
    },
    rows: [],
    pieces: result.pieces,
    warnings: result.warnings
  };
}

module.exports = { parseGeneric };
