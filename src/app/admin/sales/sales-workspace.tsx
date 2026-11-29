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
type PublishedResult = {
  winningNumber: number; winnerName: string; drawDate: string;
  drawReference: string | null; notes: string | null;
};

export default function SalesWorkspace({
  action, initialSales, initialResult,
}: {
  action: ActionInfo; initialSales: SaleItem[]; initialResult: PublishedResult | null;
}) {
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
  const [status, setStatus] = useState(action.status);
  const [publishedResult, setPublishedResult] = useState(initialResult);
  const [winningNumber, setWinningNumber] = useState("");
  const [drawReference, setDrawReference] = useState("");
  const [resultNotes, setResultNotes] = useState("");
  const [operationError, setOperationError] = useState("");
  const [operationLoading, setOperationLoading] = useState(false);

  const total = useMemo(() => Number(action.unitPrice) * Math.max(0, Number(quantity) || 0), [action.unitPrice, quantity]);
  const confirmedTotal = sales.filter((sale) => sale.status === "confirmed")
    .reduce((sum, sale) => sum + Number(sale.totalAmount), 0);
  const soldNumbers = useMemo(() => sales
    .filter((sale) => sale.status === "confirmed")
    .flatMap((sale) => sale.numbers.map((number) => ({ number, participantName: sale.participantName })))
    .sort((a, b) => a.number - b.number), [sales]);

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

  const message = lastSale
    ? [
        `Olá, ${lastSale.participantName}! Seu pagamento foi confirmado para a ação "${action.name}".`,
        "",
        `Seus números: ${lastSale.numbers.map((n) => String(n).padStart(2, "0")).join(", ")}`,
        `Quantidade: ${lastSale.quantity}`,
        `Valor: ${Number(lastSale.totalAmount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`,
        "",
        "Obrigado por participar! Boa sorte!",
      ].join("\n")
    : "";

  async function copyMessage() {
    if (message) await navigator.clipboard.writeText(message);
  }

  async function runOperation(payload: Record<string, unknown>) {
    setOperationLoading(true);
    setOperationError("");
    try {
      const response = await fetch(`/api/admin/actions/${action.id}/operations`, {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) {
        setOperationError(body.error || "Não foi possível concluir a operação.");
        return false;
      }
      return body.data;
    } catch {
      setOperationError("Não foi possível conectar ao servidor.");
      return false;
    } finally {
      setOperationLoading(false);
    }
  }

  async function closeAction() {
    if (!window.confirm("Deseja encerrar esta ação? Depois disso não será possível registrar novas vendas.")) return;
    const result = await runOperation({ operation: "close" });
    if (result) {
      setStatus("closed");
      router.refresh();
    }
  }

  async function publishResult(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await runOperation({
      operation: "result",
      winningNumber: Number(winningNumber),
      drawReference,
      notes: resultNotes,
    });
    if (result) {
      setPublishedResult({
        winningNumber: result.winningNumber,
        winnerName: result.winnerName,
        drawDate: new Date().toISOString(),
        drawReference: drawReference || null,
        notes: resultNotes || null,
      });
      router.refresh();
    }
  }

  return (
    <>
      <div className="sales-action-heading">
        <div><h2>{action.name}</h2><p>Faixa {action.startNumber}–{action.endNumber} · {Number(action.unitPrice).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} por número</p></div>
        <span className={`status-pill status-${status}`}>{status === "active" ? "Ativa" : status === "closed" ? "Encerrada" : status}</span>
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
            <label className="field-full">Observações (opcional)<textarea rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)}/></label>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-link-button sale-submit" type="submit" disabled={loading || status !== "active"}>{loading ? "Registrando..." : "Confirmar pagamento e atribuir números"}</button>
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

      <section className="action-form action-operations-panel">
        <div className="form-section-heading"><span>✓</span><div><h2>Encerramento e resultado</h2><p>Encerre as vendas e, quando tiver o sorteio, publique o número vencedor.</p></div></div>
        {status === "active" ? (
          <div className="operation-row">
            <div><strong>Encerrar ação</strong><p>Impede novos registros de venda. O resultado poderá ser informado depois.</p></div>
            <button className="secondary-link-button" type="button" disabled={operationLoading} onClick={closeAction}>{operationLoading ? "Processando..." : "Encerrar ação"}</button>
          </div>
        ) : status === "closed" && !publishedResult ? (
          <form className="form-grid result-form" onSubmit={publishResult}>
            <p className="field-full operation-hint">A ação está encerrada. Selecione um número vendido e confirmado para publicar o ganhador.</p>
            <label className="field-full">Número vencedor *
              <select required value={winningNumber} onChange={(e) => setWinningNumber(e.target.value)}>
                <option value="">Selecione um número vendido</option>
                {soldNumbers.map((item) => <option key={item.number} value={item.number}>{String(item.number).padStart(2, "0")} — {item.participantName}</option>)}
              </select>
            </label>
            <label className="field-full">Referência do sorteio (opcional)<input maxLength={500} value={drawReference} onChange={(e) => setDrawReference(e.target.value)} placeholder="Ex.: resultado da Loteria Federal, concurso..."/></label>
            <label className="field-full">Observações (opcional)<textarea rows={2} maxLength={2000} value={resultNotes} onChange={(e) => setResultNotes(e.target.value)}/></label>
            {soldNumbers.length === 0 && <p className="form-error field-full">Ainda não há números vendidos e confirmados para selecionar.</p>}
            <div className="field-full"><button className="primary-link-button" type="submit" disabled={operationLoading || soldNumbers.length === 0 || !winningNumber}>{operationLoading ? "Publicando..." : "Publicar resultado"}</button></div>
          </form>
        ) : publishedResult ? (
          <div className="published-result-admin">
            <span>RESULTADO PUBLICADO</span>
            <strong>Número {String(publishedResult.winningNumber).padStart(2, "0")}</strong>
            <p>Ganhador(a): {publishedResult.winnerName}</p>
            {publishedResult.drawReference && <p>Referência: {publishedResult.drawReference}</p>}
            <a href={`/a/${action.slug}`} target="_blank" rel="noreferrer">Ver página pública ↗</a>
          </div>
        ) : <p className="operation-hint">Esta ação não está disponível para encerramento ou publicação de resultado.</p>}
        {operationError && <p className="form-error" role="alert">{operationError}</p>}
      </section>
    </>
  );
}
