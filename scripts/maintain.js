#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { loadLexicon } = require("../maintain/lexicon");
const { fetchText } = require("../maintain/fetch");
const { parseHtml } = require("../maintain/registry");
const { parseGeneric } = require("../maintain/adapters/generic");
const { extractWithAi } = require("../maintain/extract/ai");
const { stripTags } = require("../maintain/normalize");
const { formatPreview, toJSON } = require("../maintain/preview");
const { saveParsed } = require("../maintain/write");

const ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");

function usage() {
  console.log([
    "Usage:",
    "  node scripts/maintain.js --url <url> [--dry-run] [--json] [--explain]",
    "  node scripts/maintain.js --url <url> --ai [--model opencode/big-pickle] [--agent extract]",
    "  node scripts/maintain.js --html <saved.html> [--url <original-url>] [--ai]",
    "  node scripts/maintain.js --text \"programme text\" [--ai] [--dry-run]",
    "  node scripts/maintain.js --file <programme.txt> [--ai] [--dry-run]",
    "  node scripts/maintain.js --url <url> --write [--update <concert_id>]",
    "",
    "Options:",
    "  --url         Fetch an event page; known adapters first, otherwise the generic extractor.",
    "  --html        Parse a saved HTML file; combine with --url to test a known adapter.",
    "  --text        Parse a pasted programme text.",
    "  --file        Parse a programme text file.",
    "  --ai          Use OpenCode + the read-only extract agent instead of generic parsing.",
    "  --model       OpenCode model (default: opencode/big-pickle).",
    "  --agent       OpenCode agent (default: extract).",
    "  --save-html   Save the fetched HTML for debugging or fixture creation.",
    "  --save-text   Save the cleaned text sent to the AI.",
    "  --explain     Print the adapter, confidence and program source.",
    "  --write       Save the proposed event to the CSVs (new event or --update).",
    "  --update      Update an existing concert_id; keeps existing encore rows.",
    "  --json        Print the proposal as JSON instead of a table.",
    "  --dry-run     Default; never writes.",
    "  --help        Show this help.",
    "",
    "Rules:",
    "  - Complete sets/standalone works -> weight 1.",
    "  - Excerpts, single dances/waltzes, encores -> weight 0.1.",
    "  - AI is read-only and is validated against the local lexicon before writing."
  ].join("\n"));
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--url" || arg === "--text" || arg === "--file" || arg === "--html" || arg === "--save-html" || arg === "--save-text" || arg === "--model" || arg === "--agent" || arg === "--update") {
      args[arg.slice(2)] = argv[++i] || "";
    } else if (arg === "--ai") {
      args.ai = true;
    } else if (arg === "--write") {
      args.write = true;
    } else if (arg === "--json") {
      args.json = true;
    } else if (arg === "--explain") {
      args.explain = true;
    } else if (arg === "--dry-run") {
      args.dryRun = true;
    } else if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else {
      args._.push(arg);
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return;
  }

  const lexicon = loadLexicon(DATA_DIR);
  let event = null;
  let pieces = [];
  let warnings = [];
  let adapter = "";
  let confidence = "";
  let programSource = "";
  let sourceText = "";

  if (args.html) {
    sourceText = fs.readFileSync(args.html, "utf8");
    process.stderr.write("parsed " + args.html + " (" + sourceText.length + " bytes)\n");
  } else if (args.url) {
    sourceText = await fetchText(args.url);
    if (args["save-html"]) {
      fs.writeFileSync(args["save-html"], sourceText, "utf8");
      process.stderr.write("saved " + args["save-html"] + "\n");
    }
    process.stderr.write("fetched " + args.url + " (" + sourceText.length + " bytes)\n");
  } else if (args.text || args.file) {
    sourceText = args.text ? args.text : fs.readFileSync(args.file, "utf8");
  } else {
    usage();
    process.exitCode = 1;
    return;
  }

  if (args.ai) {
    if (args["save-text"]) {
      fs.writeFileSync(args["save-text"], stripTags(sourceText), "utf8");
      process.stderr.write("saved " + args["save-text"] + "\n");
    }
    const ai = await extractWithAi(sourceText, {
      lexicon: lexicon,
      model: args.model,
      agent: args.agent,
      cwd: ROOT
    });
    event = ai.event;
    pieces = ai.pieces;
    warnings = ai.warnings;
    adapter = ai.adapter;
    confidence = ai.confidence;
    programSource = ai.programSource;
  } else if (args.html || args.url) {
    const parsed = parseHtml(sourceText, args.url || "", lexicon);
    event = parsed.event;
    pieces = parsed.pieces;
    warnings = parsed.warnings;
    adapter = parsed.adapter;
    confidence = parsed.confidence;
    programSource = parsed.programSource;
  } else {
    const parsed = parseGeneric(sourceText, lexicon);
    event = parsed.event;
    pieces = parsed.pieces;
    warnings = parsed.warnings;
    adapter = "text";
    confidence = pieces.length ? "low" : "none";
    programSource = "text";
  }

  if (args.explain) {
    process.stderr.write("adapter=" + adapter + " confidence=" + confidence + " programSource=" + programSource + "\n");
  }

  if (args.json) {
    process.stdout.write(JSON.stringify(toJSON(event, pieces, warnings), null, 2) + "\n");
  } else {
    process.stdout.write(formatPreview(event, pieces, warnings) + "\n");
  }

  if (args.write) {
    if (!event.date || !event.venue) {
      throw new Error("event needs a date and venue before writing; use --url with structured data, --ai, --html with a known adapter, or add them manually");
    }
    const result = saveParsed({
      dataDir: DATA_DIR,
      rootDir: ROOT,
      event: event,
      pieces: pieces,
      updateId: args.update || ""
    });
    process.stderr.write("saved concert_id " + result.concert_id + "\n");
  } else if (args.update) {
    process.stderr.write("dry run; --update has no effect without --write\n");
  }
}

main().catch(function (error) {
  process.stderr.write("error: " + error.message + "\n");
  process.exitCode = 1;
});
