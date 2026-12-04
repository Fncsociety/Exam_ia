import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-white">
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight text-slate-900"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-700 text-white">E</span>Examens <span className="-ml-2 text-blue-700">IA</span></Link>
        <Link href="/login" className="text-sm font-semibold text-slate-700 hover:text-blue-700">Connexion <span aria-hidden="true">→</span></Link>
      </header>
      <section className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-12 sm:px-8 sm:pb-28 sm:pt-20 lg:grid-cols-[1.05fr_.95fr]">
        <div className="relative z-10 space-y-6">
          <p className="eyebrow">L’évaluation, en toute clarté</p>
          <h1 className="max-w-2xl text-4xl font-bold leading-tight tracking-tight text-slate-950 sm:text-6xl">Les examens avancent. <span className="text-blue-700">Vous gardez le cap.</span></h1>
          <p className="max-w-xl text-lg leading-8 text-slate-600">Un espace simple pour passer les examens, suivre les corrections et accompagner les étudiants. L’IA aide à corriger, l’enseignant garde toujours le dernier mot.</p>
          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Link href="/login" className="btn min-h-12">Accéder à mon espace <span className="ml-2" aria-hidden="true">→</span></Link>
            <Link href="/register" className="btn-secondary min-h-12">Créer un compte étudiant</Link>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 pt-3 text-sm text-slate-600"><span className="flex items-center gap-2"><span className="text-teal-600">✓</span> Sauvegarde automatique</span><span className="flex items-center gap-2"><span className="text-teal-600">✓</span> Notes validées par l’enseignant</span></div>
        </div>
        <div className="relative mx-auto w-full max-w-lg">
          <div className="absolute -inset-8 rounded-[3rem] bg-gradient-to-br from-blue-100 via-sky-50 to-teal-100 blur-2xl" />
          <div className="relative rotate-1 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl shadow-blue-900/10 sm:p-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Espace étudiant</p><h2 className="mt-1 font-bold text-slate-900">Votre prochaine étape</h2></div><span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">Prêt</span></div>
            <div className="mt-5 rounded-2xl bg-slate-50 p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Mathématiques · Semestre 2</p><h3 className="mt-2 text-xl font-bold text-slate-900">Évaluation de mi-semestre</h3><p className="mt-2 text-sm text-slate-500">Durée : 60 minutes</p></div><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-100 text-xl text-blue-800">✎</span></div><div className="mt-5 flex items-center gap-3"><div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200"><div className="h-full w-2/3 rounded-full bg-teal-500" /></div><span className="text-xs font-semibold text-slate-500">2 sur 3</span></div></div>
            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-teal-100 bg-teal-50/70 p-4"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-teal-700 shadow-sm">✓</span><p className="text-sm text-slate-700"><span className="font-semibold">Réponses sauvegardées</span><br/><span className="text-slate-500">Vous pouvez reprendre à tout moment.</span></p></div>
            <div className="mt-5 flex items-center justify-between"><span className="text-sm text-slate-500">Espace de travail sécurisé</span><span className="text-sm font-semibold text-blue-700">Continuer →</span></div>
          </div>
          <div className="absolute -bottom-7 -left-7 rounded-2xl border border-slate-100 bg-white px-4 py-3 shadow-lg"><p className="text-xs text-slate-500">Correction</p><p className="font-semibold text-slate-800"><span className="mr-1 text-teal-600">●</span> Validation humaine</p></div>
        </div>
      </section>
      <footer className="border-t border-slate-100 bg-slate-50"><div className="mx-auto flex max-w-6xl flex-col gap-1 px-5 py-5 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8"><span>Examens IA · Une évaluation lisible et accompagnée</span><span>Chronomètre transparent · Aucune surveillance par caméra</span></div></footer>
    </main>
  );
}
