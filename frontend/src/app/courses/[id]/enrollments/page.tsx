"use client";
import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, apiList } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Protected } from "@/components/Layout";
import { ErrorMsg } from "@/components/ui";
import type { Course, Enrollment } from "@/types";

function Inner() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [course, setCourse] = useState<Course | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [courseData, enrollmentData] = await Promise.all([
        api<Course>(`/courses/${id}/`),
        apiList<Enrollment>(`/courses/${id}/enrollments/`),
      ]);
      setCourse(courseData);
      setEnrollments(enrollmentData);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Chargement des inscriptions impossible.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user && user.role !== "student") void load();
  }, [id, user?.role]);

  async function enroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api(`/courses/${id}/enroll/`, {
        method: "POST",
        body: JSON.stringify({ student_email: email }),
      });
      setEmail("");
      setNotice("Étudiant inscrit au cours.");
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Inscription impossible.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(enrollment: Enrollment) {
    if (!window.confirm(`Désinscrire ${enrollment.student_email} de ce cours ?`)) return;
    setError("");
    setNotice("");
    try {
      await api(`/courses/${id}/enrollments/${enrollment.id}/`, { method: "DELETE" });
      setNotice("Inscription supprimée.");
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Suppression de l’inscription impossible.");
    }
  }

  if (user?.role === "student") {
    return <p className="muted">La gestion des inscriptions est réservée aux enseignants et administrateurs.</p>;
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Link href={`/courses/${id}`} className="text-sm text-blue-700 hover:underline">← Retour au cours</Link>
        <h1 className="text-2xl font-bold">Inscriptions</h1>
        {course && <p className="muted">{course.title}</p>}
      </div>

      <form onSubmit={enroll} className="card space-y-3">
        <h2 className="font-semibold">Inscrire un étudiant</h2>
        <div>
          <label className="label" htmlFor="student-email">Email de l’étudiant</label>
          <input
            id="student-email"
            className="input"
            type="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            required
          />
        </div>
        <ErrorMsg>{error}</ErrorMsg>
        {notice && <p className="text-sm text-green-700">{notice}</p>}
        <button className="btn" disabled={saving}>{saving ? "…" : "Inscrire"}</button>
      </form>

      <section className="space-y-3">
        <h2 className="font-semibold">Étudiants inscrits ({enrollments.length})</h2>
        {loading && <p className="muted">Chargement…</p>}
        {!loading && enrollments.length === 0 && <p className="muted">Aucun étudiant inscrit.</p>}
        {enrollments.map(enrollment => (
          <article key={enrollment.id} className="card flex items-center justify-between gap-3">
            <div>
              <p className="font-medium">{enrollment.student_email}</p>
              <p className="muted text-sm">
                Inscrit le {new Date(enrollment.created_at).toLocaleDateString()}
              </p>
            </div>
            <button className="btn-secondary text-sm" onClick={() => remove(enrollment)}>
              Désinscrire
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}

export default function CourseEnrollmentsPage() {
  return <Protected><Inner /></Protected>;
}
