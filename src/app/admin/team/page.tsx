import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/modules/auth/auth.service";
import InviteForm from "./invite-form";

export const metadata: Metadata = { title: "Equipe | Actions Friends" };
export const dynamic = "force-dynamic";

export default async function AdminTeamPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");
  if (admin.role !== "owner") redirect("/admin");

  return (
    <main className="admin-shell">
      <aside className="sidebar">
        <Link className="sidebar-brand" href="/admin">
          <span className="brand-mark brand-mark-small">AF</span>
          <span>Actions Friends</span>
        </Link>
        <p className="sidebar-label">MENU PRINCIPAL</p>
        <Link className="nav-link" href="/admin">Visão geral</Link>
        <Link className="nav-link" href="/admin/actions">Ações</Link>
        <Link className="nav-link nav-link-active" href="/admin/team">Equipe</Link>
        <div className="sidebar-bottom">
          <div className="profile-avatar">{admin.name.slice(0, 1).toUpperCase()}</div>
          <div className="profile-copy">
            <strong>{admin.name}</strong>
            <span>Owner</span>
          </div>
          <form action="/api/admin/auth/logout" method="post">
            <button className="logout-button" type="submit">Sair</button>
          </form>
        </div>
      </aside>
      <section className="dashboard-content">
        <header className="dashboard-header">
          <div>
            <p className="eyebrow">ADMINISTRAÇÃO</p>
            <h1>Equipe</h1>
          </div>
          <Link className="secondary-link-button" href="/admin">Voltar ao painel</Link>
        </header>
        <section className="next-step-panel">
          <div>
            <p className="eyebrow">CONVITES DE ACESSO</p>
            <h2>Convide alguém para administrar</h2>
            <p>O convite expira em 48 horas e só pode ser usado uma vez. A pessoa define a própria senha.</p>
          </div>
        </section>
        <InviteForm />
      </section>
    </main>
  );
}
