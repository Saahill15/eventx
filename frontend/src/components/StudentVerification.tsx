"use client";

import { useCallback, useEffect, useState } from "react";
import { api, postFile } from "@/lib/api";
import type { College, StudentStatus } from "@/lib/types";
import { Button } from "./ui/Button";
import { ErrorNote, Field, Notice, Pill, Skeleton } from "./ui/bits";

const DOCS = [
  { id: "id_card", label: "College ID card" },
  { id: "fee_receipt", label: "Fee receipt for this year" },
  { id: "enrollment_form", label: "Enrolment or bonafide letter" },
  { id: "other", label: "Something else from the college" },
];
const MAX_MB = 5;

/**
 * Verify as a student with a college email and a six-digit code, or, without a college email, by uploading a college
 * document for the HiveOut team to check. Needed to join a fest team or book student prices.
 */
export function StudentVerification() {
  const [status, setStatus] = useState<StudentStatus | null>(null);
  const [colleges, setColleges] = useState<College[]>([]);
  const [email, setEmail] = useState("");
  const [collegeId, setCollegeId] = useState<number | "">("");
  const [needCollege, setNeedCollege] = useState(false);
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState<"email" | "proof">("email");
  const [docCollege, setDocCollege] = useState<number | "">("");
  const [docType, setDocType] = useState("id_card");
  const [file, setFile] = useState<File | null>(null);

  const sendProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || docCollege === "") return;
    if (file.size > MAX_MB * 1024 * 1024) { setError(`That file is too large. The limit is ${MAX_MB} MB.`); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const next = await postFile<StudentStatus>("/api/users/me/student/proof", file, { college_id: String(docCollege), document_type: docType });
      setStatus(next); setFile(null);
      setNotice("Thanks. The HiveOut team will check your document, usually within a day, and tell you under the bell.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the document.");
    }
    setBusy(false);
  };

  const load = useCallback(() => {
    api<StudentStatus>("/api/users/me/student").then(setStatus).catch((e) => setError(e instanceof Error ? e.message : "Could not load your student status."));
  }, []);
  useEffect(() => {
    load();
    api<College[]>("/api/colleges/").then(setColleges).catch(() => {});
  }, [load]);

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/users/me/student/email", { method: "POST", body: { email: email.trim(), college_id: collegeId === "" ? null : collegeId } });
      setSentTo(email.trim()); setNeedCollege(false); setNotice("We sent a code to your college email. It works for 15 minutes.");
      load();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not send the code.";
      // Our list has no match for this domain, so the person picks their college
      if (message.startsWith("Choose your college")) setNeedCollege(true);
      setError(message);
    }
    setBusy(false);
  };

  const confirmCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const next = await api<StudentStatus>("/api/users/me/student/email/confirm", { method: "POST", body: { code: code.trim() } });
      setStatus(next); setCode(""); setSentTo("");
      setNotice("You are verified as a student.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "That code did not work.");
    }
    setBusy(false);
  };

  if (!status) return <div className="scroll-mt-24 rounded-[1.5rem] bg-white p-6 ring-1 ring-line sm:p-8" id="student"><Skeleton className="h-24" /></div>;

  const until = status.verified_until ? new Date(status.verified_until).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null;

  return (
    <section id="student" className="scroll-mt-24 space-y-4 rounded-[1.5rem] bg-white p-6 ring-1 ring-line sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold text-ink">Student status</h2>
        {status.verified ? <Pill tone="green">Verified until {until}</Pill> : <Pill tone="amber">Not verified</Pill>}
      </div>
      <p className="text-sm text-mute">Verified students can join fest teams and book student prices. Use your college email, or upload a college document if you do not have one.</p>
      <ErrorNote>{error}</ErrorNote>
      {notice && <Notice tone="ok">{notice}</Notice>}
      {status.last_rejection && !status.verified && <Notice tone="warn">Your last check was not approved: {status.last_rejection}</Notice>}

      {status.verified && !status.can_verify && <p className="text-sm text-mute">You can renew your verification in the last few weeks before it ends.</p>}

      {status.pending?.method === "proof" ? (
        <Notice tone="info">Your document ({DOCS.find((d) => d.id === status.pending?.document_type)?.label ?? "college document"}) is waiting for review, sent {new Date(status.pending.created_at.endsWith("Z") || status.pending.created_at.includes("+") ? status.pending.created_at : `${status.pending.created_at}Z`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}. We will tell you as soon as it is checked.</Notice>
      ) : status.can_verify && mode === "proof" ? (
        <form onSubmit={sendProof} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your college">
              <select className="field" required value={docCollege} onChange={(e) => setDocCollege(e.target.value ? Number(e.target.value) : "")}>
                <option value="">Choose a college</option>
                {colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="What are you uploading?">
              <select className="field" value={docType} onChange={(e) => setDocType(e.target.value)}>
                {DOCS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </Field>
          </div>
          <Field label="The document" hint={`A clear photo (JPEG or PNG) or a PDF, up to ${MAX_MB} MB. Your name, college and the current year should be readable. Only the HiveOut team sees it.`}>
            <input className="field file:mr-3 file:rounded-full file:border-0 file:bg-tint file:px-4 file:py-1.5 file:text-sm file:font-semibold file:text-brand" type="file" required accept="image/jpeg,image/png,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || !file || docCollege === ""}>{busy ? "Uploading…" : "Send for review"}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => { setMode("email"); setError(""); }}>Use my college email instead</Button>
          </div>
        </form>
      ) : status.can_verify && (sentTo || status.pending?.method === "email") ? (
        <form onSubmit={confirmCode} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="6-digit code" hint={`Sent to ${sentTo || status.pending?.email || "your college email"}`}>
            <input className="field" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="123456" />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Confirm"}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => { setSentTo(""); setCode(""); }}>Use another email</Button>
          </div>
        </form>
      ) : status.can_verify ? (
        <form onSubmit={sendCode} className="grid gap-4 sm:grid-cols-2 sm:items-end">
          <Field label="College email" hint="For example name@college.edu">
            <input className="field" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@college.edu" />
          </Field>
          {needCollege && (
            <Field label="Your college" hint="Pick the college this email belongs to">
              <select className="field" required value={collegeId} onChange={(e) => setCollegeId(e.target.value ? Number(e.target.value) : "")}>
                <option value="">Choose a college</option>
                {colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
          )}
          <div><Button type="submit" disabled={busy || !email.trim()}>{busy ? "Sending…" : "Send code"}</Button></div>
          <p className="text-sm text-mute sm:col-span-2">No college email? <button type="button" className="font-semibold text-brand underline underline-offset-4" onClick={() => { setMode("proof"); setError(""); setNeedCollege(false); }}>Upload your college ID instead</button></p>
        </form>
      ) : null}
    </section>
  );
}
