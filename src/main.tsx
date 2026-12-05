import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CircleHelp,
  Command,
  Compass,
  Database,
  Ellipsis,
  FileBox,
  GitFork,
  Globe2,
  Landmark,
  LayoutGrid,
  LibraryBig,
  LoaderCircle,
  LockKeyhole,
  LogIn,
  Menu,
  MessageCircle,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Send,
  ShieldCheck,
  SquarePen,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import { ACT, ORDER, Citation } from "@kijun/law";
import { Article, Dialog, Library } from "./Library";
import { Home, Starters, Composer } from "./Studio";
import ProjectPanel from "./ProjectPanel";
import {
  api,
  type Session,
  type Card,
  type Project,
  type Message,
  prompts,
} from "./types";
import "./style.css";
const route = () => location.pathname + location.search;
const stamp = (s: string) =>
  new Date(s).toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" });
function App() {
  const [session, setSession] = useState<Session | null>(null),
    [path, setPath] = useState(route),
    [p, setP] = useState<Project | null>(null),
    [cards, setCards] = useState<Card[]>([]),
    [gallery, setGallery] = useState<Card[]>([]),
    [text, setText] = useState(""),
    [file, setFile] = useState<File | null>(null),
    [attachment, setAttachment] = useState<File | null>(null),
    [modal, setModal] = useState(""),
    [article, cite] = useState(""),
    [en, setEn] = useState(localStorage.lang === "en"),
    [dark, setDark] = useState(localStorage.theme === "dark"),
    [collapsed, collapse] = useState(false),
    [toast, notify] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [stream, setStream] = useState<Message[]>([]),
    [comment, setComment] = useState(""),
    [email, setEmail] = useState(""),
    [sent, setSent] = useState(false),
    [waiting, setWaiting] = useState(false);
  const pendingSend = useRef(false),
    scroller = useRef<HTMLDivElement>(null),
    routeRef = useRef(path);
  routeRef.current = path;
  const t = (ja: string, english: string) => (en ? english : ja);
  const nav = (to: string) => {
    if (route() !== to) history.pushState({}, "", to);
    setPath(to);
    setError("");
    setModal("");
  };
  const home = () => {
    if (busy) return;
    setP(null);
    setText("");
    setFile(null);
    setAttachment(null);
    nav("/");
  };
  const refresh = async () => {
    const s = await api<Session>("session");
    setSession(s);
    await lists();
    return s;
  };
  const lists = async () => {
    const [a, b] = await Promise.all([
      api<Card[]>("projects"),
      api<Card[]>("projects?gallery=1"),
    ]);
    setCards(a);
    setGallery(b);
  };
  const projectPage = /^\/(project|apps)\//.test(path),
    pub = path.startsWith("/apps/"),
    evidence = path.includes("evidence=1"),
    page = projectPage
      ? "project"
      : path.startsWith("/gallery")
        ? "gallery"
        : path.startsWith("/library")
          ? "library"
          : "home";
  const id = projectPage ? path.split("/")[2]?.split("?")[0] : "";
  const reload = async () => {
    if (id)
      setP(await api<Project>(`projects/${id}${pub ? "?view=published" : ""}`));
    await lists();
  };
  useEffect(() => {
    const h = () => setPath(route());
    window.addEventListener("popstate", h);
    const boot = async () => {
      if (location.pathname === "/auth/confirm" && location.hash) {
        const token = location.hash.slice(1);
        history.replaceState({}, "", "/");
        setPath("/");
        await api("auth/confirm", { token });
      }
      await refresh();
    };
    boot().catch((e) => setError(e.message));
    return () => window.removeEventListener("popstate", h);
  }, []);
  useEffect(() => {
    if (!session) return;
    let ok = true;
    setP(null);
    setComment("");
    setError("");
    if (id && !busy) {
      api<Project>(`projects/${id}${pub ? "?view=published" : ""}`)
        .then((d) => {
          if (ok) setP(d);
        })
        .catch((e) => {
          if (ok) setError(e.message);
        });
    }
    if (page === "gallery") lists().catch((e) => notify(e.message));
    return () => {
      ok = false;
    };
  }, [id, pub, session?.user?.id]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    localStorage.lang = en ? "en" : "ja";
    document.documentElement.lang = en ? "en" : "ja";
  }, [en]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => notify(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    scroller.current?.scrollTo({
      top: scroller.current.scrollHeight,
      behavior: "smooth",
    });
  }, [stream, p?.messages.length]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!busy) {
          home();
          setTimeout(
            () =>
              document.querySelector<HTMLTextAreaElement>("#prompt")?.focus(),
            50,
          );
        }
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [busy]);
  const choose = (s: string) => {
    if (busy) return;
    nav("/");
    setP(null);
    setText(s);
    setTimeout(
      () => document.querySelector<HTMLTextAreaElement>("#prompt")?.focus(),
      30,
    );
  };
  const login = () => {
    setSent(false);
    setModal("account");
  };
  async function send(authed = false) {
    if (!text.trim() || busy) return;
    if (!session?.user && !authed) {
      pendingSend.current = true;
      login();
      return;
    }
    const prompt = text.trim(),
      old = projectPage ? p : null;
    setText("");
    setBusy(true);
    setError("");
    setAttachment(file);
    setFile(null);
    setStream([
      ...(old?.messages || []),
      { role: "user", text: prompt },
      { role: "assistant", text: "", events: [], quotes: [] },
    ]);
    let outId = old?.id;
    try {
      const r = await fetch("/api/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, project: old?.id }),
      });
      if (!r.ok) throw Error((await r.json()).error);
      const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        let n;
        while ((n = buffer.indexOf("\n")) >= 0) {
          const v = JSON.parse(buffer.slice(0, n));
          buffer = buffer.slice(n + 1);
          if (v.type === "project") {
            outId = v.id;
            nav("/project/" + v.id);
          }
          if (v.type === "activity" || v.type === "quote")
            setStream((prev) => {
              const all = [...prev],
                last = { ...all.pop()! };
              if (v.type === "activity")
                last.events = [...(last.events || []), v.text];
              else last.quotes = [...(last.quotes || []), v.quote];
              return [...all, last];
            });
          if (v.type === "error") notify(v.text);
        }
      }
      if (outId) {
        const d = await api<Project>("projects/" + outId);
        setP(d);
      }
      await lists();
    } catch (e) {
      notify((e as Error).message);
      setText(prompt);
      if (!outId) nav("/");
    } finally {
      setBusy(false);
      setStream([]);
    }
  }
  async function demoLogin(role = "owner") {
    setWaiting(true);
    try {
      await api("auth/demo", { role });
      await refresh();
      setModal("");
      if (pendingSend.current) {
        pendingSend.current = false;
        await send(true);
      } else if (projectPage) {
        nav("/gallery");
      }
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setWaiting(false);
    }
  }
  const composer = (compact = false) => (
    <Composer
      en={en}
      text={text}
      setText={setText}
      send={() => void send()}
      file={file}
      setFile={(f) => {
        if (f && (!/\.ifc$/i.test(f.name) || f.size > 60 * 1024 * 1024)) {
          notify("60 MB 以下の IFC を選択してください");
          return;
        }
        setFile(f);
      }}
      busy={busy}
      library={() => nav("/library")}
      compact={compact}
    />
  );
  if (!session)
    return (
      <div className="boot">
        <img src="/mark.svg" width="40" />
        {error ? (
          <>
            <p>{error}</p>
            <button className="secondary" onClick={() => location.reload()}>
              再接続
            </button>
          </>
        ) : (
          <span>Kijun Studio</span>
        )}
      </div>
    );
  const name = session.user?.name || t("ゲスト", "Guest"),
    label =
      page === "home"
        ? t("スタジオ", "Studio")
        : page === "gallery"
          ? t("アプリギャラリー", "App gallery")
          : page === "library"
            ? t("法令ライブラリ", "Law library")
            : p?.title || t("プロジェクト", "Project");
  const messages = busy ? stream : p?.messages || [];
  return (
    <div
      className={`shell ${collapsed ? "collapsed" : ""} ${projectPage ? "project-shell" : ""} ${evidence ? "evidence-mode" : ""}`}
    >
      <aside className="sidebar">
        <div className="brand">
          <img src="/mark.svg" />
          <span>
            Kijun<span className="brand-studio">Studio</span>
          </span>
          <button
            className="icon collapse"
            title={t("サイドバーを閉じる", "Collapse sidebar")}
            onClick={() => collapse(true)}
          >
            <PanelLeftClose size={16} />
          </button>
        </div>
        <div className="side-content">
          <button className="workspace" onClick={() => setModal("workspace")}>
            <span className="city-icon">
              <Landmark size={19} />
            </span>
            <span>
              <b>{t("鎌倉市役所", "Kamakura City")}</b>
              <small>{t("建築指導課", "Building Guidance Div.")}</small>
            </span>
            <ChevronsUpDown size={13} />
          </button>
          <button className="new-chat" disabled={busy} onClick={home}>
            <Plus size={16} />
            {t("新しいチャット", "New chat")}
          </button>
          <div className="nav-title">WORKSPACE</div>
          <nav>
            {(
              [
                [
                  "home",
                  MessageSquare,
                  t("チャットスタジオ", "Chat studio"),
                  "/",
                ],
                [
                  "gallery",
                  LayoutGrid,
                  t("アプリギャラリー", "App gallery"),
                  "/gallery",
                ],
                [
                  "library",
                  LibraryBig,
                  t("法令ライブラリ", "Law library"),
                  "/library",
                ],
              ] as const
            ).map(([key, I, title, to]) => (
              <button
                disabled={busy}
                className={
                  page === key || (projectPage && key === "home")
                    ? "selected"
                    : ""
                }
                key={key}
                onClick={() => nav(to)}
              >
                <I size={17} />
                {title}
              </button>
            ))}
          </nav>
          <div className="side-rule" />
          <div className="nav-title">{t("最近のチャット", "RECENT CHATS")}</div>
          {cards.length ? (
            <div className="recents">
              {cards.slice(0, 7).map((c) => (
                <button
                  key={c.id}
                  disabled={busy}
                  onClick={() => nav("/project/" + c.id)}
                >
                  <MessageCircle size={13} />
                  <span>{c.title}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="side-empty">
              {t("チャットの履歴はありません", "No chats yet")}
            </p>
          )}
        </div>
        <div className="side-bottom">
          <button className="guide-btn" onClick={() => setModal("guide")}>
            <CircleHelp size={16} />
            {t("スタジオガイド", "Studio guide")}
            <ArrowUpRight size={13} />
          </button>
          <button className="profile" disabled={busy} onClick={login}>
            <span className="avatar">
              {session.user ? name.charAt(0) : <UserRound size={16} />}
            </span>
            <span>
              <b>{name}</b>
              <small>
                {session.user
                  ? t("建築指導課", "Building Guidance")
                  : t("サインイン", "Sign in")}
              </small>
            </span>
            <ChevronsUpDown size={14} />
          </button>
        </div>
      </aside>
      <div className="main-frame">
        <header className="topbar">
          <button
            className={"icon menu-btn " + (collapsed ? "visible" : "")}
            title={t("ナビゲーション", "Navigation")}
            onClick={() => collapse(!collapsed)}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <Menu size={17} />}
          </button>
          <span className="crumb">
            <Landmark size={15} />
            {t("ワークスペース", "Workspace")}
            <span>/</span>
            <b>{label}</b>
          </span>
          <div className="top-actions">
            <button
              className="lang"
              title="日本語 / English"
              onClick={() => setEn(!en)}
            >
              <Globe2 size={14} />
              {en ? "EN" : "日本語"}
            </button>
            <button
              className="icon theme"
              title={t("テーマを切替", "Toggle theme")}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun size={17} /> : <Moon size={16} />}
            </button>
          </div>
        </header>
        <div className="surface" key={page}>
          {page === "home" ? (
            <Home
              session={session}
              en={en}
              composer={composer()}
              choose={choose}
              gallery={() => nav("/gallery")}
              library={() => nav("/library")}
            />
          ) : page === "library" ? (
            <Library
              en={en}
              session={session}
              cite={cite}
              notify={notify}
              login={login}
            />
          ) : page === "gallery" ? (
            <main className="document-page">
              <div className="eyebrow">
                <LayoutGrid size={15} /> CITY APP GALLERY
              </div>
              <h1>{t("アプリギャラリー", "App gallery")}</h1>
              <p className="lede">
                {t(
                  "市の職員が作成・検証したアプリを利用し、改善を共有できます。",
                  "Use verified apps from your city and share improvements.",
                )}
              </p>
              <div className="section-line">
                <h2>{t("公開アプリ", "Published apps")}</h2>
                <span className="mono">{gallery.length} APPS</span>
              </div>
              {gallery.length ? (
                <div className="gallery-grid">
                  {gallery.map((c) => (
                    <button
                      className="gallery-card"
                      key={c.id}
                      onClick={() => nav("/apps/" + c.id)}
                    >
                      <img
                        src={
                          "/drawings/" +
                          (c.kind === "zoning" ? "zoning" : "building") +
                          ".svg"
                        }
                      />
                      <span className="gallery-info">
                        <span className="status pass">
                          <ShieldCheck size={12} />
                          {t("検証済み", "Verified")}
                        </span>
                        <b>{c.title}</b>
                        <small>
                          {c.name} · v{c.published} · {stamp(c.updated)}
                        </small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="empty-gallery">
                  <div className="strip-icon">
                    <LayoutGrid size={22} />
                  </div>
                  <b>
                    {t(
                      "公開されたアプリはまだありません",
                      "No published apps yet",
                    )}
                  </b>
                  <p>
                    {t(
                      "スタジオでアプリを検証して公開すると、ここに表示されます。",
                      "Verify and publish an app from the studio to list it here.",
                    )}
                  </p>
                </div>
              )}
              <div className="section-heading">
                <div className="eyebrow">STARTER COLLECTION</div>
                <h2>{t("テンプレート", "Templates")}</h2>
              </div>
              <Starters en={en} choose={choose} />
            </main>
          ) : error ? (
            <div className="empty">
              <p>{error}</p>
              <button
                className="secondary"
                onClick={session.user ? () => nav("/gallery") : login}
              >
                {session.user
                  ? t("ギャラリーへ", "Open gallery")
                  : t("サインイン", "Sign in")}
              </button>
            </div>
          ) : (
            <div className={"project-layout " + (!p?.version ? "no-app" : "")}>
              {!evidence && (
                <section className="chat">
                  <div className="chat-title">
                    <MessageSquare size={15} />
                    <b>
                      {pub
                        ? t("公開アプリ", "Published app")
                        : t("チャット", "Chat")}
                    </b>
                    <span className="visibility">
                      {pub ? <Globe2 size={11} /> : <LockKeyhole size={11} />}{" "}
                      {pub ? t("市内共有", "City") : t("非公開", "Private")}
                    </span>
                  </div>
                  <div className="chat-body" ref={scroller}>
                    {pub && p ? (
                      <>
                        <div className="eyebrow">
                          CITY GALLERY / APPLICATION
                        </div>
                        <h2>{p.title}</h2>
                        <p className="micro">
                          {t("公開バージョン", "Published version")}{" "}
                          {p.published}
                        </p>
                        <button
                          className="primary"
                          disabled={waiting}
                          onClick={async () => {
                            setWaiting(true);
                            try {
                              const f = await api(`projects/${p.id}/fork`, {});
                              await lists();
                              nav("/project/" + f.id);
                            } catch (e) {
                              notify((e as Error).message);
                            } finally {
                              setWaiting(false);
                            }
                          }}
                        >
                          <GitFork size={14} />
                          {t("フォークして改善", "Fork to improve")}
                        </button>
                        <h3>
                          {t("コメント", "Comments")} · {p.comments.length}
                        </h3>
                        {p.comments.map((c, i) => (
                          <div className="comment" key={i}>
                            <small>
                              {c.name} · {stamp(c.created)}
                            </small>
                            <p>{c.body}</p>
                          </div>
                        ))}
                        <form
                          className="comment-form"
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (!comment.trim()) return;
                            try {
                              await api("projects/" + p.id + "/comment", {
                                text: comment,
                              });
                              setComment("");
                              await reload();
                            } catch (err) {
                              notify((err as Error).message);
                            }
                          }}
                        >
                          <input
                            required
                            value={comment}
                            aria-label="コメント"
                            placeholder={t(
                              "改善のアイデアを共有…",
                              "Share an idea…",
                            )}
                            onChange={(e) => setComment(e.target.value)}
                          />
                          <button className="icon" aria-label="コメントを投稿">
                            <Send size={16} />
                          </button>
                        </form>
                      </>
                    ) : (
                      messages.map((m, i) => (
                        <div className={"message " + m.role} key={i}>
                          <div className="message-by">
                            {m.role === "user" ? (
                              <span className="tiny-avatar">{name[0]}</span>
                            ) : (
                              <img src="/mark.svg" />
                            )}
                            {m.role === "user" ? name : "Kijun"}
                            {m.role === "assistant" && <span>STUDIO</span>}
                          </div>
                          {m.events && m.events.length > 0 && (
                            <details className="activity">
                              <summary>
                                {m.events.length}{" "}
                                {t("件のツール操作", "tool actions")}
                              </summary>
                              {m.events.map((s, j) => (
                                <code key={j}>{s}</code>
                              ))}
                            </details>
                          )}
                          {m.quotes?.slice(0, 2).map((q) => (
                            <blockquote key={q.citation}>
                              <Citation value={q.citation} onClick={cite} />
                              <p>
                                {q.text}
                                {q.text.length === 130 ? "…" : ""}
                              </p>
                            </blockquote>
                          ))}
                          {m.quotes && m.quotes.length > 2 && (
                            <div className="extra-cites">
                              {m.quotes.slice(2).map((q) => (
                                <Citation
                                  key={q.citation}
                                  value={q.citation}
                                  onClick={cite}
                                />
                              ))}
                            </div>
                          )}
                          <p>{m.text}</p>
                        </div>
                      ))
                    )}
                    {busy && (
                      <p className="loading">
                        <LoaderCircle size={15} className="spin" />
                        {t("アプリを準備しています…", "Preparing the app…")}
                      </p>
                    )}
                    {!busy && !p && <p className="loading">読み込み中…</p>}
                    {p?.published && !pub ? (
                      <button
                        className="text-link"
                        onClick={() => nav("/apps/" + p.id)}
                      >
                        {t("公開アプリを開く", "Open published app")}
                        <ArrowUpRight size={13} />
                      </button>
                    ) : null}
                  </div>
                  {!pub && (p?.own || busy) && (
                    <div className="chat-composer">{composer(true)}</div>
                  )}
                </section>
              )}
              {p?.version && (
                <ProjectPanel
                  p={p}
                  session={session}
                  en={en}
                  attachment={attachment}
                  cite={cite}
                  notify={notify}
                  reload={reload}
                  wide={evidence}
                />
              )}
            </div>
          )}
        </div>
      </div>
      {article && (
        <Article id={article} close={() => cite("")} open={cite} en={en} />
      )}{" "}
      {modal && (
        <Dialog
          title={
            modal === "account"
              ? t("アカウント", "Account")
              : modal === "workspace"
                ? t("ワークスペース", "Workspace")
                : t("スタジオガイド", "Studio guide")
          }
          close={() => {
            setModal("");
            pendingSend.current = false;
          }}
        >
          {modal === "account" ? (
            <>
              <div className="eyebrow">MUNICIPAL ACCESS</div>
              <h2>
                {session.user
                  ? name
                  : t("スタジオにサインイン", "Sign in to Studio")}
              </h2>
              {session.user ? (
                <>
                  <p className="lede">
                    {t(
                      "鎌倉市役所 · 建築指導課",
                      "Kamakura City · Building Guidance Division",
                    )}
                  </p>
                  {session.user.city.startsWith("demo-") && (
                    <button
                      className="primary full"
                      disabled={waiting}
                      onClick={() =>
                        void demoLogin(
                          session.user?.role === "owner" ? "member" : "owner",
                        )
                      }
                    >
                      {t(
                        session.user.role === "owner"
                          ? "同僚に切り替える"
                          : "オーナーに切り替える",
                        session.user.role === "owner"
                          ? "Switch to colleague"
                          : "Switch to owner",
                      )}
                    </button>
                  )}
                  <button
                    className="secondary full"
                    onClick={async () => {
                      await api("auth/logout", {});
                      await refresh();
                      home();
                    }}
                  >
                    {t("サインアウト", "Sign out")}
                  </button>
                </>
              ) : (
                <>
                  {session.demo && (
                    <>
                      <p className="lede">
                        {t(
                          "デモでは、専用のワークスペースで作成から公開までお試しいただけます。",
                          "Try the complete workflow in your own demo workspace.",
                        )}
                      </p>
                      <button
                        className="primary full"
                        id="demo-login"
                        disabled={waiting}
                        onClick={() => void demoLogin()}
                      >
                        <LogIn size={16} />
                        {t(
                          "デモアカウントで開始",
                          "Continue with demo account",
                        )}
                      </button>
                    </>
                  )}
                  {session.mail && (
                    <form
                      className="mail-form"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          await api("auth/email", { email });
                          setSent(true);
                        } catch (err) {
                          notify((err as Error).message);
                        }
                      }}
                    >
                      <label>
                        {t("職員メールアドレス", "Staff email address")}
                        <input
                          type="email"
                          value={email}
                          required
                          onChange={(e) => setEmail(e.target.value)}
                        />
                      </label>
                      <button className="secondary full">
                        {t("サインインリンクを送る", "Send sign-in link")}
                      </button>
                    </form>
                  )}
                  {sent && (
                    <p>
                      {t(
                        "登録済みのアドレスにリンクを送信しました。",
                        "A link was sent if your email is registered.",
                      )}
                    </p>
                  )}
                  {!session.demo && !session.mail && (
                    <p className="error">管理者によるメール設定が必要です。</p>
                  )}
                </>
              )}
            </>
          ) : modal === "workspace" ? (
            <>
              <div className="eyebrow">WORKSPACE 01</div>
              <h2>{t("鎌倉市役所", "Kamakura City")}</h2>
              <p className="lede">
                {t(
                  "建築指導課の審査アプリと法令資料を管理するワークスペースです。",
                  "The building guidance department’s apps and legal references.",
                )}
              </p>
              <div className="data-list">
                <button onClick={() => nav("/library")}>
                  <Database size={18} />
                  <span>
                    <b>e-Gov 法令データ</b>
                    <small>
                      {session.counts.laws.toLocaleString()} 法令 ·{" "}
                      {session.counts.indexed}
                    </small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="eyebrow">FIELD GUIDE / 01</div>
              <h2>{t("スタジオの使い方", "Using the studio")}</h2>
              {[
                [
                  t("対話で作成", "Describe the app"),
                  t(
                    "テンプレートを選び、チャットでチェックしたい内容を伝えます。",
                    "Choose a template and describe a check.",
                  ),
                ],
                [
                  t("根拠と結果を確認", "Inspect evidence"),
                  t(
                    "条文チップで原文を開き、結果の行を選ぶと該当する居室が強調されます。",
                    "Open citation chips and select a result to highlight its room.",
                  ),
                ],
                [
                  t("検証・公開", "Verify and publish"),
                  t(
                    "検証タブでテストを実行し、公開すると市のギャラリーに追加されます。",
                    "Run verification, then publish to your city’s gallery.",
                  ),
                ],
              ].map(([a, b], i) => (
                <div className="guide-step" key={a}>
                  <span>0{i + 1}</span>
                  <div>
                    <b>{a}</b>
                    <p>{b}</p>
                  </div>
                </div>
              ))}
              <p className="hint">
                {session.live
                  ? "Claude Agent SDK"
                  : t(
                      "デモは標準ビルダーを使用します。対応範囲は居室・階段・用途地域です。",
                      "This demo uses a template builder for rooms, stairs and zoning.",
                    )}
              </p>
            </>
          )}
        </Dialog>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
          <button className="icon" onClick={() => notify("")}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
