import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb/connect";
import { CreditAccount, CreditTransaction } from "@/models/CustomerCredit";
import { AppError } from "@/lib/utils/errors";
import { searchRegex } from "@/lib/utils/regex";

const round2 = (n: number) => Math.round(n * 100) / 100;
const fmt = (n: number) =>
  `₹${new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

/** "  Print  galaxy " -> "PRINT GALAXY" */
export const creditKey = (name: string) => name.trim().replace(/\s+/g, " ").toUpperCase();

export async function getCreditBalance(name: string) {
  await connectDB();
  if (!name.trim()) return { balance: 0, accountId: null as string | null };
  const acc = await CreditAccount.findOne({ nameKey: creditKey(name) }).select("balance").lean();
  return { balance: round2(acc?.balance ?? 0), accountId: acc ? String(acc._id) : null };
}

export async function listCreditAccounts(search?: string) {
  await connectDB();
  const query: Record<string, unknown> = {};
  if (search?.trim()) query.name = searchRegex(search);
  return CreditAccount.find(query).sort({ balance: -1, name: 1 }).limit(1000).lean();
}

export async function getCreditHistory(accountId: string) {
  await connectDB();
  if (!mongoose.isValidObjectId(accountId)) throw new AppError("Invalid account.");
  return CreditTransaction.find({ account: accountId })
    .populate("createdBy", "name")
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();
}

/** Admin/manager: give credit (amount > 0) or reduce it (amount < 0). */
export async function adjustCredit(
  input: { name: string; customerType?: string; amount: number; note: string },
  userId: string
) {
  await connectDB();
  const amount = round2(input.amount);
  if (amount === 0) throw new AppError("Amount cannot be 0.");
  const nameKey = creditKey(input.name);
  if (!nameKey) throw new AppError("Customer name is required.");

  let account;
  if (amount > 0) {
    account = await CreditAccount.findOneAndUpdate(
      { nameKey },
      {
        $inc: { balance: amount },
        $setOnInsert: { nameKey, name: input.name.trim().replace(/\s+/g, " "), customerType: input.customerType ?? "" },
      },
      { upsert: true, new: true, setDefaultsOnInsert: false }
    ).lean();
  } else {
    account = await CreditAccount.findOneAndUpdate(
      { nameKey, balance: { $gte: -amount } },
      { $inc: { balance: amount } },
      { new: true }
    ).lean();
    if (!account) {
      const current = await getCreditBalance(input.name);
      throw new AppError(`Only ${fmt(current.balance)} credit is available, so you cannot remove ${fmt(-amount)}.`);
    }
  }
  await CreditTransaction.create({
    account: account!._id,
    type: amount > 0 ? "added" : "adjusted",
    amount,
    balanceAfter: round2(account!.balance),
    note: input.note,
    createdBy: userId,
  });
  return account;
}

/** Use credit for a sale. Fails if the customer does not have enough. */
export async function spendCredit(params: {
  name: string;
  amount: number;
  saleId: mongoose.Types.ObjectId;
  saleNumber: string;
  userId: string;
}) {
  const amount = round2(params.amount);
  if (amount <= 0) return;
  await connectDB();
  const account = await CreditAccount.findOneAndUpdate(
    { nameKey: creditKey(params.name), balance: { $gte: amount } },
    { $inc: { balance: -amount } },
    { new: true }
  ).lean();
  if (!account) {
    const { balance } = await getCreditBalance(params.name);
    throw new AppError(
      balance > 0
        ? `${params.name.trim()} has only ${fmt(balance)} credit, not ${fmt(amount)}.`
        : `${params.name.trim()} has no credit available.`
    );
  }
  await CreditTransaction.create({
    account: account._id,
    type: "used",
    amount: -amount,
    balanceAfter: round2(account.balance),
    sale: params.saleId,
    saleNumber: params.saleNumber,
    note: "Used for sale",
    createdBy: params.userId,
  });
}

/** Give credit back when a sale is edited or deleted. */
export async function refundCredit(params: {
  name: string;
  amount: number;
  saleId: mongoose.Types.ObjectId;
  saleNumber: string;
  userId: string;
  note: string;
}) {
  const amount = round2(params.amount);
  if (amount <= 0) return;
  await connectDB();
  const nameKey = creditKey(params.name);
  const account = await CreditAccount.findOneAndUpdate(
    { nameKey },
    { $inc: { balance: amount }, $setOnInsert: { nameKey, name: params.name.trim() } },
    { upsert: true, new: true, setDefaultsOnInsert: false }
  ).lean();
  await CreditTransaction.create({
    account: account!._id,
    type: "refunded",
    amount,
    balanceAfter: round2(account!.balance),
    sale: params.saleId,
    saleNumber: params.saleNumber,
    note: params.note,
    createdBy: params.userId,
  });
}

/** Remove a customer's credit account (and its history). Only allowed when the balance is 0. */
export async function deleteCreditAccount(accountId: string) {
  await connectDB();
  if (!mongoose.isValidObjectId(accountId)) throw new AppError("Invalid account.");
  const acc = await CreditAccount.findById(accountId).lean();
  if (!acc) return null;
  if (round2(acc.balance) !== 0) {
    throw new AppError(`${acc.name} still has ${fmt(acc.balance)} credit. Reduce it to ₹0 first.`, 409);
  }
  await Promise.all([CreditTransaction.deleteMany({ account: acc._id }), CreditAccount.deleteOne({ _id: acc._id })]);
  return acc;
}
