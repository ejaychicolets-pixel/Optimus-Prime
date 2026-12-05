#!/usr/bin/env node
/* Optimus Prime Agent: lets the Optimus Prime app control THIS computer (Windows, Mac or Linux).
   No dependencies. Run:  node jarvis-agent.js
   Safety: every request needs the secret token, and the first request from each device
   has to be approved by you here in this window (type y). Nothing else is exposed. */
"use strict";
const http = require("http"), os = require("os"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const { execFile } = require("child_process");
const readline = require("readline");

const PORT = +process.env.JARVIS_PORT || 8787;
const CFG = path.join(os.homedir(), ".jarvis-agent.json");
let cfg = {};
try { cfg = JSON.parse(fs.readFileSync(CFG, "utf8")); } catch (e) {}
if (!cfg.token) { cfg.token = crypto.randomBytes(18).toString("hex"); fs.writeFileSync(CFG, JSON.stringify(cfg, null, 2), { mode: 0o600 }); }

const P = process.platform, approved = new Set();
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = q => new Promise(r => rl.question(q, a => r(/^y(es)?$/i.test(a.trim()))));
let asking = Promise.resolve();
const approve = ip => (asking = asking.then(() => approved.has(ip) ? true : ask(`\n[!] ${ip} wants to control this computer through Optimus Prime Allow? (y/N) `).then(ok => { if (ok) approved.add(ip); return ok; })));

const run = (cmd, args) => new Promise(res => execFile(cmd, args, { timeout: 8000, windowsHide: true }, err => res(err ? { ok: false, msg: "That did not work on this computer." } : { ok: true, msg: "Done." })));
const url = u => /^https?:\/\/\S+$/i.test(u);
const DEFAULT_APPS = ["chrome", "google chrome", "firefox", "edge", "safari", "spotify", "vlc", "code", "notepad", "calculator", "terminal", "files", "finder", "explorer", "discord", "zoom", "telegram", "whatsapp"];
const allowed = (cfg.apps && cfg.apps.length ? cfg.apps : DEFAULT_APPS).map(x => x.toLowerCase());
const nameOk = n => /^[\w .+-]{1,40}$/.test(n) && allowed.includes(n.toLowerCase());

const actions = {
  ping: () => ({ ok: true, msg: "Connected to " + os.hostname() + " (" + P + ")." }),
  open_url: a => !url(a) ? { ok: false, msg: "Only http and https links are allowed." } :
    P === "darwin" ? run("open", [a]) : P === "win32" ? run("rundll32", ["url.dll,FileProtocolHandler", a]) : run("xdg-open", [a]),
  open_app: a => !nameOk(a) ? { ok: false, msg: "That app is not on this computer's allowed list (apps in ~/.jarvis-agent.json)." } :
    P === "darwin" ? run("open", ["-a", a]) : P === "win32" ? run("cmd", ["/c", "start", "", a]) : run(a.toLowerCase().replace(/\s+/g, "-"), []),
  notify: a => P === "darwin" ? run("osascript", ["-e", `display notification ${JSON.stringify(String(a).slice(0, 120))} with title "Optimus Prime"`]) :
    P === "linux" ? run("notify-send", ["Optimus Prime", String(a).slice(0, 120)]) : { ok: false, msg: "Notices are not supported on this system." },
  lock: () => P === "win32" ? run("rundll32", ["user32.dll,LockWorkStation"]) : P === "darwin" ? run("pmset", ["displaysleepnow"]) : run("loginctl", ["lock-session"]),
  volume_up: () => P === "darwin" ? run("osascript", ["-e", "set volume output volume ((output volume of (get volume settings)) + 10)"]) : P === "linux" ? run("amixer", ["set", "Master", "10%+"]) : { ok: false, msg: "Volume is not supported on this system." },
  volume_down: () => P === "darwin" ? run("osascript", ["-e", "set volume output volume ((output volume of (get volume settings)) - 10)"]) : P === "linux" ? run("amixer", ["set", "Master", "10%-"]) : { ok: false, msg: "Volume is not supported on this system." },
  mute: () => P === "darwin" ? run("osascript", ["-e", "set volume output muted not (output muted of (get volume settings))"]) : P === "linux" ? run("amixer", ["set", "Master", "toggle"]) : { ok: false, msg: "Mute is not supported on this system." },
  play_pause: () => P === "linux" ? run("playerctl", ["play-pause"]) : { ok: false, msg: "Media keys are not supported on this system." },
  next: () => P === "linux" ? run("playerctl", ["next"]) : { ok: false, msg: "Media keys are not supported on this system." },
  prev: () => P === "linux" ? run("playerctl", ["previous"]) : { ok: false, msg: "Media keys are not supported on this system." }
};

const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-private-network": "true" };
const send = (res, code, obj) => { res.writeHead(code, { ...cors, "content-type": "application/json" }); res.end(JSON.stringify(obj)); };

http.createServer((req, res) => {
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  if (req.method !== "POST" || req.url !== "/command") return send(res, 404, { ok: false, msg: "Not found." });
  const given = Buffer.from((req.headers.authorization || "").replace(/^Bearer\s+/i, "")), real = Buffer.from(cfg.token);
  if (given.length !== real.length || !crypto.timingSafeEqual(given, real)) return send(res, 401, { ok: false, msg: "Wrong token." });
  let body = ""; req.on("data", c => { body += c; if (body.length > 4096) req.destroy(); });
  req.on("end", async () => {
    let j; try { j = JSON.parse(body); } catch (e) { return send(res, 400, { ok: false, msg: "Bad request." }); }
    const ip = req.socket.remoteAddress;
    if (!(await approve(ip))) return send(res, 403, { ok: false, msg: "The owner of this computer said no." });
    const f = Object.prototype.hasOwnProperty.call(actions, j.action) ? actions[j.action] : null;
    if (!f) return send(res, 400, { ok: false, msg: "Unknown command." });
    console.log(new Date().toLocaleTimeString(), ip, j.action, String(j.arg || "").slice(0, 60));
    send(res, 200, await f(String(j.arg || "")));
  });
}).listen(PORT, () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === "IPv4" && !i.internal).map(i => i.address);
  console.log("Optimus Prime Agent running.\n\nIn the app: AI CONTROL > + LINK ANOTHER DEVICE\n  Address: " + ips.map(i => `http://${i}:${PORT}`).join("  or  ") + "\n  Token:   " + cfg.token + "\n\nYou will be asked here to approve each new device. Ctrl+C stops it.\n");
});
