import express from "express";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";
import { execFileSync } from "node:child_process";
import nodemailer from "nodemailer";
import { chromium } from "playwright-core";
import { openLaw, lawTools, ordinanceParts, ACT } from "./law.mjs";
import { addresses, geocode, scheduleRow } from "./zones.mjs";
import {
  template,
  titles,
  citationSets,
  sandbox,
  saveRepo,
} from "./projects.mjs";
const root = path.resolve(import.meta.dirname, ".."),
  dir = path.resolve(process.env.DATA_DIR || "runtime"),
  port = Number(process.env.PORT || 3000),
  demo = process.env.DEMO_MODE === "1",
  live = !!process.env.ANTHROPIC_API_KEY;
fs.mkdirSync(dir, { recursive: true });
if (!fs.existsSync(path.join(dir, "laws.db")))
  execFileSync("python3", [
    "scripts/ingest.py",
    "--archive",
    "data/building-laws.zip",
    "--output",
    path.join(dir, "laws.db"),
  ]);
const db = new DatabaseSync(path.join(dir, "studio.db"));
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,city TEXT,name TEXT,role TEXT,email TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS magic(token TEXT PRIMARY KEY,email TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,city TEXT,owner TEXT,title TEXT,kind TEXT,head INTEGER DEFAULT 0,published INTEGER DEFAULT 0,parent TEXT,base INTEGER,updated TEXT);
CREATE TABLE IF NOT EXISTS versions(pid TEXT,v INTEGER,kind TEXT,files TEXT,bundle TEXT,hash TEXT,evidence TEXT,created TEXT,PRIMARY KEY(pid,v));
CREATE TABLE IF NOT EXISTS messages(pid TEXT,body TEXT); CREATE TABLE IF NOT EXISTS comments(pid TEXT,name TEXT,body TEXT,created TEXT);
CREATE TABLE IF NOT EXISTS ordinances(id TEXT PRIMARY KEY,city TEXT,title TEXT,body TEXT,created TEXT);
CREATE TABLE IF NOT EXISTS city_parts(doc TEXT,article TEXT,paragraph TEXT,label TEXT,body TEXT,title TEXT);
CREATE INDEX IF NOT EXISTS city_citation ON city_parts(doc,article,paragraph);
CREATE VIRTUAL TABLE IF NOT EXISTS city_text USING fts5(body,title,content='city_parts',content_rowid='rowid',tokenize='trigram');`);
const law = openLaw(path.join(dir, "laws.db"), db);
const all = (sql, ...a) => db.prepare(sql).all(...a),
  one = (sql, ...a) => db.prepare(sql).get(...a),
  run = (sql, ...a) => db.prepare(sql).run(...a);
const uid = () => crypto.randomUUID(),
  token = () => crypto.randomBytes(32).toString("hex"),
  hash = (s) => crypto.createHash("sha256").update(s).digest("hex"),
  now = () => new Date().toISOString();
const fail = (status, msg) => {
  throw Object.assign(Error(msg), { status });
};
const str = (v, max = 500) =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max
    ? v.trim()
    : fail(400, "入力内容を確認してください");
const allowedEmails = (process.env.CITY_MEMBERS || "")
  .split(",")
  .concat(process.env.CITY_OWNER || "")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "3mb" }));
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "GET" && req.headers["sec-fetch-site"] === "cross-site")
    return res.sendStatus(403);
  const t = req.headers.cookie?.match(
    /(?:^|;\s*)studio=([a-f0-9]{64})(?:;|$)/,
  )?.[1];
  req.user = t
    ? one(
        "select u.* from sessions s join users u on u.id=s.uid where s.token=? and s.expires>?",
        hash(t),
        Date.now(),
      )
    : null;
  next();
});
const auth = (req) => req.user || fail(401, "サインインしてください");
const session = (res, user) => {
  const t = token();
  run(
    "insert into sessions values(?,?,?)",
    hash(t),
    user.id,
    Date.now() + 604800000,
  );
  res.cookie("studio", t, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.PUBLIC_URL?.startsWith("https:") || false,
    maxAge: 604800000,
    path: "/",
  });
  return user;
};
function project(req, id = req.params.id, owner = false) {
  const u = auth(req);
  const p = one("select * from projects where id=? and city=?", id, u.city);
  if (
    !p ||
    (owner && p.owner !== u.id) ||
    (p.owner !== u.id &&
      !p.published &&
      !(
        p.parent &&
        one("select id from projects where id=? and owner=?", p.parent, u.id) &&
        one(
          "select evidence from versions where pid=? and v=?",
          p.id,
          p.head,
        )?.evidence?.includes('"ok":true')
      ))
  )
    fail(404, "プロジェクトが見つかりません");
  return p;
}
const version = (id, v) => {
  const r = one("select * from versions where pid=? and v=?", id, v);
  if (!r) return null;
  return {
    ...r,
    files: JSON.parse(r.files),
    evidence: JSON.parse(r.evidence || "null"),
  };
};
function details(req, p, view) {
  const own = p.owner === req.user.id,
    v =
      view === "published" && p.published
        ? p.published
        : own || !p.published
          ? p.head
          : p.published;
  const snapshot = version(p.id, v);
  return {
    ...p,
    title: titles[snapshot?.kind ?? p.kind],
    kind: snapshot?.kind ?? p.kind,
    head: own ? p.head : v,
    own,
    version: snapshot,
    messages: own
      ? all("select body from messages where pid=? order by rowid", p.id).map(
          (x) => JSON.parse(x.body),
        )
      : [],
    comments: all(
      "select name,body,created from comments where pid=? order by rowid",
      p.id,
    ),
    history: own
      ? all(
          "select v,hash,created from versions where pid=? order by v desc",
          p.id,
        )
      : [],
    forks: own
      ? all(
          "select p.id,p.title,p.head,p.base,u.name from projects p join users u on p.owner=u.id join versions v on v.pid=p.id and v.v=p.head where p.parent=? and json_extract(v.evidence,'$.ok')=1",
          p.id,
        )
      : [],
  };
}
function create(u, kind, parent = null, base = 0) {
  const id = uid();
  run(
    "insert into projects(id,city,owner,title,kind,parent,base,updated) values(?,?,?,?,?,?,?,?)",
    id,
    u.city,
    u.id,
    titles[kind],
    kind,
    parent,
    base,
    now(),
  );
  return one("select * from projects where id=?", id);
}
function save(p, kind, files, bundle, msg, evidence = null) {
  const v = p.head + 1,
    h = saveRepo(path.join(dir, "projects", p.id), files, msg);
  run(
    "insert into versions values(?,?,?,?,?,?,?,?)",
    p.id,
    v,
    kind,
    JSON.stringify(files),
    bundle,
    h,
    JSON.stringify(evidence),
    now(),
  );
  run(
    "update projects set head=?,kind=?,title=?,updated=? where id=?",
    v,
    kind,
    titles[kind],
    now(),
    p.id,
  );
  return v;
}
const msg = (id, body) =>
  run("insert into messages values(?,?)", id, JSON.stringify(body));
const jobs = new Set();
const lock = (id) => {
  if (jobs.has(id)) fail(409, "このプロジェクトで処理中です");
  jobs.add(id);
};
app.get("/api/session", (req, res) =>
  res.json({
    user: req.user,
    demo,
    live: live && req.user?.city === "kamakura",
    mail: !!process.env.SMTP_URL,
    counts: law.counts,
    addresses,
  }),
);
app.post("/api/auth/demo", (req, res) => {
  if (!demo) fail(403, "デモログインは無効です");
  let city = req.user?.city?.startsWith("demo-")
    ? req.user.city
    : "demo-" + uid();
  if (!one("select id from users where city=?", city))
    for (const [name, role] of [
      ["山田 葵", "owner"],
      ["佐藤 悠", "member"],
    ])
      run("insert into users values(?,?,?,?,?)", uid(), city, name, role, null);
  res.json(
    session(
      res,
      one(
        "select * from users where city=? and role=?",
        city,
        req.body.role === "member" ? "member" : "owner",
      ),
    ),
  );
});
const attempts = new Map();
app.post("/api/auth/email", async (req, res) => {
  const email = str(req.body.email, 254).toLowerCase();
  if (!process.env.SMTP_URL)
    fail(
      503,
      "メール送信が設定されていません。デモアカウントをご利用ください。",
    );
  if ((attempts.get(email) || 0) > Date.now())
    fail(429, "しばらくしてからお試しください");
  attempts.set(email, Date.now() + 60000);
  if (allowedEmails.includes(email)) {
    const t = token();
    run("insert into magic values(?,?,?)", hash(t), email, Date.now() + 600000);
    await nodemailer.createTransport(process.env.SMTP_URL).sendMail({
      from: process.env.MAIL_FROM,
      to: email,
      subject: "Kijun Studio · サインイン",
      text: `10分間有効なサインインリンクです。\n${process.env.PUBLIC_URL}/auth/confirm#${t}`,
    });
  }
  res.json({ sent: true });
});
app.post("/api/auth/confirm", (req, res) => {
  const t = hash(str(req.body.token, 100));
  const m = one(
    "delete from magic where token=? and expires>? returning email",
    t,
    Date.now(),
  );
  if (!m || !allowedEmails.includes(m.email))
    fail(401, "リンクが無効または期限切れです");
  let u = one("select * from users where email=?", m.email);
  if (!u) {
    const id = uid();
    run(
      "insert into users values(?,?,?,?,?)",
      id,
      "kamakura",
      m.email.split("@")[0],
      m.email === process.env.CITY_OWNER?.toLowerCase() ? "owner" : "member",
      m.email,
    );
    u = one("select * from users where id=?", id);
  }
  res.json(session(res, u));
});
app.post("/api/auth/logout", (req, res) => {
  const t = req.headers.cookie?.match(/(?:^|;\s*)studio=([a-f0-9]{64})/)?.[1];
  if (t) run("delete from sessions where token=?", hash(t));
  res.clearCookie("studio").json({ ok: true });
});
app.get("/api/law/:tool", (req, res) => {
  if (!lawTools.includes(req.params.tool)) fail(404, "Unknown tool");
  const result = law.tool(req.params.tool, req.query, req.user?.city || "");
  if (result === null) fail(404, "条文が見つかりません");
  res.json(result);
});
app.get("/api/resources", (req, res) =>
  res.json(
    req.user
      ? all(
          "select id,title,created,(select article from city_parts where doc=o.id order by rowid limit 1) firstArticle from ordinances o where city=? order by created desc",
          req.user.city,
        )
      : [],
  ),
);
app.post("/api/resources", (req, res) => {
  const u = auth(req);
  if (u.role !== "owner") fail(403, "管理者のみ登録できます");
  const id = "local-" + uid(),
    title = str(req.body.title, 160),
    body = str(req.body.text, 800000);
  run(
    "insert into ordinances values(?,?,?,?,?)",
    id,
    u.city,
    title,
    body,
    now(),
  );
  for (const part of ordinanceParts(body)) {
    const { lastInsertRowid } = run(
      "insert into city_parts values(?,?,?,?,?,?)",
      id,
      part.article,
      part.paragraph,
      part.label,
      part.body,
      title,
    );
    run(
      "insert into city_text(rowid,body,title) values(?,?,?)",
      lastInsertRowid,
      part.body,
      title,
    );
  }
  res.json({ id });
});
app.get("/api/zoning", async (req, res) => {
  const r = await geocode(str(req.query.q, 160));
  if (!r) fail(404, "鎌倉市内の住所が見つかりません");
  const text =
    law.tool("get_article", { citation: ACT + ":table2" })?.parts[0].body || "";
  res.json({ ...r, uses: scheduleRow(text, r.zone?.A29_005) });
});
app.get("/api/projects", (req, res) =>
  res.json(
    req.user
      ? all(
          (req.query.gallery === "1"
            ? "select p.id,v.kind,p.published head,p.published,v.created updated,u.name from projects p join versions v on v.pid=p.id and v.v=p.published join users u on u.id=p.owner where p.city=?"
            : "select p.id,p.title,p.kind,p.head,p.published,p.updated,u.name from projects p join users u on u.id=p.owner where p.city=? and p.owner=?") +
            " order by p.updated desc",
          req.user.city,
          ...(req.query.gallery === "1" ? [] : [req.user.id]),
        ).map((p) => ({ ...p, title: titles[p.kind] }))
      : [],
  ),
);
app.get("/api/projects/:id", (req, res) =>
  res.json(details(req, project(req), req.query.view)),
);
app.post("/api/turn", async (req, res) => {
  const u = auth(req),
    prompt = str(req.body.prompt, 5000),
    old = req.body.project ? project(req, req.body.project, true) : null;
  const useAgent = live && u.city === "kamakura";
  const kind = /用途地域|建ぺい|容積|zon(ing|e)/i.test(prompt)
    ? "zoning"
    : /階段|stair/i.test(prompt)
      ? "stairs"
      : /IFC|天井|採光|ceiling|daylight/i.test(prompt)
        ? "building"
        : old?.kind ||
          (useAgent && /アプリ|作って|作成|build|create/i.test(prompt)
            ? "building"
            : "law");
  const p = old || create(u, kind);
  lock(p.id);
  res.type("application/x-ndjson");
  res.set("X-Accel-Buffering", "no");
  const emit = (v) => res.write(JSON.stringify(v) + "\n");
  const events = [],
    quotes = [];
  const activity = (text) => {
    events.push(text);
    emit({ type: "activity", text });
  };
  function quote(c, article) {
    if (!article || quotes.some((q) => q.citation === c)) return;
    const q = { citation: c, text: article.parts[0].body.slice(0, 130) };
    quotes.push(q);
    emit({ type: "quote", quote: q });
  }
  const tool = (n, a) => {
    const result = law.tool(n, a, u.city);
    if (n === "get_article") quote(a.citation, result);
    return result;
  };
  msg(p.id, { role: "user", text: prompt });
  emit({ type: "project", id: p.id });
  try {
    let refs = [];
    const isBuild =
      kind !== "law" &&
      (/作|アプリ|追加|階段も|IFC|チェック|build|add|stair|create/i.test(
        prompt,
      ) ||
        (useAgent && old?.head));
    if (!useAgent && isBuild) {
      activity(
        "search_law · " +
          (kind === "zoning"
            ? "用途地域"
            : kind === "stairs"
              ? "階段の寸法"
              : "天井の高さ"),
      );
      tool("search_law", {
        query:
          kind === "zoning"
            ? "用途地域"
            : kind === "stairs"
              ? "階段の寸法"
              : "天井の高さ",
      });
      refs = citationSets[kind];
    } else if (!useAgent) {
      let q =
        prompt.match(/「([^」]+)」/)?.[1] ||
        prompt.replace(/について.*|を調べ.*|を検索.*|とは.*|[？?]/g, "").trim();
      activity("search_law · " + q);
      refs = tool("search_law", { query: q })
        .slice(0, 3)
        .map((x) => x.citation);
    }
    for (const c of refs) tool("get_article", { citation: c });
    let text;
    let files =
      old?.head && useAgent ? version(p.id, p.head).files : template(kind);
    if (useAgent) {
      const history = all(
        "select body from messages where pid=? order by rowid desc limit 10",
        p.id,
      )
        .reverse()
        .map((r) => {
          const m = JSON.parse(r.body);
          return { role: m.role, text: m.text };
        });
      const result = await sandbox(
        {
          mode: "agent",
          files,
          prompt: JSON.stringify(history),
          build: isBuild,
        },
        activity,
        tool,
      );
      files = { ...files, ...result.sources };
      text = quotes.length ? result.answer : "根拠条文を確認できませんでした。";
    }
    if (isBuild) {
      activity("write · app.ts / check.test.ts");
      const { bundle } = await sandbox(
        { mode: "build", files },
        activity,
        tool,
      );
      save(p, kind, files, bundle, prompt);
      text ||=
        "根拠条文を参照してアプリを作成しました。プレビューで入力と判定結果を確認し、検証を実行してください。";
    } else {
      text ||= quotes.length
        ? "該当する条文を見つけました。引用を開くと、条文全体と出典を確認できます。"
        : "根拠となる条文を特定できませんでした。法令名・条番号、または「天井の高さ」のような語句を指定してください。";
      saveRepo(path.join(dir, "projects", p.id), {}, prompt);
    }
    msg(p.id, { role: "assistant", text, quotes, events });
    emit({ type: "done", id: p.id });
  } catch (e) {
    msg(p.id, {
      role: "assistant",
      text: "作成に失敗しました。 " + e.message,
      events,
      quotes,
    });
    emit({ type: "error", text: e.message });
  } finally {
    jobs.delete(p.id);
    res.end();
  }
});
app.post("/api/projects/:id/comment", (req, res) => {
  const p = project(req);
  if (!p.published) fail(409, "未公開です");
  run(
    "insert into comments values(?,?,?,?)",
    p.id,
    req.user.name,
    str(req.body.text, 1500),
    now(),
  );
  res.json({ ok: true });
});
app.post("/api/projects/:id/fork", (req, res) => {
  const p = project(req);
  if (!p.published) fail(409, "未公開です");
  const r = version(p.id, p.published),
    f = create(req.user, r.kind, p.id, r.v);
  save(f, r.kind, r.files, r.bundle, "Fork " + p.id);
  msg(f.id, {
    role: "assistant",
    text: "公開版をフォークしました。追加したいチェックを入力してください。",
  });
  res.json({ id: f.id });
});
app.post("/api/projects/:id/publish", (req, res) => {
  const p = project(req, req.params.id, true);
  if (!version(p.id, p.head)?.evidence?.ok)
    fail(409, "公開前にこの版を検証してください");
  run("update projects set published=head where id=?", p.id);
  res.json({ ok: true });
});
app.post("/api/projects/:id/merge", (req, res) => {
  const p = project(req, req.params.id, true),
    f = project(req, str(req.body.fork));
  const r = version(f.id, f.head);
  if (
    f.parent !== p.id ||
    f.base !== p.head ||
    !r?.evidence?.ok ||
    jobs.has(p.id) ||
    jobs.has(f.id)
  )
    fail(
      409,
      "検証済みの最新のフォークが必要です。元の版が更新されている場合は再フォークしてください。",
    );
  const v = save(p, r.kind, r.files, r.bundle, "Merge " + f.id, {
    ...r.evidence,
    from: f.id + "@" + r.v,
  });
  run("update projects set published=? where id=?", v, p.id);
  res.json({ ok: true });
});
app.post("/api/projects/:id/revert", (req, res) => {
  const p = project(req, req.params.id, true),
    r = version(p.id, Number(req.body.v));
  if (!r || jobs.has(p.id)) fail(409, "版を復元できません");
  save(p, r.kind, r.files, r.bundle, "Restore v" + r.v, r.evidence);
  if (p.published && r.evidence?.ok)
    run("update projects set published=head where id=?", p.id);
  res.json({ ok: true });
});
app.post("/api/projects/:id/verify", async (req, res) => {
  const p = project(req, req.params.id, true),
    v = version(p.id, p.head);
  if (!v) fail(409, "アプリを作成してください");
  lock(p.id);
  const steps = [],
    e = { ok: false, steps, version: v.v, at: now(), hash: v.hash };
  let browser;
  try {
    const { bundle } = await sandbox({ mode: "verify", files: v.files }, (s) =>
      steps.push(s),
    );
    if (bundle !== v.bundle) throw Error("ビルド結果が元の版と一致しません");
    const browserPath =
      process.env.CHROME_PATH ||
      fs
        .readdirSync(path.join(os.homedir(), ".agent-browser/browsers"))
        .filter((s) => s.startsWith("chrome-"))
        .sort()
        .map((s) =>
          path.join(os.homedir(), ".agent-browser/browsers", s, "chrome"),
        )
        .pop();
    browser = await chromium.launch({
      executablePath: browserPath,
      args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
    });
    const page = await browser.newPage({
      viewport: { width: 1200, height: 840 },
    });
    const origin = "http://127.0.0.1:" + port;
    const readToken = token();
    run(
      "insert into sessions values(?,?,?)",
      hash(readToken),
      req.user.id,
      Date.now() + 90000,
    );
    await page
      .context()
      .addCookies([
        { name: "studio", value: readToken, url: origin, httpOnly: true },
      ]);
    await page.goto(origin + `/project/${p.id}?evidence=1`);
    await page.waitForSelector(".checks tbody tr", { timeout: 55000 });
    const rowCount = await page.locator(".checks tbody tr").count();
    if (
      v.kind !== "zoning" &&
      !(await page.locator(".checks tbody tr[data-status=fail]").count())
    )
      throw Error("不適合のフィクスチャが検出されませんでした");
    const cs = await page
      .locator("[data-citations]")
      .getAttribute("data-citations");
    const refs = JSON.parse(cs);
    if (
      !refs.length ||
      !refs.every(
        (c) =>
          law.tool("validate_citation", { citation: c }, req.user.city).valid,
      )
    )
      throw Error("根拠条文が無効です");
    e.citations = refs.map((c) =>
      law.tool("validate_citation", { citation: c }, req.user.city),
    );
    steps.push(
      `Chromium · ${rowCount} results`,
      `${refs.length} citations validated`,
    );
    const file = uid() + ".png";
    fs.mkdirSync(path.join(dir, "evidence"), { recursive: true });
    await page.screenshot({ path: path.join(dir, "evidence", file) });
    e.image = file;
    e.ok = true;
  } catch (err) {
    e.error = String(err.message).slice(-1400);
  } finally {
    if (browser) await browser.close();
    jobs.delete(p.id);
  }
  run(
    "update versions set evidence=? where pid=? and v=?",
    JSON.stringify(e),
    p.id,
    v.v,
  );
  res.json(e);
});
app.get("/api/projects/:id/evidence/:file", (req, res) => {
  const p = project(req);
  const v = Number(req.query.v) || p.published || p.head;
  if (p.owner !== req.user.id && v !== (p.published || p.head))
    fail(403, "非公開の版です");
  const e = version(p.id, v)?.evidence;
  if (!e?.image || e.image !== req.params.file) fail(404, "証跡がありません");
  res.sendFile(path.join(dir, "evidence", e.image));
});
app.use(
  "/wasm",
  express.static(path.join(root, "node_modules/web-ifc"), { index: false }),
);
app.use("/api", (req, res) => res.status(404).json({ error: "API not found" }));
if (process.argv.includes("--dev")) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root,
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(root, "dist")));
  app.get("/{*url}", (req, res) =>
    res.sendFile(path.join(root, "dist/index.html")),
  );
}
app.use((err, req, res, next) => {
  if (!res.headersSent)
    res.status(err.status || 500).json({ error: err.message });
});
app.listen(port, "0.0.0.0", () =>
  console.log(
    `Studio ready :${port} · ${law.counts.laws} laws · ${live ? "Claude SDK" : "standard builder"}`,
  ),
);
