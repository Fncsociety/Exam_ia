"use client";
import { FormEvent, useEffect, useState } from "react";
import { api, apiList } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Protected } from "@/components/Layout";
import { ErrorMsg } from "@/components/ui";
import type { AccountUser, Role } from "@/types";

type UserForm = {
  email: string;
  full_name: string;
  role: Role;
  password: string;
};

const emptyForm: UserForm = {
  email: "",
  full_name: "",
  role: "student",
  password: "",
};

function Inner() {
  const { user, refresh } = useAuth();
  const [users, setUsers] = useState<AccountUser[]>([]);
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setUsers(await apiList<AccountUser>("/auth/users/"));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Chargement des utilisateurs impossible.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user?.role === "admin") void load();
  }, [user?.role]);

  function edit(account: AccountUser) {
    setEditingId(account.id);
    setForm({
      email: account.email,
      full_name: account.full_name,
      role: account.role,
      password: "",
    });
    setError("");
    setNotice("");
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { password, ...accountData } = form;
      const payload = password ? { ...accountData, password } : accountData;
      const path = editingId ? `/auth/users/${editingId}/` : "/auth/users/";
      await api(path, {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      if (editingId === user?.id) await refresh();
      cancelEdit();
      setNotice(editingId ? "Utilisateur mis à jour." : "Utilisateur créé.");
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(account: AccountUser) {
    if (!window.confirm(`Supprimer le compte ${account.email} ?`)) return;
    setError("");
    setNotice("");
    try {
      await api(`/auth/users/${account.id}/`, { method: "DELETE" });
      setNotice("Utilisateur supprimé.");
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Suppression impossible.");
    }
  }

  if (user?.role !== "admin") {
    return <p className="muted">Cette page est réservée aux administrateurs.</p>;
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Gestion des utilisateurs</h1>
      <form onSubmit={submit} className="card space-y-3">
        <h2 className="font-semibold">
          {editingId ? "Modifier un utilisateur" : "Créer un utilisateur"}
        </h2>
        <div>
          <label className="label" htmlFor="user-email">Email</label>
          <input
            id="user-email"
            className="input"
            type="email"
            value={form.email}
            onChange={event => setForm({ ...form, email: event.target.value })}
            required
          />
        </div>
        <div>
          <label className="label" htmlFor="user-full-name">Nom complet</label>
          <input
            id="user-full-name"
            className="input"
            value={form.full_name}
            onChange={event => setForm({ ...form, full_name: event.target.value })}
          />
        </div>
        <div>
          <label className="label" htmlFor="user-role">Rôle</label>
          <select
            id="user-role"
            className="input"
            value={form.role}
            disabled={editingId === user.id}
            onChange={event => setForm({ ...form, role: event.target.value as Role })}
          >
            <option value="student">Étudiant</option>
            <option value="teacher">Enseignant</option>
            <option value="admin">Administrateur</option>
          </select>
          {editingId === user.id && (
            <p className="muted text-sm">Votre propre rôle ne peut pas être modifié ici.</p>
          )}
        </div>
        <div>
          <label className="label" htmlFor="user-password">
            {editingId ? "Nouveau mot de passe (facultatif)" : "Mot de passe"}
          </label>
          <input
            id="user-password"
            className="input"
            type="password"
            minLength={8}
            required={!editingId}
            value={form.password}
            onChange={event => setForm({ ...form, password: event.target.value })}
          />
        </div>
        <ErrorMsg>{error}</ErrorMsg>
        {notice && <p className="text-sm text-green-700">{notice}</p>}
        <div className="flex gap-2">
          <button className="btn" disabled={saving}>
            {saving ? "…" : editingId ? "Enregistrer" : "Créer"}
          </button>
          {editingId && (
            <button type="button" className="btn-secondary" onClick={cancelEdit}>
              Annuler
            </button>
          )}
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="font-semibold">Comptes</h2>
        {loading && <p className="muted">Chargement…</p>}
        {!loading && users.length === 0 && <p className="muted">Aucun utilisateur.</p>}
        {users.map(account => (
          <article key={account.id} className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">{account.full_name || account.email}</p>
              <p className="muted text-sm">
                {account.email} · {account.role} · {account.is_active ? "Actif" : "Désactivé"}
              </p>
            </div>
            <div className="flex gap-2">
              <button className="btn-secondary text-sm" onClick={() => edit(account)}>Modifier</button>
              <button
                className="btn-secondary text-sm"
                onClick={() => remove(account)}
                disabled={account.id === user.id}
                title={account.id === user.id ? "Vous ne pouvez pas supprimer votre propre compte." : undefined}
              >
                Supprimer
              </button>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}

export default function UsersPage() {
  return <Protected><Inner /></Protected>;
}
