"use strict";

const USER_AGENT = "concert-log-maintainer/0.1 (+https://github.com/lyzy/concert-log)";

async function fetchText(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      "Accept": "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8"
    },
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) {
    throw new Error("HTTP " + response.status + " " + response.statusText + " for " + url);
  }
  return await response.text();
}

module.exports = { fetchText, USER_AGENT };
