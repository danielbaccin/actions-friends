import { randomInt } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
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

    const availablePool = await tx
      .select({ id: actionNumbers.id, number: actionNumbers.number })
      .from(actionNumbers)
      .where(and(eq(actionNumbers.actionId, action.id), eq(actionNumbers.status, "available")))
      .for("update");

    // Use Node's cryptographically secure RNG to choose a unique subset.
    for (let index = 0; index < Math.min(input.quantity, availablePool.length); index += 1) {
      const randomIndex = randomInt(index, availablePool.length);
      [availablePool[index], availablePool[randomIndex]] = [availablePool[randomIndex], availablePool[index]];
    }
    const availableNumbers = availablePool.slice(0, input.quantity);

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
        createdAt: sales.createdAt,
        confirmedAt: sales.confirmedAt,
      });

    // Update only the exact numbers selected and locked above.
    await tx
      .update(actionNumbers)
      .set({ status: "sold", saleId: sale.id })
      .where(inArray(actionNumbers.id, availableNumbers.map((item) => item.id)));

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
      createdAt: sale.createdAt,
      confirmedAt: sale.confirmedAt,
    };
  });
}
