"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { TopBar } from "./ui";

export function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);
  if (loading) return <div className="grid min-h-screen place-items-center text-sm font-medium text-slate-500">Préparation de votre espace…</div>;
  if (!user) return null;
  return (
    <div>
      <TopBar />
      <main className="page-shell">{children}</main>
    </div>
  );
}
