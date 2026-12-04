"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api, apiBase, apiList } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Protected } from "@/components/Layout";
import type { AccountUser, Course, CourseMaterial, Exam, Promotion } from "@/types";
import { ErrorMsg } from "@/components/ui";

function Inner() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [course, setCourse] = useState<Course | null>(null);
  const [exams, setExams] = useState<Exam[]>([]);
  const [materials, setMaterials] = useState<CourseMaterial[]>([]);
  const [teachers, setTeachers] = useState<AccountUser[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [selectedPromotions, setSelectedPromotions] = useState<number[]>([]);
  const [err, setErr] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [editing, setEditing] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const canManage = user?.role === "admin" || user?.role === "teacher";

  useEffect(() => {
    (async () => {
      try {
        const courseData = await api<Course>(`/courses/${id}/`);
        setCourse(courseData);
        setSelectedPromotions(courseData.promotions || []);
        setTitle(courseData.title);
        setDescription(courseData.description);
        setTeacherId(String(courseData.teacher));
        setExams(await apiList<Exam>(`/exams/?course=${id}`));
        setMaterials(await apiList<CourseMaterial>(`/courses/${id}/materials/`));
        if (canManage) setPromotions(await apiList<Promotion>("/promotions/"));
        if (user?.role === "admin") {
          const accounts = await apiList<AccountUser>("/auth/users/");
          setTeachers(accounts.filter(account => account.role === "teacher"));
        }
      } catch (e: any) { setErr(e.message); }
    })();
  }, [id, user?.role]);

  async function uploadMaterial(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!selectedFile) {
      setErr("Choisis un document à importer.");
      return;
    }
    setErr("");
    setUploading(true);
    const formData = new FormData();
    formData.append("file", selectedFile);
    try {
      const material = await api<CourseMaterial>(`/courses/${id}/materials/`, {
        method: "POST",
        body: formData,
      });
      setMaterials(current => [material, ...current]);
      setSelectedFile(null);
      form.reset();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Import du document impossible.");
    } finally {
      setUploading(false);
    }
  }

  async function deleteMaterial(materialId: number) {
    setErr("");
    try {
      await api(`/courses/${id}/materials/${materialId}/`, { method: "DELETE" });
      setMaterials(current => current.filter(material => material.id !== materialId));
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Suppression du document impossible.");
    }
  }

  async function saveCourse(event: React.FormEvent) {
    event.preventDefault();
    setErr("");
    try {
      const payload: { title: string; description: string; teacher?: number; promotions: number[] } = {
        title,
        description,
        promotions: selectedPromotions,
      };
      if (user?.role === "admin") {
        payload.teacher = teacherId ? Number(teacherId) : user.id;
      }
      const updated = await api<Course>(`/courses/${id}/`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setCourse(updated);
      setTeacherId(String(updated.teacher));
      setEditing(false);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Modification du cours impossible.");
    }
  }

  async function deleteCourse() {
    if (!window.confirm("Supprimer ce cours, ses examens et ses inscriptions ?")) return;
    setErr("");
    try {
      await api(`/courses/${id}/`, { method: "DELETE" });
      router.push("/courses");
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Suppression du cours impossible.");
    }
  }

  return (
    <div className="space-y-4">
      {err && <ErrorMsg>{err}</ErrorMsg>}
      {course && (
        <section className="card space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <h1 className="text-2xl font-bold">{course.title}</h1>
            {canManage && (
              <div className="flex flex-wrap gap-2">
                <Link href={`/courses/${id}/enrollments`} className="btn-secondary text-sm">
                  Inscriptions
                </Link>
                <button className="btn-secondary text-sm" onClick={() => setEditing(!editing)}>
                  {editing ? "Fermer" : "Modifier"}
                </button>
                <button className="btn-secondary text-sm" onClick={deleteCourse}>Supprimer</button>
              </div>
            )}
          </div>
          <p className="muted">{course.description}</p>
          <p className="muted text-sm">Enseignant responsable : {course.teacher_email}</p>
          {editing && (
            <form onSubmit={saveCourse} className="space-y-3 border-t pt-3">
              <div>
                <label className="label" htmlFor="course-title">Titre</label>
                <input id="course-title" className="input" value={title}
                  onChange={event => setTitle(event.target.value)} required />
              </div>
              <div>
                <label className="label" htmlFor="course-description">Description</label>
                <textarea id="course-description" className="input" rows={3} value={description}
                  onChange={event => setDescription(event.target.value)} />
              </div>
              <fieldset><legend className="label">Promotions ayant accès au cours</legend><div className="grid gap-2 sm:grid-cols-2">{promotions.map(promotion => <label key={promotion.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm"><input type="checkbox" checked={selectedPromotions.includes(promotion.id)} onChange={event => setSelectedPromotions(current => event.target.checked ? [...current, promotion.id] : current.filter(id => id !== promotion.id))}/><span>{promotion.name} · {promotion.filiere_name}</span></label>)}</div></fieldset>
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
              <button className="btn">Enregistrer</button>
            </form>
          )}
        </section>
      )}
      {(canManage || materials.length > 0) && (
        <section className="card space-y-3">
          <div>
            <h2 className="font-semibold">Supports de cours</h2>
            <p className="muted text-sm">
              {canManage ? "Importe les documents que les étudiants de la promotion pourront télécharger. Le texte extrait sert aussi de référence à la correction IA." : "Télécharge les documents partagés par l’enseignant de ce cours."}
            </p>
          </div>
          {canManage && <>
          <form onSubmit={uploadMaterial} className="flex flex-col gap-2 sm:flex-row">
            <input
              className="input"
              type="file"
              accept=".pdf,.docx,.pptx,.txt,.jpg,.jpeg,.png,.webp,.tif,.tiff,.bmp"
              onChange={event => setSelectedFile(event.target.files?.[0] ?? null)}
            />
            <button className="btn" type="submit" disabled={uploading || !selectedFile}>
              {uploading ? "Import et extraction…" : "Importer le support"}
            </button>
          </form>
          </>}
          <ul className="divide-y">
            {materials.map(material => (
              <li key={material.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate text-sm">{material.filename} · {Math.ceil(material.file_size / 1024)} Ko</span>
                <div className="flex shrink-0 gap-2">
                  {material.download_url && <button className="btn-secondary text-sm" onClick={async () => {
                    try {
                      const token = localStorage.getItem("access");
                      const response = await fetch(`${apiBase}${material.download_url}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
                      if (!response.ok) throw new Error("Téléchargement impossible.");
                      const blob = await response.blob(); const url = URL.createObjectURL(blob);
                      const anchor = document.createElement("a"); anchor.href = url; anchor.download = material.filename; anchor.click(); URL.revokeObjectURL(url);
                    } catch (error) { setErr(error instanceof Error ? error.message : "Téléchargement impossible."); }
                  }}>Télécharger</button>}
                  {canManage && <button className="btn-secondary text-sm" onClick={() => deleteMaterial(material.id)}>Retirer</button>}
                </div>
              </li>
            ))}
            {materials.length === 0 && (
              <li className="py-2 muted text-sm">Aucun support importé.</li>
            )}
          </ul>
        </section>
      )}
      <div className="card space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Examens</h2>
          {user?.role !== "student" && (
            <Link className="btn text-sm" href={`/exams/new?course=${id}`}>Nouvel examen</Link>
          )}
        </div>
        <ul className="divide-y">
          {exams.map(ex => (
            <li key={ex.id} className="py-3">
              <div className="flex justify-between gap-3 items-center">
                <div>
                  <p className="font-medium">{ex.title}</p>
                  <p className="muted">{ex.duration_minutes} min · {ex.status}</p>
                </div>
                <Link href={`/exams/${ex.id}`} className="btn-secondary text-sm">Détails</Link>
              </div>
            </li>
          ))}
          {exams.length === 0 && <li className="py-3 muted">Aucun examen.</li>}
        </ul>
      </div>
    </div>
  );
}

export default function Page() { return <Protected><Inner /></Protected>; }
