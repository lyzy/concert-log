"use strict";

const fs = require("fs");
const path = require("path");
const { parse } = require("../lib/parse");
const {
  normalizeKey,
  normalizeWorkKey,
  normalizeOpus,
  normalizeCatalog,
  extractOpus,
  extractCatalog
} = require("./normalize");

const COMPOSER_ALIASES = {
  "martin": "Bohuslav Martinů",
  "martinu": "Bohuslav Martinů",
  "bohuslav martinu": "Bohuslav Martinů",
  "falla": "Manuel de Falla",
  "de falla": "Manuel de Falla",
  "manuel de falla": "Manuel de Falla",
  "chopin": "Fryderyk Chopin",
  "frederic chopin": "Fryderyk Chopin",
  "fryderyk chopin": "Fryderyk Chopin",
  "bartok": "Béla Bartók",
  "bela bartok": "Béla Bartók",
  "albeniz": "Isaac Albéniz",
  "isaac albeniz": "Isaac Albéniz",
  "szymanowski": "Karol Szymanowski",
  "karol szymanowski": "Karol Szymanowski",
  "ginastera": "Alberto Ginastera",
  "alberto ginastera": "Alberto Ginastera",
  "piazzolla": "Astor Piazzolla",
  "astor piazzolla": "Astor Piazzolla",
  "paderewski": "Ignacy Jan Paderewski",
  "ignacy jan paderewski": "Ignacy Jan Paderewski",
  "schubert": "Franz Schubert",
  "franz schubert": "Franz Schubert",
  "brahms": "Johannes Brahms",
  "johannes brahms": "Johannes Brahms",
  "mozart": "Wolfgang Amadeus Mozart",
  "wolfgang amadeus mozart": "Wolfgang Amadeus Mozart",
  "beethoven": "Ludwig van Beethoven",
  "ludwig van beethoven": "Ludwig van Beethoven",
  "bach": "Johann Sebastian Bach",
  "johann sebastian bach": "Johann Sebastian Bach",
  "strauss": "Richard Strauss",
  "richard strauss": "Richard Strauss",
  "mahler": "Gustav Mahler",
  "gustav mahler": "Gustav Mahler",
  "ravel": "Maurice Ravel",
  "maurice ravel": "Maurice Ravel",
  "debussy": "Claude Debussy",
  "claude debussy": "Claude Debussy",
  "tchaikovsky": "Pyotr Ilyich Tchaikovsky",
  "pyotr ilyich tchaikovsky": "Pyotr Ilyich Tchaikovsky",
  "rachmaninoff": "Sergei Rachmaninoff",
  "sergei rachmaninoff": "Sergei Rachmaninoff",
  "sibelius": "Jean Sibelius",
  "jean sibelius": "Jean Sibelius",
  "shostakovich": "Dmitri Shostakovich",
  "dmitri shostakovich": "Dmitri Shostakovich",
  "salonen": "Esa-Pekka Salonen",
  "esa-pekka salonen": "Esa-Pekka Salonen",
  "grieg": "Edvard Grieg",
  "edvard grieg": "Edvard Grieg",
  "liszt": "Franz Liszt",
  "franz liszt": "Franz Liszt",
  "mendelssohn": "Felix Mendelssohn",
  "felix mendelssohn": "Felix Mendelssohn",
  "stravinsky": "Igor Stravinsky",
  "igor stravinsky": "Igor Stravinsky",
  "verdi": "Giuseppe Verdi",
  "giuseppe verdi": "Giuseppe Verdi",
  "puccini": "Giacomo Puccini",
  "giacomo puccini": "Giacomo Puccini",
  "paganini": "Niccolò Paganini",
  "niccolo paganini": "Niccolò Paganini"
};

function loadLexicon(dataDir) {
  const programmes = parse(fs.readFileSync(path.join(dataDir, "programmes.csv"), "utf8"));
  const composers = new Map();
  const works = [];

  programmes.forEach(function (p) {
    if (!p.work_title) return;
    const full = p.composer_full || p.composer || "";
    const period = p.period || "";
    if (p.composer) {
      composers.set(normalizeKey(p.composer), {
        composer: p.composer,
        composer_full: full,
        period: period
      });
    }
    if (full) {
      composers.set(normalizeKey(full), {
        composer: p.composer || full,
        composer_full: full,
        period: period
      });
    }
    works.push({
      composer: p.composer || "",
      composer_full: full,
      work_title: p.work_title,
      opus: p.opus || "",
      catalog: p.catalog || "",
      period: period,
      weight: p.weight || "",
      tag: p.tag || "",
      section: p.section || "",
      notes: p.notes || "",
      soloists: p.soloists || "",
      core: normalizeWorkKey(p.work_title),
      opusKey: normalizeOpus(p.opus || ""),
      catalogKey: normalizeCatalog(p.catalog || "")
    });
  });

  Object.keys(COMPOSER_ALIASES).forEach(function (alias) {
    const target = COMPOSER_ALIASES[alias];
    const entry = composers.get(normalizeKey(target));
    if (entry && !composers.has(normalizeKey(alias))) {
      composers.set(normalizeKey(alias), entry);
    }
  });

  return { dataDir: dataDir, composers: composers, works: works };
}

function findComposer(lexicon, text) {
  const key = normalizeKey(text);
  if (!key) return null;
  if (lexicon.composers.has(key)) return lexicon.composers.get(key);

  const keys = Array.from(lexicon.composers.keys());
  const contained = keys.filter(function (k) {
    return k.length >= 3 && (k.includes(key) || key.includes(k));
  });
  if (contained.length === 1) return lexicon.composers.get(contained[0]);
  if (contained.length > 1) {
    const sorted = contained.slice().sort(function (a, b) { return b.length - a.length; });
    return lexicon.composers.get(sorted[0]);
  }

  let best = null;
  keys.forEach(function (k) {
    if (Math.abs(k.length - key.length) > 3) return;
    const d = levenshtein(key, k);
    if (!best || d < best.d) best = { d: d, k: k };
  });
  if (best && best.d <= 2) return lexicon.composers.get(best.k);
  return null;
}

function findWork(lexicon, composer, workText) {
  const composerKey = composer ? normalizeKey(composer.composer_full || composer.composer) : "";
  const composerSurname = composer ? normalizeKey(composer.composer) : "";
  const core = normalizeWorkKey(workText);
  const opusKey = normalizeOpus(extractOpus(workText));
  const catalogKey = normalizeCatalog(extractCatalog(workText));

  const list = lexicon.works.filter(function (w) {
    if (!composerKey) return true;
    const wf = normalizeKey(w.composer_full);
    const ws = normalizeKey(w.composer);
    return wf === composerKey || ws === composerKey || wf === composerSurname || ws === composerSurname;
  });

  if (opusKey) {
    const byOpus = list.find(function (w) { return w.opusKey && w.opusKey === opusKey; });
    if (byOpus) return byOpus;
  }
  if (catalogKey) {
    const byCatalog = list.find(function (w) { return w.catalogKey && w.catalogKey === catalogKey; });
    if (byCatalog) return byCatalog;
  }

  const exact = list.filter(function (w) { return w.core === core; });
  if (exact.length === 1) return exact[0];

  const contained = list.filter(function (w) {
    return w.core && core && (w.core.includes(core) || core.includes(w.core));
  });
  if (contained.length === 1) return contained[0];
  if (contained.length > 1) {
    return contained.slice().sort(function (a, b) {
      return similarity(b.core, core) - similarity(a.core, core);
    })[0];
  }

  if (list.length === 1) return list[0];
  return null;
}

function levenshtein(a, b) {
  const s = String(a == null ? "" : a);
  const t = String(b == null ? "" : b);
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  let prev = new Array(t.length + 1);
  let curr = new Array(t.length + 1);
  for (let j = 0; j <= t.length; j++) prev[j] = j;
  for (let i = 1; i <= s.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const swap = prev;
    prev = curr;
    curr = swap;
  }
  return prev[t.length];
}

function similarity(a, b) {
  const s = String(a == null ? "" : a);
  const t = String(b == null ? "" : b);
  if (!s && !t) return 1;
  return 1 - levenshtein(s, t) / Math.max(s.length, t.length, 1);
}

module.exports = {
  COMPOSER_ALIASES,
  loadLexicon,
  findComposer,
  findWork,
  levenshtein,
  similarity
};
