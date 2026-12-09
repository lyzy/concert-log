"use strict";

const path = require("path");
const { execFileSync } = require("child_process");
const { readTable, rowToObject, saveEvent } = require("../lib/admin-store");

function findExisting(dataDir, event) {
  const concerts = readTable(dataDir, "concerts.csv");
  const date = String(event.date || "").trim();
  const venue = String(event.venue || "").trim();
  const soloists = String(event.soloists || "").trim();
  for (let i = 0; i < concerts.rows.length; i++) {
    const row = rowToObject(concerts.header, concerts.rows[i]);
    if (row.date !== date || row.venue !== venue) continue;
    if (soloists && row.soloists && row.soloists !== soloists && !row.soloists.includes(soloists) && !soloists.includes(row.soloists)) continue;
    return { concert_id: row.concert_id, event: row, pieces: [] };
  }
  return null;
}

function runChecks(rootDir) {
  const cwd = rootDir || path.join(__dirname, "..");
  execFileSync(process.execPath, ["scripts/validate-data.js"], { cwd: cwd, stdio: "inherit" });
  execFileSync(process.execPath, ["scripts/build-data.js"], { cwd: cwd, stdio: "inherit" });
  execFileSync(process.execPath, ["scripts/check-i18n.js"], { cwd: cwd, stdio: "inherit" });
}

function saveParsed(options) {
  const dataDir = options.dataDir;
  const rootDir = options.rootDir || path.join(__dirname, "..");
  const event = Object.assign({}, options.event || {});
  const pieces = (options.pieces || []).slice();
  const updateId = options.updateId ? String(options.updateId) : "";

  if (!updateId) {
    const existing = findExisting(dataDir, event);
    if (existing) {
      throw new Error("event already exists as concert_id " + existing.concert_id + "; use --update " + existing.concert_id);
    }
  }

  let mergedEvent = event;
  let mergedPieces = pieces;
  if (updateId) {
    const concerts = readTable(dataDir, "concerts.csv");
    const programmes = readTable(dataDir, "programmes.csv");
    const currentEvent = concerts.rows
      .map(function (row) { return rowToObject(concerts.header, row); })
      .find(function (row) { return row.concert_id === updateId; });
    if (!currentEvent) throw new Error("concert_id " + updateId + " not found");
    const currentPieces = programmes.rows
      .map(function (row) { return rowToObject(programmes.header, row); })
      .filter(function (row) { return row.concert_id === updateId; });
    const encores = currentPieces.filter(function (row) { return /^encore\b/i.test(String(row.section || "")); });
    mergedEvent = Object.assign({}, currentEvent, event, { concert_id: updateId });
    mergedPieces = pieces.concat(encores);
  }

  const result = saveEvent(dataDir, mergedEvent, mergedPieces);
  if (options.runChecks !== false) runChecks(rootDir);
  return result;
}

module.exports = {
  findExisting,
  runChecks,
  saveParsed
};
