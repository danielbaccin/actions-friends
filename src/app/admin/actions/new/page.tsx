import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/modules/auth/auth.service";
import ActionForm from "./action-form";

export const metadata: Metadata = { title: "Nova ação | Actions Friends" };
export const dynamic = "force-dynamic";

export default async function NewActionPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");

  return (
    <main className="admin-shell">
      <aside className="sidebar">
        <Link className="sidebar-brand" href="/admin">
          <span className="brand-mark brand-mark-small">AF</span>
          <span>Actions Friends</span>
        </Link>
        <details className="mobile-sidebar-menu">
          <summary><span className="mobile-menu-icon" aria-hidden="true">☰</span> Menu</summary>
          <nav aria-label="Navegação principal">
            <Link className="nav-link" href="/admin">Visão geral</Link>
            <Link className="nav-link" href="/admin/actions">Ações</Link>
            {admin.role === "owner" && <Link className="nav-link" href="/admin/team">Equipe</Link>}
          </nav>
        </details>
        <p className="sidebar-label">MENU PRINCIPAL</p>
        <Link className="nav-link" href="/admin">Visão geral</Link>
        <Link className="nav-link nav-link-active" href="/admin/actions">Ações</Link>
        <a className="nav-link nav-link-disabled" href="#vendas" aria-disabled="true">Vendas <span>Em breve</span></a>
        <div className="sidebar-bottom">
          <div className="profile-avatar">{admin.name.slice(0, 1).toUpperCase()}</div>
          <div className="profile-copy">
            <strong>{admin.name}</strong>
            <span>{admin.role === "owner" ? "Owner" : "Administrador"}</span>
          </div>
        </div>
      </aside>
      <section className="dashboard-content">
        <header className="dashboard-header">
          <div>
            <p className="eyebrow">GESTÃO DE AÇÕES</p>
            <h1>Nova ação</h1>
          </div>
          <Link className="secondary-link-button" href="/admin/actions">Voltar para ações</Link>
        </header>
        <ActionForm />
      </section>
    </main>
  );
}
