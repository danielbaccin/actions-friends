import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { and, count, eq, sql, sum } from "drizzle-orm";
import { db } from "@/db/client";
import { actionNumbers, actions, sales } from "@/db/schema";
import { getCurrentAdmin } from "@/modules/auth/auth.service";

export const metadata: Metadata = { title: "Detalhes da ação | Actions Friends" };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ actionId: string }> };

const statusLabels = {
  draft: "Rascunho",
  active: "Ativa",
  closed: "Encerrada",
  cancelled: "Cancelada",
};

export default async function AdminActionDetailPage({ params }: Props) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");

  const { actionId } = await params;
  const [action] = await db.select().from(actions).where(eq(actions.id, actionId)).limit(1);
  if (!action) notFound();

  const [[numberStats], [salesStats]] = await Promise.all([
    db.select({
      total: count(),
      sold: sql<number>`count(*) FILTER (WHERE ${actionNumbers.status} = 'sold')`.mapWith(Number),
      available: sql<number>`count(*) FILTER (WHERE ${actionNumbers.status} = 'available')`.mapWith(Number),
      blocked: sql<number>`count(*) FILTER (WHERE ${actionNumbers.status} = 'blocked')`.mapWith(Number),
    }).from(actionNumbers).where(eq(actionNumbers.actionId, action.id)),
    db.select({
      confirmedSales: count(),
      confirmedTotal: sum(sales.totalAmount),
    }).from(sales).where(and(eq(sales.actionId, action.id), eq(sales.status, "confirmed"))),
  ]);

  const total = Number(numberStats.total);
  const sold = Number(numberStats.sold);
  const available = Number(numberStats.available);
  const blocked = Number(numberStats.blocked);
  const soldPercent = total > 0 ? Math.min(100, Math.round((sold / total) * 100)) : 0;
  const confirmedTotal = Number(salesStats.confirmedTotal ?? 0);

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
            <Link className="nav-link nav-link-active" href="/admin/actions">Ações</Link>
            {admin.role === "owner" && <Link className="nav-link" href="/admin/team">Equipe</Link>}
          </nav>
        </details>
        <p className="sidebar-label">MENU PRINCIPAL</p>
        <Link className="nav-link" href="/admin">Visão geral</Link>
        <Link className="nav-link nav-link-active" href="/admin/actions">Ações</Link>
        {admin.role === "owner" && <Link className="nav-link" href="/admin/team">Equipe</Link>}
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
            <p className="eyebrow">GESTÃO DE AÇÕES</p>
            <h1>Detalhes da ação</h1>
          </div>
          <Link className="secondary-link-button" href="/admin/actions">Voltar para ações</Link>
        </header>

        <section className="action-detail-heading">
          <div>
            <div className="action-card-top">
              <span className={`status-pill status-${action.status}`}>{statusLabels[action.status]}</span>
              <span className="action-number-range">Números {action.startNumber}–{action.endNumber}</span>
            </div>
            <h2>{action.name}</h2>
            <p>{action.prizeDescription}</p>
          </div>
          <div className="action-detail-actions">
            {(action.status === "draft" || action.status === "active") && (
              <Link className="primary-link-button" href={`/admin/actions/${action.id}/edit`}>Editar ação</Link>
            )}
            {(action.status === "active" || action.status === "closed") && (
              <a className="secondary-link-button" href={`/a/${action.slug}`} target="_blank" rel="noreferrer">Página pública ↗</a>
            )}
            <Link className="secondary-link-button" href={`/admin/sales?actionId=${action.id}`}>Consultar vendas</Link>
          </div>
        </section>

        <section className="action-detail-progress">
          <div className="dashboard-section-heading">
            <div>
              <p className="eyebrow">ACOMPANHAMENTO</p>
              <h2>Disponibilidade dos números</h2>
              <p>Acompanhe os números vendidos e disponíveis nesta ação.</p>
            </div>
          </div>
          <div className="action-detail-progress-summary">
            <strong>{sold} de {total}</strong>
            <span>{soldPercent}% vendidos</span>
          </div>
          <div className="public-progress-track action-detail-progress-track" role="progressbar" aria-label="Números vendidos" aria-valuemin={0} aria-valuemax={total} aria-valuenow={sold}>
            <div className="public-progress-value" style={{ width: `${soldPercent}%` }} />
          </div>
          <div className="action-detail-counts">
            <span><strong>{available}</strong> disponíveis</span>
            <span><strong>{sold}</strong> vendidos</span>
            {blocked > 0 && <span><strong>{blocked}</strong> bloqueados</span>}
          </div>
        </section>

        <section className="action-detail-metrics">
          <article className="metric-card">
            <span className="metric-label">Total de números</span>
            <strong>{total}</strong>
            <span className="metric-hint">Números cadastrados nesta ação</span>
          </article>
          <article className="metric-card">
            <span className="metric-label">Vendas confirmadas</span>
            <strong>{Number(salesStats.confirmedSales)}</strong>
            <span className="metric-hint">Transações confirmadas</span>
          </article>
          <article className="metric-card">
            <span className="metric-label">Valor confirmado</span>
            <strong>{confirmedTotal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong>
            <span className="metric-hint">Total recebido nesta ação</span>
          </article>
        </section>

        <section className="action-detail-info">
          <div>
            <span>Valor por número</span>
            <strong>{Number(action.unitPrice).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong>
          </div>
          <div>
            <span>Data do sorteio</span>
            <strong>{action.drawDate ? action.drawDate.toLocaleDateString("pt-BR") : "Não definida"}</strong>
          </div>
          <div>
            <span>Identificador público</span>
            <strong>/{action.slug}</strong>
          </div>
        </section>
      </section>
    </main>
  );
}
