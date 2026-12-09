"use strict";

const {
  normalizeKey,
  normalizeWorkKey,
  extractOpus,
  extractCatalog,
  splitSegments
} = require("./normalize");
const { findComposer, findWork } = require("./lexicon");
const { splitWorkParts, inferWeight, inferSection } = require("./rules");

function parseRows(rows, lexicon) {
  const pieces = [];
  const warnings = [];
  let currentComposer = null;
  let section = "";

  (rows || []).forEach(function (row) {
    let composerText = String(row.composer == null ? "" : row.composer).trim();
    let workText = String(row.work == null ? "" : row.work).trim();
    if (!composerText && !workText) return;

    if (/^interval\b|^intermission\b/i.test(composerText) || /^interval\b|^intermission\b/i.test(workText)) {
      section = "";
      return;
    }
    if (/^encore\b/i.test(composerText) || /^encore\b/i.test(workText)) {
      section = "encore";
      composerText = composerText.replace(/^encore\s*:?\s*/i, "");
      workText = workText.replace(/^encore\s*:?\s*/i, "");
      if (!workText) return;
    }

    const composer = findComposer(lexicon, composerText) || currentComposer;
    if (composer) currentComposer = composer;

    const parts = splitWorkParts(workText);
    parts.forEach(function (part) {
      const matched = findWork(lexicon, composer, part);
      const composerFull = matched ? matched.composer_full : (composer ? composer.composer_full : "");
      const composerName = matched ? matched.composer : (composer ? composer.composer : composerText);
      const period = matched ? matched.period : (composer ? composer.period : "");
      const workTitle = matched ? matched.work_title : part;
      const opus = matched ? matched.opus : extractOpus(part);
      const catalog = matched ? matched.catalog : extractCatalog(part);
      const tag = matched ? matched.tag : "";
      const notes = matched ? matched.notes : "";
      const weight = inferWeight(workTitle, {
        section: section,
        tag: tag,
        existingWeight: matched ? matched.weight : ""
      });
      const confidence = matched
        ? (composer && normalizeKey(composer.composer_full) === normalizeKey(matched.composer_full) ? "high" : "medium")
        : (composer ? "medium" : "low");

      if (!matched && !composer) warnings.push("could not identify composer or work: " + part);
      else if (!matched) warnings.push("work not in lexicon: " + part);
      else if (!composer) warnings.push("composer not in lexicon: " + composerText);

      pieces.push({
        composer: composerName,
        composer_full: composerFull,
        work_title: workTitle,
        opus: opus,
        catalog: catalog,
        period: period,
        conductor: "",
        soloists: "",
        performers: "",
        rating: "",
        notes: notes,
        tag: tag,
        section: section,
        weight: weight,
        _source: row.source || part,
        _confidence: confidence
      });
    });

    section = "";
  });

  return { pieces: pieces, warnings: warnings };
}

function parseText(text, lexicon) {
  const segments = splitSegments(text);
  const rows = [];
  let currentComposer = "";
  let section = "";

  segments.forEach(function (segment) {
    if (/^interval\b|^intermission\b/i.test(segment)) {
      section = "";
      currentComposer = "";
      return;
    }
    if (/^encore\b/i.test(segment)) {
      section = "encore";
      segment = segment.replace(/^encore\s*:?\s*/i, "");
      if (!segment) return;
    }

    const workComposer = segment.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
    if (workComposer && findComposer(lexicon, workComposer[2]) && !findComposer(lexicon, workComposer[1])) {
      rows.push({ composer: workComposer[2], work: workComposer[1], source: segment, section: section });
      section = "";
      return;
    }

    const patterns = [
      /^(.+?)\s*[:\u2014\u2013]\s*(.+)$/,
      /^(.+?)\s*,\s*(.+)$/,
      /^(.+?)\s+by\s+(.+)$/i
    ];
    for (let i = 0; i < patterns.length; i++) {
      const m = segment.match(patterns[i]);
      if (!m) continue;
      if (findComposer(lexicon, m[1])) {
        rows.push({ composer: m[1], work: m[2], source: segment, section: section });
        section = "";
        return;
      }
      if (findComposer(lexicon, m[2])) {
        rows.push({ composer: m[2], work: m[1], source: segment, section: section });
        section = "";
        return;
      }
    }

    if (findComposer(lexicon, segment)) {
      currentComposer = segment;
      return;
    }
    if (currentComposer) {
      rows.push({ composer: currentComposer, work: segment, source: segment, section: section });
    } else {
      rows.push({ composer: "", work: segment, source: segment, section: section });
    }
    section = "";
  });

  return parseRows(rows, lexicon);
}

module.exports = {
  parseRows,
  parseText,
  inferSection
};
