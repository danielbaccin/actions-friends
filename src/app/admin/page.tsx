import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { and, count, eq, sum } from "drizzle-orm";
import { db } from "@/db/client";
import { actions, sales } from "@/db/schema";
import { getCurrentAdmin } from "@/modules/auth/auth.service";
import LogoutButton from "./logout-button";

export const metadata: Metadata = { title: "Dashboard | Actions Friends" };
export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");

  const [[{ totalActions }], [{ activeActions }], [{ confirmedSales }], [{ revenue }], activeActionRevenue] =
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
    ]);

  const maxRevenue = Math.max(1, ...activeActionRevenue.map((item) => Number(item.revenue ?? 0)));
  const firstName = admin.name.split(" ")[0];

  return (
    <main className="admin-shell">
      <aside className="sidebar">
        <a className="sidebar-brand" href="/admin"><span className="brand-mark brand-mark-small">AF</span><span>Actions Friends</span></a>
        <details className="mobile-sidebar-menu">
          <summary><span className="mobile-menu-icon" aria-hidden="true">☰</span> Menu</summary>
          <nav aria-label="Navegação principal">
            <a className="nav-link" href="/admin">Visão geral</a>
            <a className="nav-link" href="/admin/actions">Ações</a>
            {admin.role === "owner" && <a className="nav-link" href="/admin/team">Equipe</a>}
          </nav>
        </details>
        <p className="sidebar-label">MENU PRINCIPAL</p>
        <a className="nav-link nav-link-active" href="/admin">Visão geral</a>
        <a className="nav-link" href="/admin/actions">Ações</a>
        {admin.role === "owner" && <a className="nav-link" href="/admin/team">Equipe</a>}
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
            <div><p className="eyebrow">ACOMPANHAMENTO</p><h2>Desempenho das ações ativas</h2><p>Valor de pagamentos confirmados por ação</p></div>
            <a href="/admin/actions">Ver ações</a>
          </div>
          {activeActionRevenue.length === 0 ? (
            <div className="dashboard-chart-empty">Quando houver ações ativas, o desempenho aparecerá aqui.</div>
          ) : (
            <div className="action-revenue-chart">
              {activeActionRevenue.map((item) => {
                const value = Number(item.revenue ?? 0);
                return <div className="action-revenue-row" key={item.id}>
                  <div className="action-revenue-label"><strong>{item.name}</strong><span>{value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</span></div>
                  <div className="action-revenue-track"><div className="action-revenue-bar" style={{ width: `${(value / maxRevenue) * 100}%` }} /></div>
                </div>;
              })}
            </div>
          )}
        </section>
      </section>
    </main>
  );
}
