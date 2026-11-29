"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type ActionInfo = {
  id: string; name: string; slug: string; status: string;
  unitPrice: string; startNumber: number; endNumber: number;
};
type SaleItem = {
  id: string; quantity: number; totalAmount: string; status: string;
  createdAt: string; participantName: string; participantPhone: string; numbers: number[];
};

export default function SalesWorkspace({ action, initialSales }: { action: ActionInfo; initialSales: SaleItem[] }) {
  const router = useRouter();
  const [sales, setSales] = useState(initialSales);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [paymentReference, setPaymentReference] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [lastSale, setLastSale] = useState<SaleItem | null>(null);

  const total = useMemo(() => Number(action.unitPrice) * Math.max(0, Number(quantity) || 0), [action.unitPrice, quantity]);
  const confirmedTotal = sales.filter((sale) => sale.status === "confirmed")
    .reduce((sum, sale) => sum + Number(sale.totalAmount), 0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true); setError(""); setLastSale(null);
    try {
      const response = await fetch("/api/admin/sales", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actionId: action.id, participantName: name, participantPhone: phone,
          quantity: Number(quantity), paymentReference, notes,
        }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível registrar a venda."); return; }
      const created = result.data;
      const item: SaleItem = {
        id: created.saleId, quantity: created.quantity,
        totalAmount: created.totalAmount, status: "confirmed",
        createdAt: created.confirmedAt, participantName: name,
        participantPhone: phone, numbers: created.numbers,
      };
      setSales((current) => [item, ...current]);
      setLastSale(item);
      setName(""); setPhone(""); setQuantity("1"); setPaymentReference(""); setNotes("");
      router.refresh();
    } catch {
      setError("Não foi possível conectar ao servidor.");
    } finally { setLoading(false); }
  }

  const publicUrl = typeof window !== "undefined" ? `${window.location.origin}/acoes/${action.slug}` : `/acoes/${action.slug}`;
  const message = lastSale
    ? `Olá, ${lastSale.participantName}! Seu pagamento foi confirmado para a ação "${action.name}".\\n\\nSeus números: ${lastSale.numbers.map((n) => String(n).padStart(2, "0")).join(", ")}\\nQuantidade: ${lastSale.quantity}\\nValor: ${Number(lastSale.totalAmount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}\\n\\nObrigado por participar! Boa sorte!\\n${publicUrl}`
    : "";

  async function copyMessage() {
    if (message) await navigator.clipboard.writeText(message);
  }

  return (
    <>
      <div className="sales-action-heading">
        <div><h2>{action.name}</h2><p>Faixa {action.startNumber}–{action.endNumber} · {Number(action.unitPrice).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} por número</p></div>
        <span className={`status-pill status-${action.status}`}>{action.status === "active" ? "Ativa" : action.status}</span>
      </div>
      <div className="sales-summary">
        <article><span>Vendas registradas</span><strong>{sales.length}</strong></article>
        <article><span>Números vendidos</span><strong>{sales.filter((sale) => sale.status === "confirmed").reduce((sum, sale) => sum + sale.quantity, 0)}</strong></article>
        <article><span>Total confirmado</span><strong>{confirmedTotal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong></article>
      </div>
      <div className="sales-layout">
        <form className="action-form sale-entry-form" onSubmit={submit}>
          <div className="form-section-heading"><span>+</span><div><h2>Registrar venda</h2><p>Confirme o recebimento do PIX antes de salvar.</p></div></div>
          <div className="form-grid">
            <label className="field-full">Nome do participante *<input required maxLength={160} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome completo"/></label>
            <label className="field-full">WhatsApp / telefone *<input required type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(85) 99999-9999"/></label>
            <label>Quantidade de números *<input required type="number" min="1" max="10000" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)}/></label>
            <label>Valor total<input readOnly value={total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}/></label>
            <label className="field-full">Referência do pagamento (opcional)<input maxLength={500} value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} placeholder="Identificador ou observação do PIX"/></label>
            <label className="field-full">Observações (opcional)<textarea rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes("notes", e.target.value)}/></label>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-link-button sale-submit" type="submit" disabled={loading || action.status !== "active"}>{loading ? "Registrando..." : "Confirmar pagamento e atribuir números"}</button>
          <p className="form-footnote">A venda e a atribuição dos números são gravadas juntas em uma transação.</p>
        </form>
        <section className="sales-history">
          <div className="sales-history-heading"><div><h2>Vendas da ação</h2><p>Registros mais recentes primeiro</p></div></div>
          {sales.length === 0 ? <div className="empty-state sales-empty"><h2>Nenhuma venda ainda</h2><p>As vendas registradas aparecerão aqui.</p></div> :
            <div className="sales-table-wrap"><table className="sales-table"><thead><tr><th>Participante</th><th>Números</th><th>Valor</th></tr></thead><tbody>
              {sales.map((sale) => <tr key={sale.id}><td><strong>{sale.participantName}</strong><span>{sale.participantPhone}</span></td><td>{sale.numbers.map((n) => String(n).padStart(2, "0")).join(", ")}</td><td>{Number(sale.totalAmount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td></tr>)}
            </tbody></table></div>}
        </section>
      </div>
      {lastSale && <div className="sale-success-panel" role="status">
        <div><strong>Venda registrada com sucesso!</strong><p>Números atribuídos: {lastSale.numbers.map((n) => String(n).padStart(2, "0")).join(", ")}</p></div>
        <button className="secondary-link-button" type="button" onClick={copyMessage}>Copiar mensagem para WhatsApp</button>
      </div>}
    </>
  );
}
