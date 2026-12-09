"use strict";

const { stripTags, decodeEntities, canonicalVenue } = require("../normalize");

function collectObjects(value, out) {
  if (!value) return;
  if (Array.isArray(value)) {
    value.forEach(function (item) { collectObjects(item, out); });
    return;
  }
  if (typeof value === "object") {
    out.push(value);
    if (value["@graph"]) collectObjects(value["@graph"], out);
  }
}

function isEventObject(value) {
  const type = value && value["@type"];
  const types = Array.isArray(type) ? type : [type];
  return types.some(function (item) {
    return /(^|\/)(Event|MusicEvent|TheaterEvent|Festival)$/i.test(String(item || ""));
  });
}

function extractJsonLd(html) {
  const scripts = String(html || "").match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];
  const objects = [];
  scripts.forEach(function (script) {
    const body = script
      .replace(/^<script[^>]*>/i, "")
      .replace(/<\/script>$/i, "")
      .trim();
    if (!body) return;
    try {
      collectObjects(JSON.parse(body), objects);
    } catch (e) {
      return;
    }
  });
  return objects.find(isEventObject) || null;
}

function extractMeta(html) {
  function get(re) {
    const match = String(html || "").match(re);
    return match ? decodeEntities(match[1]).trim() : "";
  }
  return {
    ogTitle: get(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i),
    ogDescription: get(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i),
    title: get(/<title[^>]*>([\s\S]*?)<\/title>/i),
    h1: get(/<h1[^>]*>([\s\S]*?)<\/h1>/i)
  };
}

function locationParts(location) {
  if (!location) return { name: "", city: "" };
  if (typeof location === "string") return { name: location, city: "" };
  const address = location.address;
  let city = "";
  let name = location.name || "";
  if (address && typeof address === "object") {
    city = address.addressLocality || "";
    if (!name) name = [address.streetAddress, address.addressLocality, address.addressRegion].filter(Boolean).join(", ");
  } else if (typeof address === "string" && !name) {
    name = address;
  }
  return { name: name, city: city };
}

function performerNames(performer) {
  if (!performer) return "";
  const list = Array.isArray(performer) ? performer : [performer];
  return list.map(function (item) {
    if (typeof item === "string") return item;
    return item && item.name ? item.name : "";
  }).filter(Boolean).join("; ");
}

function mapEvent(event) {
  const place = locationParts(event.location);
  const offers = event.offers ? (Array.isArray(event.offers) ? event.offers[0] : event.offers) : null;
  const price = offers && offers.price != null ? String(offers.price) : "";
  const currency = offers && offers.priceCurrency ? String(offers.priceCurrency) : "";
  return {
    title: event.name || "",
    date: String(event.startDate || "").slice(0, 10),
    venue: canonicalVenue(place.name),
    city: place.city,
    orchestra: "",
    conductor: "",
    soloists: performerNames(event.performer),
    event_type: "Concert",
    ticket_price: price,
    currency: currency,
    companion: "",
    notes: "Imported from JSON-LD.",
    review: ""
  };
}

function mapProgram(event) {
  const rows = [];
  const works = event.workPerformed ? (Array.isArray(event.workPerformed) ? event.workPerformed : [event.workPerformed]) : [];
  works.forEach(function (work) {
    if (typeof work === "string") {
      rows.push({ composer: "", work: work, source: "JSON-LD workPerformed" });
      return;
    }
    if (!work) return;
    const composerValue = work.composer;
    const composer = typeof composerValue === "string" ? composerValue : (composerValue && composerValue.name ? composerValue.name : "");
    rows.push({
      composer: composer,
      work: work.name || "",
      source: "JSON-LD workPerformed"
    });
  });
  const description = event.description ? stripTags(event.description) : "";
  return { rows: rows, description: description };
}

function extractStructured(html) {
  const eventObject = extractJsonLd(html);
  const meta = extractMeta(html);
  if (!eventObject) {
    return { event: null, rows: [], description: "", meta: meta };
  }
  const event = mapEvent(eventObject);
  const program = mapProgram(eventObject);
  return { event: event, rows: program.rows, description: program.description, meta: meta };
}

module.exports = {
  extractJsonLd,
  extractMeta,
  extractStructured,
  mapEvent,
  mapProgram
};
