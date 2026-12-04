import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { actions } from "@/db/schema";
import { getCurrentAdmin } from "@/modules/auth/auth.service";
import HistoricalImportForm from "./historical-import-form";

export const metadata: Metadata = { title: "Importar registros históricos | Actions Friends" };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ actionId: string }> };

export default async function HistoricalImportPage({ params }: Props) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");
  if (admin.role !== "owner") redirect("/admin/actions");

  const { actionId } = await params;
  const [action] = await db.select({
    id: actions.id, name: actions.name, status: actions.status,
    startNumber: actions.startNumber, endNumber: actions.endNumber,
    unitPrice: actions.unitPrice,
  }).from(actions).where(eq(actions.id, actionId)).limit(1);
  if (!action) notFound();
  if (action.status !== "active") redirect("/admin/actions");

  return (
    <main className="admin-shell">
      <aside className="sidebar">
        <Link className="sidebar-brand" href="/admin"><span className="brand-mark brand-mark-small">AF</span><span>Actions Friends</span></Link>
        <p className="sidebar-label">MENU PRINCIPAL</p>
        <Link className="nav-link" href="/admin">Visão geral</Link>
        <Link className="nav-link nav-link-active" href="/admin/actions">Ações</Link>
        <Link className="nav-link" href="/admin/team">Equipe</Link>
        <div className="sidebar-bottom"><div className="profile-avatar">{admin.name.slice(0,1).toUpperCase()}</div><div className="profile-copy"><strong>{admin.name}</strong><span>Owner</span></div></div>
      </aside>
      <section className="dashboard-content">
        <header className="dashboard-header">
          <div><p className="eyebrow">ACESSO EXCLUSIVO DO OWNER</p><h1>Importar registros históricos</h1><p>{action.name}</p></div>
          <Link className="secondary-link-button" href="/admin/actions">Voltar</Link>
        </header>
        <HistoricalImportForm action={action} />
      </section>
    </main>
  );
}
