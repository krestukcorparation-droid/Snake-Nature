// server.js — общий рейтинг всех игроков «Змейка: живая природа»
// Запуск: node server.js  (нужен Node.js с nodejs.org, пакетов не требуется)
const http = require("http");
const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "leaderboard.json");
const PORT = process.env.PORT || 3000;
const MAX_ROWS = 100;

function loadBoard() {
  try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) { return []; }
}
function saveBoard(b) {
  fs.writeFileSync(FILE, JSON.stringify(b.slice(0, MAX_ROWS)), "utf8");
}
function cleanName(n) {
  return String(n || "Аноним").slice(0, 24).replace(/[<>&"']/g, "");
}
// Код страны: две буквы (by, ru...). Старые эмодзи-флаги конвертируем.
function cleanCC(v) {
  if (typeof v !== "string") return "";
  if (/^[a-z]{2}$/.test(v)) return v;
  if (/^[A-Z]{2}$/.test(v)) return v.toLowerCase();
  const A = 0x1F1E6; let cc = "";
  for (const ch of v) {
    const d = ch.codePointAt(0) - A;
    if (d >= 0 && d <= 25) cc += String.fromCharCode(97 + d);
    else return "";
  }
  return cc.length === 2 ? cc : "";
}
function send(res, code, obj) {
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(JSON.stringify(obj));
}

const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];

  if (req.method === "OPTIONS") return send(res, 200, { ok: true });

  // Сама игра — с этого же адреса, для всех игроков
  if (req.method === "GET" && (url === "/" || url === "/index.html")) {
    try {
      const html = fs.readFileSync(path.join(__dirname, "index.html"));
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
    } catch (e) { res.writeHead(404); res.end("index.html не найден рядом с server.js"); }
    return;
  }

  // Мировой рейтинг всем игрокам
  if (req.method === "GET" && url === "/api/leaderboard") {
    return send(res, 200, { board: loadBoard() });
  }

  // Новый результат игрока
  if (req.method === "POST" && url === "/api/leaderboard") {
    let data = "";
    req.on("data", chunk => { data += chunk; if (data.length > 10000) req.destroy(); });
    req.on("end", () => {
      try {
        const j = JSON.parse(data);
        const name = cleanName(j.name);
        const score = Math.floor(Number(j.score) || 0);
        const level = Math.min(1000, Math.max(1, Math.floor(Number(j.level) || 1)));
        const cc = cleanCC(j.cc || j.flag);
        if (score <= 0) return send(res, 400, { error: "score" });

        const board = loadBoard();
        const existing = board.find(r => r.name === name);
        if (existing) {
          if (score > existing.score) existing.score = score;
          existing.level = Math.max(existing.level || 1, level);
          if (cc) existing.cc = cc;
        } else {
          board.push({ name, score, level, cc, t: Date.now() });
        }
        board.sort((a, b) => b.score - a.score);
        saveBoard(board);
        send(res, 200, { ok: true, board: board.slice(0, MAX_ROWS) });
      } catch (e) { send(res, 400, { error: "bad json" }); }
    });
    return;
  }

  send(res, 404, { error: "not found" });
});

server.listen(PORT, () => console.log("Сервер рейтинга работает на порту " + PORT));
