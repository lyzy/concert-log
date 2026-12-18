"use strict";

// Apple Music helpers for the local admin editor.
// No dependencies: uses Node's https module to query Apple's public iTunes
// Lookup API and to download artwork into docs/img/recordings/.

const https = require("https");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const ALLOWED_HOSTS = ["music.apple.com", "geo.music.apple.com"];
const LOOKUP_HOST = "itunes.apple.com";
const TIME_RE = /^[a-z]{2}$/i;

function parseAlbumUrl(input) {
  const raw = String(input == null ? "" : input).trim();
  if (!raw) throw new Error("Apple Music URL is required");
  let u;
  try {
    u = new URL(raw);
  } catch (e) {
    throw new Error("Invalid Apple Music URL");
  }
  if (u.protocol !== "https:") throw new Error("Apple Music URL must use https://");
  const host = u.hostname.toLowerCase();
  if (ALLOWED_HOSTS.indexOf(host) === -1) {
    throw new Error("Apple Music URL must point to music.apple.com");
  }
  const parts = u.pathname.split("/").filter(Boolean);
  let store = "us";
  let rest = parts;
  if (parts.length >= 4 && TIME_RE.test(parts[0])) {
    store = parts[0].toLowerCase();
    rest = parts.slice(1);
  }
  if (rest[0] !== "album" || !rest[1] || !/^\d+$/.test(rest[2] || "")) {
    throw new Error("Apple Music URL must be an album link (…/album/<name>/<id>)");
  }
  const albumId = rest[2];
  const slug = rest[1];
  return {
    store: store,
    albumId: albumId,
    slug: slug,
    url: "https://music.apple.com/" + store + "/album/" + slug + "/" + albumId
  };
}

function artworkUrl(url, size) {
  const s = String(url || "");
  const px = parseInt(size, 10) || 600;
  if (!s) return "";
  return s.replace(/\/\d+x\d+bb\.(jpg|jpeg|png)(\?.*)?$/i, "/" + px + "x" + px + "bb.$1");
}

function isAllowedImageHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  return h === "mzstatic.com" || h.endsWith(".mzstatic.com");
}

function getBuffer(url, options, redirects) {
  const opts = options || {};
  const left = redirects == null ? 3 : redirects;
  return new Promise(function (resolve, reject) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch (e) {
      return reject(new Error("Invalid URL"));
    }
    if (parsed.protocol !== "https:") return reject(new Error("Only https URLs are allowed"));
    if (opts.checkHost && !opts.checkHost(parsed.hostname)) {
      return reject(new Error("URL host is not allowed"));
    }
    const req = https.get(parsed, { headers: { "User-Agent": "concert-log-admin/1.0" } }, function (res) {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (left <= 0) return reject(new Error("Too many redirects"));
        let next;
        try {
          next = new URL(res.headers.location, parsed).toString();
        } catch (e) {
          return reject(new Error("Invalid redirect URL"));
        }
        return resolve(getBuffer(next, opts, left - 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error("HTTP " + res.statusCode));
      }
      const max = opts.maxBytes || 2 * 1024 * 1024;
      const chunks = [];
      let size = 0;
      res.on("data", function (chunk) {
        size += chunk.length;
        if (size > max) {
          req.destroy();
          return reject(new Error("Response too large"));
        }
        chunks.push(chunk);
      });
      res.on("end", function () {
        resolve({ headers: res.headers, body: Buffer.concat(chunks) });
      });
      res.on("error", reject);
    });
    req.setTimeout(opts.timeout || 15000, function () {
      req.destroy();
      reject(new Error("Request timed out"));
    });
    req.on("error", reject);
  });
}

function lookupAlbum(albumId, store) {
  const id = String(albumId || "").trim();
  const st = TIME_RE.test(String(store || "")) ? String(store).toLowerCase() : "us";
  if (!/^\d+$/.test(id)) return Promise.reject(new Error("albumId must be numeric"));
  const url = "https://" + LOOKUP_HOST + "/lookup?id=" + id + "&entity=album&country=" + st;
  return getBuffer(url, {
    maxBytes: 1024 * 1024,
    checkHost: function (h) { return h.toLowerCase() === LOOKUP_HOST; }
  }).then(function (res) {
    let data;
    try {
      data = JSON.parse(res.body.toString("utf8"));
    } catch (e) {
      throw new Error("Apple lookup returned invalid JSON");
    }
    const results = (data && data.results) || [];
    const album = results.filter(function (x) {
      return x && x.wrapperType === "collection" && String(x.collectionId) === id;
    })[0] || results[0];
    if (!album) throw new Error("Album not found in Apple lookup for storefront '" + st + "'");
    let canonical = "";
    if (album.collectionViewUrl) {
      try {
        const cu = new URL(album.collectionViewUrl);
        canonical = "https://music.apple.com" + cu.pathname;
      } catch (e) { canonical = ""; }
    }
    return {
      album_title: album.collectionName || "",
      album_artist: album.artistName || "",
      album_year: album.releaseDate ? String(album.releaseDate).slice(0, 4) : "",
      artwork_url: artworkUrl(album.artworkUrl100 || album.artworkUrl60 || "", 600),
      apple_music_url: canonical
    };
  });
}

function downloadCover(imageUrl, destDir, filename) {
  let parsed;
  try {
    parsed = new URL(String(imageUrl || ""));
  } catch (e) {
    return Promise.reject(new Error("Invalid artwork URL"));
  }
  if (parsed.protocol !== "https:" || !isAllowedImageHost(parsed.hostname)) {
    return Promise.reject(new Error("Artwork URL host is not allowed"));
  }
  const safeName = path.basename(String(filename || "cover.jpg")).replace(/[^a-zA-Z0-9._-]/g, "");
  if (!safeName) return Promise.reject(new Error("Invalid cover filename"));
  return getBuffer(parsed.toString(), {
    maxBytes: 6 * 1024 * 1024,
    timeout: 20000,
    checkHost: isAllowedImageHost
  }).then(function (res) {
    const type = String(res.headers["content-type"] || "").toLowerCase();
    if (type && type.indexOf("image/") !== 0) {
      throw new Error("Artwork response is not an image");
    }
    fs.mkdirSync(destDir, { recursive: true });
    const dest = path.join(destDir, safeName);
    fs.writeFileSync(dest, res.body);
    return { path: dest, bytes: res.body.length };
  });
}

module.exports = {
  parseAlbumUrl: parseAlbumUrl,
  artworkUrl: artworkUrl,
  lookupAlbum: lookupAlbum,
  downloadCover: downloadCover
};
