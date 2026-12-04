"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiList } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Protected } from "@/components/Layout";
import { ErrorMsg } from "@/components/ui";
import type { ExamResult } from "@/types";

function Inner() {
  const { user } = useAuth();
  const [results, setResults] = useState<ExamResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user?.role !== "student") return;
    setLoading(true);
    apiList<ExamResult>("/results/mine/")
      .then(setResults)
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : "Chargement des résultats impossible.");
      })
      .finally(() => setLoading(false));
  }, [user?.role]);

  if (user?.role !== "student") {
    return <p className="muted">Cette page est réservée aux étudiants.</p>;
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Link href="/exams" className="text-sm text-blue-700 hover:underline">← Retour aux examens</Link>
        <h1 className="text-2xl font-bold">Mes résultats</h1>
      </div>
      <ErrorMsg>{error}</ErrorMsg>
      {loading && <p className="muted">Chargement…</p>}
      {!loading && results.length === 0 && !error && (
        <p className="muted">Aucun résultat disponible pour le moment.</p>
      )}
      <div className="space-y-3">
        {results.map(result => (
          <article key={result.attempt_id} className="card flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Tentative #{result.attempt_id}</h2>
              <p className="muted text-sm">
                {result.corrected ? "Correction terminée" : `${result.pending} réponse(s) à corriger`}
              </p>
            </div>
            <div className="text-right space-y-1">
              <p className="font-semibold">
                {result.corrected
                  ? `${result.final_score} / ${result.total_points}`
                  : "Note en attente"}
              </p>
              <Link href={`/attempts/${result.attempt_id}`} className="text-sm text-blue-700 hover:underline">
                Voir le détail
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export default function ResultsPage() {
  return <Protected><Inner /></Protected>;
}
