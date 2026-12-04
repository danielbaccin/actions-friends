"use client";

import Link from "next/link";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type InitialAction = {
  id: string; name: string; description: string; prizeDescription: string;
  imageUrl: string; startNumber: number; endNumber: number; unitPrice: string;
  pixKey: string; pixHolderName: string; drawDate: string | null; notes: string;
  status: "draft" | "active" | "closed" | "cancelled";
};

function toLocalDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export default function ActionForm({ initialAction }: { initialAction?: InitialAction }) {
  const isEditing = Boolean(initialAction);
  const isDraft = !initialAction || initialAction.status === "draft";
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [values, setValues] = useState({
    name: initialAction?.name ?? "",
    description: initialAction?.description ?? "",
    prizeDescription: initialAction?.prizeDescription ?? "",
    imageUrl: initialAction?.imageUrl ?? "",
    startNumber: String(initialAction?.startNumber ?? 1),
    endNumber: String(initialAction?.endNumber ?? 100),
    unitPrice: (initialAction?.unitPrice ?? "10.00").replace(".", ","),
    pixKey: initialAction?.pixKey ?? "",
    pixHolderName: initialAction?.pixHolderName ?? "",
    drawDate: toLocalDateTime(initialAction?.drawDate ?? null),
    notes: initialAction?.notes ?? "",
    status: "draft",
  });

  function update(field: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    const unitPrice = Number(values.unitPrice.replace(",", "."));
    const payload = {
      ...values,
      startNumber: Number(values.startNumber),
      endNumber: Number(values.endNumber),
      unitPrice,
      drawDate: values.drawDate ? new Date(values.drawDate).toISOString() : null,
      imageUrl: values.imageUrl || null,
    };

    try {
      const response = await fetch(
        isEditing ? "/api/admin/actions/" + initialAction!.id : "/api/admin/actions",
        {
        method: isEditing ? "PUT" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Não foi possível cadastrar a ação.");
        return;
      }
      router.push("/admin/actions");
      router.refresh();
    } catch {
      setError("Não foi possível conectar ao servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="action-form" onSubmit={handleSubmit}>
      <section className="form-section">
        <div className="form-section-heading"><span>01</span><div><h2>Informações da ação</h2><p>Identifique a campanha e apresente o prêmio.</p></div></div>
        <div className="form-grid">
          <label className="field-full">Nome da ação *<input required maxLength={160} value={values.name} onChange={(e) => update("name", e.target.value)} placeholder="Ex.: Ação entre amigos de Natal"/></label>
          <label>Descrição<textarea rows={3} maxLength={5000} value={values.description} onChange={(e) => update("description", e.target.value)} placeholder="Conte um pouco sobre a ação"/></label>
          <label>Descrição do prêmio *<textarea required rows={3} maxLength={2000} value={values.prizeDescription} onChange={(e) => update("prizeDescription", e.target.value)} placeholder="Ex.: Uma bicicleta aro 29"/></label>
          <label className="field-full">URL da imagem do prêmio<input type="url" maxLength={2048} value={values.imageUrl} onChange={(e) => update("imageUrl", e.target.value)} placeholder="https://..."/></label>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-heading"><span>02</span><div><h2>Números e valores</h2><p>Defina a faixa de números e o preço de cada participação.</p></div></div>
        <div className="form-grid form-grid-three">
          <label>Número inicial *<input disabled={!isDraft} required type="number" min="0" step="1" value={values.startNumber} onChange={(e) => update("startNumber", e.target.value)}/></label>
          <label>Número final *<input disabled={!isDraft} required type="number" min="0" step="1" value={values.endNumber} onChange={(e) => update("endNumber", e.target.value)}/></label>
          <label>Valor por número (R$) *<input disabled={!isDraft} required inputMode="decimal" value={values.unitPrice} onChange={(e) => update("unitPrice", e.target.value)} placeholder="10,00"/></label>
        </div>
        <p className="form-calculation">Quantidade: {Math.max(0, Number(values.endNumber) - Number(values.startNumber) + 1).toLocaleString("pt-BR")} números · Total potencial: {(Math.max(0, Number(values.endNumber) - Number(values.startNumber) + 1) * Math.max(0, Number(values.unitPrice.replace(",", ".")) || 0)).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
      </section>

      <section className="form-section">
        <div className="form-section-heading"><span>03</span><div><h2>Pagamento e sorteio</h2><p>Informe como os participantes poderão pagar e quando será o sorteio.</p></div></div>
        <div className="form-grid">
          <label>Chave PIX<input maxLength={500} value={values.pixKey} onChange={(e) => update("pixKey", e.target.value)} placeholder="CPF, e-mail, telefone ou chave aleatória"/></label>
          <label>Nome do titular do PIX<input maxLength={160} value={values.pixHolderName} onChange={(e) => update("pixHolderName", e.target.value)} placeholder="Nome do titular"/></label>
          <label>Data prevista do sorteio<input type="datetime-local" value={values.drawDate} onChange={(e) => update("drawDate", e.target.value)}/></label>
          {!isEditing && <label>Status inicial<select value={values.status} onChange={(e) => update("status", e.target.value)}><option value="draft">Rascunho (não aparece publicamente)</option><option value="active">Ativa (publicada)</option></select></label>}
          <label className="field-full">Observações<textarea rows={3} maxLength={5000} value={values.notes} onChange={(e) => update("notes", e.target.value)} placeholder="Regras, orientações ou informações adicionais"/></label>
        </div>
      </section>

      {!isDraft && <p className="form-calculation">Ação ativa: a faixa de números e o preço estão bloqueados para preservar as vendas existentes. As demais informações podem ser atualizadas.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions"><Link className="secondary-link-button" href="/admin/actions">Cancelar</Link><button className="primary-link-button" type="submit" disabled={loading}>{loading ? "Salvando..." : isEditing ? "Salvar alterações" : "Salvar ação"}</button></div>
      <p className="form-footnote">{isEditing ? "As alterações serão registradas no histórico da ação." : "Ao salvar, o sistema gera automaticamente todos os números da faixa informada. A criação de uma ação ativa a torna visível na consulta pública."}</p>
    </form>
  );
}
