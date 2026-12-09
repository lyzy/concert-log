"use strict";

function splitWorkParts(work) {
  const text = String(work == null ? "" : work).trim();
  if (/Danza\s+Espa[nñ]ola\s+No\.\s*2\s*&\s*No\.\s*1/i.test(text)) {
    return ["Danza Española No. 2", "Danza Española No. 1"];
  }
  return [text];
}

function inferWeight(workTitle, options) {
  const opts = options || {};
  const existing = String(opts.existingWeight == null ? "" : opts.existingWeight).trim();
  if (existing !== "") return Number(existing);

  if (opts.section && /^encore\b/i.test(String(opts.section).trim())) return 0.1;
  if (opts.tag && /opera/i.test(String(opts.tag))) return 0.1;

  const text = String(workTitle == null ? "" : workTitle).trim();
  if (/\b(from|excerpt|selection)\b/i.test(text)) return 0.1;
  if (/\b(?:waltz|dance|nocturne|prelude|etude|song)\b/i.test(text) && /\bno\.?\s*\d+/i.test(text)) return 0.1;
  if (/^\d+\s+(german|polish|czech|romanian|hungarian|slavonic)\s+dances?$/i.test(text)) return 1;
  return 1;
}

function inferSection(text) {
  const value = String(text == null ? "" : text);
  if (/^encore\b/i.test(value) || /\bencore\b/i.test(value)) return "encore";
  return "";
}

function inferTag(workTitle, options) {
  const opts = options || {};
  const existing = String(opts.existingTag == null ? "" : opts.existingTag).trim();
  if (existing) return existing;
  if (/\b(opera|from\s+la\s+vida\s+breve|from\s+el\s+amor\s+brujo)\b/i.test(String(workTitle || ""))) {
    return "Opera";
  }
  return "";
}

function inferPeriod(composer, options) {
  const opts = options || {};
  if (opts.existingPeriod) return opts.existingPeriod;
  if (composer && composer.period) return composer.period;
  return "";
}

module.exports = {
  splitWorkParts,
  inferWeight,
  inferSection,
  inferTag,
  inferPeriod
};
