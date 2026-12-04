import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { actionResults, actions, participants } from "@/db/schema";
import { getCurrentAdmin } from "@/modules/auth/auth.service";
import { listActionSales } from "@/modules/sales/sales.repository";
import SalesWorkspace from "./sales-workspace";

export const metadata: Metadata = { title: "Vendas | Actions Friends" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ actionId?: string }> };

export default async function AdminSalesPage({ searchParams }: Props) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");

  const { actionId } = await searchParams;
  if (!actionId) redirect("/admin/actions");

  const [action] = await db.select({
    id: actions.id, name: actions.name, slug: actions.slug,
    status: actions.status, unitPrice: actions.unitPrice,
    startNumber: actions.startNumber, endNumber: actions.endNumber,
  }).from(actions).where(eq(actions.id, actionId)).limit(1);
  if (!action) notFound();

  const [sales, resultRows] = await Promise.all([
    listActionSales(action.id),
    db.select({
      winningNumber: actionResults.winningNumber,
      winnerName: participants.name,
      drawDate: actionResults.drawDate,
      drawReference: actionResults.drawReference,
      notes: actionResults.notes,
    }).from(actionResults)
      .innerJoin(participants, eq(actionResults.winnerParticipantId, participants.id))
      .where(eq(actionResults.actionId, action.id)).limit(1),
  ]);
  const result = resultRows[0] ? {
    ...resultRows[0],
    drawDate: resultRows[0].drawDate.toISOString(),
  } : null;

  return (
    <main className="admin-shell">
      <aside className="sidebar">
        <Link className="sidebar-brand" href="/admin"><span className="brand-mark brand-mark-small">AF</span><span>Actions Friends</span></Link>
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
        <div className="sidebar-bottom">
          <div className="profile-avatar">{admin.name.slice(0, 1).toUpperCase()}</div>
          <div className="profile-copy"><strong>{admin.name}</strong><span>{admin.role === "owner" ? "Owner" : "Administrador"}</span></div>
        </div>
      </aside>
      <section className="dashboard-content">
        <header className="dashboard-header">
          <div><p className="eyebrow">OPERAÇÃO DA AÇÃO</p><h1>Vendas</h1></div>
          <Link className="secondary-link-button" href="/admin/actions">Voltar para ações</Link>
        </header>
        <SalesWorkspace
          action={action}
          isOwner={admin.role === "owner"}
          initialSales={sales.map((sale) => ({...sale, createdAt: sale.createdAt.toISOString()}))}
          initialResult={result}
        />
      </section>
    </main>
  );
}
