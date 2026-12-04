"use client";

import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { qs, type Paged } from "@/lib/admin";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorNote, Skeleton } from "@/components/ui/bits";

// ─── loading a paged list ────────────────────────────────────────────────────

/** Loads `path` with the given filters, a page at a time. Changing a filter goes back to page 1. */
export function usePaged<T>(path: string, filters: Record<string, string | number | boolean | null | undefined>, perPage = 25) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<(Paged<T> & Record<string, unknown>) | null>(null);
  const [error, setError] = useState("");
  const key = JSON.stringify(filters);
  const last = useRef(key);

  const load = useCallback((p: number) => {
    api<Paged<T> & Record<string, unknown>>(`${path}${qs({ ...JSON.parse(key), page: p, per_page: perPage })}`)
      .then((d) => { setData(d); setError(""); })
      .catch((e) => { setError(e instanceof Error ? e.message : "Could not load this list."); setData({ items: [], total: 0 }); });
  }, [path, key, perPage]);

  useEffect(() => {
    const changed = last.current !== key;
    last.current = key;
    if (changed && page !== 1) { setPage(1); return; }
    const t = setTimeout(() => load(page), changed ? 250 : 0);
    return () => clearTimeout(t);
  }, [key, page, load]);

  const reload = useCallback(() => load(page), [load, page]);
  /** Put one changed row in place without reloading the whole page. */
  const replace = useCallback((match: (row: T) => boolean, next: T | null) => {
    setData((d) => d && { ...d, items: next ? d.items.map((r) => (match(r) ? next : r)) : d.items.filter((r) => !match(r)), total: next ? d.total : d.total - 1 });
  }, []);
  return { data, error, page, setPage, reload, replace, perPage };
}

// ─── the bar above a list ────────────────────────────────────────────────────

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">{children}</div>;
}

export function SearchBox({ value, onChange, placeholder = "Search" }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="relative block lg:w-80">
      <span className="sr-only">{placeholder}</span>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" aria-hidden />
      <input className="field h-10 !pl-9" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function Select<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { id: T; label: string }[] }) {
  return (
    <label className="flex items-center gap-2 text-[13px] text-mute">
      <span className="whitespace-nowrap">{label}</span>
      <select className="field h-10 w-auto min-w-[9rem] py-0 text-[14px] text-ink" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { id: T; label: string; count?: number }[]; label: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="tab" aria-selected={value === o.id} onClick={() => onChange(o.id)}
          className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-[13px] font-medium transition ${value === o.id ? "bg-ink text-white" : "text-mute hover:bg-wash hover:text-ink"}`}>
          {o.label}
          {o.count !== undefined && o.count > 0 && <span className={`tabular-nums ${value === o.id ? "text-white/70" : "text-mute"}`}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ─── the table ───────────────────────────────────────────────────────────────

export interface Column<T> {
  label: string;
  cell: (row: T) => ReactNode;
  className?: string;
  /** Shown on phones too (the first column always is) */
  mobile?: boolean;
}

export function DataTable<T>({ rows, columns, rowKey, empty, actions, onRow }: {
  rows: T[] | null | undefined;
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  empty: { title: string; body?: string };
  actions?: (row: T) => ReactNode;
  onRow?: (row: T) => void;
}) {
  if (!rows) return <Skeleton className="h-72" />;
  if (rows.length === 0) return <EmptyState title={empty.title} body={empty.body} />;
  return (
    <div className="card overflow-hidden">
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-[14px]">
          <thead className="border-b border-[var(--ws-border)] bg-wash/60 text-[12px] uppercase tracking-wider text-mute">
            <tr>
              {columns.map((c) => <th key={c.label} scope="col" className={`whitespace-nowrap px-4 py-3 font-semibold ${c.className ?? ""}`}>{c.label}</th>)}
              {actions && <th className="px-4 py-3"><span className="sr-only">Actions</span></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={rowKey(r)} onClick={onRow ? () => onRow(r) : undefined} className={`border-b border-[var(--ws-border)] align-top last:border-0 ${onRow ? "cursor-pointer" : ""} hover:bg-ink/[0.015]`}>
                {columns.map((c) => <td key={c.label} className={`px-4 py-3 ${c.className ?? ""}`}>{c.cell(r)}</td>)}
                {actions && <td className="whitespace-nowrap px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>{actions(r)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-[var(--ws-border)] md:hidden">
        {rows.map((r) => (
          <li key={rowKey(r)} className="space-y-2 p-4" onClick={onRow ? () => onRow(r) : undefined}>
            {columns.filter((c, i) => i === 0 || c.mobile).map((c, i) => (
              <div key={c.label} className={i === 0 ? "" : "flex items-start justify-between gap-3 text-[13px]"}>
                {i > 0 && <span className="text-mute">{c.label}</span>}
                <div className={i > 0 ? "text-right" : ""}>{c.cell(r)}</div>
              </div>
            ))}
            {actions && <div className="flex flex-wrap gap-2 pt-1" onClick={(e) => e.stopPropagation()}>{actions(r)}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Pager({ page, perPage, total, onPage }: { page: number; perPage: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (total <= perPage) return total > 0 ? <p className="mt-3 text-[13px] text-mute">{total} in all</p> : null;
  return (
    <div className="mt-3 flex items-center justify-between gap-3 text-[13px] text-mute">
      <span>{(page - 1) * perPage + 1}–{Math.min(page * perPage, total)} of {total.toLocaleString("en-IN")}</span>
      <div className="flex items-center gap-1">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-wash disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
        <span className="px-2 tabular-nums">Page {page} of {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-wash disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

// ─── small things ────────────────────────────────────────────────────────────

export function Who({ person, sub }: { person: { name: string; email: string | null } | null; sub?: ReactNode }) {
  if (!person) return <span className="text-mute">—</span>;
  return (
    <div className="min-w-0">
      <p className="truncate font-medium">{person.name}</p>
      <p className="truncate text-[13px] text-mute">{sub ?? person.email}</p>
    </div>
  );
}

export function Tag({ tone = "neutral", children }: { tone?: "neutral" | "green" | "amber" | "red" | "blue"; children: ReactNode }) {
  const tones = {
    neutral: "bg-wash text-ink/80", green: "bg-emerald-50 text-emerald-800", amber: "bg-amber-50 text-amber-800",
    red: "bg-red-50 text-red-700", blue: "bg-tint text-tint-ink",
  };
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${tones[tone]}`}>{children}</span>;
}

export function TextButton({ children, onClick, danger = false, disabled = false }: { children: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={`rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition disabled:opacity-40 ${danger ? "text-red-700 hover:bg-red-50" : "text-ink hover:bg-wash"}`}>
      {children}
    </button>
  );
}

// ─── asking before doing ─────────────────────────────────────────────────────

export interface AskOptions {
  title: string;
  body?: ReactNode;
  confirm: string;
  danger?: boolean;
  /** Ask for a reason (or other text); the action gets it */
  input?: { label: string; placeholder?: string; min?: number; max?: number; type?: "text" | "number" | "textarea" | "email"; optional?: boolean };
  /** A checkbox, such as "refund what they paid" */
  check?: { label: string; initial: boolean };
  /** A second, optional field, such as an amount */
  extra?: { label: string; placeholder?: string; type?: "text" | "number" };
  run: (text: string, checked: boolean, extra: string) => Promise<unknown>;
}

/** One dialog for every "are you sure", with an optional reason box. Returns [element, ask]. */
export function useAsk(onDone?: () => void): [ReactNode, (o: AskOptions) => void] {
  const [opts, setOpts] = useState<AskOptions | null>(null);
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const ask = useCallback((o: AskOptions) => { setOpts(o); setText(""); setExtra(""); setChecked(o.check?.initial ?? false); setError(""); }, []);
  const close = () => { if (!busy) setOpts(null); };

  useEffect(() => {
    if (!opts) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) setOpts(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [opts, busy]);

  const input = opts?.input;
  const len = text.trim().length;
  const valid = !input || (input.optional && len === 0) || (len >= (input.min ?? 1) && len <= (input.max ?? 1000));

  const go = async () => {
    if (!opts || !valid) return;
    setBusy(true); setError("");
    try { await opts.run(text.trim(), checked, extra.trim()); setOpts(null); onDone?.(); }
    catch (e) { setError(e instanceof Error ? e.message : "That did not work."); }
    setBusy(false);
  };

  const el = opts ? (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/30 p-4" onClick={close}>
      <div role="dialog" aria-modal="true" aria-label={opts.title} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-[var(--shadow-pop)]">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-[18px] font-semibold">{opts.title}</h2>
          <button type="button" onClick={close} aria-label="Close" className="-mr-2 -mt-1 flex h-9 w-9 items-center justify-center rounded-lg text-mute hover:bg-wash"><X className="h-4 w-4" /></button>
        </div>
        {opts.body && <div className="mt-2 text-[14px] text-mute">{opts.body}</div>}
        {input && (
          <label className="mt-4 block">
            <span className="mb-1.5 block text-[13px] font-medium">{input.label}{input.optional && <span className="font-normal text-mute"> (optional)</span>}</span>
            {input.type === "textarea"
              ? <textarea className="field min-h-[96px]" autoFocus placeholder={input.placeholder} maxLength={input.max} value={text} onChange={(e) => setText(e.target.value)} />
              : <input className="field" autoFocus type={input.type ?? "text"} placeholder={input.placeholder} maxLength={input.max} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} />}
          </label>
        )}
        {opts.extra && (
          <label className="mt-4 block">
            <span className="mb-1.5 block text-[13px] font-medium">{opts.extra.label} <span className="font-normal text-mute">(optional)</span></span>
            <input className="field" type={opts.extra.type ?? "text"} inputMode={opts.extra.type === "number" ? "decimal" : undefined} placeholder={opts.extra.placeholder} value={extra} onChange={(e) => setExtra(e.target.value)} />
          </label>
        )}
        {opts.check && (
          <label className="mt-4 flex items-center gap-2 text-[14px]"><input type="checkbox" className="h-4 w-4 accent-[#26356f]" checked={checked} onChange={(e) => setChecked(e.target.checked)} /> {opts.check.label}</label>
        )}
        {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
        <div className="mt-6 flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={close} disabled={busy}>Cancel</Button>
          <button type="button" onClick={go} disabled={!valid || busy}
            className={`inline-flex h-9 items-center rounded-full px-4 text-sm font-semibold text-white transition disabled:opacity-50 ${opts.danger ? "bg-red-600 hover:bg-red-700" : "bg-brand hover:bg-brand-lift"}`}>
            {busy ? "Working…" : opts.confirm}
          </button>
        </div>
      </div>
    </div>
  ) : null;
  return [el, ask];
}
