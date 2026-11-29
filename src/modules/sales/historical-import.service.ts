import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { actionNumbers, actions, auditLogs, participants, sales } from "@/db/schema";

export type HistoricalBuyerInput = { name: string; numbers: number[] };

export class HistoricalImportError extends Error {
  constructor(message: string, public readonly code:
    | "ACTION_NOT_FOUND" | "ACTION_NOT_ACTIVE" | "INVALID_IMPORT"
    | "NUMBERS_UNAVAILABLE" | "ALREADY_IMPORTED") {
    super(message);
    this.name = "HistoricalImportError";
  }
}

const IMPORT_MARKER = "MIGRACAO_HISTORICA_ACTIONS_FRIENDS";

export async function importHistoricalSales(actionId: string, buyers: HistoricalBuyerInput[], adminId: string) {
  if (!actionId || !Array.isArray(buyers) || buyers.length < 1 || buyers.length > 500) {
    throw new HistoricalImportError("Informe compradores válidos.", "INVALID_IMPORT");
  }

  const seen = new Set<number>();
  const normalized = buyers.map((buyer) => {
    if (!buyer || typeof buyer !== "object") {
      throw new HistoricalImportError("Comprador inválido.", "INVALID_IMPORT");
    }
    const name = typeof buyer.name === "string" ? buyer.name.trim() : "";
    if (!name || name.length > 160 || !Array.isArray(buyer.numbers) || buyer.numbers.length < 1) {
      throw new HistoricalImportError("Cada comprador precisa ter nome e ao menos um número.", "INVALID_IMPORT");
    }
    const numbers = buyer.numbers;
    for (const number of numbers) {
      if (!Number.isSafeInteger(number) || number < 0 || number > 1_000_000 || seen.has(number)) {
        throw new HistoricalImportError("Há números inválidos ou repetidos na importação.", "INVALID_IMPORT");
      }
      seen.add(number);
    }
    if (seen.size > 10000) throw new HistoricalImportError("Limite de números por importação excedido.", "INVALID_IMPORT");
    return { name, numbers };
  });

  return db.transaction(async (tx) => {
    const [action] = await tx.select({
      id: actions.id, status: actions.status, startNumber: actions.startNumber,
      endNumber: actions.endNumber, unitPrice: actions.unitPrice, name: actions.name,
    }).from(actions).where(eq(actions.id, actionId)).for("update").limit(1);

    if (!action) throw new HistoricalImportError("Ação não encontrada.", "ACTION_NOT_FOUND");
    if (action.status !== "active") throw new HistoricalImportError("A importação só é permitida em ações ativas.", "ACTION_NOT_ACTIVE");

    const numbers = [...seen];
    if (numbers.some((n) => n < action.startNumber || n > action.endNumber)) {
      throw new HistoricalImportError("Há números fora da faixa configurada para esta ação.", "INVALID_IMPORT");
    }

    const existingImport = await tx.select({ id: auditLogs.id }).from(auditLogs)
      .where(and(eq(auditLogs.actionId, action.id), eq(auditLogs.eventType, "sale.historical_import_batch")))
      .limit(1);
    if (existingImport.length) throw new HistoricalImportError("Esta ação já recebeu uma importação histórica. Não é possível repetir.", "ALREADY_IMPORTED");

    const rows = await tx.select({ id: actionNumbers.id, number: actionNumbers.number, status: actionNumbers.status })
      .from(actionNumbers).where(and(eq(actionNumbers.actionId, action.id), inArray(actionNumbers.number, numbers)))
      .for("update");
    if (rows.length !== numbers.length || rows.some((row) => row.status !== "available")) {
      throw new HistoricalImportError("Um ou mais números já foram vendidos, bloqueados ou não existem.", "NUMBERS_UNAVAILABLE");
    }

    const importedAt = new Date();
    const batchNumbers: number[] = [];
    for (const buyer of normalized) {
      const [participant] = await tx.insert(participants).values({
        name: buyer.name, phone: null, phoneNormalized: null,
      }).returning({ id: participants.id });

      const quantity = buyer.numbers.length;
      const cents = Math.round(Number(action.unitPrice) * 100) * quantity;
      const totalAmount = (cents / 100).toFixed(2);
      const [sale] = await tx.insert(sales).values({
        actionId: action.id, participantId: participant.id, quantity,
        unitPrice: action.unitPrice, totalAmount, status: "confirmed",
        paymentReference: IMPORT_MARKER,
        notes: "Pagamento confirmado antes da implantação do Actions Friends. Registro migrado; telefone não informado.",
        confirmedAt: importedAt,
      }).returning({ id: sales.id });

      await tx.update(actionNumbers).set({ status: "sold", saleId: sale.id })
        .where(and(eq(actionNumbers.actionId, action.id), inArray(actionNumbers.number, buyer.numbers)));
      await tx.insert(auditLogs).values({
        actionId: action.id, saleId: sale.id, eventType: "sale.historical_imported",
        description: `Venda histórica migrada para ${buyer.name} (${quantity} número(s)).`,
        metadata: { origin: "MIGRACAO", buyerName: buyer.name, numbers: buyer.numbers, importedByAdminId: adminId },
      });
      batchNumbers.push(...buyer.numbers);
    }

    await tx.insert(auditLogs).values({
      actionId: action.id, eventType: "sale.historical_import_batch",
      description: `Importação histórica concluída: ${normalized.length} compradores e ${batchNumbers.length} números.`,
      metadata: { origin: "MIGRACAO", buyerCount: normalized.length, numbers: batchNumbers, importedByAdminId: adminId },
    });

    return { buyerCount: normalized.length, numberCount: batchNumbers.length, importedAt };
  });
}
