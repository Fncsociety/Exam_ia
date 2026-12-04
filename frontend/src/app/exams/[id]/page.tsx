"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api, apiList } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Protected } from "@/components/Layout";
import type { Exam, Question, Attempt } from "@/types";
import { ErrorMsg } from "@/components/ui";

type Registration = { id: number; student_email: string; student_name: string; promotion_label: string | null; status: "pending" | "approved" | "rejected" };

function toDateTimeInput(value: string) {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function Inner() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [exam, setExam] = useState<Exam | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [err, setErr] = useState("");
  const [examTitle, setExamTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [duration, setDuration] = useState(60);
  const [opensAt, setOpensAt] = useState("");
  const [closesAt, setClosesAt] = useState("");
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [prompt, setPrompt] = useState("");
  const [type, setType] = useState<"mcq_single" | "mcq_multiple" | "text">("mcq_single");
  const [points, setPoints] = useState(1);
  const [rubric, setRubric] = useState("");
  const [options, setOptions] = useState([{ text: "", is_correct: false }]);
  const [generationCount, setGenerationCount] = useState(5);
  const [generationType, setGenerationType] = useState<"mcq_single" | "mcq_multiple" | "text">("mcq_single");
  const [generationPoints, setGenerationPoints] = useState(1);
  const [generationInstructions, setGenerationInstructions] = useState("");
  const [generating, setGenerating] = useState(false);
  const canManage = user?.role === "admin" || user?.role === "teacher";

  async function load() {
    try {
      const examData = await api<Exam>(`/exams/${id}/`);
      const questionData = canManage || examData.registration_status === "approved"
        ? await apiList<Question>(`/exams/${id}/questions/`) : [];
      setExam(examData);
      setQuestions(questionData);
      setExamTitle(examData.title);
      setInstructions(examData.instructions);
      setDuration(examData.duration_minutes);
      setOpensAt(toDateTimeInput(examData.opens_at));
      setClosesAt(toDateTimeInput(examData.closes_at));
      if (canManage) {
        const [allAttempts, allRegistrations] = await Promise.all([
          apiList<Attempt>(`/exams/${id}/attempts/`),
          apiList<Registration>(`/exams/${id}/registrations/`),
        ]);
        setAttempts(allAttempts);
        setRegistrations(allRegistrations);
      } else {
        setAttempts([]);
        setRegistrations([]);
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Chargement de l’examen impossible.");
    }
  }
  useEffect(() => { void load(); /* eslint-disable-next-line */ }, [id, user?.role]);

  async function decideRegistration(registrationId: number, decision: "approved" | "rejected") {
    setErr("");
    try {
      await api(`/exam-registrations/${registrationId}/decision/`, { method: "POST", body: JSON.stringify({ decision }) });
      await load();
    } catch (error: unknown) { setErr(error instanceof Error ? error.message : "Mise à jour de la demande impossible."); }
  }

  function resetQuestionForm() {
    setEditingQuestion(null);
    setPrompt("");
    setType("mcq_single");
    setPoints(1);
    setRubric("");
    setOptions([{ text: "", is_correct: false }]);
  }

  function editQuestion(question: Question) {
    setEditingQuestion(question);
    setPrompt(question.prompt);
    setType(question.type);
    setPoints(question.points);
    setRubric(question.rubric || "");
    setOptions(question.options?.map(option => ({
      text: option.text,
      is_correct: option.is_correct || false,
    })) || [{ text: "", is_correct: false }]);
  }

  async function addQuestion(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    try {
      const body = {
        prompt,
        type,
        points,
        rubric,
        order: editingQuestion?.order ?? questions.length,
        options: type === "text" ? [] : options.filter(option => option.text.trim()),
      };
      const path = editingQuestion
        ? `/questions/${editingQuestion.id}/`
        : `/exams/${id}/questions/`;
      await api(path, {
        method: editingQuestion ? "PATCH" : "POST",
        body: JSON.stringify(body),
      });
      resetQuestionForm();
      await load();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Enregistrement de la question impossible.");
    }
  }

  async function deleteQuestion(question: Question) {
    if (!window.confirm("Supprimer cette question et ses réponses ?")) return;
    setErr("");
    try {
      await api(`/questions/${question.id}/`, { method: "DELETE" });
      await load();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Suppression de la question impossible.");
    }
  }

  async function saveExam(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      const updated = await api<Exam>(`/exams/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          title: examTitle,
          instructions,
          duration_minutes: duration,
          opens_at: new Date(opensAt).toISOString(),
          closes_at: new Date(closesAt).toISOString(),
        }),
      });
      setExam(updated);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Modification de l’examen impossible.");
    }
  }

  async function deleteExam() {
    if (!window.confirm("Supprimer cet examen, ses questions et ses tentatives ?")) return;
    setErr("");
    try {
      await api(`/exams/${id}/`, { method: "DELETE" });
      router.push("/exams");
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Suppression de l’examen impossible.");
    }
  }

  async function publish() {
    try { await api(`/exams/${id}/publish/`, { method: "POST" }); load(); }
    catch (e: unknown) { setErr(e instanceof Error ? e.message : "Publication impossible."); }
  }

  async function generateQuestions(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setGenerating(true);
    try {
      await api<Question[]>(`/exams/${id}/generate-questions/`, {
        method: "POST",
        body: JSON.stringify({ count: generationCount, type: generationType, points: generationPoints, instructions: generationInstructions }),
      });
      await load();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Génération des questions impossible.");
    } finally { setGenerating(false); }
  }

  async function closeExam() {
    if (!window.confirm("Clore cet examen ? Les étudiants ne pourront plus le commencer.")) return;
    setErr("");
    try {
      const closed = await api<Exam>(`/exams/${id}/close/`, { method: "POST" });
      setExam(closed);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Clôture de l’examen impossible.");
    }
  }

  return (
    <div className="space-y-4">
      <ErrorMsg>{err}</ErrorMsg>
      {exam && (
        <div className="card space-y-2">
          <h1 className="text-2xl font-bold">{exam.title}</h1>
          <p className="muted">{exam.duration_minutes} min · {exam.status}</p>
          {!canManage && exam.registration_status !== "approved" && <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{exam.registration_status === "pending" ? "Votre demande est en attente de validation par l’enseignant." : "Demandez l’autorisation depuis la liste des examens pour pouvoir consulter les questions et commencer."}</div>}
          {canManage && (
            <div className="flex flex-wrap gap-2">
              {exam.status === "draft" && (
                <button className="btn" onClick={publish}>Publier</button>
              )}
              {exam.status === "published" && (
                <button className="btn-secondary" onClick={closeExam}>Clore l’examen</button>
              )}
            </div>
          )}
        </div>
      )}

      {canManage && exam && (
        <details className="card space-y-3">
          <summary className="font-semibold cursor-pointer">Modifier les paramètres de l’examen</summary>
          <form onSubmit={saveExam} className="space-y-3 pt-2">
            <div>
              <label className="label" htmlFor="exam-title">Titre</label>
              <input id="exam-title" className="input" value={examTitle}
                onChange={event => setExamTitle(event.target.value)} required />
            </div>
            <div>
              <label className="label" htmlFor="exam-instructions">Consignes</label>
              <textarea id="exam-instructions" className="input" rows={3} value={instructions}
                onChange={event => setInstructions(event.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="exam-duration">Durée (minutes)</label>
              <input id="exam-duration" className="input" type="number" min={1} value={duration}
                onChange={event => setDuration(Number(event.target.value))} required />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="exam-opens-at">Ouvre le</label>
                <input id="exam-opens-at" className="input" type="datetime-local" value={opensAt}
                  onChange={event => setOpensAt(event.target.value)} required />
              </div>
              <div>
                <label className="label" htmlFor="exam-closes-at">Ferme le</label>
                <input id="exam-closes-at" className="input" type="datetime-local" value={closesAt}
                  onChange={event => setClosesAt(event.target.value)} required />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn">Enregistrer</button>
              <button type="button" className="btn-secondary" onClick={deleteExam}>Supprimer l’examen</button>
            </div>
          </form>
        </details>
      )}

      {canManage && exam?.status === "draft" && (
        <form onSubmit={generateQuestions} className="card space-y-3">
          <div><h2 className="font-semibold">Composer avec l’IA</h2><p className="muted">L’IA s’appuie sur le cours et ses supports. Relisez et modifiez les questions avant de publier.</p></div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className="label" htmlFor="ai-count">Nombre de questions</label><input id="ai-count" className="input" type="number" min={1} max={20} value={generationCount} onChange={e => setGenerationCount(Number(e.target.value))} required /></div>
            <div><label className="label" htmlFor="ai-type">Type de questions</label><select id="ai-type" className="input" value={generationType} onChange={e => setGenerationType(e.target.value as typeof generationType)}><option value="mcq_single">QCM unique</option><option value="mcq_multiple">QCM multiple</option><option value="text">Réponse rédigée</option></select></div>
            <div><label className="label" htmlFor="ai-points">Points par question</label><input id="ai-points" className="input" type="number" min={1} max={100} value={generationPoints} onChange={e => setGenerationPoints(Number(e.target.value))} required /></div>
          </div>
          <div><label className="label" htmlFor="ai-instructions">Précisions pour l’IA (facultatif)</label><textarea id="ai-instructions" className="input" rows={2} maxLength={2000} value={generationInstructions} onChange={e => setGenerationInstructions(e.target.value)} placeholder="Ex. privilégier les exercices d’application du chapitre 2" /></div>
          <button className="btn" disabled={generating}>{generating ? "Composition en cours…" : "Générer les questions"}</button>
        </form>
      )}

      <div className="card space-y-2">
        <h2 className="font-semibold">Questions ({questions.length})</h2>
        <ul className="divide-y">
          {questions.map(q => (
            <li key={q.id} className="py-2 flex items-start justify-between gap-3">
              <div><p className="font-medium">{q.prompt} <span className="muted">({q.points} pts · {q.type})</span></p>
                {canManage && q.options?.length ? <ul className="mt-1 list-disc pl-5 text-sm text-slate-600">{q.options.map((option, index) => <li key={option.id ?? index}>{option.text}{option.is_correct ? " ✓" : ""}</li>)}</ul> : null}
                {canManage && q.rubric && <p className="mt-1 text-sm text-slate-600">Barème : {q.rubric}</p>}
              </div>
              {canManage && exam?.status === "draft" && (
                <div className="flex gap-2 shrink-0">
                  <button type="button" className="btn-secondary text-sm" onClick={() => editQuestion(q)}>
                    Modifier
                  </button>
                  <button type="button" className="btn-secondary text-sm" onClick={() => deleteQuestion(q)}>
                    Supprimer
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      {canManage && (
      <form onSubmit={addQuestion} className="card space-y-3">
        <h2 className="font-semibold">{editingQuestion ? "Modifier la question" : "Ajouter une question"}</h2>
        <div><label className="label">Énoncé</label>
          <textarea className="input" rows={2} value={prompt} onChange={e => setPrompt(e.target.value)} required />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label">Type</label>
            <select className="input" value={type} onChange={e => setType(e.target.value as any)}>
              <option value="mcq_single">QCM unique</option>
              <option value="mcq_multiple">QCM multiple</option>
              <option value="text">Rédigée</option>
            </select>
          </div>
          <div><label className="label">Points</label>
            <input className="input" type="number" min={1} value={points}
              onChange={e => setPoints(Number(e.target.value))} />
          </div>
        </div>
        {type !== "text" && (
          <div className="space-y-2">
            <label className="label">Options (cocher la ou les bonnes)</label>
            {options.map((o, i) => (
              <div key={i} className="flex gap-2 items-center">
                <input type="checkbox" checked={o.is_correct}
                  onChange={e => setOptions(options.map((option, index) =>
                    index === i ? { ...option, is_correct: e.target.checked } : option
                  ))} />
                <input className="input" value={o.text}
                  onChange={e => setOptions(options.map((option, index) =>
                    index === i ? { ...option, text: e.target.value } : option
                  ))} />
                <button type="button" className="btn-secondary text-sm"
                  onClick={() => setOptions(options.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
            <button type="button" className="btn-secondary text-sm"
              onClick={() => setOptions([...options, { text: "", is_correct: false }])}>+ option</button>
          </div>
        )}
        {type === "text" && (
          <div><label className="label">Barème / critères (utilisés par l'IA)</label>
            <textarea className="input" rows={3} value={rubric} onChange={e => setRubric(e.target.value)} />
          </div>
        )}
        <div className="flex gap-2">
          <button className="btn">{editingQuestion ? "Enregistrer" : "Ajouter"}</button>
          {editingQuestion && (
            <button type="button" className="btn-secondary" onClick={resetQuestionForm}>Annuler</button>
          )}
        </div>
      </form>
      )}

      {canManage && (
        <div className="card space-y-3">
          <div><h2 className="font-semibold">Demandes pour passer l’examen</h2><p className="muted">Approuve les étudiants avant qu’ils puissent ouvrir les questions.</p></div>
          {registrations.filter(row => row.status === "pending").length === 0 && <p className="muted">Aucune demande en attente.</p>}
          <ul className="divide-y">{registrations.filter(row => row.status === "pending").map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-semibold">{row.student_name || row.student_email}</p><p className="muted">{row.student_email}{row.promotion_label ? ` · ${row.promotion_label}` : ""}</p></div><div className="flex gap-2"><button className="btn text-sm" onClick={() => decideRegistration(row.id, "approved")}>Approuver</button><button className="btn-secondary text-sm" onClick={() => decideRegistration(row.id, "rejected")}>Refuser</button></div></li>)}</ul>
          {registrations.some(row => row.status !== "pending") && <details><summary className="cursor-pointer text-sm font-semibold text-slate-600">Demandes déjà examinées</summary><ul className="mt-2 divide-y">{registrations.filter(row => row.status !== "pending").map(row => <li key={row.id} className="py-2 text-sm">{row.student_name || row.student_email} · {row.status === "approved" ? "Approuvée" : "Refusée"}</li>)}</ul></details>}
        </div>
      )}

      {canManage && (
        <div className="card space-y-2">
          <h2 className="font-semibold">Tentatives</h2>
          {attempts.length === 0 && <p className="muted">Aucune tentative pour le moment.</p>}
          <ul className="divide-y">
            {attempts.map(a => (
              <li key={a.id} className="py-2 flex justify-between items-center">
                <span>{a.student_email || `Étudiant #${a.student}`} · {a.status}{a.score_summary ? ` · ${a.score_summary.corrected ? `${a.score_summary.final_score}/${a.score_summary.total_points} pts` : `${a.score_summary.pending} réponse(s) à corriger`}` : ""}</span>
                {a.status !== "in_progress" && (
                  <Link href={`/attempts/${a.id}/correct`} className="btn-secondary text-sm">
                    {a.status === "corrected" ? "Voir la correction" : "Corriger"}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function Page() { return <Protected><Inner /></Protected>; }
