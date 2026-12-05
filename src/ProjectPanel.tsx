import { useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Check,
  Code2,
  Download,
  Eye,
  FileBox,
  FileCode2,
  FileText,
  Folder,
  GitFork,
  History,
  LoaderCircle,
  Play,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Citation } from "@kijun/law";
import Preview from "./Preview";
import { pdfDocument } from "./Library";
import { api, type Project, type Session } from "./types";
export default function ProjectPanel({
  p,
  en,
  session,
  cite,
  reload,
  notify,
  attachment,
  wide,
}: {
  p: Project;
  en: boolean;
  session: Session;
  cite: (s: string) => void;
  reload: () => Promise<void>;
  notify: (s: string) => void;
  attachment: File | null;
  wide: boolean;
}) {
  const [tab, tabTo] = useState("preview"),
    [file, setFile] = useState("app.ts"),
    [busy, setBusy] = useState(false);
  const v = p.version!,
    e = v.evidence;
  useEffect(() => {
    tabTo("preview");
    setFile("app.ts");
  }, [p.id, v.hash]);
  const action = async (a: string, b = {}) => {
    setBusy(true);
    try {
      const r = await api(`projects/${p.id}/${a}`, b);
      await reload();
      if (a === "verify" && !r.ok) notify(r.error);
      else
        notify(
          a === "publish"
            ? "ギャラリーに公開しました"
            : a === "verify"
              ? "このバージョンを検証しました"
              : "バージョンを更新しました",
        );
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <aside className={"project-panel " + (wide ? "wide" : "")}>
      <div className="panel-head">
        <span>
          <FileBox size={17} />
          {en ? "Application" : "アプリケーション"}
        </span>
        {e?.ok && (
          <span className="status pass">
            <BadgeCheck size={12} />
            {en ? "Verified" : "検証済み"}
          </span>
        )}
        {p.own && !p.parent && (
          <button
            className="secondary"
            disabled={!e?.ok || busy || p.published === v.v}
            onClick={() => void action("publish")}
          >
            <Upload size={13} />
            {p.published === v.v
              ? en
                ? "Published"
                : "公開済み"
              : en
                ? "Publish"
                : "公開"}
          </button>
        )}
      </div>
      <div className="tabs">
        {(
          [
            ["preview", Eye, en ? "Preview" : "プレビュー"],
            ["code", Code2, en ? "Code" : "コード"],
            ["files", Folder, en ? "Files" : "ファイル"],
            ["verify", ShieldCheck, en ? "Verify" : "検証"],
          ] as const
        ).map(([id, I, title]) => (
          <button
            key={id}
            data-tab={id}
            className={tab === id ? "active" : ""}
            onClick={() => tabTo(id)}
          >
            <I size={14} />
            {title}
          </button>
        ))}
      </div>
      <div className="panel-body">
        {tab === "preview" ? (
          <Preview
            key={v.hash}
            p={p}
            en={en}
            session={session}
            cite={cite}
            attachment={attachment}
          />
        ) : tab === "code" ? (
          <div className="pad">
            <span className="eyebrow">SOURCE EXPLORER</span>
            <h2>{en ? "Project code" : "プロジェクトコード"}</h2>
            <select
              aria-label="Source file"
              value={file}
              onChange={(e) => setFile(e.target.value)}
            >
              {Object.keys(v.files).map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <pre className="source-code">{v.files[file]}</pre>
            <div className="micro">Git · {v.hash.slice(0, 12)}</div>
          </div>
        ) : tab === "files" ? (
          <Files en={en} />
        ) : (
          <div className="pad">
            <span className="eyebrow">VERIFICATION RECORD</span>
            <h2>{en ? "Version verification" : "バージョン検証"}</h2>
            <p className="lede">
              {en
                ? "Run the build, fixture tests, browser preview and citation checks for this version."
                : "この版のビルド・テスト・ブラウザ動作・引用をまとめて確認します。"}
            </p>
            <div className="verify-card">
              <ShieldCheck size={26} />
              <div>
                <b>
                  v{v.v} ·{" "}
                  {e?.ok
                    ? en
                      ? "Verified"
                      : "検証済み"
                    : e?.error
                      ? "再検証が必要"
                      : en
                        ? "Not verified"
                        : "未検証"}
                </b>
                <small>{v.hash.slice(0, 12)}</small>
              </div>
              {p.own && (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => void action("verify")}
                >
                  {busy ? (
                    <LoaderCircle className="spin" size={14} />
                  ) : (
                    <Play size={13} />
                  )}{" "}
                  {en ? "Verify" : "検証を実行"}
                </button>
              )}
            </div>
            {busy && (
              <p className="loading">
                {en
                  ? "Running the isolated build and browser…"
                  : "コンテナでビルド・検証を実行中…"}
              </p>
            )}
            {e?.error && <p className="error">{e.error}</p>}
            {e && (
              <>
                <div className="check-steps">
                  {e.steps.map((s, i) => (
                    <div key={i}>
                      <Check size={15} />
                      {s}
                    </div>
                  ))}
                </div>
                {e.citations?.map((c) => (
                  <Citation
                    key={c.citation}
                    value={c.citation}
                    onClick={cite}
                  />
                ))}
                {e.image && (
                  <a
                    href={`/api/projects/${p.id}/evidence/${e.image}?v=${v.v}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <img
                      className="evidence"
                      src={`/api/projects/${p.id}/evidence/${e.image}?v=${v.v}`}
                      alt="Browser verification screenshot"
                    />
                  </a>
                )}
                <p className="micro">
                  {e.at} {e.from ? " · " + e.from : ""}
                </p>
              </>
            )}
            {p.own && (
              <>
                <h3>
                  <History size={16} />
                  {en ? "Version history" : "バージョン履歴"}
                </h3>
                {p.history.map((h) => (
                  <div className="history-row" key={h.v}>
                    <b>v{h.v}</b>
                    <code>{h.hash.slice(0, 8)}</code>
                    <button
                      className="secondary"
                      disabled={h.v === p.head || busy}
                      onClick={() => void action("revert", { v: h.v })}
                    >
                      {h.v === p.head
                        ? en
                          ? "Current"
                          : "現在"
                        : en
                          ? "Restore"
                          : "復元"}
                    </button>
                  </div>
                ))}
                {p.forks.length > 0 && (
                  <h3>
                    <GitFork size={16} />
                    {en ? "Verified forks" : "検証済みフォーク"}
                  </h3>
                )}
                {p.forks.map((f) => (
                  <div className="history-row" key={f.id}>
                    {f.name} · v{f.head}
                    <button
                      className="secondary"
                      disabled={busy || f.base !== p.head}
                      onClick={() => void action("merge", { fork: f.id })}
                    >
                      {en ? "Merge" : "マージ"}
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
function Files({ en }: { en: boolean }) {
  const [show, setShow] = useState<File | string | null>(null),
    [error, setError] = useState(""),
    canvas = useRef<HTMLCanvasElement>(null),
    dxf = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let dead = false;
    let dispose = () => {};
    if (!show) return;
    void (async () => {
      if (show instanceof File && show.name.toLowerCase().endsWith(".dxf")) {
        const { DxfViewer } = await import("dxf-viewer");
        if (dead) return;
        const url = URL.createObjectURL(show);
        const viewer = new DxfViewer(dxf.current!, { autoResize: true });
        dispose = () => {
          viewer.Destroy();
          URL.revokeObjectURL(url);
        };
        await viewer.Load({ url });
        return;
      }
      const doc = await pdfDocument(show);
      if (dead) {
        await doc.destroy();
        return;
      }
      dispose = () => {
        void doc.destroy();
      };
      const page = await doc.getPage(1);
      if (dead) return;
      const viewport = page.getViewport({ scale: 1.6 }),
        c = canvas.current!;
      c.width = viewport.width;
      c.height = viewport.height;
      await page.render({ canvas: c, viewport }).promise;
    })().catch((e) => {
      if (!dead) setError(e.message);
    });
    return () => {
      dead = true;
      dispose();
    };
  }, [show]);
  return (
    <div className="pad">
      <span className="eyebrow">PROJECT FILES</span>
      <h2>{en ? "Fixture files" : "フィクスチャファイル"}</h2>
      {["house-01.ifc", "house-01-plan.pdf", "kamakura.geojson"].map((f) => (
        <div className="file-row" key={f}>
          <FileText size={17} />
          <b>{f}</b>
          {f.endsWith("pdf") && (
            <button
              className="icon"
              title="PDF preview"
              onClick={() => setShow("/fixtures/" + f)}
            >
              <Eye size={15} />
            </button>
          )}
          <a className="icon" href={"/fixtures/" + f} download title="Download">
            <Download size={15} />
          </a>
        </div>
      ))}
      <label className="secondary file-picker">
        <Folder size={14} />
        {en ? "Open PDF / DXF" : "PDF・DXFを開く"}
        <input
          hidden
          type="file"
          accept=".pdf,.dxf"
          onChange={(e) => {
            setError("");
            setShow(e.target.files?.[0] || null);
          }}
        />
      </label>
      {error && <p className="error">{error}</p>}
      {show && (
        <div className="doc-preview">
          {show instanceof File && show.name.toLowerCase().endsWith(".dxf") ? (
            <div className="dxf" ref={dxf} />
          ) : (
            <canvas ref={canvas} />
          )}
        </div>
      )}
    </div>
  );
}
