"use client";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { usePathname } from "next/navigation";

export function ErrorMsg({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <p className="error">{children}</p>;
}

export function TopBar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  if (!user) return null;
  const links = [
    { href: "/dashboard", label: "Accueil" },
    { href: "/courses", label: "Cours" },
    { href: "/exams", label: "Examens" },
    ...(user.role === "student" ? [{ href: "/results", label: "Résultats" }] : []),
    ...(user.role === "admin" ? [{ href: "/users", label: "Utilisateurs" }] : []),
  ];
  return (
    <nav className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/dashboard" className="flex items-center gap-2.5 font-bold tracking-tight text-slate-900">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-blue-700 text-sm text-white shadow-sm">E</span>
          <span>Examens <span className="text-blue-700">IA</span></span>
        </Link>
        <div className="order-3 flex w-full items-center gap-1 overflow-x-auto sm:order-2 sm:w-auto">
          {links.map(link => {
            const active = pathname === link.href || (link.href !== "/dashboard" && pathname.startsWith(`${link.href}/`));
            return <Link key={link.href} href={link.href} className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${active ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}>{link.label}</Link>;
          })}
        </div>
        <div className="order-2 flex items-center gap-3 sm:order-3">
          <div className="hidden text-right sm:block"><p className="max-w-40 truncate text-sm font-semibold text-slate-800">{user.full_name || user.email}</p><p className="text-xs capitalize text-slate-500">{user.role === "teacher" ? "Enseignant" : user.role === "student" ? "Étudiant" : "Administration"}</p></div>
          <button onClick={logout} className="btn-secondary !px-3 !py-2 text-xs">Quitter</button>
        </div>
      </div>
    </nav>
  );
}
