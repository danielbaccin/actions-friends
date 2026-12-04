"use client";

import Link from "next/link";

import { useMemo, useState } from "react";

type Action = { id: string; name: string; startNumber: number; endNumber: number; unitPrice: string };
type Buyer = { name: string; numbers: number[] };

const initialBuyers: Buyer[] = [
  { name: "Naime", numbers: [13] },
  { name: "Jean", numbers: [171] },
  { name: "Eliane", numbers: [7, 11] },
  { name: "Socorro Serpa", numbers: [31, 42, 46, 73, 88] },
  { name: "Socorro Barros", numbers: [64] },
  { name: "Daniel Normando", numbers: [12, 70] },
  { name: "João Batista", numbers: [9] },
  { name: "Vanessa Picanço", numbers: [16, 271] },
  { name: "Luiza de França", numbers: [33] },
  { name: "Paulo Peixoto", numbers: [1, 2, 3, 4, 5, 6, 69, 77, 20, 55] },
  { name: "C. Edna", numbers: [150, 160, 170] },
  { name: "Francisca", numbers: [17, 18] },
  { name: "Katia Helena", numbers: [269] },
  { name: "Daniel Baccin", numbers: [27, 36, 84] },
];

export default function HistoricalImportForm({ action }: { action: Action }) {
  const [raw, setRaw] = useState(JSON.stringify(initialBuyers, null, 2));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const parsed = useMemo(() => {
    try {
      const buyers = JSON.parse(raw) as Buyer[];
      if (!Array.isArray(buyers)) return null;
      return buyers;
    } catch { return null; }
  }, [raw]);
  const numberList = parsed?.flatMap((buyer) => buyer && typeof buyer === "object" && Array.isArray(buyer.numbers) ? buyer.numbers : []) ?? [];
  const duplicates = numberList.filter((number, index) => numberList.indexOf(number) !== index);
  const total = numberList.length;
  const totalValue = total * Number(action.unitPrice);

  async function submit() {
    if (!parsed || !parsed.length || duplicates.length) {
      setError("Revise o JSON e remova números repetidos antes de continuar.");
      return;
    }
    const outOfRange = numberList.filter((number) => !Number.isInteger(number) || number < action.startNumber || number > action.endNumber);
    if (outOfRange.length) {
      setError(`Há números fora da faixa ${action.startNumber}–${action.endNumber}.`);
      return;
    }
    if (!window.confirm(`Confirmar a importação de ${parsed.length} compradores e ${total} números ( ${totalValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} )? Os registros serão gravados como pagos e não poderão ser importados novamente nesta ação.`)) return;

    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch(`/api/admin/actions/${action.id}/historical-import`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        credentials: "same-origin", body: JSON.stringify({ buyers: parsed }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Falha ao importar."); return; }
      setSuccess(`Importação concluída: ${result.data.buyerCount} compradores e ${result.data.numberCount} números.`);
    } catch { setError("Não foi possível conectar ao servidor."); }
    finally { setBusy(false); }
  }

  return (
    <section className="action-form">
      <div className="form-section">
        <h2>Conferência da importação</h2>
        <p>Os registros abaixo já estão preenchidos com a relação histórica informada. Todos serão registrados como pagos, sem telefone, com origem MIGRAÇÃO.</p>
        <div className="historical-import-summary">
          <span>{parsed?.length ?? 0} compradores</span>
          <span>{total} números</span>
          <strong>{totalValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong>
        </div>
        <p>Faixa da ação: {action.startNumber}–{action.endNumber} · Valor por número: {Number(action.unitPrice).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
        <label htmlFor="historical-buyers">Dados (JSON)</label>
        <textarea id="historical-buyers" rows={20} value={raw} onChange={(event) => setRaw(event.target.value)} spellCheck={false} />
        {duplicates.length > 0 && <p className="form-error">Existem números repetidos.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {success && <p className="form-success" role="status">{success}</p>}
        <div className="form-actions">
          <Link className="secondary-link-button" href="/admin/actions">Cancelar</Link>
          <button className="primary-link-button" type="button" onClick={submit} disabled={busy || !parsed || !!success}>
            {busy ? "Importando..." : "Confirmar importação"}
          </button>
        </div>
      </div>
    </section>
  );
}
