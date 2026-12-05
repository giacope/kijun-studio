import { DatabaseSync } from "node:sqlite";
export const ACT = "325AC0000000201",
  ORDER = "325CO0000000338";
export const lawTools = [
  "search_law",
  "get_article",
  "get_law_toc",
  "get_definitions",
  "follow_references",
  "validate_citation",
];
function number(s) {
  if (/^\d+$/.test(s)) return s;
  let n = 0,
    u = 0;
  for (const c of s) {
    const k = "〇一二三四五六七八九".indexOf(c);
    if (k >= 0) u = k;
    else {
      n += (u || 1) * ({ 十: 10, 百: 100, 千: 1000 }[c] || 0);
      u = 0;
    }
  }
  return String(n + u);
}
// Only split an ordinance at explicit line-leading article headings; never infer
// statutory numbering from PDF page breaks or mentions in prose.
export function ordinanceParts(body) {
  const entries = [];
  let article = "intro",
    label = "登録資料",
    paragraph = "1",
    lines = [];
  function flush() {
    const text = lines.join("\n").trim();
    if (text) entries.push({ article, paragraph, label, body: text });
    lines = [];
  }
  for (const line of body.split(/\r?\n/)) {
    const s = line.trim().normalize("NFKC");
    const m = s.match(
      /^(第([\d一二三四五六七八九十百千]+)条(?:の([\d一二三四五六七八九十百]+))?)(?=\s|$|[（(])/,
    );
    if (m) {
      flush();
      article = number(m[2]) + (m[3] ? "_" + number(m[3]) : "");
      label = m[1];
      paragraph = "1";
    } else if (article !== "intro" && /^\d+\s/.test(s)) {
      flush();
      paragraph = s.match(/^\d+/)[0];
    }
    lines.push(line);
  }
  flush();
  if (entries.length === 1 && entries[0].article === "intro")
    entries[0].article = "1";
  return entries;
}
export function openLaw(file, cityDb) {
  const db = new DatabaseSync(file, { readOnly: true });
  const lawNames = new Map(
    db
      .prepare("select title,id from laws")
      .all()
      .map((l) => [l.title, l.id]),
  );
  const meta = db.prepare("select count(*) n from laws").get();
  const counts = {
    laws: meta.n,
    paragraphs: db.prepare("select count(*) n from parts").get().n,
    indexed: db.prepare("select value from info where key='indexed'").get()
      .value,
  };
  const art = (citation, city) => {
    if (!/^[\w-]+:[\w-]+(?::[\w-]+)?$/.test(String(citation))) return null;
    const [id, a, p] = String(citation || "").split(":");
    if (id.startsWith("local-")) {
      const doc = cityDb
        .prepare(
          "select id,title,created amended from ordinances where city=? and id=?",
        )
        .get(city, id);
      if (!doc) return null;
      const parts = cityDb
        .prepare(
          "select paragraph,label,body,'市資料' chapter from city_parts where doc=? and article=?" +
            (p ? " and paragraph=?" : "") +
            " order by rowid",
        )
        .all(...(p ? [id, a, p] : [id, a]));
      if (!parts.length) return null;
      return {
        ...doc,
        source: null,
        revision: doc.id,
        parts,
        citation,
      };
    }
    const law = db.prepare("select * from laws where id=?").get(id);
    if (!law) return null;
    const parts = db
      .prepare(
        "select paragraph,label,heading,chapter,body,items from parts where law=? and article=?" +
          (p ? " and paragraph=?" : "") +
          " order by rowid",
      )
      .all(...(p ? [id, a, p] : [id, a]));
    return parts.length ? { ...law, citation, parts } : null;
  };
  function search(raw, city, law) {
    const q = String(raw || "")
      .trim()
      .slice(0, 150);
    if (!q) return [];
    const local = cityDb
      .prepare(
        "select o.id,o.title,p.label,o.id||':'||p.article||case when p.paragraph='1' then '' else ':'||p.paragraph end citation,substr(p.body,1,220) snippet from (select rowid from city_text where title like ? union all select rowid from city_text where body like ?) f join city_parts p on p.rowid=f.rowid join ordinances o on o.id=p.doc where o.city=? limit 8",
      )
      .all(`%${q}%`, `%${q}%`, city);
    const match = q
      .normalize("NFKC")
      .match(
        /^(.+?)\s*第?([\d一二三四五六七八九十百千]+)条(?:の([\d一二三四五六七八九十百]+))?/,
      );
    if (match) {
      const title = match[1].trim();
      const id =
        title === "法" ? ACT : title === "令" ? ORDER : lawNames.get(title);
      const a =
        id &&
        art(
          id +
            ":" +
            number(match[2]) +
            (match[3] ? "_" + number(match[3]) : ""),
          city,
        );
      if (a)
        return [
          {
            citation: a.citation,
            title: a.title,
            label: a.parts[0].label,
            heading: a.parts[0].heading,
            snippet: a.parts[0].body.slice(0, 220),
          },
        ];
    }
    const cols =
      "l.title,p.law||':'||p.article||':'||p.paragraph citation,p.label,p.heading,substr(p.body,1,220) snippet";
    const priority = db
      .prepare(
        `select ${cols} from parts p join laws l on l.id=p.law where p.law in (?,?) and p.article not like 'supp%' and (p.heading like ? or p.body like ? or l.title=?) ${law ? "and p.law=?" : ""} limit 8`,
      )
      .all(ACT, ORDER, `%${q}%`, `%${q}%`, q, ...(law ? [law] : []));
    const more = db
      .prepare(
        `select ${cols} from (select rowid from fulltext where heading like ? union all select rowid from fulltext where body like ?) f join parts p on p.rowid=f.rowid join laws l on l.id=p.law ${law ? "where p.law=?" : ""} limit 16`,
      )
      .all(`%${q}%`, `%${q}%`, ...(law ? [law] : []));
    const named = db
      .prepare(
        `select ${cols} from laws l join parts p on p.law=l.id where l.title=? and p.article not like 'supp%' limit 6`,
      )
      .all(q);
    return [
      ...new Map(
        [...local, ...named, ...priority, ...more].map((r) => [r.citation, r]),
      ).values(),
    ].slice(0, 20);
  }
  function tool(name, args = {}, city = "") {
    if (name === "get_article") return art(args.citation, city);
    if (name === "validate_citation") {
      const a = art(args.citation, city);
      return {
        valid:
          !!a &&
          (!args.quote || a.parts.some((p) => p.body.includes(args.quote))),
        citation: args.citation,
        revision: a?.revision,
      };
    }
    if (name === "search_law") return search(args.query, city, args.law);
    if (name === "get_definitions")
      return db
        .prepare(
          `select law||':'||article||':'||paragraph citation,label,heading,substr(body,1,280) snippet from parts where law=? and article not like 'supp%' and (heading like '%定義%' or body like '%とは、%をいう%') and body like ? limit 20`,
        )
        .all(args.law || ACT, `%${String(args.query || "").slice(0, 150)}%`);
    if (name === "get_law_toc")
      return db
        .prepare(
          "select article,label,heading,chapter from parts where law=? group by article order by min(rowid)",
        )
        .all(args.law || ACT);
    if (name === "follow_references") {
      const a = art(args.citation, city);
      if (!a) return [];
      const out = new Map();
      for (const p of a.parts) {
        for (const m of p.body.matchAll(
          /第([一二三四五六七八九十百千\d]+)条(?:の([一二三四五六七八九十百\d]+))?/g,
        )) {
          const before = p.body
            .slice(Math.max(0, m.index - 220), m.index)
            .replace(/（[^（）]*第[一二三四五六七八九十百千\d]+号）$/, "");
          let id = a.id;
          if (/(法|令|規則|条例)$/.test(before)) {
            id = null;
            for (let i = 0; i < before.length; i++) {
              const named = lawNames.get(before.slice(i));
              if (named) {
                id = named;
                break;
              }
            }
            if (!id && a.id === ORDER && /(?:^|[、。（はにの])法$/.test(before))
              id = ACT;
            if (!id) continue;
          }
          const c = id + ":" + number(m[1]) + (m[2] ? "_" + number(m[2]) : "");
          if (!out.has(c) && art(c, city))
            out.set(c, {
              citation: c,
              text: m[0],
              context: p.body.slice(
                Math.max(0, m.index - 16),
                m.index + m[0].length + 28,
              ),
            });
          if (out.size === 30) break;
        }
      }
      return [...out.values()];
    }
    throw Error("Unknown law tool");
  }
  return { tool, counts };
}
