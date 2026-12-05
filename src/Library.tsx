import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  LibraryBig,
  Search,
  Upload,
  X,
} from "lucide-react";
import { ACT, ORDER, getArticle, lawTool, searchLaw } from "@kijun/law";
import { api, type Session } from "./types";
export function Dialog({
  title,
  children,
  close,
  sheet = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  sheet?: boolean;
}) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    d.current?.showModal();
    return () => d.current?.close();
  }, []);
  return (
    <dialog
      ref={d}
      className={sheet ? "sheet" : "dialog"}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === d.current) close();
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-heading">
          <strong>{title}</strong>
          <button aria-label="Close" className="icon" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Article({
  id,
  close,
  open,
  en,
}: {
  id: string;
  close: () => void;
  open: (s: string) => void;
  en: boolean;
}) {
  const [a, setA] = useState<any>(),
    [refs, setRefs] = useState<any[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    let ok = true;
    setA(null);
    setRefs([]);
    setError("");
    Promise.all([
      getArticle(id),
      lawTool("follow_references", { citation: id }),
    ])
      .then(([d, r]) => {
        if (ok) {
          setA(d);
          setRefs(r);
        }
      })
      .catch((e) => {
        if (ok) setError(e.message);
      });
    return () => {
      ok = false;
    };
  }, [id]);
  return (
    <Dialog sheet close={close} title={en ? "Article source" : "根拠条文"}>
      {error ? (
        <p className="error">{error}</p>
      ) : !a ? (
        <p className="loading">読み込み中…</p>
      ) : (
        <>
          <div className="eyebrow">
            <BookOpen size={14} />
            {a.source ? "E-GOV LAW ARCHIVE" : "CITY ARCHIVE"}
          </div>
          <h2>{a.title}</h2>
          <p className="micro">{a.num}</p>
          <div className="source-meta">
            <span>{a.parts[0].label}</span>
            <small>{a.parts[0].chapter}</small>
          </div>
          <h3>{a.parts[0].heading}</h3>
          {a.parts.map((p: any, i: number) => (
            <div className="article-p" key={i}>
              <span>§ {p.paragraph}</span>
              <p>{p.body}</p>
            </div>
          ))}
          <p className="micro">
            {en ? "Revision" : "改正公布日"} · {a.amended}
          </p>
          {a.source && (
            <a
              className="secondary"
              href={a.source}
              target="_blank"
              rel="noreferrer"
            >
              e-Gov {en ? "original" : "原文を開く"} <ArrowUpRight size={14} />
            </a>
          )}
          {refs.length > 0 && (
            <details className="details">
              <summary>
                {en
                  ? "Referenced articles (candidates)"
                  : "参照条文・準用（候補）"}{" "}
                · {refs.length}
              </summary>
              {refs.map((r) => (
                <button
                  className="citation"
                  title={r.context}
                  key={r.citation}
                  onClick={() => open(r.citation)}
                >
                  {r.text}
                </button>
              ))}
            </details>
          )}
        </>
      )}
    </Dialog>
  );
}
export async function pdfDocument(file: File | string) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ).default;
  return pdf.getDocument(
    typeof file === "string"
      ? { url: file }
      : { data: await file.arrayBuffer() },
  ).promise;
}
export function Library({
  en,
  session,
  cite,
  notify,
  login,
}: {
  en: boolean;
  session: Session;
  cite: (c: string) => void;
  notify: (s: string) => void;
  login: () => void;
}) {
  const [q, setQ] = useState(""),
    [results, setResults] = useState<any[] | null>(null),
    [busy, setBusy] = useState(false),
    [docs, setDocs] = useState<any[]>([]),
    upload = useRef<HTMLInputElement>(null);
  const load = () =>
    api("resources")
      .then(setDocs)
      .catch((e) => notify(e.message));
  useEffect(() => {
    void load();
  }, [session.user?.id]);
  const search = async (s: string) => {
    setQ(s);
    setBusy(true);
    try {
      setResults(await searchLaw(s));
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="document-page">
      <div className="eyebrow">
        <LibraryBig size={15} /> LAW ARCHIVE
      </div>
      <h1>{en ? "Law library" : "法令ライブラリ"}</h1>
      <p className="lede">
        {en
          ? "Search official provisions and your city’s reference documents."
          : "e-Gov の現行法令と市の登録資料から、審査に必要な条文を検索できます。"}
      </p>
      <form
        className="search-field big-search"
        onSubmit={(e) => {
          e.preventDefault();
          void search(q);
        }}
      >
        <Search size={18} />
        <input
          required
          value={q}
          placeholder={
            en
              ? "Search a phrase or article…"
              : "法令名・条番号・本文の語句を入力…"
          }
          onChange={(e) => setQ(e.target.value)}
        />
        <button className="primary">{en ? "Search" : "検索"}</button>
      </form>
      <div className="chips">
        {["令第21条", "採光", "用途地域", "階段"].map((x) => (
          <button key={x} onClick={() => void search(x)}>
            {x}
          </button>
        ))}
      </div>
      <div className="section-line">
        <h3>{en ? "Provisions" : "条文"}</h3>
        <span className="mono">
          {session.counts.laws.toLocaleString()} LAWS
        </span>
      </div>
      {busy ? (
        <p className="loading">検索中…</p>
      ) : results === null ? (
        <div className="data-list">
          {[
            [ACT + ":28", "建築基準法", "第二十八条 · 居室の採光及び換気"],
            [
              ORDER + ":21",
              "建築基準法施行令",
              "第二十一条 · 居室の天井の高さ",
            ],
          ].map(([c, title, label]) => (
            <button key={c} onClick={() => cite(c)}>
              <BookOpen />
              <span>
                <b>{title}</b>
                <small>{label}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      ) : results.length ? (
        results.map((r, i) => (
          <button
            className="law-result"
            onClick={() => cite(r.citation)}
            key={i}
          >
            <span className="eyebrow">
              {r.title} / {r.label}
            </span>
            <b>{r.heading || r.title}</b>
            <span>{r.snippet}</span>
          </button>
        ))
      ) : (
        <div className="empty">
          {en
            ? "No matching provisions. Try a shorter phrase."
            : "該当する条文はありません。短い語句で検索してください。"}
        </div>
      )}
      <div className="section-line">
        <h3>{en ? "City documents" : "市の登録資料"}</h3>
        {(!session.user || session.user.role === "owner") && (
          <button
            className="secondary"
            onClick={() => (session.user ? upload.current?.click() : login())}
          >
            <Upload size={14} />
            {en ? "Import PDF / text" : "PDF・テキストを登録"}
          </button>
        )}
      </div>
      <input
        ref={upload}
        hidden
        type="file"
        accept=".pdf,.txt"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            if (f.size > 12e6)
              throw Error("12 MB 以下のファイルを選択してください");
            let text = "";
            if (f.name.toLowerCase().endsWith(".pdf")) {
              const d = await pdfDocument(f);
              try {
                for (let i = 1; i <= d.numPages; i++) {
                  const p = await d.getPage(i);
                  text +=
                    (await p.getTextContent()).items
                      .map((x) =>
                        "str" in x ? x.str + (x.hasEOL ? "\n" : "") : "",
                      )
                      .join(" ") + "\n";
                }
              } finally {
                await d.destroy();
              }
            } else text = await f.text();
            if (!text.trim())
              throw Error(
                "文字情報がありません。OCR済みの資料を使用してください",
              );
            await api("resources", { title: f.name, text });
            await load();
            notify(en ? "Document indexed" : "資料を登録しました");
          } catch (err) {
            notify((err as Error).message);
          }
          e.target.value = "";
        }}
      />
      {docs.length ? (
        docs.map((d) => (
          <button
            key={d.id}
            className="law-result"
            onClick={() => cite(d.id + ":" + d.firstArticle)}
          >
            {d.title}
          </button>
        ))
      ) : (
        <p className="empty">
          {en
            ? "No city documents have been added."
            : "市の条例・細則はまだ登録されていません。"}
        </p>
      )}
    </main>
  );
}
