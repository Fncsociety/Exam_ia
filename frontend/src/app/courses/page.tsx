"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, apiList } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Protected } from "@/components/Layout";
import type { AccountUser, Course, Promotion } from "@/types";
import { ErrorMsg } from "@/components/ui";

function Inner() {
  const { user } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [teachers, setTeachers] = useState<AccountUser[]>([]);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [selectedPromotions, setSelectedPromotions] = useState<number[]>([]);
  const [err, setErr] = useState("");

  async function load() {
    try { setCourses(await apiList<Course>("/courses/")); } catch (e: any) { setErr(e.message); }
  }
  useEffect(() => {
    void load();
    apiList<Promotion>("/promotions/").then(setPromotions).catch(() => {});
    if (user?.role === "admin") {
      apiList<AccountUser>("/auth/users/")
        .then(accounts => setTeachers(accounts.filter(account => account.role === "teacher")))
        .catch((e: unknown) => setErr(e instanceof Error ? e.message : "Chargement des enseignants impossible."));
    }
  }, [user?.role]);

  async function create(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (selectedPromotions.length === 0) { setErr("Sélectionne au moins une promotion pour ce cours."); return; }
    try {
      const payload: { title: string; description: string; teacher?: number; promotions: number[] } = {
        title,
        description: desc,
        promotions: selectedPromotions,
      };
      if (user?.role === "admin" && teacherId) payload.teacher = Number(teacherId);
      await api("/courses/", { method: "POST", body: JSON.stringify(payload) });
      setTitle("");
      setDesc("");
      setTeacherId("");
      setSelectedPromotions([]);
      await load();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Création du cours impossible.");
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Cours</h1>
      <ErrorMsg>{err}</ErrorMsg>
      {user?.role !== "student" && (
        <form onSubmit={create} className="card space-y-3">
          <h2 className="font-semibold">Créer un cours</h2>
          <div><label className="label">Titre</label>
            <input className="input" value={title} onChange={e => setTitle(e.target.value)} required />
          </div>
          <div><label className="label">Description</label>
            <textarea className="input" rows={2} value={desc} onChange={e => setDesc(e.target.value)} />
          </div>
          <fieldset><legend className="label">Promotions concernées</legend><div className="grid gap-2 sm:grid-cols-2">
            {promotions.map(promotion => <label key={promotion.id} className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 p-3 text-sm hover:bg-blue-50"><input type="checkbox" checked={selectedPromotions.includes(promotion.id)} onChange={event => setSelectedPromotions(current => event.target.checked ? [...current, promotion.id] : current.filter(id => id !== promotion.id))}/><span><strong>{promotion.name}</strong><span className="block text-xs text-slate-500">{promotion.filiere_name}{promotion.academic_year ? ` · ${promotion.academic_year}` : ""}</span></span></label>)}
          </div>{promotions.length === 0 && <p className="muted">Aucune promotion configurée. L’administration doit d’abord créer les filières et promotions.</p>}</fieldset>
          {user?.role === "admin" && (
            <div>
              <label className="label" htmlFor="course-teacher">Enseignant responsable</label>
              <select id="course-teacher" className="input" value={teacherId}
                onChange={event => setTeacherId(event.target.value)}>
                <option value="">Administrateur (moi)</option>
                {teachers.map(teacher => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.full_name || teacher.email}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button className="btn">Créer</button>
        </form>
      )}
      <ul className="space-y-3">
        {courses.map(c => (
          <li key={c.id} className="card space-y-2">
            <div className="flex justify-between items-start gap-3">
              <div>
                <h3 className="font-semibold">{c.title}</h3>
                <p className="muted">{c.description}</p>
                <p className="muted">{c.enrollment_count} étudiant(s) concerné(s) · par {c.teacher_email}</p>
                <p className="muted">{c.promotion_labels?.length ? `Promotions : ${c.promotion_labels.join(", ")}` : "Aucune promotion ciblée"}</p>
              </div>
              <div className="flex gap-2">
                <Link href={`/courses/${c.id}`} className="btn-secondary text-sm">Ouvrir</Link>
                {user?.role !== "student" && (
                  <Link href={`/courses/${c.id}/enrollments`} className="btn-secondary text-sm">
                    Inscriptions ({c.enrollment_count})
                  </Link>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Page() { return <Protected><Inner /></Protected>; }
