"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, apiList } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Protected } from "@/components/Layout";
import type { Course } from "@/types";
import { ErrorMsg } from "@/components/ui";

function Inner() {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuth();
  const initialCourse = params.get("course") || "";
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState(initialCourse);
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [duration, setDuration] = useState(60);
  const [opens, setOpens] = useState("");
  const [closes, setCloses] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (user?.role === "student") return;
    (async () => {
      try {
        setCourses(await apiList<Course>("/courses/"));
      } catch (e: unknown) {
        setErr(e instanceof Error ? e.message : "Chargement des cours impossible.");
      }
    })();
  }, [user?.role]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    try {
      const exam = await api<any>("/exams/", {
        method: "POST",
        body: JSON.stringify({
          course: Number(courseId), title, instructions,
          duration_minutes: duration,
          opens_at: new Date(opens).toISOString(),
          closes_at: new Date(closes).toISOString(),
        }),
      });
      router.push(`/exams/${exam.id}`);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Création de l’examen impossible.");
    }
  }

  if (user?.role === "student") {
    return <p className="muted">La création d’examens est réservée aux enseignants et administrateurs.</p>;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Nouvel examen</h1>
      <form onSubmit={submit} className="card space-y-3">
        <div>
          <label className="label">Cours</label>
          <select className="input" value={courseId} onChange={e => setCourseId(e.target.value)} required>
            <option value="">—</option>
            {courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </div>
        <div><label className="label">Titre</label>
          <input className="input" value={title} onChange={e => setTitle(e.target.value)} required />
        </div>
        <div><label className="label">Consignes</label>
          <textarea className="input" rows={3} value={instructions} onChange={e => setInstructions(e.target.value)} />
        </div>
        <div><label className="label">Durée (minutes)</label>
          <input className="input" type="number" min={1} value={duration}
            onChange={e => setDuration(Number(e.target.value))} required />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label">Ouvre le</label>
            <input className="input" type="datetime-local" value={opens} onChange={e => setOpens(e.target.value)} required />
          </div>
          <div><label className="label">Ferme le</label>
            <input className="input" type="datetime-local" value={closes} onChange={e => setCloses(e.target.value)} required />
          </div>
        </div>
        <ErrorMsg>{err}</ErrorMsg>
        <button className="btn">Créer</button>
      </form>
    </div>
  );
}

export default function Page() {
  return <Protected><Suspense><Inner /></Suspense></Protected>;
}
