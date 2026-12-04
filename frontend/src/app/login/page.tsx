"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { ErrorMsg } from "@/components/ui";

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await login(email, password);
      router.push("/dashboard");
    } catch (e: any) { setError("Identifiants incorrects."); }
    finally { setBusy(false); }
  }

  return (
    <main className="grid min-h-[70vh] items-center gap-8 lg:grid-cols-[1fr_.8fr]">
      <section className="hidden rounded-3xl bg-gradient-to-br from-blue-800 via-blue-700 to-teal-700 p-10 text-white shadow-xl lg:block">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-blue-100">Examens IA</p>
        <h1 className="mt-5 max-w-md text-4xl font-bold leading-tight">Un espace simple pour apprendre et évaluer.</h1>
        <p className="mt-4 max-w-md leading-7 text-blue-100">Retrouvez vos cours, passez vos examens et suivez les corrections dans un même espace.</p>
        <div className="mt-10 space-y-3 text-sm text-blue-50"><p>✓ Vos réponses sont sauvegardées automatiquement</p><p>✓ Les notes finales restent validées par l’enseignant</p></div>
      </section>
      <section className="mx-auto w-full max-w-md space-y-5">
      <div><p className="eyebrow">Bon retour</p><h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Connexion</h2><p className="mt-2 text-sm text-slate-500">Connectez-vous pour retrouver votre espace.</p></div>
      <form onSubmit={submit} className="card space-y-4">
        <div>
          <label className="label">Email</label>
          <input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
        </div>
        <div>
          <label className="label">Mot de passe</label>
          <input className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} required />
        </div>
        <ErrorMsg>{error}</ErrorMsg>
        <button className="btn w-full" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</button>
      </form>
      <p className="text-center text-sm text-slate-500">Pas encore de compte ? <a href="/register" className="font-semibold text-blue-700 hover:underline">Créer un compte étudiant</a></p>
      </section>
    </main>
  );
}
