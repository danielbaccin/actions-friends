import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/modules/auth/auth.service";
import { listAdminActions } from "@/modules/actions/actions.admin.repository";
import ActionsList from "./actions-list";

export const metadata: Metadata = { title: "Ações | Actions Friends" };
export const dynamic = "force-dynamic";

export default async function AdminActionsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");

  const actions = await listAdminActions();

  return (
    <main className="admin-shell">
      <aside className="sidebar">
        <a className="sidebar-brand" href="/admin">
          <span className="brand-mark brand-mark-small">AF</span>
          <span>Actions Friends</span>
        </a>
        <details className="mobile-sidebar-menu">
          <summary><span className="mobile-menu-icon" aria-hidden="true">☰</span> Menu</summary>
          <nav aria-label="Navegação principal">
            <a className="nav-link" href="/admin">Visão geral</a>
            <a className="nav-link" href="/admin/actions">Ações</a>
            {admin.role === "owner" && <a className="nav-link" href="/admin/team">Equipe</a>}
          </nav>
        </details>
        <p className="sidebar-label">MENU PRINCIPAL</p>
        <a className="nav-link" href="/admin">Visão geral</a>
        <a className="nav-link nav-link-active" href="/admin/actions">Ações</a>
        {admin.role === "owner" && <a className="nav-link" href="/admin/team">Equipe</a>}
        <a className="nav-link nav-link-disabled" href="#vendas" aria-disabled="true">Vendas <span>Em breve</span></a>
        <div className="sidebar-bottom">
          <div className="profile-avatar">{admin.name.slice(0, 1).toUpperCase()}</div>
          <div className="profile-copy">
            <strong>{admin.name}</strong>
            <span>{admin.role === "owner" ? "Owner" : "Administrador"}</span>
          </div>
          <form action="/api/admin/auth/logout" method="post">
            <button className="logout-button" type="submit">Sair</button>
          </form>
        </div>
      </aside>
      <section className="dashboard-content">
        <header className="dashboard-header">
          <div>
            <p className="eyebrow">GESTÃO</p>
            <h1>Ações</h1>
          </div>
          <a className="primary-link-button" href="/admin/actions/new">+ Nova ação</a>
        </header>
        <ActionsList isOwner={admin.role === "owner"} initialActions={actions.map((action) => ({
          ...action,
          createdAt: action.createdAt.toISOString(),
          drawDate: action.drawDate?.toISOString() ?? null,
        }))} />
      </section>
    </main>
  );
}
