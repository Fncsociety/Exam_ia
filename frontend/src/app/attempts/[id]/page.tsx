"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, apiList } from "@/lib/api";
import { Protected } from "@/components/Layout";
import { ErrorMsg } from "@/components/ui";
import type { Attempt, ExamResult, Question } from "@/types";

const eventLabels: Record<string, string> = {
  started: "Début de l’examen",
  answer_saved: "Réponse sauvegardée",
  submitted: "Soumission manuelle",
  manual_submit: "Soumission manuelle",
  auto_submitted: "Soumission automatique",
};

function Inner() {
  const { id } = useParams<{ id: string }>();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [summary, setSummary] = useState<ExamResult | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const attemptData = await api<Attempt>(`/attempts/${id}/`);
        const [summaryData, questionData] = await Promise.all([
          api<ExamResult>(`/attempts/${id}/summary/`),
          apiList<Question>(`/exams/${attemptData.exam}/questions/`),
        ]);
        setAttempt(attemptData);
        setSummary(summaryData);
        setQuestions(questionData);
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Chargement de la tentative impossible.");
      }
    })();
  }, [id]);

  const questionById = new Map(questions.map(question => [question.id, question]));

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Link href="/results" className="text-sm text-blue-700 hover:underline">← Retour aux résultats</Link>
        <h1 className="text-2xl font-bold">Tentative #{id}</h1>
      </div>
      <ErrorMsg>{error}</ErrorMsg>

      {attempt && summary && (
        <section className="card space-y-1">
          <p>Statut : <strong>{attempt.status}</strong></p>
          <p>
            Résultat : <strong>{summary.corrected
              ? `${summary.final_score} / ${summary.total_points}`
              : "Correction en attente"}</strong>
          </p>
          {attempt.submitted_at && (
            <p className="muted text-sm">
              Soumise le {new Date(attempt.submitted_at).toLocaleString()}
            </p>
          )}
        </section>
      )}

      {attempt && (
        <section className="space-y-3">
          <h2 className="font-semibold">Réponses</h2>
          {(attempt.answers || []).map(answer => {
            const question = questionById.get(answer.question);
            const selectedOptions = question?.options?.filter(option =>
              answer.selected_option_ids.includes(option.id || -1)
            ) || [];
            return (
              <article key={answer.id} className="card space-y-2">
                <h3 className="font-medium">{question?.prompt || `Question #${answer.question}`}</h3>
                {question?.type === "text" ? (
                  <p className="whitespace-pre-wrap">{answer.text_answer || "Aucune réponse."}</p>
                ) : (
                  <ul className="list-disc pl-5">
                    {selectedOptions.length > 0
                      ? selectedOptions.map(option => <li key={option.id}>{option.text}</li>)
                      : <li>Aucune option sélectionnée.</li>}
                  </ul>
                )}
                {answer.final_score !== null && answer.final_score !== undefined && <div className="rounded-xl bg-teal-50 p-3 text-sm"><p className="font-semibold text-teal-900">Note validée : {answer.final_score} / {question?.points ?? "—"}</p>{answer.final_comment && <p className="mt-1 text-teal-800">{answer.final_comment}</p>}</div>}
              </article>
            );
          })}
          {attempt.answers?.length === 0 && <p className="muted">Aucune réponse enregistrée.</p>}
        </section>
      )}

      {attempt && (
        <section className="space-y-3">
          <h2 className="font-semibold">Journal d’événements</h2>
          {(attempt.events || []).length === 0 && (
            <p className="muted">Aucun événement enregistré.</p>
          )}
          <ol className="space-y-2">
            {(attempt.events || []).map(event => (
              <li key={event.id} className="card flex flex-col gap-1 sm:flex-row sm:justify-between">
                <span>{eventLabels[event.kind] || event.kind}</span>
                <time className="muted text-sm">{new Date(event.created_at).toLocaleString()}</time>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

export default function AttemptReviewPage() {
  return <Protected><Inner /></Protected>;
}
