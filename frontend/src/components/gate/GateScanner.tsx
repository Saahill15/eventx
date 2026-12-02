"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Download, RefreshCw, Trash2, WifiOff, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { stillHere } from "@/lib/auth";
import * as gate from "@/lib/gate";
import { Button } from "@/components/ui/Button";
import { Notice, Pill } from "@/components/ui/bits";
import { QrCamera } from "./QrCamera";

const REFRESH_MS = 2 * 60 * 1000;
const ago = (iso: string) => {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(`${iso.replace(/Z$/, "")}Z`)) / 60000));
  return mins < 1 ? "just now" : mins < 60 ? `${mins} min ago` : mins < 48 * 60 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} days ago`;
};

/** Day-of-fest check-in: scan or type a pass code to let people in at the entrance, or to mark attendance at an event. Works with or without internet. */
export function GateScanner({ slug, events = [], canUndo }: { slug: string; events?: { id: number; title: string; cancelled?: boolean }[]; canUndo?: boolean }) {
  const [where, setWhere] = useState("entrance");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<gate.Verdict | null>(null);
  const [log, setLog] = useState<gate.Verdict[]>([]);
  const [camera, setCamera] = useState(false);
  const [online, setOnline] = useState(true);
  const [roster, setRoster] = useState<gate.SavedRoster | null>(null);
  const [waiting, setWaiting] = useState(0);
  const [issues, setIssues] = useState<gate.Problem[]>([]);
  const [note, setNote] = useState("");
  const [working, setWorking] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const lock = useRef(false);

  const refresh = useCallback(() => {
    setRoster(gate.savedRoster(slug)); setWaiting(gate.pendingEntries(slug).length); setIssues(gate.problems(slug)); setOnline(navigator.onLine);
  }, [slug]);

  /** Send what is waiting, then bring the saved list up to date so it knows about other gates. */
  const sync = useCallback(async (asked: boolean) => {
    if (!navigator.onLine) { if (asked) setNote("No internet yet. Entries stay on this phone until there is."); return; }
    try {
      await gate.flush(slug);
      const saved = gate.savedRoster(slug);
      if (saved && (asked || Date.now() + saved.clock_offset_ms - Date.parse(`${saved.generated_at.replace(/Z$/, "")}Z`) > REFRESH_MS)) await gate.downloadRoster(slug);
      setNote("");
    } catch (e) { if (asked || gate.pendingEntries(slug).length) setNote(e instanceof Error ? e.message : "Could not sync."); }
    refresh();
  }, [slug, refresh]);

  useEffect(() => {
    refresh(); sync(false);
    const back = () => { refresh(); sync(false); };
    window.addEventListener("online", back); window.addEventListener("offline", refresh); window.addEventListener("gate:changed", refresh); window.addEventListener("storage", refresh);
    const timer = window.setInterval(() => { refresh(); sync(false); }, 20000);
    return () => { window.removeEventListener("online", back); window.removeEventListener("offline", refresh); window.removeEventListener("gate:changed", refresh); window.removeEventListener("storage", refresh); window.clearInterval(timer); };
  }, [refresh, sync]);

  const submit = useCallback(async (raw: string, lookupOnly = false) => {
    const value = raw.trim();
    if (value.length < 8 || value.length > 100 || lock.current) return;
    lock.current = true; setBusy(true); stillHere();
    try {
      const v = lookupOnly ? await gate.lookup(slug, value) : await gate.admit(slug, value, where === "entrance" ? null : Number(where));
      setResult(v);
      if (!lookupOnly) { navigator.vibrate?.(v.ok ? 80 : [80, 60, 80]); if (v.ok) setLog((l) => [v, ...l].slice(0, 8)); setCode(""); }
    } catch (e) { setResult({ ok: false, text: e instanceof Error ? e.message : "That did not work." }); }
    lock.current = false; setBusy(false);
  }, [slug, where]);

  const download = async () => {
    setWorking(true); setNote("");
    try { await gate.flush(slug); await gate.downloadRoster(slug); } catch (e) { setNote(e instanceof Error ? e.message : "Could not download the list."); }
    setWorking(false); refresh();
  };
  const remove = () => {
    if (!window.confirm("Remove the saved pass list from this phone?")) return;
    try { gate.removeRoster(slug); setNote(""); } catch (e) { setNote(e instanceof Error ? e.message : "Could not remove it."); }
    refresh();
  };
  const reverse = async (v: gate.Verdict) => {
    try { await gate.undo(slug, v.entry!); setResult({ ok: true, text: "Check-in undone" }); setLog((l) => l.filter((x) => x !== v)); }
    catch (e) { setResult({ ok: false, text: e instanceof Error ? e.message : "Could not undo." }); }
  };

  const options = roster ? roster.events : events.filter((e) => !e.cancelled);
  const mayUndo = canUndo ?? roster?.can_undo ?? false;

  return (
    <div className="max-w-2xl space-y-5">
      <div className="card space-y-3 p-5" aria-label="Working without internet">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold">Working without internet</h3>
          <div className="flex gap-2">
            {!online && <Pill tone="amber"><WifiOff className="h-3.5 w-3.5" /> Offline</Pill>}
            {waiting > 0 && <Pill tone="amber">{waiting} waiting to send</Pill>}
            {roster && waiting === 0 && online && <Pill tone="green">All sent</Pill>}
          </div>
        </div>
        {!gate.canWorkOffline() ? <p className="text-sm text-mute">This needs the https address of HiveOut.</p> : roster ? (
          <p className="text-sm text-mute">{roster.passes.length} {roster.passes.length === 1 ? "pass" : "passes"} saved on this phone, updated {ago(roster.generated_at)}.</p>
        ) : (
          <p className="text-sm text-mute">Download the pass list while you have internet. Without it, this phone cannot check anyone in when the connection drops.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {gate.canWorkOffline() && <Button variant={roster ? "outline" : undefined} onClick={download} disabled={working || !online}><Download className="h-4 w-4" /> {working ? "Downloading…" : roster ? "Update the list" : "Download pass list"}</Button>}
          {waiting > 0 && <Button variant="outline" onClick={() => sync(true)}><RefreshCw className="h-4 w-4" /> Send now</Button>}
          {roster && <Button variant="outline" onClick={remove}><Trash2 className="h-4 w-4" /> Remove from phone</Button>}
        </div>
        {note && <p role="alert" className="text-sm font-medium text-red-700">{note}</p>}
      </div>

      {issues.length > 0 && (
        <div className="card border border-red-200 p-5">
          <div className="mb-2 flex items-center justify-between gap-3"><h3 className="font-display text-lg font-semibold">Check these ({issues.length})</h3><button onClick={() => { gate.clearProblems(slug); refresh(); }} className="text-sm font-semibold underline underline-offset-4">Clear</button></div>
          <ul className="divide-y divide-black/5">{issues.map((p) => <li key={p.id} className="py-2 text-sm"><span className="font-semibold">{p.name}</span>: {p.text}</li>)}</ul>
        </div>
      )}

      <Notice tone="info">Ask the student to open their pass in My passes, then scan the QR code or type the code under it.</Notice>
      <div className="card space-y-4 p-6">
        <label className="block"><span className="mb-1.5 block text-sm font-semibold">Where are you checking people in?</span>
          <select className="field" value={where} onChange={(e) => { setWhere(e.target.value); setResult(null); }}>
            <option value="entrance">Fest entrance</option>
            {options.map((e) => <option key={e.id} value={e.id}>Event: {e.title}</option>)}
          </select>
        </label>
        <form onSubmit={(e) => { e.preventDefault(); submit(code); input.current?.focus(); }} className="flex flex-wrap gap-2">
          <input ref={input} className="field min-w-0 flex-1" placeholder="Pass code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />
          <Button type="submit" disabled={busy || code.trim().length < 8}>{where === "entrance" ? "Let in" : "Mark present"}</Button>
          {where === "entrance" && <Button type="button" variant="outline" disabled={busy || code.trim().length < 8} onClick={() => submit(code, true)}>Look up</Button>}
        </form>
        <Button variant="outline" onClick={() => setCamera((c) => !c)}><Camera className="h-4 w-4" /> {camera ? "Stop camera" : "Scan with camera"}</Button>
        {camera && <QrCamera onCode={submit} onError={(text) => { setResult({ ok: false, text }); setCamera(false); }} />}
        {result && (
          <div role="status" className={`flex items-start gap-3 rounded-2xl p-5 ${result.ok ? "bg-mint text-emerald-900" : "bg-red-50 text-red-800"}`}>
            {result.ok ? <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" /> : <XCircle className="mt-0.5 h-6 w-6 shrink-0" />}
            <div className="min-w-0"><p className="text-lg font-semibold">{result.text}</p>{result.sub && <p className="text-sm opacity-80">{result.sub}</p>}{result.offline && <p className="mt-1 text-xs font-semibold opacity-80">Checked against the list on this phone</p>}</div>
          </div>
        )}
      </div>

      {log.length > 0 && (
        <div className="card p-6">
          <h3 className="mb-3 font-display text-lg font-semibold">Just checked in</h3>
          <ul className="divide-y divide-black/5">{log.map((r) => <li key={r.entry!.id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="min-w-0 truncate font-medium">{r.text}</span>{mayUndo && r.entry!.event_id === null && <button onClick={() => reverse(r)} className="shrink-0 font-semibold text-red-600 hover:underline">Undo</button>}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
