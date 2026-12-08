// gotodo-api
// 事業再編TODO の共有データAPI（Cloudflare Worker + D1）
// 個人ごとのパスワード（初回は 5555、ログイン後に本人が変更）とセッションで認証する。
// 記録（メモ）は書いた本人だけが編集・削除できる。すべての保存は履歴（logs）に残す。
const TASK_FIELDS = ["g", "t", "n", "s", "d", "owner", "done", "o"];
const GROUP_FIELDS = ["goal", "status", "memo"];
const LABEL = { g: "事業", t: "タスク名", n: "概要", s: "開始日", d: "期限", owner: "担当", o: "並び順" };
const GLABEL = { goal: "利益化の目標月", status: "状況", memo: "収益源・メモ" };
const STATUS = { none: "未着手", prep: "準備中", revenue: "売上あり", profit: "黒字化" };
const SESSION_HOURS = 12;
const ITER = 10000;

function corsHeaders(req, env) {
  const origin = req.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Authorization,Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

const enc = new TextEncoder();
function hex(buf) { return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
function randHex(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return hex(a); }
async function hashPass(pass, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: ITER }, key, 256);
  return hex(bits);
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function pick(body, fields) {
  const out = {};
  for (const f of fields) {
    if (!(f in body)) continue;
    let v = body[f];
    if (f === "done") v = v ? 1 : 0;
    else if (f === "o") v = Number(v) || 0;
    else v = String(v ?? "").slice(0, 4000);
    out[f] = v;
  }
  return out;
}
function nowIso() { return new Date().toISOString(); }
function newId(p) { return p + Date.now().toString(36) + randHex(3); }

async function addLog(env, taskId, actor, action, detail) {
  await env.DB.prepare("INSERT INTO logs (id, task_id, actor, action, detail, at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(newId("l"), taskId || "", actor, action, String(detail || "").slice(0, 4000), nowIso()).run();
}
function short(v) { const s = String(v ?? ""); return s.length > 60 ? s.slice(0, 60) + "…" : s; }
function diffTask(before, after) {
  const out = [];
  for (const k of Object.keys(after)) {
    const a = before[k], b = after[k];
    if (String(a ?? "") === String(b ?? "")) continue;
    if (k === "done") out.push(b ? "完了にした" : "未完了に戻した");
    else if (k === "o") continue;
    else out.push(`${LABEL[k] || k}：${short(a) || "（なし）"} → ${short(b) || "（なし）"}`);
  }
  return out;
}

export default {
  async fetch(req, env) {
    const cors = corsHeaders(req, env);
    const json = (data, status = 200) =>
      new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });

    const url = new URL(req.url);
    const parts = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
    if (parts[0] !== "api") return json({ error: "not_found" }, 404);
    const initial = env.INITIAL_PASS || "5555";

    try {
      // ログイン
      if (req.method === "POST" && parts[1] === "login") {
        const { name, pass } = await req.json();
        const u = await env.DB.prepare("SELECT * FROM users WHERE name = ?").bind(String(name || "")).first();
        if (!u) return json({ error: "unauthorized" }, 401);
        let ok = false;
        if (u.must_change && !u.pass_hash) ok = safeEqual(String(pass || ""), initial);
        else if (u.pass_hash) ok = safeEqual(await hashPass(String(pass || ""), u.salt), u.pass_hash);
        if (!ok) return json({ error: "unauthorized" }, 401);
        const token = randHex(24);
        const exp = new Date(Date.now() + SESSION_HOURS * 3600 * 1000).toISOString();
        await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(nowIso()).run();
        await env.DB.prepare("INSERT INTO sessions (token, name, expires_at) VALUES (?, ?, ?)").bind(token, u.name, exp).run();
        return json({ token, name: u.name, mustChange: !!u.must_change });
      }

      // ここから先はセッション必須
      const auth = req.headers.get("Authorization") || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      const sess = token
        ? await env.DB.prepare("SELECT s.name, u.must_change FROM sessions s JOIN users u ON u.name = s.name WHERE s.token = ? AND s.expires_at > ?")
            .bind(token, nowIso()).first()
        : null;
      if (!sess) return json({ error: "unauthorized" }, 401);
      const me = sess.name;

      if (req.method === "POST" && parts[1] === "logout") {
        await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
        return json({ ok: true });
      }

      // パスワード変更（初回は必須）
      if (req.method === "POST" && parts[1] === "password") {
        const { pass } = await req.json();
        const p = String(pass || "");
        if (!p.trim()) return json({ error: "empty" }, 400);
        if (p === initial) return json({ error: "same_as_initial" }, 400);
        const salt = randHex(16);
        const h = await hashPass(p, salt);
        await env.DB.prepare("UPDATE users SET pass_hash = ?, salt = ?, must_change = 0 WHERE name = ?").bind(h, salt, me).run();
        await addLog(env, "", me, "password", "パスワードを変更");
        return json({ ok: true });
      }
      if (sess.must_change) return json({ error: "must_change" }, 403);

      if (parts[1] === "nlmeta" && req.method === "PUT") {
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS nl_meta (pid TEXT PRIMARY KEY, data TEXT, by TEXT, at TEXT)").run();
        const b = await req.json();
        const items = Array.isArray(b.items) ? b.items.slice(0, 200) : [];
        const num = (v, max) => (v === "" || v == null || isNaN(Number(v)) ? "" : String(Math.max(0, Math.min(max, Number(v)))));
        const stmts = items.filter((x) => x && x.pid).map((x) => {
          const d = x.data || {};
          const clean = { circ: !!d.circ, r: d.r === "" || d.r == null ? null : Math.max(0, Math.min(30, Number(d.r) || 0)), beds: num(d.beds, 5000), amb: num(d.amb, 100), er: String(d.er || "").slice(0, 20) };
          return env.DB.prepare("INSERT INTO nl_meta (pid, data, by, at) VALUES (?, ?, ?, ?) ON CONFLICT(pid) DO UPDATE SET data=excluded.data, by=excluded.by, at=excluded.at").bind(String(x.pid).slice(0, 100), JSON.stringify(clean), me, nowIso());
        });
        if (stmts.length) await env.DB.batch(stmts);
        if (b.log) await addLog(env, "nl:meta", me, "update", "NERIMA LINK の地図：" + String(b.log).slice(0, 200));
        return json({ ok: true });
      }

      if (parts[1] === "nlplaces") {
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS nl_places (id TEXT PRIMARY KEY, k TEXT, n TEXT, a TEXT, lat REAL, lng REAL, r REAL, url TEXT, note TEXT, by TEXT, at TEXT)").run();
        try { await env.DB.prepare("ALTER TABLE nl_places ADD COLUMN c TEXT DEFAULT ''").run(); } catch (e) {}
        if (req.method === "GET") {
          const r = await env.DB.prepare("SELECT * FROM nl_places ORDER BY at").all();
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS nl_meta (pid TEXT PRIMARY KEY, data TEXT, by TEXT, at TEXT)").run();
          const m = await env.DB.prepare("SELECT pid, data FROM nl_meta").all();
          const meta = {};
          m.results.forEach((x) => { try { meta[x.pid] = JSON.parse(x.data); } catch (e) {} });
          return json({ places: r.results, meta });
        }
        if (req.method === "POST") {
          const b = await req.json();
          const n = String(b.n || "").trim().slice(0, 80), a = String(b.a || "").trim().slice(0, 120);
          const lat = Number(b.lat), lng = Number(b.lng);
          if (!n || !a || !isFinite(lat) || !isFinite(lng) || lat < 20 || lat > 46 || lng < 122 || lng > 154) return json({ error: "invalid" }, 400);
          const k = ["jsk", "home", "hosp", "care", "own"].includes(b.k) ? b.k : "home";
          const c = String(b.c || "").trim().slice(0, 80);
          const r = Math.max(0, Math.min(30, Number(b.r) || 0));
          const url = /^https?:\/\//.test(String(b.url || "")) ? String(b.url).slice(0, 300) : "";
          const id = newId("np");
          await env.DB.prepare("INSERT INTO nl_places (id, k, c, n, a, lat, lng, r, url, note, by, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
            .bind(id, k, c, n, a, lat, lng, r, url, String(b.note || "").slice(0, 200), me, nowIso()).run();
          await addLog(env, "nl:" + id, me, "create", "NERIMA LINK の地図に追加：" + n);
          return json({ ok: true, id });
        }
        if (req.method === "DELETE" && parts[2]) {
          const row = await env.DB.prepare("SELECT n FROM nl_places WHERE id = ?").bind(parts[2]).first();
          if (!row) return json({ error: "not_found" }, 404);
          await env.DB.prepare("DELETE FROM nl_places WHERE id = ?").bind(parts[2]).run();
          await addLog(env, "nl:" + parts[2], me, "delete", "NERIMA LINK の地図から削除：" + row.n);
          return json({ ok: true });
        }
      }

      if (req.method === "GET" && parts[1] === "pages" && parts[2]) {
        const pid = decodeURIComponent(parts[2]).slice(0, 60);
        let r = { results: [] };
        try { r = await env.DB.prepare("SELECT body FROM page_chunks WHERE id = ? ORDER BY seq").bind(pid).all(); } catch (e) {}
        if (!r.results.length) return json({ error: "not_found" }, 404);
        return json({ id: pid, html: r.results.map((x) => x.body).join("") });
      }

      if (req.method === "GET" && parts[1] === "data") {
        const g = await env.DB.prepare("SELECT * FROM groups ORDER BY o").all();
        const t = await env.DB.prepare("SELECT * FROM tasks ORDER BY d, o").all();
        const n = await env.DB.prepare("SELECT * FROM notes ORDER BY at").all();
        let b = { results: [] }, a = { results: [] };
        try { b = await env.DB.prepare("SELECT * FROM budgets ORDER BY o").all(); } catch (e) {}
        try { a = await env.DB.prepare("SELECT * FROM actuals").all(); } catch (e) {}
        let gl = { results: [] };
        try { gl = await env.DB.prepare("SELECT * FROM goals ORDER BY o").all(); } catch (e) {}
        return json({ me, groups: g.results, tasks: t.results, notes: n.results, budgets: b.results, actuals: a.results, goals: gl.results });
      }

      if (req.method === "GET" && parts[1] === "logs") {
        const task = url.searchParams.get("task");
        const r = task
          ? await env.DB.prepare("SELECT * FROM logs WHERE task_id = ? ORDER BY at DESC LIMIT 200").bind(task).all()
          : await env.DB.prepare("SELECT * FROM logs ORDER BY at DESC LIMIT 300").all();
        return json({ logs: r.results });
      }

      // タスク
      if (parts[1] === "tasks") {
        const id = parts[2];
        if (req.method === "POST" && !id) {
          const body = pick(await req.json(), TASK_FIELDS);
          if (!body.g || !body.t) return json({ error: "invalid" }, 400);
          const tid = newId("t");
          const row = { id: tid, ...body, by: me, at: nowIso() };
          const cols = Object.keys(row);
          await env.DB.prepare(`INSERT INTO tasks (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`).bind(...Object.values(row)).run();
          await addLog(env, tid, me, "create", `タスクを追加：${short(body.t)}`);
          return json({ id: tid }, 201);
        }
        if (id) {
          const before = await env.DB.prepare("SELECT * FROM tasks WHERE id = ?").bind(id).first();
          if (!before) return json({ error: "not_found" }, 404);
          if (req.method === "PUT") {
            const body = pick(await req.json(), TASK_FIELDS);
            const changes = diffTask(before, body);
            if (!changes.length) return json({ ok: true, unchanged: true });
            const row = { ...body, by: me, at: nowIso() };
            const keys = Object.keys(row);
            await env.DB.prepare(`UPDATE tasks SET ${keys.map((k) => k + " = ?").join(", ")} WHERE id = ?`).bind(...Object.values(row), id).run();
            await addLog(env, id, me, "update", changes.join("／"));
            return json({ ok: true });
          }
          if (req.method === "DELETE") {
            await env.DB.prepare("DELETE FROM tasks WHERE id = ?").bind(id).run();
            await env.DB.prepare("DELETE FROM notes WHERE task_id = ?").bind(id).run();
            await addLog(env, id, me, "delete", `タスクを削除：${short(before.t)}`);
            return json({ ok: true });
          }
        }
      }

      // 記録（本人のみ編集・削除）
      if (parts[1] === "notes") {
        const id = parts[2];
        if (req.method === "POST" && !id) {
          const { task_id, body } = await req.json();
          const b = String(body || "").trim().slice(0, 4000);
          if (!task_id || !b) return json({ error: "invalid" }, 400);
          const t = await env.DB.prepare("SELECT id FROM tasks WHERE id = ?").bind(task_id).first();
          if (!t) return json({ error: "not_found" }, 404);
          const nid = newId("n"), at = nowIso();
          await env.DB.prepare("INSERT INTO notes (id, task_id, author, body, at, updated_at) VALUES (?, ?, ?, ?, ?, '')").bind(nid, task_id, me, b, at).run();
          await addLog(env, task_id, me, "note_add", `記録を追加：${short(b)}`);
          return json({ id: nid }, 201);
        }
        if (id) {
          const n = await env.DB.prepare("SELECT * FROM notes WHERE id = ?").bind(id).first();
          if (!n) return json({ error: "not_found" }, 404);
          if (n.author !== me) return json({ error: "forbidden" }, 403);
          if (req.method === "PUT") {
            const { body } = await req.json();
            const b = String(body || "").trim().slice(0, 4000);
            if (!b) return json({ error: "invalid" }, 400);
            if (b === n.body) return json({ ok: true, unchanged: true });
            await env.DB.prepare("UPDATE notes SET body = ?, updated_at = ? WHERE id = ?").bind(b, nowIso(), id).run();
            await addLog(env, n.task_id, me, "note_edit", `記録を編集：${short(n.body)} → ${short(b)}`);
            return json({ ok: true });
          }
          if (req.method === "DELETE") {
            await env.DB.prepare("DELETE FROM notes WHERE id = ?").bind(id).run();
            await addLog(env, n.task_id, me, "note_delete", `記録を削除：${short(n.body)}`);
            return json({ ok: true });
          }
        }
      }

      // 事業（利益化の目標・状況・メモ）
      if (parts[1] === "actuals" && parts[2] && parts[3] && req.method === "PUT") {
        const co = parts[2], ym = parts[3];
        if (!/^\d{4}-\d{2}$/.test(ym)) return json({ error: "bad_request" }, 400);
        const bud = await env.DB.prepare("SELECT name FROM budgets WHERE id = ?").bind(co).first();
        if (!bud) return json({ error: "not_found" }, 404);
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS actuals (id TEXT PRIMARY KEY, company TEXT, ym TEXT, rev REAL, exp REAL, note TEXT DEFAULT '', by TEXT, at TEXT)").run();
        const body = await req.json();
        const num = (v) => (v === null || v === "" || v === undefined || isNaN(Number(v)) ? null : Math.round(Number(v) * 10) / 10);
        const rev = num(body.rev), exp = num(body.exp), note = String(body.note || "").slice(0, 500);
        const id = co + "|" + ym;
        const before = await env.DB.prepare("SELECT * FROM actuals WHERE id = ?").bind(id).first();
        const f = (v) => (v === null || v === undefined ? "未入力" : v + "万円");
        if (rev === null && exp === null && !note) {
          await env.DB.prepare("DELETE FROM actuals WHERE id = ?").bind(id).run();
          if (before) await addLog(env, "b:" + co, me, "budget", `${bud.name}の実績（${ym}）を削除`);
          return json({ ok: true });
        }
        await env.DB.prepare("INSERT INTO actuals(id,company,ym,rev,exp,note,by,at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET rev=excluded.rev, exp=excluded.exp, note=excluded.note, by=excluded.by, at=excluded.at")
          .bind(id, co, ym, rev, exp, note, me, nowIso()).run();
        await addLog(env, "b:" + co, me, "budget", `${bud.name}の実績（${ym}）／売上 ${before ? f(before.rev) + " → " : ""}${f(rev)}、支出 ${before ? f(before.exp) + " → " : ""}${f(exp)}`);
        return json({ ok: true });
      }

      if (parts[1] === "budgets" && parts[2] && req.method === "PUT") {
        const before = await env.DB.prepare("SELECT * FROM budgets WHERE id = ?").bind(parts[2]).first();
        if (!before) return json({ error: "not_found" }, 404);
        const body = await req.json();
        if (!Array.isArray(body.lines) || body.lines.length > 200) return json({ error: "bad_request" }, 400);
        const ym = /^\d{4}-\d{2}$/;
        const lines = body.lines.map((l) => ({
          id: String(l.id || newId("bl")).slice(0, 40),
          k: l.k === "exp" ? "exp" : "rev",
          n: String(l.n || "").slice(0, 200),
          m: Math.round((Number(l.m) || 0) * 10) / 10,
          from: ym.test(l.from) ? l.from : "2027-01",
          to: ym.test(l.to) ? l.to : "2028-12",
          note: String(l.note || "").slice(0, 500),
          tax: !!l.tax,
          inc: Math.round((Number(l.inc) || 0) * 10) / 10,
          qty: Math.max(0, Math.round(Number(l.qty) || 0)),
          qinc: Math.round(Number(l.qinc) || 0),
          unit: String(l.unit || "").slice(0, 10),
          qlabel: String(l.qlabel || "").slice(0, 20),
          hpu: Math.round((Number(l.hpu) || 0) * 10) / 10,
          hpq: Math.round((Number(l.hpq) || 0) * 10) / 10,
          hpnew: Math.round((Number(l.hpnew) || 0) * 10) / 10,
          bill: l.bill === "new" || l.bill === "base" ? l.bill : "",
          c0: Math.max(0, Math.round(Number(l.c0) || 0)),
          cnew: Math.max(0, Math.round(Number(l.cnew) || 0)),
          cstop: Math.max(0, Math.round(Number(l.cstop) || 0)),
          cstopFrom: ym.test(l.cstopFrom) ? l.cstopFrom : "",
        })).filter((l) => l.n);
        let old = [];
        try { old = JSON.parse(before.lines || "[]"); } catch (e) {}
        const oById = Object.fromEntries(old.map((l) => [l.id, l]));
        const nById = Object.fromEntries(lines.map((l) => [l.id, l]));
        const kind = (l) => (l.k === "exp" ? "支出" : "売上");
        const desc = (l) => `${kind(l)}「${short(l.n)}」月${l.m}万円${l.inc ? "（毎月+" + l.inc + "）" : ""}${l.tax ? "（税抜・課税）" : ""} ${l.from}〜${l.to}`;
        const msgs = [];
        lines.forEach((l) => {
          const o = oById[l.id];
          if (!o) msgs.push("追加：" + desc(l));
          else if (["k", "n", "m", "inc", "qty", "qinc", "unit", "hpu", "hpq", "hpnew", "bill", "c0", "cnew", "cstop", "cstopFrom", "from", "to", "note", "tax"].some((f) => String(o[f] ?? "") !== String(l[f] ?? ""))) msgs.push("変更：" + desc(o) + " → " + desc(l));
        });
        old.forEach((o) => { if (!nById[o.id]) msgs.push("削除：" + desc(o)); });
        if (!msgs.length) return json({ ok: true, unchanged: true });
        await env.DB.prepare("UPDATE budgets SET lines = ?, at = ? WHERE id = ?").bind(JSON.stringify(lines), nowIso(), parts[2]).run();
        await addLog(env, "b:" + parts[2], me, "budget", `${before.name}の予算／` + msgs.join("／"));
        return json({ ok: true });
      }

      if (parts[1] === "goals" && parts[2] && req.method === "PUT") {
        const gid = decodeURIComponent(parts[2]);
        const okId = gid === "_group" || (await env.DB.prepare("SELECT name FROM users WHERE name = ?").bind(gid).first());
        if (!okId) return json({ error: "not_found" }, 404);
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS goals (id TEXT PRIMARY KEY, o INTEGER DEFAULT 0, role TEXT DEFAULT '', ideal TEXT DEFAULT '', income REAL, year TEXT DEFAULT '', tree TEXT DEFAULT '[]', by TEXT, at TEXT)").run();
        const body = await req.json();
        let count = 0;
        const clean = (arr, depth) => (Array.isArray(arr) && depth < 6 ? arr : []).slice(0, 50).map((n) => {
          if (++count > 300) return null;
          return { id: String(n.id || newId("gn")).slice(0, 40), t: String(n.t || "").slice(0, 200), co: String(n.co || "").slice(0, 40), line: String(n.line || "").slice(0, 40), g: String(n.g || "").slice(0, 40), goal: String(n.goal || "").slice(0, 300), s: String(n.s || "").slice(0, 60), note: String(n.note || "").slice(0, 1500), due: /^\d{4}-\d{2}$/.test(String(n.due || "")) ? String(n.due) : "", done: !!n.done, kids: clean(n.kids, depth + 1) };
        }).filter((n) => n && n.t);
        const row = {
          role: String(body.role || "").slice(0, 40),
          ideal: String(body.ideal || "").slice(0, 300),
          income: body.income === "" || body.income == null || isNaN(Number(body.income)) ? null : Math.round(Number(body.income)),
          year: /^\d{4}$/.test(String(body.year || "")) ? String(body.year) : "",
          tree: JSON.stringify(clean(body.tree, 0)),
        };
        const before = await env.DB.prepare("SELECT * FROM goals WHERE id = ?").bind(gid).first();
        const label = { role: "立場", ideal: "理想", income: "目標年収", year: "達成年", tree: "枝" };
        const changed = Object.keys(row).filter((k) => String(before ? before[k] ?? "" : "") !== String(row[k] ?? ""));
        if (before && !changed.length) return json({ ok: true, unchanged: true });
        await env.DB.prepare("INSERT INTO goals (id, o, role, ideal, income, year, tree, by, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET role=excluded.role, ideal=excluded.ideal, income=excluded.income, year=excluded.year, tree=excluded.tree, by=excluded.by, at=excluded.at")
          .bind(gid, before ? before.o : 9, row.role, row.ideal, row.income, row.year, row.tree, me, nowIso()).run();
        const who = gid === "_group" ? "グループ" : gid;
        await addLog(env, "goal:" + gid, me, "goal", `${who}の目標／` + changed.map((k) => k === "tree" ? "枝を更新" : `${label[k]}：${short(before ? before[k] ?? "" : "") || "（なし）"} → ${short(row[k] ?? "") || "（なし）"}`).join("／"));
        return json({ ok: true });
      }

      if (parts[1] === "groups" && parts[2] && req.method === "PUT") {
        const before = await env.DB.prepare("SELECT * FROM groups WHERE id = ?").bind(parts[2]).first();
        if (!before) return json({ error: "not_found" }, 404);
        const body = pick(await req.json(), GROUP_FIELDS);
        const keys = Object.keys(body).filter((k) => String(before[k] ?? "") !== String(body[k] ?? ""));
        if (!keys.length) return json({ ok: true, unchanged: true });
        await env.DB.prepare(`UPDATE groups SET ${keys.map((k) => k + " = ?").join(", ")} WHERE id = ?`).bind(...keys.map((k) => body[k]), parts[2]).run();
        const fmt = (k, v) => (k === "status" ? STATUS[v] || v : short(v));
        await addLog(env, "g:" + parts[2], me, "group", `${before.name}／` + keys.map((k) => `${GLABEL[k]}：${fmt(k, before[k]) || "（なし）"} → ${fmt(k, body[k]) || "（なし）"}`).join("／"));
        return json({ ok: true });
      }

      return json({ error: "not_found" }, 404);
    } catch (e) {
      return json({ error: "server_error" }, 500);
    }
  },
};
