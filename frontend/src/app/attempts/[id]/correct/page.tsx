"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import { Protected } from "@/components/Layout";
import { ErrorMsg } from "@/components/ui";

type Row = {
  answer_id: number; question_id: number; question_prompt: string; question_type: string;
  max_points: number; text_answer: string; selected_option_ids: number[];
  ai_score: string | null; ai_justification: string | null; ai_confidence: string | null;
  ai_uncertainties: string | null; ai_sources: string[];
  final_score: string | null; validated: boolean;
};

function Inner() {
  const { id } = useParams<{ id: string }>();
  const [rows, setRows] = useState<Row[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [err, setErr] = useState("");
  const [scores, setScores] = useState<Record<number, string>>({});
  const [grading, setGrading] = useState(false);

  async function load() {
    try {
      const data = await api<any>(`/attempts/${id}/correction/`);
      setRows(data.rows);
      setSummary(data.summary);
      const s: Record<number, string> = {};
      data.rows.forEach((r: Row) => { if (r.final_score !== null) s[r.answer_id] = r.final_score; });
      setScores(s);
    } catch (e: any) { setErr(e.message); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  async function grade() {
    setErr("");
    setGrading(true);
    try {
      await api(`/attempts/${id}/grade/`, { method: "POST" });
      await load();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Correction IA impossible.");
    } finally {
      setGrading(false);
    }
  }

  async function finalize(answerId: number) {
    setErr("");
    const raw = scores[answerId];
    if (raw === undefined || raw === "") { setErr("Score requis."); return; }
    try {
      await api(`/answers/${answerId}/finalize/`, {
        method: "POST", body: JSON.stringify({ score: raw }),
      });
      load();
    } catch (e: any) { setErr("Validation impossible (score hors barème ?)."); }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Correction — tentative #{id}</h1>
      <p className="muted text-sm">
        Tu peux noter chaque réponse manuellement sans lancer l’IA, ou demander une proposition
        fondée sur les supports du cours. Les QCM peuvent aussi recevoir une proposition automatique;
        chaque note finale reste à valider par l’enseignant.
      </p>
      {summary && (
        <div className="card">
          <p>Score final : <strong>{summary.final_score} / {summary.total_points}</strong></p>
          <p className="muted">{summary.pending} réponse(s) restant à valider.</p>
        </div>
      )}
      <button className="btn" onClick={grade} disabled={grading}>
        {grading ? "Correction en cours…" : "Lancer la correction IA"}
      </button>
      <ErrorMsg>{err}</ErrorMsg>
      {rows.map(r => (
        <div key={r.answer_id} className="card space-y-2">
          <p className="font-medium">{r.question_prompt}</p>
          <p className="muted">{r.question_type} · max {r.max_points} pts</p>
          {r.question_type === "text" && (
            <p className="border rounded p-2 bg-gray-50 whitespace-pre-wrap">{r.text_answer || "(vide)"}</p>
          )}
          {r.ai_score !== null && (
            <div className="bg-blue-50 border border-blue-200 rounded p-3 space-y-1 text-sm">
              <p>Proposition IA : <strong>{r.ai_score} / {r.max_points}</strong>
                {r.ai_confidence && <> · confiance {Number(r.ai_confidence).toFixed(2)}</>}
              </p>
              <p className="muted">{r.ai_justification}</p>
              {r.ai_uncertainties && <p className="text-orange-700">⚠ {r.ai_uncertainties}</p>}
              {r.ai_sources.length > 0 && (
                <p className="text-xs">Supports consultés : {r.ai_sources.join(", ")}</p>
              )}
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end pt-2">
            <div className="flex-1">
              <label className="label">Note finale (0–{r.max_points})</label>
              <input className="input" type="number" min={0} max={r.max_points} step="0.5"
                value={scores[r.answer_id] ?? ""}
                onChange={e => setScores({ ...scores, [r.answer_id]: e.target.value })} />
            </div>
            <button className="btn" onClick={() => finalize(r.answer_id)} disabled={r.validated}>
              {r.validated ? "Validé" : "Valider"}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Page() { return <Protected><Inner /></Protected>; }
