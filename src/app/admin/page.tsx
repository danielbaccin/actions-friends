import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { and, count, eq, sql, sum } from "drizzle-orm";
import { db } from "@/db/client";
import { actionNumbers, actions, sales } from "@/db/schema";
import { getCurrentAdmin } from "@/modules/auth/auth.service";
import LogoutButton from "./logout-button";

export const metadata: Metadata = { title: "Dashboard | Actions Friends" };
export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");

  const [[{ totalActions }], [{ activeActions }], [{ confirmedSales }], [{ revenue }], activeActionRevenue, activeActionProgress] =
    await Promise.all([
      db.select({ totalActions: count() }).from(actions),
      db.select({ activeActions: count() }).from(actions).where(eq(actions.status, "active")),
      db.select({ confirmedSales: count() }).from(sales)
        .innerJoin(actions, eq(sales.actionId, actions.id))
        .where(and(eq(sales.status, "confirmed"), eq(actions.status, "active"))),
      db.select({ revenue: sum(sales.totalAmount) }).from(sales)
        .innerJoin(actions, eq(sales.actionId, actions.id))
        .where(and(eq(sales.status, "confirmed"), eq(actions.status, "active"))),
      db.select({
        id: actions.id, name: actions.name,
        revenue: sum(sales.totalAmount),
      }).from(actions)
        .leftJoin(sales, and(eq(sales.actionId, actions.id), eq(sales.status, "confirmed")))
        .where(eq(actions.status, "active"))
        .groupBy(actions.id, actions.name)
        .orderBy(actions.name),
      db.select({
        id: actions.id,
        name: actions.name,
        total: count(actionNumbers.id),
        sold: sql<number>`count(${actionNumbers.id}) FILTER (WHERE ${actionNumbers.status} = 'sold')`.mapWith(Number),
        available: sql<number>`count(${actionNumbers.id}) FILTER (WHERE ${actionNumbers.status} = 'available')`.mapWith(Number),
      }).from(actions)
        .leftJoin(actionNumbers, eq(actionNumbers.actionId, actions.id))
        .where(eq(actions.status, "active"))
        .groupBy(actions.id, actions.name)
        .orderBy(actions.name),
    ]);

  const firstName = admin.name.split(" ")[0];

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
        <Link className="nav-link nav-link-active" href="/admin">Visão geral</Link>
        <Link className="nav-link" href="/admin/actions">Ações</Link>
        {admin.role === "owner" && <Link className="nav-link" href="/admin/team">Equipe</Link>}
        <a className="nav-link nav-link-disabled" href="#vendas" aria-disabled="true">Vendas <span>Em breve</span></a>
        <div className="sidebar-bottom">
          <div className="profile-avatar">{admin.name.slice(0, 1).toUpperCase()}</div>
          <div className="profile-copy"><strong>{admin.name}</strong><span>{admin.role === "owner" ? "Owner" : "Administrador"}</span></div>
          <LogoutButton />
        </div>
      </aside>

      <section className="dashboard-content">
        <header className="dashboard-header">
          <div><p className="eyebrow">PAINEL ADMINISTRATIVO</p><h1>Visão geral</h1></div>
          <div className="header-user"><span>Olá, {firstName}</span><span className="profile-avatar">{admin.name.slice(0, 1).toUpperCase()}</span></div>
        </header>

        <section className="welcome-panel">
          <div>
            <p className="welcome-kicker">KENUIWORKS · ACTIONS FRIENDS</p>
            <h2>Bem-vindo, {firstName}!</h2>
            <p>Acompanhe o desempenho das suas ações em andamento.</p>
          </div>
          <div className="welcome-decoration" aria-hidden="true">AF</div>
        </section>

        <section className="metrics-grid" aria-label="Indicadores gerais">
          <article className="metric-card"><span className="metric-label">Total de ações</span><strong>{totalActions}</strong><span className="metric-hint">Ações cadastradas</span></article>
          <article className="metric-card"><span className="metric-label">Ações ativas</span><strong>{activeActions}</strong><span className="metric-hint">Disponíveis para participação</span></article>
          <article className="metric-card"><span className="metric-label">Vendas confirmadas</span><strong>{confirmedSales}</strong><span className="metric-hint">Somente ações ativas</span></article>
          <article className="metric-card"><span className="metric-label">Valor confirmado</span><strong>{Number(revenue ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong><span className="metric-hint">Somente ações ativas</span></article>
        </section>

        <section className="dashboard-performance">
          <div className="dashboard-section-heading">
            <div><p className="eyebrow">ACOMPANHAMENTO</p><h2>Progresso das ações ativas</h2><p>Números vendidos e disponíveis por ação</p></div>
            <Link href="/admin/actions">Ver ações</Link>
          </div>
          {activeActionProgress.length === 0 ? (
            <div className="dashboard-chart-empty">Quando houver ações ativas, o acompanhamento aparecerá aqui.</div>
          ) : (
            <div className="action-progress-chart">
              {activeActionProgress.map((item) => {
                const total = Number(item.total);
                const sold = Number(item.sold);
                const available = Number(item.available);
                const soldPercent = total > 0 ? Math.min(100, Math.round((sold / total) * 100)) : 0;
                const revenueValue = Number(activeActionRevenue.find((revenueItem) => revenueItem.id === item.id)?.revenue ?? 0);
                return (
                  <div className="action-progress-row" key={item.id}>
                    <div className="action-progress-heading">
                      <strong>{item.name}</strong>
                      <span>{sold} de {total} <b>{soldPercent}% vendidos</b></span>
                    </div>
                    <div className="public-progress-track" role="progressbar" aria-label={`Números vendidos da ação ${item.name}`} aria-valuemin={0} aria-valuemax={total} aria-valuenow={sold}>
                      <div className="public-progress-value" style={{ width: `${soldPercent}%` }} />
                    </div>
                    <div className="action-progress-stats">
                      <span><strong>{available}</strong> disponíveis</span>
                      <span><strong>{sold}</strong> vendidos</span>
                      <span>Confirmado: <strong>{revenueValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </section>
    </main>
  );
}
