"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api, apiList } from "@/lib/api";
import { Protected } from "@/components/Layout";
import type { Course, Exam, Promotion } from "@/types";

function DashboardInner() {
  const { user, refresh } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [selectedPromotion, setSelectedPromotion] = useState("");
  const [profileError, setProfileError] = useState("");

  useEffect(() => {
    if (!user) return;
    apiList<Course>("/courses/").then(setCourses).catch(() => {});
    apiList<Exam>("/exams/").then(setExams).catch(() => {});
    if (user.role === "student") apiList<any>("/results/mine/").then(setResults).catch(() => {});
    if (user.role === "student" && !user.promotion) apiList<Promotion>("/promotions/").then(setPromotions).catch(() => {});
  }, [user?.id, user?.role, user?.promotion]);

  if (!user) return null;
  const student = user.role === "student";
  const pending = results.filter(result => !result.corrected).length;
  const activeExams = exams.filter(exam => exam.status === "published");
  const greeting = user.full_name?.trim().split(/\s+/)[0] || (student ? "étudiant" : "enseignant");

  async function savePromotion(event: React.FormEvent) {
    event.preventDefault(); setProfileError("");
    try { await api("/auth/promotion/", { method: "POST", body: JSON.stringify({ promotion: Number(selectedPromotion) }) }); await refresh(); }
    catch (error) { setProfileError(error instanceof Error ? error.message : "Enregistrement impossible."); }
  }

  return (
    <div className="space-y-8">
      {student && !user.promotion && <section className="card border-amber-200 bg-amber-50/70"><p className="eyebrow !text-amber-800">Profil à compléter</p><h2 className="mt-1 text-xl font-bold text-slate-900">Choisis ta filière et ta promotion</h2><p className="muted mt-1">Cette information sert à afficher les cours et examens qui te concernent.</p><form onSubmit={savePromotion} className="mt-4 flex flex-col gap-3 sm:flex-row"><select className="input" value={selectedPromotion} onChange={event => setSelectedPromotion(event.target.value)} required><option value="">Choisir une promotion</option>{promotions.map(promotion => <option key={promotion.id} value={promotion.id}>{promotion.label}</option>)}</select><button className="btn" disabled={!selectedPromotion}>Enregistrer</button></form>{profileError && <p className="error mt-3">{profileError}</p>}{promotions.length === 0 && <p className="mt-2 text-sm text-amber-800">Aucune promotion active n’a encore été créée par l’administration.</p>}</section>}
      <section className="surface-soft relative overflow-hidden rounded-3xl border border-blue-100 p-6 sm:p-9">
        <div className="relative z-10 max-w-2xl space-y-3">
          <p className="eyebrow">Votre espace {student ? "étudiant" : user.role === "teacher" ? "enseignant" : "administration"}</p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Bonjour {greeting} <span aria-hidden="true">👋</span></h1>
          <p className="max-w-xl leading-7 text-slate-600">{student ? "Retrouvez vos examens, reprenez votre préparation et consultez vos résultats au même endroit." : "Pilotez vos cours et vos examens, puis retrouvez rapidement les copies qui attendent votre correction."}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link href={student ? "/exams" : "/courses"} className="btn">{student ? "Voir mes examens" : "Gérer mes cours"}</Link>
            {!student && <Link href="/exams/new" className="btn-secondary">Créer un examen <span className="ml-2" aria-hidden="true">↗</span></Link>}
          </div>
        </div>
        <div className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full border-[34px] border-white/50" />
        <div className="pointer-events-none absolute -bottom-24 right-28 h-48 w-48 rounded-full bg-teal-200/30" />
      </section>

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Résumé">
        <div className="card flex items-center gap-4"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-xl text-blue-700">▤</span><div><p className="text-2xl font-bold text-slate-900">{courses.length}</p><p className="muted">{student ? "Cours inscrits" : "Cours suivis"}</p></div></div>
        <div className="card flex items-center gap-4"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-teal-50 text-xl text-teal-700">◷</span><div><p className="text-2xl font-bold text-slate-900">{student ? activeExams.length : exams.length}</p><p className="muted">{student ? "Examens disponibles" : "Examens au total"}</p></div></div>
        <div className="card flex items-center gap-4"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-xl text-amber-700">{student ? "✓" : "✎"}</span><div><p className="text-2xl font-bold text-slate-900">{student ? results.length : activeExams.length}</p><p className="muted">{student ? "Résultats publiés" : "Examens publiés"}</p></div></div>
      </section>

      <section className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <div className="flex items-end justify-between gap-3"><div><p className="eyebrow">À suivre</p><h2 className="mt-1 text-xl font-bold text-slate-900">{student ? "Examens disponibles" : "Vos examens"}</h2></div><Link href="/exams" className="text-sm font-semibold text-blue-700 hover:text-blue-900">Tout voir →</Link></div>
          {exams.slice(0, 3).map(exam => <article key={exam.id} className="card flex flex-wrap items-center justify-between gap-4 !p-5"><div className="min-w-0"><h3 className="truncate font-semibold text-slate-900">{exam.title}</h3><p className="mt-1 text-sm text-slate-500">Durée : {exam.duration_minutes} min <span className="mx-1">·</span><span className="capitalize">{exam.status === "published" ? "Publié" : exam.status === "draft" ? "Brouillon" : "Clos"}</span></p></div><Link className="btn-secondary" href={student ? `/exams/${exam.id}/take` : `/exams/${exam.id}`}>{student ? "Ouvrir" : "Gérer"} <span className="ml-2" aria-hidden="true">→</span></Link></article>)}
          {exams.length === 0 && <div className="card py-9 text-center"><p className="font-semibold text-slate-700">Aucun examen pour le moment</p><p className="muted mt-1">{student ? "Les examens de vos cours apparaîtront ici." : "Créez votre premier examen pour le publier à vos étudiants."}</p></div>}
        </div>

        <aside className="card space-y-5">
          <div><p className="eyebrow">Raccourcis</p><h2 className="mt-1 text-xl font-bold text-slate-900">Accès rapide</h2></div>
          <div className="space-y-2">
            <Link href="/courses" className="group flex items-center justify-between rounded-xl border border-slate-200 p-4 hover:border-blue-200 hover:bg-blue-50/60"><span><span className="block font-semibold text-slate-800">Mes cours</span><span className="muted">Consulter les espaces de cours</span></span><span className="text-lg text-slate-400 group-hover:text-blue-700">→</span></Link>
            <Link href="/exams" className="group flex items-center justify-between rounded-xl border border-slate-200 p-4 hover:border-blue-200 hover:bg-blue-50/60"><span><span className="block font-semibold text-slate-800">Examens</span><span className="muted">{student ? "Examens et évaluations" : "Créer et suivre les examens"}</span></span><span className="text-lg text-slate-400 group-hover:text-blue-700">→</span></Link>
            {student ? <Link href="/results" className="group flex items-center justify-between rounded-xl border border-slate-200 p-4 hover:border-blue-200 hover:bg-blue-50/60"><span><span className="block font-semibold text-slate-800">Mes résultats</span><span className="muted">{pending ? `${pending} correction(s) en attente` : "Notes et retours des enseignants"}</span></span><span className="text-lg text-slate-400 group-hover:text-blue-700">→</span></Link> : user.role === "admin" ? <Link href="/users" className="group flex items-center justify-between rounded-xl border border-slate-200 p-4 hover:border-blue-200 hover:bg-blue-50/60"><span><span className="block font-semibold text-slate-800">Utilisateurs</span><span className="muted">Gérer les comptes et les rôles</span></span><span className="text-lg text-slate-400 group-hover:text-blue-700">→</span></Link> : null}
          </div>
          <div className="rounded-xl bg-slate-50 p-4"><p className="text-sm font-semibold text-slate-800">Correction transparente</p><p className="mt-1 text-sm leading-6 text-slate-600">Les suggestions de l’IA restent à valider par l’enseignant avant qu’une note devienne définitive.</p></div>
        </aside>
      </section>
    </div>
  );
}

export default function DashboardPage() { return <Protected><DashboardInner /></Protected>; }
