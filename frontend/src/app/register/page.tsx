"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, apiList } from "@/lib/api";
import { ErrorMsg } from "@/components/ui";

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [promotion, setPromotion] = useState("");
  const [promotions, setPromotions] = useState<Array<{id:number; label:string}>>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { apiList<{id:number; label:string}>("/promotions/").then(setPromotions).catch(() => setError("Impossible de charger les promotions.")); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await api("/auth/register/", {
        method: "POST",
        body: JSON.stringify({ email, password, full_name: fullName, promotion: Number(promotion) }),
      });
      router.push("/login");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Création du compte impossible.");
    }
    finally { setBusy(false); }
  }

  return (
    <main className="mx-auto max-w-xl space-y-5 p-6">
      <div><p className="eyebrow">Rejoindre la plateforme</p><h1 className="mt-2 text-3xl font-bold text-slate-900">Créer un compte étudiant</h1><p className="muted mt-2">Votre promotion détermine les cours et examens qui vous sont proposés.</p></div>
      <form onSubmit={submit} className="card space-y-4">
        <div><label className="label">Email</label>
          <input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
        </div>
        <div><label className="label">Nom complet</label>
          <input className="input" value={fullName} onChange={e => setFullName(e.target.value)} />
        </div>
        <div><label className="label" htmlFor="student-promotion">Filière et promotion</label>
          <select id="student-promotion" className="input" value={promotion} onChange={e => setPromotion(e.target.value)} required>
            <option value="">Choisir votre promotion</option>
            {promotions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
          {promotions.length === 0 && <p className="mt-1 text-xs text-amber-700">Aucune promotion ouverte à l’inscription. Contactez l’administration.</p>}
        </div>
        <div><label className="label">Mot de passe (8+)</label>
          <input className="input" type="password" value={password} minLength={8}
            onChange={e => setPassword(e.target.value)} required />
        </div>
        <ErrorMsg>{error}</ErrorMsg>
        <button className="btn w-full" disabled={busy || promotions.length === 0}>{busy ? "Création…" : "Créer mon compte"}</button>
      </form>
    </main>
  );
}
