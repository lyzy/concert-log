"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const DEFAULT_MODEL = "opencode/big-pickle";
const DEFAULT_AGENT = "extract";

function opencodeCommand() {
  if (process.env.AI_OPENCODE_CMD) return process.env.AI_OPENCODE_CMD;
  if (process.platform === "win32") {
    const appData = process.env.APPDATA || path.join(process.env.USERPROFILE || "", "AppData", "Roaming");
    const exe = path.join(appData, "npm", "node_modules", "opencode-ai", "bin", "opencode.exe");
    if (fs.existsSync(exe)) return exe;
    return "opencode.cmd";
  }
  return "opencode";
}

function parseAiText(text) {
  const cleaned = String(text || "").replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new Error("AI did not return JSON");
  return JSON.parse(cleaned.slice(start, end + 1));
}

function runOpencode(options) {
  const opts = options || {};
  const text = String(opts.text == null ? "" : opts.text);
  const model = opts.model || process.env.AI_MODEL || DEFAULT_MODEL;
  const agent = opts.agent || process.env.AI_AGENT || DEFAULT_AGENT;
  const cwd = opts.cwd || process.cwd();
  const timeoutMs = opts.timeoutMs || 240000;
  const prompt = opts.prompt || "Extract the event and programme from the attached file. Return JSON only.";
  const tmp = path.join(os.tmpdir(), "concert-maintain-" + process.pid + "-" + Date.now() + ".txt");
  fs.writeFileSync(tmp, text, "utf8");
  const args = [
    "run",
    prompt,
    "--agent", agent,
    "--model", model,
    "--format", "json",
    "--file", tmp
  ];

  return new Promise(function (resolve, reject) {
    const cmd = opencodeCommand();
    const child = spawn(cmd, args, { cwd: cwd, shell: /\.cmd$/i.test(cmd), windowsHide: true });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = function (fn, value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { fs.unlinkSync(tmp); } catch (e) {}
      fn(value);
    };
    const timer = setTimeout(function () {
      try { child.kill(); } catch (e) {}
      finish(reject, new Error("opencode timed out after " + timeoutMs + "ms"));
    }, timeoutMs);

    child.stdout.on("data", function (chunk) { stdout += chunk.toString("utf8"); });
    child.stderr.on("data", function (chunk) { stderr += chunk.toString("utf8"); });
    child.on("error", function (error) { finish(reject, error); });
    child.on("close", function (code) {
      if (settled) return;
      if (code !== 0) {
        finish(reject, new Error("opencode exited " + code + (stderr ? ": " + stderr.trim().slice(-500) : "")));
        return;
      }
      const events = [];
      stdout.split(/\r?\n/).forEach(function (line) {
        const value = line.trim();
        if (!value) return;
        try { events.push(JSON.parse(value)); } catch (e) {}
      });
      const errorEvent = events.find(function (event) { return event && event.type === "error"; });
      if (errorEvent) {
        finish(reject, new Error("opencode error: " + JSON.stringify(errorEvent.error || errorEvent)));
        return;
      }
      const textParts = events
        .filter(function (event) { return event && event.type === "text" && event.part && typeof event.part.text === "string"; })
        .map(function (event) { return event.part.text; });
      const finalText = textParts.join("\n").trim();
      try {
        finish(resolve, { json: parseAiText(finalText), rawText: finalText, events: events });
      } catch (error) {
        finish(reject, new Error("could not parse AI JSON: " + error.message + "\n" + finalText.slice(0, 1000)));
      }
    });
  });
}

module.exports = {
  runOpencode,
  parseAiText,
  opencodeCommand,
  DEFAULT_MODEL,
  DEFAULT_AGENT
};
