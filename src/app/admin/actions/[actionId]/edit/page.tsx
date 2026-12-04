import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { actions } from "@/db/schema";
import { getCurrentAdmin } from "@/modules/auth/auth.service";
import ActionForm from "../../new/action-form";

export const metadata: Metadata = { title: "Editar ação | Actions Friends" };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ actionId: string }> };

export default async function EditActionPage({ params }: Props) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");

  const { actionId } = await params;
  const [action] = await db.select().from(actions).where(eq(actions.id, actionId)).limit(1);
  if (!action) notFound();
  if (action.status !== "draft" && action.status !== "active") redirect("/admin/actions");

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
        {admin.role === "owner" && <Link className="nav-link" href="/admin/team">Equipe</Link>}
        <div className="sidebar-bottom">
          <div className="profile-avatar">{admin.name.slice(0, 1).toUpperCase()}</div>
          <div className="profile-copy"><strong>{admin.name}</strong><span>{admin.role === "owner" ? "Owner" : "Administrador"}</span></div>
        </div>
      </aside>
      <section className="dashboard-content">
        <header className="dashboard-header">
          <div><p className="eyebrow">GESTÃO DE AÇÕES</p><h1>Editar ação</h1></div>
          <Link className="secondary-link-button" href="/admin/actions">Voltar para ações</Link>
        </header>
        <ActionForm initialAction={{
          id: action.id,
          name: action.name,
          description: action.description ?? "",
          prizeDescription: action.prizeDescription,
          imageUrl: action.imageUrl ?? "",
          startNumber: action.startNumber,
          endNumber: action.endNumber,
          unitPrice: action.unitPrice,
          pixKey: action.pixKey ?? "",
          pixHolderName: action.pixHolderName ?? "",
          drawDate: action.drawDate?.toISOString() ?? null,
          notes: action.notes ?? "",
          status: action.status,
        }} />
      </section>
    </main>
  );
}
