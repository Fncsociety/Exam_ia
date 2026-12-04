"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, apiList } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Protected } from "@/components/Layout";
import type { Exam } from "@/types";

function Inner() {
  const { user } = useAuth();
  const [exams, setExams] = useState<Exam[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [requesting, setRequesting] = useState<number | null>(null);

  async function loadExams() { setExams(await apiList<Exam>("/exams/")); }

  useEffect(() => {
    (async () => {
      await loadExams();
      if (user?.role === "student") {
        try { setResults(await apiList<any>("/results/mine/")); } catch {}
      }
    })();
  }, [user?.role]);

  async function requestAccess(examId: number) {
    setRequesting(examId); setError("");
    try { await api(`/exams/${examId}/request/`, { method: "POST" }); await loadExams(); }
    catch (e: unknown) { setError(e instanceof Error ? e.message : "Demande impossible."); }
    finally { setRequesting(null); }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Examens</h1>
        {(user?.role === "teacher" || user?.role === "admin") && (
          <Link href="/exams/new" className="btn text-sm">Nouvel examen</Link>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      <ul className="space-y-3">
        {exams.map(ex => (
          <li key={ex.id} className="card">
            <div className="flex justify-between gap-3 items-start">
              <div>
                <h3 className="font-semibold">{ex.title}</h3>
                <p className="muted">{ex.course_title} · {ex.teacher_name || "Enseignant"} · {ex.duration_minutes} min</p>
                <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{ex.status === "published" ? "Examen disponible" : ex.status}</p>
              </div>
              {user?.role === "student" ? (
                ex.registration_status === "approved" ? <Link href={`/exams/${ex.id}/take`} className="btn text-sm">Passer l’examen</Link>
                : ex.registration_status === "pending" ? <span className="rounded-full bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">En attente d’approbation</span>
                : <button className="btn text-sm" onClick={() => requestAccess(ex.id)} disabled={requesting === ex.id}>{requesting === ex.id ? "Envoi…" : ex.registration_status === "rejected" ? "Redemander l’accès" : "Demander à passer"}</button>
              ) : (
                <Link href={`/exams/${ex.id}`} className="btn-secondary text-sm">Gérer</Link>
              )}
            </div>
          </li>
        ))}
        {exams.length === 0 && <li className="muted">Aucun examen.</li>}
      </ul>

      {user?.role === "student" && (
        <div className="card space-y-2">
          <h2 className="font-semibold">Mes résultats</h2>
          {results.length === 0 && <p className="muted">Aucun résultat disponible.</p>}
          <ul className="divide-y">
            {results.map(r => (
              <li key={r.attempt_id} className="py-2 flex justify-between">
                <span>Tentative #{r.attempt_id}</span>
                <span>{r.final_score} / {r.total_points} {r.corrected ? "✔" : "(en cours)"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function Page() { return <Protected><Inner /></Protected>; }
