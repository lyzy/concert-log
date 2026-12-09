"use strict";

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'",
  nbsp: " ", ensp: " ", emsp: " ", thinsp: " ",
  mdash: "—", ndash: "–", hellip: "…", middot: "·", bull: "•",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  laquo: "«", raquo: "»", lsaquo: "‹", rsaquo: "›",
  copy: "©", reg: "®", trade: "™", euro: "€", pound: "£", yen: "¥",
  sect: "§", para: "¶", deg: "°", plusmn: "±", times: "×", divide: "÷",
  frac12: "½", frac14: "¼", frac34: "¾", sup2: "²", sup3: "³",
  micro: "µ", acute: "´", uml: "¨", cedil: "¸", ordf: "ª", ordm: "º",
  not: "¬", shy: "­", macr: "¯", iquest: "¿", iexcl: "¡", cent: "¢",
  curren: "¤", brvbar: "¦",
  agrave: "à", aacute: "á", acirc: "â", atilde: "ã", auml: "ä", aring: "å", aelig: "æ", ccedil: "ç",
  egrave: "è", eacute: "é", ecirc: "ê", euml: "ë",
  igrave: "ì", iacute: "í", icirc: "î", iuml: "ï",
  ntilde: "ñ", ograve: "ò", oacute: "ó", ocirc: "ô", otilde: "õ", ouml: "ö", oslash: "ø",
  ugrave: "ù", uacute: "ú", ucirc: "û", uuml: "ü", yacute: "ý", yuml: "ÿ", szlig: "ß",
  Agrave: "À", Aacute: "Á", Acirc: "Â", Atilde: "Ã", Auml: "Ä", Aring: "Å", AElig: "Æ", Ccedil: "Ç",
  Egrave: "È", Eacute: "É", Ecirc: "Ê", Euml: "Ë",
  Igrave: "Ì", Iacute: "Í", Icirc: "Î", Iuml: "Ï",
  Ntilde: "Ñ", Ograve: "Ò", Oacute: "Ó", Ocirc: "Ô", Otilde: "Õ", Ouml: "Ö", Oslash: "Ø",
  Ugrave: "Ù", Uacute: "Ú", Ucirc: "Û", Uuml: "Ü", Yacute: "Ý",
  scaron: "š", Scaron: "Š", zcaron: "ž", Zcaron: "Ž", ccaron: "č", Ccaron: "Č",
  rcaron: "ř", Rcaron: "Ř", ecaron: "ě", Ecaron: "Ě", ncaron: "ň", Ncaron: "Ň",
  uuring: "ů", Uuring: "Ů", aogon: "ą", Aogon: "Ą", eogon: "ę", Eogon: "Ę",
  lstrok: "ł", Lstrok: "Ł", sstrok: "ś", Sstrok: "Ś", zacute: "ź", Zacute: "Ź",
  zdot: "ż", Zdot: "Ż", oacute2: "ó"
};

function decodeEntities(value) {
  return String(value == null ? "" : value)
    .replace(/&#x([0-9a-f]+);/gi, function (_, hex) {
      try { return String.fromCodePoint(parseInt(hex, 16)); } catch (e) { return ""; }
    })
    .replace(/&#(\d+);/g, function (_, dec) {
      try { return String.fromCodePoint(parseInt(dec, 10)); } catch (e) { return ""; }
    })
    .replace(/&([a-zA-Z][a-zA-Z0-9]+);/g, function (all, name) {
      return Object.prototype.hasOwnProperty.call(ENTITIES, name) ? ENTITIES[name] : all;
    });
}

function stripTags(value) {
  return decodeEntities(String(value == null ? "" : value)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|td|tr|li|h[1-6]|table)>/gi, " ")
    .replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function stripAccents(value) {
  return String(value == null ? "" : value).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function normalizeKey(value) {
  return stripAccents(value)
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeWorkKey(value) {
  let t = normalizeKey(value);
  t = t.replace(/\([^)]*\)/g, " ");
  t = t.replace(/\bfrom\b[\s\S]*$/g, " ");
  t = t.replace(/\b(?:op|opus)\.?\s*\d+[a-z]?(?:\s*,?\s*(?:no|number)\.?\s*\d+)?/g, " ");
  t = t.replace(/\b(?:k|bwv|d|h|sz|m|rv|s|hob|woo|trv|wq|hwv)\.?\s*\d+/g, " ");
  return t.replace(/\s+/g, " ").trim();
}

function normalizeOpus(value) {
  return normalizeKey(value)
    .replace(/\b(?:opus|op)\b/g, "op")
    .replace(/\b(?:number|no)\b/g, "no")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeCatalog(value) {
  return normalizeKey(value);
}

function extractOpus(value) {
  const m = String(value == null ? "" : value).match(/\bOp(?:us)?\.?\s*\d+[A-Za-z]?(?:\s*[,/]?\s*No\.?\s*\d+)?/i);
  return m ? m[0].replace(/\s+/g, " ").trim() : "";
}

function extractCatalog(value) {
  const m = String(value == null ? "" : value).match(/\b(?:H|D|Sz|M|K|BWV|RV|S|Hob|WoO)\.?\s*\d+/);
  return m ? m[0].replace(/\s+/g, " ").trim() : "";
}

function parseLcsdDate(value) {
  const m = String(value == null ? "" : value).match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
  if (!m) return "";
  const year = m[3].length === 2 ? "20" + m[3] : m[3];
  return year + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
}

function splitSegments(value) {
  return String(value == null ? "" : value)
    .replace(/\r\n?/g, "\n")
    .split(/[\n;|•·]/)
    .map(function (s) { return s.replace(/\s+/g, " ").trim(); })
    .filter(Boolean);
}

const VENUE_MAP = new Map([
  ["concert hall hong kong city hall", "Hong Kong City Hall Concert Hall"],
  ["hong kong city hall concert hall", "Hong Kong City Hall Concert Hall"],
  ["concert hall hong kong cultural centre", "Hong Kong Cultural Centre Concert Hall"],
  ["hong kong cultural centre concert hall", "Hong Kong Cultural Centre Concert Hall"],
  ["grand theatre hong kong cultural centre", "Hong Kong Cultural Centre Grand Theatre"],
  ["hong kong cultural centre grand theatre", "Hong Kong Cultural Centre Grand Theatre"],
  ["sha tin town hall", "Sha Tin Town Hall"],
  ["shenzhen concert hall", "Shenzhen Concert Hall"]
]);

function canonicalVenue(value) {
  const key = normalizeKey(value);
  return VENUE_MAP.get(key) || String(value == null ? "" : value).trim();
}

module.exports = {
  decodeEntities,
  stripTags,
  stripAccents,
  normalizeKey,
  normalizeWorkKey,
  normalizeOpus,
  normalizeCatalog,
  extractOpus,
  extractCatalog,
  parseLcsdDate,
  splitSegments,
  canonicalVenue
};
