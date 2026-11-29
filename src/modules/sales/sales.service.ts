import { asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { actionNumbers, actions, auditLogs, participants, sales } from "@/db/schema";

export type RegisterConfirmedSaleInput = {
  actionId: string;
  participantName: string;
  participantPhone: string;
  quantity: number;
  paymentReference?: string;
  notes?: string;
};

export class SaleRegistrationError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "INVALID_INPUT"
      | "ACTION_NOT_FOUND"
      | "ACTION_NOT_ACTIVE"
      | "INSUFFICIENT_NUMBERS",
  ) {
    super(message);
    this.name = "SaleRegistrationError";
  }
}

function normalizePhone(phone: string) {
  return phone.replace(/\D/g, "");
}

function toCents(value: string) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2));
}

/**
 * Registers a sale only after an administrator has verified the PIX payment.
 * The action row is locked for the duration of the transaction so concurrent
 * registrations for the same action cannot allocate the same numbers.
 *
 * Keep this service behind an authenticated admin operation. Do not expose it
 * through a public route.
 */
export async function registerConfirmedSale(input: RegisterConfirmedSaleInput) {
  const name = input.participantName.trim();
  const phone = input.participantPhone.trim();
  const phoneNormalized = normalizePhone(phone);

  if (
    !input.actionId ||
    !name ||
    name.length > 160 ||
    !phone ||
    phoneNormalized.length < 8 ||
    phoneNormalized.length > 20 ||
    !Number.isInteger(input.quantity) ||
    input.quantity < 1 ||
    input.quantity > 10000
  ) {
    throw new SaleRegistrationError("Invalid sale data", "INVALID_INPUT");
  }

  return db.transaction(async (tx) => {
    const [action] = await tx
      .select({
        id: actions.id,
        status: actions.status,
        unitPrice: actions.unitPrice,
      })
      .from(actions)
      .where(eq(actions.id, input.actionId))
      .for("update")
      .limit(1);

    if (!action) {
      throw new SaleRegistrationError("Action not found", "ACTION_NOT_FOUND");
    }

    if (action.status !== "active") {
      throw new SaleRegistrationError("Action is not active", "ACTION_NOT_ACTIVE");
    }

    const availableNumbers = await tx
      .select({ id: actionNumbers.id, number: actionNumbers.number })
      .from(actionNumbers)
      .where(eq(actionNumbers.actionId, action.id))
      .orderBy(asc(actionNumbers.number))
      .limit(input.quantity)
      .for("update", { skipLocked: true });

    if (availableNumbers.length !== input.quantity) {
      throw new SaleRegistrationError(
        "Not enough available numbers for this action",
        "INSUFFICIENT_NUMBERS",
      );
    }

    const [participant] = await tx
      .insert(participants)
      .values({
        name,
        phone,
        phoneNormalized,
      })
      .onConflictDoUpdate({
        target: participants.phoneNormalized,
        set: { name, phone, updatedAt: new Date() },
      })
      .returning({ id: participants.id });

    const totalCents = toCents(action.unitPrice) * BigInt(input.quantity);
    const totalAmount = `${totalCents / 100n}.${(totalCents % 100n).toString().padStart(2, "0")}`;

    const [sale] = await tx
      .insert(sales)
      .values({
        actionId: action.id,
        participantId: participant.id,
        quantity: input.quantity,
        unitPrice: action.unitPrice,
        totalAmount,
        status: "confirmed",
        confirmedAt: new Date(),
        paymentReference: input.paymentReference?.trim() || null,
        notes: input.notes?.trim() || null,
      })
      .returning({
        id: sales.id,
        totalAmount: sales.totalAmount,
        confirmedAt: sales.confirmedAt,
      });

    await tx
      .update(actionNumbers)
      .set({ status: "sold", saleId: sale.id })
      .where(
        // The row locks above guarantee these exact selected numbers remain reserved
        // until this transaction commits.
        eq(actionNumbers.saleId, null),
      );

    // Update only the numbers selected and locked above.
    for (const number of availableNumbers) {
      await tx
        .update(actionNumbers)
        .set({ status: "sold", saleId: sale.id })
        .where(eq(actionNumbers.id, number.id));
    }

    await tx.insert(auditLogs).values({
      actionId: action.id,
      saleId: sale.id,
      eventType: "sale.confirmed",
      description: "Confirmed sale registered by an administrator",
      metadata: {
        participantId: participant.id,
        quantity: input.quantity,
        numbers: availableNumbers.map((item) => item.number),
        totalAmount,
      },
    });

    return {
      saleId: sale.id,
      participantId: participant.id,
      quantity: input.quantity,
      totalAmount,
      numbers: availableNumbers.map((item) => item.number),
      confirmedAt: sale.confirmedAt,
    };
  });
}
