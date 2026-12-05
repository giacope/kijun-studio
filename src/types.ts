export interface User {
  id: string;
  city: string;
  name: string;
  role: "owner" | "member";
  email: string | null;
}
export interface Session {
  user: User | null;
  demo: boolean;
  live: boolean;
  mail: boolean;
  counts: { laws: number; paragraphs: number; indexed: string };
  addresses: { name: string; point: number[] }[];
}
export type Kind = "building" | "zoning" | "stairs" | "law";
export interface Card {
  id: string;
  title: string;
  kind: Kind;
  head: number;
  published: number;
  updated: string;
  name?: string;
}
export interface Evidence {
  ok: boolean;
  at: string;
  hash: string;
  steps: string[];
  error?: string;
  image?: string;
  from?: string;
  citations?: { citation: string; revision: string }[];
}
export interface Version {
  v: number;
  kind: Kind;
  files: Record<string, string>;
  hash: string;
  bundle: string;
  evidence: Evidence | null;
}
export interface Message {
  role: "user" | "assistant";
  text: string;
  events?: string[];
  quotes?: { citation: string; text: string }[];
}
export interface Project extends Card {
  own: boolean;
  parent?: string;
  version: Version | null;
  messages: Message[];
  comments: { name: string; body: string; created: string }[];
  history: { v: number; hash: string; created: string }[];
  forks: {
    id: string;
    title: string;
    head: number;
    base: number;
    name: string;
  }[];
}
export async function api<T = any>(url: string, body?: unknown): Promise<T> {
  const r = await fetch(
    "/api/" + url,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const j = await r.json();
  if (!r.ok) throw Error(j.error || `${r.status}`);
  return j;
}
export const prompts = {
  building:
    "IFCモデルから居室の天井高さ（令第21条）と採光（法第28条）をチェックするアプリを作って",
  zoning: "住所から用途地域、建ぺい率、容積率をチェックするアプリを作って",
  law: "「天井の高さ」について根拠となる条文を調べて",
};
