const express = require("express");
const helmet = require("helmet");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const DB_FILE = path.join(DATA_DIR, "database.json");
const USER = process.env.ADMIN_USERNAME || "admin";
const PASS = process.env.ADMIN_PASSWORD || "";
const SECRET = process.env.SESSION_SECRET || "";

if (process.env.NODE_ENV === "production" && (!PASS || PASS.length < 12 || !SECRET)) {
  console.error("Set ADMIN_PASSWORD (12+ chars) and SESSION_SECRET in Render environment.");
  process.exit(1);
}
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const initial = {
  rules: {
    FREE_FIRE: { name: "Free Fire", kills: 1, placements: {1:12,2:9,3:8,4:7,5:6,6:5,7:4,8:3,9:2,10:1} },
    BGMI: { name: "BGMI", kills: 1, placements: {1:15,2:12,3:10,4:8,5:6,6:4,7:2,8:1} }
  },
  tournaments: [],
  teams: [],
  results: []
};

function loadDB() {
  try {
    const saved = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    return {
      rules: saved.rules || structuredClone(initial.rules),
      tournaments: Array.isArray(saved.tournaments) ? saved.tournaments : [],
      teams: Array.isArray(saved.teams) ? saved.teams : [],
      results: Array.isArray(saved.results) ? saved.results : []
    };
  } catch {
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
    return structuredClone(initial);
  }
}
let db = loadDB();
function saveDB() { fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }
function id() { return crypto.randomUUID(); }
function safeEqual(a, b) {
  const aa = Buffer.from(String(a)); const bb = Buffer.from(String(b));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET || "development-only-secret").update(body).digest("base64url");
  return body + "." + sig;
}
function verify(token) {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto.createHmac("sha256", SECRET || "development-only-secret").update(body).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    return payload.exp > Date.now() ? payload : null;
  } catch { return null; }
}
function auth(req, res, next) {
  const token = (req.headers.cookie || "").split(";").map(x => x.trim()).find(x => x.startsWith("sarkar_session="))?.slice(15);
  const session = verify(token);
  if (!session || session.role !== "admin") return res.status(401).json({ error: "Admin login required." });
  next();
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "public")));

const upload = multer({
  storage: multer.diskStorage({
    destination: (_, __, cb) => cb(null, UPLOAD_DIR),
    filename: (_, file, cb) => cb(null, Date.now() + "-" + crypto.randomBytes(5).toString("hex") + path.extname(file.originalname).slice(0, 8))
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_, file, cb) => cb(null, /^image\/(png|jpeg|webp)$/.test(file.mimetype))
});

app.get("/api/health", (_, res) => res.json({ ok: true }));
app.get("/api/public", (_, res) => res.json({
  rules: db.rules,
  tournaments: db.tournaments.filter(t => t.status !== "hidden"),
  teams: db.teams,
  results: db.results
}));

app.post("/api/login", (req, res) => {
  const { username, password } = req.body || {};
  if (!PASS && process.env.NODE_ENV !== "production") {
    if (!safeEqual(username, USER) || !safeEqual(password, "change-me-now")) return res.status(401).json({error:"Invalid login"});
  } else if (!safeEqual(username, USER) || !safeEqual(password, PASS)) {
    return res.status(401).json({ error: "Username or password is incorrect." });
  }
  const token = sign({ role: "admin", exp: Date.now() + 8 * 60 * 60 * 1000 });
  res.setHeader("Set-Cookie", `sarkar_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
  res.json({ ok: true });
});
app.post("/api/logout", (_, res) => {
  res.setHeader("Set-Cookie", "sarkar_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
  res.json({ ok: true });
});
app.get("/api/admin", auth, (_, res) => res.json(db));

app.post("/api/tournaments", auth, (req, res) => {
  const { name, game, date } = req.body || {};
  if (!name || !["FREE_FIRE","BGMI"].includes(game)) return res.status(400).json({error:"Tournament name and valid game required."});
  const item = { id:id(), name:String(name).slice(0,80), game, date:String(date || ""), status:"active", createdAt:new Date().toISOString() };
  db.tournaments.push(item); saveDB(); res.json(item);
});

app.post("/api/teams", auth, (req, res) => {
  const { tournamentId, name, captain, uid, players } = req.body || {};
  const t = db.tournaments.find(x => x.id === tournamentId);
  if (!t || !name || !captain) return res.status(400).json({error:"Tournament, team name and captain are required."});
  const team = { id:id(), tournamentId, game:t.game, name:String(name).slice(0,60), captain:String(captain).slice(0,60), uid:String(uid || "").slice(0,40), players:Array.isArray(players) ? players.slice(0,4).map(x=>String(x).slice(0,60)) : [], createdAt:new Date().toISOString() };
  if (db.teams.some(x => x.tournamentId === tournamentId && x.name.toLowerCase() === team.name.toLowerCase())) return res.status(409).json({error:"This team name is already registered in this tournament."});
  db.teams.push(team); saveDB(); res.json(team);
});

/* Admin: edit a registered team. */
app.put("/api/teams/:id", auth, (req, res) => {
  const team = db.teams.find(x => x.id === req.params.id);
  if (!team) return res.status(404).json({ error: "Team not found." });
  const { name, captain, uid, players } = req.body || {};
  if (!String(name || "").trim() || !String(captain || "").trim()) {
    return res.status(400).json({ error: "Team name and captain are required." });
  }
  const cleanName = String(name).trim().slice(0, 60);
  if (db.teams.some(x => x.id !== team.id && x.tournamentId === team.tournamentId && x.name.toLowerCase() === cleanName.toLowerCase())) {
    return res.status(409).json({ error: "Another team already uses this name in this tournament." });
  }
  team.name = cleanName;
  team.captain = String(captain).trim().slice(0, 60);
  team.uid = String(uid || "").slice(0, 40);
  if (Array.isArray(players)) team.players = players.slice(0, 4).map(x => String(x).slice(0, 60));
  saveDB();
  res.json(team);
});

/* Admin: delete team and all its associated match results. */
app.delete("/api/teams/:id", auth, (req, res) => {
  const before = db.teams.length;
  db.teams = db.teams.filter(x => x.id !== req.params.id);
  if (db.teams.length === before) return res.status(404).json({ error: "Team not found." });
  db.results = db.results.filter(x => x.teamId !== req.params.id);
  saveDB();
  res.json({ ok: true });
});

app.put("/api/rules/:game", auth, (req, res) => {
  const game = req.params.game;
  if (!db.rules[game]) return res.status(404).json({error:"Unknown game"});
  const kills = Number(req.body.kills);
  const placements = req.body.placements || {};
  if (!Number.isFinite(kills) || kills < 0 || kills > 100) return res.status(400).json({error:"Kill points must be between 0 and 100."});
  const clean = {};
  for (const [k,v] of Object.entries(placements)) {
    const rank = Number(k), points = Number(v);
    if (Number.isInteger(rank) && rank > 0 && rank <= 100 && Number.isFinite(points) && points >= 0 && points <= 1000) clean[rank] = points;
  }
  db.rules[game] = { ...db.rules[game], kills, placements:clean }; saveDB(); res.json(db.rules[game]);
});

app.post("/api/results", auth, (req, res) => {
  const { tournamentId, teamId, placement, kills, note } = req.body || {};
  const t = db.tournaments.find(x => x.id === tournamentId);
  const team = db.teams.find(x => x.id === teamId && x.tournamentId === tournamentId);
  const rank = Number(placement), k = Number(kills);
  if (!t || !team || !Number.isInteger(rank) || rank < 1 || !Number.isInteger(k) || k < 0) return res.status(400).json({error:"Choose a team and enter valid placement and kills."});
  const rule = db.rules[t.game];
  const points = Number(rule.placements[rank] || 0) + k * Number(rule.kills);
  const result = { id:id(), tournamentId, teamId, game:t.game, placement:rank, kills:k, points, note:String(note || "").slice(0,200), createdAt:new Date().toISOString() };
  db.results.push(result); saveDB(); res.json(result);
});

/* Admin: edit placement/kills and recalculate points from current scoring rules. */
app.put("/api/results/:id", auth, (req, res) => {
  const result = db.results.find(x => x.id === req.params.id);
  if (!result) return res.status(404).json({ error: "Result not found." });
  const rank = Number(req.body.placement);
  const kills = Number(req.body.kills);
  if (!Number.isInteger(rank) || rank < 1 || !Number.isInteger(kills) || kills < 0) {
    return res.status(400).json({ error: "Enter a valid placement and kills." });
  }
  const tournament = db.tournaments.find(x => x.id === result.tournamentId);
  if (!tournament) return res.status(404).json({ error: "Tournament not found." });
  const rule = db.rules[tournament.game];
  result.placement = rank;
  result.kills = kills;
  result.points = Number(rule.placements[rank] || 0) + kills * Number(rule.kills);
  result.note = String(req.body.note || result.note || "").slice(0, 200);
  result.updatedAt = new Date().toISOString();
  saveDB();
  res.json(result);
});

app.delete("/api/results/:id", auth, (req,res) => {
  const before = db.results.length;
  db.results = db.results.filter(x => x.id !== req.params.id);
  if (before === db.results.length) return res.status(404).json({error:"Result not found"});
  saveDB(); res.json({ok:true});
});

app.post("/api/upload", auth, upload.single("screenshot"), (req,res) => {
  if (!req.file) return res.status(400).json({error:"Upload a PNG, JPG or WEBP image (max 8 MB)."});
  res.json({ url:"/uploads/" + path.basename(req.file.path), message:"Screenshot uploaded. OCR assist runs in the browser; verify every value before saving." });
});
app.use("/uploads", express.static(UPLOAD_DIR));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(400).json({error: err.message || "Request failed"});
});
app.listen(PORT, () => console.log(`SARKAR ESPORTS PRO running on ${PORT}`));
