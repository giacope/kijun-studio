import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Box,
  ChevronRight,
  Database,
  FileBox,
  FileText,
  Layers,
  Map,
  Paperclip,
  Plus,
  SquareStack,
  X,
} from "lucide-react";
import { prompts, type Session } from "./types";
export function Composer({
  en,
  text,
  setText,
  send,
  file,
  setFile,
  busy,
  library,
  compact = false,
}: {
  en: boolean;
  text: string;
  setText: (s: string) => void;
  send: () => void;
  file: File | null;
  setFile: (f: File | null) => void;
  busy: boolean;
  library: () => void;
  compact?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null),
    area = useRef<HTMLTextAreaElement>(null);
  return (
    <div className={"composer " + (compact ? "compact" : "")}>
      <textarea
        ref={area}
        id="prompt"
        aria-label={en ? "Message the builder" : "エージェントへのメッセージ"}
        placeholder={
          en
            ? "Describe the app you want to build…"
            : "作りたいアプリや、調べたい法令を入力してください…"
        }
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (text.trim() && !busy) send();
          }
        }}
      />
      {file && (
        <button className="attachment" onClick={() => setFile(null)}>
          <FileBox size={13} />
          {file.name}
          <X size={12} />
        </button>
      )}
      <div className="composer-tools">
        <button
          className="tool-btn"
          title={en ? "Attach IFC model" : "IFCモデルを添付"}
          onClick={() => input.current?.click()}
        >
          <Paperclip size={16} />
          <span>{en ? "Attach" : "添付"}</span>
        </button>
        <input
          type="file"
          ref={input}
          hidden
          accept=".ifc"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              setFile(f);
              if (!text) setText(prompts.building);
            }
            e.target.value = "";
          }}
        />
        <span className="tool-separator" />
        <button className="tool-btn library-tool" onClick={library}>
          <BookOpen size={15} />
          <span>{en ? "Law library" : "法令ライブラリ"}</span>
        </button>
        <button
          className="send"
          id="send"
          aria-label={en ? "Send message" : "メッセージを送信"}
          aria-disabled={!text.trim() || busy}
          onClick={() =>
            text.trim() && !busy ? send() : area.current?.focus()
          }
        >
          <ArrowUp size={18} />
        </button>
      </div>
    </div>
  );
}
const starterData = [
  {
    id: "building",
    tag: "IFC MODEL",
    Icon: Box,
    title: ["居室の基準チェック", "Room compliance"],
    description: [
      "IFCモデルから天井高さと採光を確認。",
      "Check ceiling height and daylight from an IFC model.",
    ],
  },
  {
    id: "zoning",
    tag: "ZONING MAP",
    Icon: Map,
    title: ["用途地域の確認", "Zoning lookup"],
    description: [
      "住所から用途地域と建築制限を照合。",
      "Look up zoning and building limits by address.",
    ],
  },
  {
    id: "law",
    tag: "LAW RESEARCH",
    Icon: BookOpen,
    title: ["法令リサーチ", "Law research"],
    description: [
      "審査の根拠となる条文と引用を検索。",
      "Find provisions and citations for a review.",
    ],
  },
] as const;
export function Starters({
  en,
  choose,
}: {
  en: boolean;
  choose: (s: string) => void;
}) {
  return (
    <div className="starter-grid">
      {starterData.map(({ id, tag, Icon, title, description }, i) => (
        <button
          className={"starter " + id}
          key={id}
          data-starter={id}
          onClick={() => choose(prompts[id])}
        >
          <div className="art">
            <img src={`/drawings/${id}.svg`} alt="" />
          </div>
          <div className="card-copy">
            <div className="card-tag">
              <Icon size={13} />
              {tag}
            </div>
            <div className="card-title">
              <b>{title[+en]}</b>
              <ArrowUpRight size={16} />
            </div>
            <p>{description[+en]}</p>
          </div>
        </button>
      ))}
    </div>
  );
}
export function Home({
  session,
  en,
  composer,
  choose,
  gallery,
  library,
}: {
  session: Session;
  en: boolean;
  composer: React.ReactNode;
  choose: (s: string) => void;
  gallery: () => void;
  library: () => void;
}) {
  return (
    <main className="home">
      <section className="hero">
        <div className="hero-illustration" />
        <div className="hero-copy">
          <h1>{en ? "Building Review Studio" : "建築審査スタジオ"}</h1>
          <p>
            {en
              ? "Describe a check. Get a verified app, cited to the law."
              : "審査したい内容を伝えるだけ。条文に基づく検証済みのアプリを作成します。"}
          </p>
        </div>
      </section>
      <section className="prompt-section">
        <div className="section-line">
          <h2>
            {en ? "What would you like to build?" : "何を作成しますか？"}
          </h2>
          <span className="agent-label">
            <i />
            {session.live
              ? "Claude Agent"
              : en
                ? "Standard builder"
                : "標準ビルダー"}
          </span>
        </div>
        {composer}
      </section>
      <section className="starter-section">
        <div className="section-line">
          <div className="section-heading">
            <h2>{en ? "Start from a template" : "テンプレートから始める"}</h2>
          </div>
          <button className="text-link" onClick={gallery}>
            {en ? "App gallery" : "ギャラリーを見る"}
            <ArrowRight size={14} />
          </button>
        </div>
        <Starters en={en} choose={choose} />
      </section>
      <button className="source-strip" onClick={library}>
        <span className="strip-icon">
          <Database size={20} />
        </span>
        <span>
          <b>{en ? "Connected law database" : "法令データベース"}</b>
          <small>
            e-Gov {en ? "Law Search" : "法令検索"} <i> / </i>{" "}
            {session.counts.laws.toLocaleString()}{" "}
            {en ? "laws indexed" : "法令を収録"}
          </small>
        </span>
        <span className="online">
          <i />
          {en ? "Connected" : "接続中"}
        </span>
        <ChevronRight size={15} />
      </button>
    </main>
  );
}
