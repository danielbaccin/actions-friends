"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

type ActionItem = {
  id: string;
  slug: string;
  name: string;
  prizeDescription: string;
  startNumber: number;
  endNumber: number;
  unitPrice: string;
  status: "draft" | "active" | "closed" | "cancelled";
  drawDate: string | null;
  createdAt: string;
  numberCount: number;
  confirmedTotal: number;
};

const statusLabels = {
  draft: "Rascunho",
  active: "Ativa",
  closed: "Encerrada",
  cancelled: "Cancelada",
};

export default function ActionsList({ initialActions, isOwner }: { initialActions: ActionItem[]; isOwner: boolean }) {
  const [actions, setActions] = useState(initialActions);
  const [filter, setFilter] = useState("all");
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const filtered = useMemo(
    () => filter === "all" ? actions : actions.filter((item) => item.status === filter),
    [filter, actions],
  );

  async function publishAction(action: ActionItem) {
    const confirmed = window.confirm(
      `Publicar "${action.name}"? A página ficará acessível publicamente para quem tiver o link.`,
    );
    if (!confirmed) return;

    setPublishingId(action.id);
    setErrors((current) => ({ ...current, [action.id]: "" }));
    try {
      const response = await fetch(`/api/admin/actions/${action.id}/publish`, {
        method: "POST",
        credentials: "same-origin",
      });
      const result = await response.json();
      if (!response.ok) {
        setErrors((current) => ({ ...current, [action.id]: result.error || "Não foi possível publicar a ação." }));
        return;
      }
      setActions((current) => current.map((item) =>
        item.id === action.id ? { ...item, status: "active" } : item,
      ));
    } catch {
      setErrors((current) => ({ ...current, [action.id]: "Não foi possível conectar ao servidor." }));
    } finally {
      setPublishingId(null);
    }
  }

  async function deleteAction(action: ActionItem) {
    if (!window.confirm(`Excluir "${action.name}" e todos os seus dados? As vendas, números, resultados e registros de auditoria desta ação também serão apagados permanentemente. Essa operação não pode ser desfeita.`)) return;
    setDeletingId(action.id);
    setErrors((current) => ({ ...current, [action.id]: "" }));
    try {
      const response = await fetch(`/api/admin/actions/${action.id}`, {
        method: "DELETE", credentials: "same-origin",
      });
      const result = await response.json();
      if (!response.ok) {
        setErrors((current) => ({ ...current, [action.id]: result.error || "Não foi possível excluir a ação." }));
        return;
      }
      setActions((current) => current.filter((item) => item.id !== action.id));
    } catch {
      setErrors((current) => ({ ...current, [action.id]: "Não foi possível conectar ao servidor." }));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <>
      <div className="actions-toolbar">
        <div>
          <h2>Suas ações</h2>
          <p>{actions.length} {actions.length === 1 ? "ação cadastrada" : "ações cadastradas"}</p>
        </div>
        <select aria-label="Filtrar ações" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="all">Todas as situações</option>
          <option value="draft">Rascunhos</option>
          <option value="active">Ativas</option>
          <option value="closed">Encerradas</option>
          <option value="cancelled">Canceladas</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">AF</div>
          <h2>{actions.length === 0 ? "Sua primeira ação começa aqui" : "Nenhuma ação encontrada"}</h2>
          <p>{actions.length === 0
            ? "Cadastre uma ação para configurar o prêmio, os números e as informações de pagamento."
            : "Não há ações com essa situação."}</p>
          {actions.length === 0 && <Link className="primary-link-button" href="/admin/actions/new">Criar primeira ação</Link>}
        </div>
      ) : (
        <div className="actions-grid">
          {filtered.map((action) => (
            <article className="action-card" key={action.id}>
              <div className="action-card-top">
                <span className={`status-pill status-${action.status}`}>{statusLabels[action.status]}</span>
                <span className="action-number-range">{action.startNumber}–{action.endNumber}</span>
              </div>
              <h3><Link className="action-card-detail-link" href={`/admin/actions/${action.id}`}>{action.name}</Link></h3>
              <p className="action-prize">{action.prizeDescription}</p>
              <div className="action-card-meta action-card-financial">
                <span>{action.numberCount} números gerados</span>
                <strong>{Number(action.unitPrice).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} / número</strong>
                <div><small>Total confirmado</small><strong>{action.confirmedTotal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong></div>
              </div>
              {errors[action.id] && <p className="form-error" role="alert">{errors[action.id]}</p>}
              <div className="action-card-footer">
                <span>/{action.slug}</span>
              </div>
              <nav className="action-card-menu" aria-label={`Opções da ação ${action.name}`}>
                {(action.status === "draft" || action.status === "active") && (
                  <a href={`/admin/actions/${action.id}/edit`}>Editar</a>
                )}
                {action.status === "draft" && (
                  <button type="button" onClick={() => publishAction(action)} disabled={publishingId === action.id}>
                    {publishingId === action.id ? "Publicando..." : "Publicar"}
                  </button>
                )}
                {action.status === "active" && isOwner && <a href={`/admin/actions/${action.id}/historical-import`}>Importar histórico</a>}
                {(action.status === "active" || action.status === "closed") && <a href={`/a/${action.slug}`} target="_blank" rel="noreferrer">Página pública ↗</a>}
                <a href={`/admin/sales?actionId=${action.id}`}>Vendas</a>
                {isOwner && <button className="action-card-delete" type="button" onClick={() => deleteAction(action)} disabled={deletingId === action.id}>{deletingId === action.id ? "Excluindo..." : "Excluir"}</button>}
              </nav>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
