/**
 * The gate without internet. A phone saves the fest's pass list; each scan is sent to the server when it can be reached
 * and judged from the saved list when it cannot, then sent later. The same entry sent twice is harmless.
 */
import { ApiError, api } from "./api";

export interface RosterPass {
  code_hashes: string[];
  event_code_hash: string | null;
  name: string | null;
  kind: "student" | "visiting";
  college_name: string | null;
  blocked: boolean;
  checked_in_at: string | null;
  events: { event_id: number; state: "ok" | "pending" | "unpaid"; attended: boolean }[];
}
export interface Roster {
  fest_slug: string;
  fest_name: string;
  generated_at: string;
  can_undo: boolean;
  events: { id: number; title: string; requires_registration: boolean }[];
  passes: RosterPass[];
}
export interface SavedRoster extends Roster { clock_offset_ms: number }
export interface Pending { id: string; qr_code: string; hash: string; event_id: number | null; at: string; name: string }
export interface Problem { id: string; name: string; text: string; at: string }
interface SyncResult { id: string; outcome: "saved" | "duplicate" | "rejected"; name: string | null; message: string | null }
export interface Verdict { ok: boolean; text: string; sub?: string; entry?: Pending; offline?: boolean }

const PREFIX = "hiveout.gate.";
const key = (kind: "roster" | "queue" | "problems", slug: string) => `${PREFIX}${kind}.${slug}`;

function load<T>(k: string, fallback: T): T {
  try { const v = window.localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function save(k: string, v: unknown) {
  try { window.localStorage.setItem(k, JSON.stringify(v)); }
  catch { throw new Error("This phone's browser storage is full or blocked, so it cannot work without internet."); }
}
const changed = () => window.dispatchEvent(new Event("gate:changed"));

export const savedRoster = (slug: string) => load<SavedRoster | null>(key("roster", slug), null);
export const pendingEntries = (slug: string) => load<Pending[]>(key("queue", slug), []);
export const problems = (slug: string) => load<Problem[]>(key("problems", slug), []);
export const savedFests = (): { slug: string; name: string }[] =>
  Object.keys(window.localStorage).filter((k) => k.startsWith(`${PREFIX}roster.`))
    .map((k) => load<SavedRoster | null>(k, null)).filter((r): r is SavedRoster => !!r).map((r) => ({ slug: r.fest_slug, name: r.fest_name }));

export const canWorkOffline = () => typeof window !== "undefined" && !!window.crypto?.subtle;

async function sha256(text: string): Promise<string> {
  const bytes = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function downloadRoster(slug: string): Promise<SavedRoster> {
  const roster = await api<Roster>(`/api/fests/${slug}/gate/roster`, { timeoutMs: 20000 });
  // Entry times follow the server's clock, even if this phone's clock is wrong
  const saved = { ...roster, clock_offset_ms: Date.parse(`${roster.generated_at.replace(/Z$/, "")}Z`) - Date.now() };
  save(key("roster", slug), saved);
  changed();
  return saved;
}

export function removeRoster(slug: string) {
  if (pendingEntries(slug).length) throw new Error("Send the waiting entries first, or they will be lost.");
  for (const k of ["roster", "queue", "problems"] as const) window.localStorage.removeItem(key(k, slug));
  changed();
}

export function clearProblems(slug: string) { window.localStorage.removeItem(key("problems", slug)); changed(); }

const clock = (iso: string) => new Date(/Z|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const detail = (p: RosterPass | undefined) => (p ? (p.kind === "visiting" ? p.college_name ?? "Visiting college" : undefined) : undefined);

/** Record in the saved list what is now true of a pass. */
function mark(slug: string, hash: string, eventId: number | null, at: string | null) {
  const roster = savedRoster(slug);
  const p = roster?.passes.find((x) => x.code_hashes.includes(hash));
  if (!roster || !p) return;
  if (eventId === null) p.checked_in_at = at;
  else {
    const e = p.events.find((x) => x.event_id === eventId);
    if (e) e.attended = !!at; else if (at) p.events.push({ event_id: eventId, state: "ok", attended: true });
  }
  save(key("roster", slug), roster);
}

const waitingFor = (slug: string, p: RosterPass | undefined, hash: string, eventId: number | null) =>
  pendingEntries(slug).find((q) => q.event_id === eventId && (p ? p.code_hashes.includes(q.hash) : q.hash === hash));

/** The saved list's answer to "may this person come in?", used when the server cannot be reached. */
function judge(roster: SavedRoster, slug: string, p: RosterPass | undefined, hash: string, eventId: number | null): string | null {
  if (!p) return "Not on the saved list. They may have registered after it was downloaded: send them to the help desk.";
  if (eventId !== null && p.event_code_hash !== hash) {
    return p.kind === "visiting" ? "Visiting college passes can only be checked in at the entrance." : "At events, scan the pass in their own HiveOut account.";
  }
  if (p.blocked) return "Pass is blocked: entry denied";
  const queued = waitingFor(slug, p, hash, eventId);
  if (eventId === null) {
    const used = queued?.at ?? p.checked_in_at;
    return used ? `Pass already used at ${clock(used)}: entry denied` : null;
  }
  const event = roster.events.find((e) => e.id === eventId);
  if (!event) return "That event is not on the saved list. Download the list again.";
  const reg = p.events.find((e) => e.event_id === eventId);
  if (event.requires_registration) {
    if (!reg) return "This student is not registered for the event";
    if (reg.state === "pending") return "Registration is not approved yet";
    if (reg.state === "unpaid") return "Payment is still pending for this registration";
  }
  return queued || reg?.attended ? "Already checked in to this event" : null;
}

const send = (slug: string, entries: Pending[], timeoutMs: number) =>
  api<{ results: SyncResult[] }>(`/api/fests/${slug}/gate/sync`, {
    method: "POST", timeoutMs, body: { entries: entries.map(({ id, qr_code, event_id, at }) => ({ id, qr_code, event_id, at })) },
  });

/** After the server fails to answer, scans use the saved list for a while, so a queue is not held up by a weak signal. */
const RETRY_MS = 20000;
let skipUntil = 0;

const unreachable = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status >= 500);

/** Let one person in at the entrance (eventId null) or mark them present at an event. */
export async function admit(slug: string, code: string, eventId: number | null): Promise<Verdict> {
  const roster = savedRoster(slug);
  const hash = canWorkOffline() ? await sha256(code) : "";
  const p = roster?.passes.find((x) => x.code_hashes.includes(hash));
  const at = new Date(Date.now() + (roster?.clock_offset_ms ?? 0)).toISOString();
  const entry: Pending = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, qr_code: code, hash, event_id: eventId, at, name: p?.name ?? "Unknown" };
  const done = (name: string) => (eventId === null ? `${name} is in` : `${name} marked present`);

  const queued = hash ? waitingFor(slug, p, hash, eventId) : undefined;
  if (queued) return { ok: false, text: `Already let in on this phone at ${clock(queued.at)}`, sub: queued.name };

  if (navigator.onLine && (!roster || Date.now() >= skipUntil)) {
    try {
      const r = (await send(slug, [entry], roster ? 3500 : 15000)).results[0];
      const name = r.name ?? entry.name;
      if (r.outcome === "saved") { mark(slug, hash, eventId, at); changed(); return { ok: true, text: done(name), sub: detail(p), entry: { ...entry, name } }; }
      if (r.outcome === "duplicate") {
        mark(slug, hash, eventId, r.message ?? at); changed();
        return { ok: false, text: eventId === null ? `Pass already used${r.message ? ` at ${clock(r.message)}` : ""}: entry denied` : "Already checked in to this event", sub: name };
      }
      return { ok: false, text: r.message ?? "Refused", sub: r.name ?? undefined };
    } catch (e) {
      if (!unreachable(e)) throw e;
      skipUntil = Date.now() + RETRY_MS;
    }
  }

  if (!roster) return { ok: false, text: "Cannot reach the server, and no list is saved on this phone." };
  const refusal = judge(roster, slug, p, hash, eventId);
  if (refusal) return { ok: false, text: refusal, sub: p?.name ?? undefined, offline: true };
  save(key("queue", slug), [...pendingEntries(slug), entry]);
  changed();
  return { ok: true, text: done(entry.name), sub: detail(p), entry, offline: true };
}

/** Who a pass belongs to, without letting them in. */
export async function lookup(slug: string, code: string): Promise<Verdict> {
  try {
    const g = await api<{ user_name: string | null; college_name: string | null; kind: string; status: string; checked_in: boolean; registrations: { title: string }[] }>(
      `/api/fests/${slug}/gate/lookup?code=${encodeURIComponent(code)}`, { timeoutMs: 3500 });
    return {
      ok: g.status === "approved" && !g.checked_in, text: g.user_name ?? "Unknown",
      sub: [g.kind === "visiting" ? g.college_name : null, g.registrations.map((r) => r.title).join(", "), g.status !== "approved" ? "pass blocked" : g.checked_in ? "already checked in" : "not yet checked in"].filter(Boolean).join(" · "),
    };
  } catch (e) {
    const roster = savedRoster(slug);
    if (!unreachable(e) || !roster) throw e;
    const hash = await sha256(code);
    const p = roster.passes.find((x) => x.code_hashes.includes(hash));
    if (!p) return { ok: false, text: "Not on the saved list.", offline: true };
    const inside = !!(p.checked_in_at || waitingFor(slug, p, hash, null));
    const titles = p.events.map((r) => roster.events.find((x) => x.id === r.event_id)?.title).filter(Boolean).join(", ");
    return { ok: !p.blocked && !inside, text: p.name ?? "Unknown", offline: true, sub: [detail(p), titles, p.blocked ? "pass blocked" : inside ? "already checked in" : "not yet checked in"].filter(Boolean).join(" · ") };
  }
}

/** Reverse a scan. One still waiting on this phone is simply dropped; a sent entrance check-in is undone on the server. */
export async function undo(slug: string, entry: Pending) {
  const queue = pendingEntries(slug);
  if (queue.some((q) => q.id === entry.id)) save(key("queue", slug), queue.filter((q) => q.id !== entry.id));
  else {
    await api(`/api/fests/${slug}/gate/undo`, { method: "POST", body: { qr_code: entry.qr_code }, timeoutMs: 8000 });
    mark(slug, entry.hash, null, null);
  }
  changed();
}

const running = new Set<string>();

/** Send everything waiting. Entries leave the phone only once the server has answered for them. */
export async function flush(slug: string): Promise<void> {
  if (running.has(slug)) return;
  running.add(slug);
  try {
    for (let batch = pendingEntries(slug).slice(0, 100); batch.length; batch = pendingEntries(slug).slice(0, 100)) {
      const { results } = await send(slug, batch, 30000);
      const answered = new Map(results.map((r) => [r.id, r]));
      skipUntil = 0;
      if (!batch.some((b) => answered.has(b.id))) break;
      const notes: Problem[] = [];
      for (const b of batch) {
        const r = answered.get(b.id);
        if (!r) continue;
        if (r.outcome !== "rejected") mark(slug, b.hash, b.event_id, r.outcome === "duplicate" ? r.message ?? b.at : b.at);
        if (r.outcome === "duplicate") notes.push({ id: b.id, name: r.name ?? b.name, at: b.at, text: `let in at ${clock(b.at)}, but the pass had already been used${r.message ? ` at ${clock(r.message)}` : ""}` });
        if (r.outcome === "rejected") notes.push({ id: b.id, name: r.name ?? b.name, at: b.at, text: `let in at ${clock(b.at)}, but the server refused: ${r.message}` });
      }
      if (notes.length) save(key("problems", slug), [...notes, ...problems(slug)].slice(0, 200));
      save(key("queue", slug), pendingEntries(slug).filter((q) => !answered.has(q.id)));
      changed();
    }
  } finally {
    running.delete(slug);
  }
}
