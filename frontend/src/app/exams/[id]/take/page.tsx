"use client";
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api, apiList } from "@/lib/api";
import { Protected } from "@/components/Layout";
import type { Attempt, Question } from "@/types";
import { ErrorMsg } from "@/components/ui";
import { autosaveAnswer, readPendingAnswer, SaveState } from "@/lib/autosave";

function Countdown({ deadline, onEnd }: { deadline: string; onEnd: () => void }) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const target = new Date(deadline).getTime();
    const tick = () => {
      const ms = target - Date.now();
      setLeft(Math.max(0, ms));
      if (ms <= 0) onEnd();
    };
    tick();
    const i = setInterval(tick, 1000);
    return () => clearInterval(i);
  }, [deadline, onEnd]);
  const s = Math.floor(left / 1000);
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return <span className="font-mono text-lg">{mm}:{ss}</span>;
}

function Inner() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<number, any>>({});
  const [states, setStates] = useState<Record<number, SaveState>>({});
  const [err, setErr] = useState("");
  const [ready, setReady] = useState(false);
  const submitRef = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const started = await api<Attempt>(`/exams/${id}/start/`, { method: "POST" });
        const [attemptDetails, examQuestions] = await Promise.all([
          api<Attempt>(`/attempts/${started.id}/`),
          apiList<Question>(`/exams/${id}/questions/`),
        ]);
        setAttempt(attemptDetails);
        setQuestions(examQuestions);
        const initial: Record<number, any> = {};
        (attemptDetails.answers || []).forEach((ans: any) => {
          initial[ans.question] = { text_answer: ans.text_answer, selected_option_ids: ans.selected_option_ids };
        });
        const pending: Array<{ questionId: number; payload: ReturnType<typeof readPendingAnswer> }> = [];
        for (const question of examQuestions) {
          const payload = readPendingAnswer(started.id, question.id);
          if (payload) {
            initial[question.id] = payload;
            pending.push({ questionId: question.id, payload });
          }
        }
        setAnswers(initial);
        setReady(true);
        if (attemptDetails.status === "in_progress") {
          pending.forEach(({ questionId, payload }) => {
            if (!payload) return;
            void autosaveAnswer({
              attemptId: started.id,
              questionId,
              payload,
              onState: state => setStates(previous => ({ ...previous, [questionId]: state })),
              post: (path, body) => api(path, { method: "POST", body: JSON.stringify(body) }),
            });
          });
        }
      } catch (e: unknown) {
        setErr(e instanceof Error ? e.message : "Préparation de la tentative impossible.");
      }
    })();
  }, [id]);

  async function persist(questionId: number, payload: any) {
    if (!attempt || submitRef.current) return;
    const stateSetter = (s: SaveState) => setStates(prev => ({ ...prev, [questionId]: s }));
    await autosaveAnswer({
      attemptId: attempt.id, questionId, payload,
      onState: stateSetter,
      post: (p, b) => api(p, { method: "POST", body: JSON.stringify(b) }),
    });
  }

  function updateText(qid: number, text: string) {
    setAnswers(a => ({ ...a, [qid]: { ...(a[qid] || {}), text_answer: text } }));
    persist(qid, { text_answer: text, selected_option_ids: answers[qid]?.selected_option_ids || [] });
  }

  function toggleOption(q: Question, optId: number) {
    const current = new Set<number>(answers[q.id]?.selected_option_ids || []);
    if (q.type === "mcq_single") {
      current.clear(); current.add(optId);
    } else {
      current.has(optId) ? current.delete(optId) : current.add(optId);
    }
    const ids = Array.from(current);
    setAnswers(a => ({ ...a, [q.id]: { ...(a[q.id] || {}), selected_option_ids: ids } }));
    persist(q.id, { text_answer: answers[q.id]?.text_answer || "", selected_option_ids: ids });
  }

  async function submit() {
    if (!attempt || submitRef.current) return;
    if (!confirm("Soumettre définitivement ? Vous ne pourrez plus modifier vos réponses.")) return;
    submitRef.current = true;
    try {
      await api(`/attempts/${attempt.id}/submit/`, { method: "POST" });
      await api(`/attempts/${attempt.id}/events/`, {
        method: "POST", body: JSON.stringify({ kind: "manual_submit" }),
      }).catch(() => {});
      router.push("/exams");
    } catch (e: any) {
      submitRef.current = false;
      setErr("Soumission impossible, réessayez.");
    }
  }

  async function onTimeUp() {
    if (submitRef.current || !attempt) return;
    submitRef.current = true;
    try { await api(`/attempts/${attempt.id}/submit/`, { method: "POST" }); } catch {}
    router.push("/exams");
  }

  if (!ready || !attempt) return <p>Préparation…</p>;
  if (attempt.status !== "in_progress") return <p>Cette tentative est déjà soumise.</p>;

  return (
    <div className="space-y-4">
      <div className="sticky top-0 bg-white/90 backdrop-blur border-b py-2 -mx-4 px-4 flex justify-between items-center">
        <span className="font-semibold">Temps restant</span>
        <Countdown deadline={attempt.deadline} onEnd={onTimeUp} />
      </div>
      <ErrorMsg>{err}</ErrorMsg>
      {questions.map(q => {
        const a = answers[q.id] || {};
        return (
          <div key={q.id} className="card space-y-3">
            <p className="font-medium">{q.prompt}</p>
            <p className="muted">{q.points} pts</p>
            {q.type === "text" && (
              <textarea className="input" rows={5} value={a.text_answer || ""}
                onChange={e => updateText(q.id, e.target.value)} />
            )}
            {(q.type === "mcq_single" || q.type === "mcq_multiple") && (
              <div className="space-y-2">
                {q.options?.map(o => {
                  const checked = (a.selected_option_ids || []).includes(o.id!);
                  return (
                    <label key={o.id} className="flex items-center gap-3 p-2 rounded border">
                      <input type={q.type === "mcq_single" ? "radio" : "checkbox"}
                        checked={checked} onChange={() => toggleOption(q, o.id!)} />
                      <span>{o.text}</span>
                    </label>
                  );
                })}
              </div>
            )}
            <p className="muted text-xs">
              {states[q.id] === "saved" && "Sauvegardé"}
              {states[q.id] === "pending" && "Sauvegarde…"}
              {states[q.id] === "error" && "Réessai en cours (réseau)"}
            </p>
          </div>
        );
      })}
      <div className="pb-6">
        <button className="btn w-full" onClick={submit}>Soumettre l'examen</button>
      </div>
    </div>
  );
}

export default function Page() { return <Protected><Inner /></Protected>; }
