import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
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

  const requestHeaders = await headers();
  const forwardedHost = requestHeaders.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || requestHeaders.get("host");
  const forwardedProtocol = requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProtocol || (host?.startsWith("localhost") ? "http" : "https");
  const publicOrigin = process.env.NEXT_PUBLIC_APP_URL || (host ? `${protocol}://${host}` : "");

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
            <div className="action-detail-title-row">
              <h2>{action.name}</h2>
              {(action.status === "active" || action.status === "closed") && (
                <a
                  className="action-share-whatsapp"
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Confira a ação "${action.name}" no Actions Friends: ${new URL(
                      `/a/${action.slug}`,
                      publicOrigin,
                    ).toString()}`,
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Compartilhar a ação ${action.name} pelo WhatsApp`}
                  title="Compartilhar no WhatsApp"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.08 0C5.5 0 .15 5.35.15 11.93c0 2.1.55 4.15 1.6 5.96L.05 24l6.26-1.64a11.9 11.9 0 0 0 5.76 1.47h.01c6.58 0 11.93-5.35 11.93-11.93 0-3.19-1.24-6.19-3.49-8.42ZM12.08 21.8h-.01a9.88 9.88 0 0 1-5.03-1.37l-.36-.21-3.72.98.99-3.63-.24-.37a9.88 9.88 0 0 1-1.52-5.27c0-5.46 4.44-9.9 9.9-9.9 2.65 0 5.14 1.03 7.01 2.9a9.84 9.84 0 0 1 2.9 7.01c0 5.46-4.44 9.9-9.92 9.9Zm5.43-7.41c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.49s1.07 2.89 1.22 3.09c.15.2 2.1 3.2 5.09 4.49.71.31 1.27.5 1.7.64.71.23 1.36.2 1.87.12.57-.08 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.13-.27-.2-.57-.35Z" />
                  </svg>
                </a>
              )}
            </div>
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
