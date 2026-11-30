import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb/connect";
import { Purchase } from "@/models/Purchase";
import { Supplier } from "@/models/Supplier";
import { StockItem } from "@/models/StockItem";
import { Employee } from "@/models/Employee";
import { nextSequence } from "@/models/Counter";
import { AppError } from "@/lib/utils/errors";
import { businessDate, parseBusinessDate } from "@/lib/utils/dates";
import { searchRegex } from "@/lib/utils/regex";
import type { PurchaseInput } from "@/lib/validations/schemas";
import { financialYearOf, customerNameRegex } from "@/services/sales.service";
import { listStockItemsForSales, moveStockForPurchase } from "@/services/stock.service";

const round2 = (n: number) => Math.round(n * 100) / 100;
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export const PURCHASE_PREFIX = "SP/DPUR";

type Undo = () => Promise<unknown>;
async function rollback(undo: Undo[]) {
  for (const step of undo.reverse()) {
    try {
      await step();
    } catch (e) {
      console.error("[Purchases] rollback step failed", e);
    }
  }
}

function checkDate(value: string) {
  const d = parseBusinessDate(value);
  if (Number.isNaN(d.getTime())) throw new AppError("Invalid date.");
  if (d.getTime() > businessDate().getTime()) throw new AppError("Purchase date cannot be in the future.");
  return d;
}

async function findSupplier(name: string) {
  if (!name.trim()) return null;
  return Supplier.findOne({ name: customerNameRegex(name) }).select("_id").lean();
}

export async function createPurchase(input: PurchaseInput, user: { employeeId: string; canManage: boolean }) {
  await connectDB();
  const date = checkDate(input.date);
  const amount = round2(input.amount);
  if (input.gstType === "inclusive" && input.gstAmount > amount) throw new AppError("GST amount is more than the total.");

  const staffId = user.canManage && input.staffId ? input.staffId : user.employeeId;
  const staff = mongoose.isValidObjectId(staffId) ? await Employee.findById(staffId).select("name").lean() : null;
  if (!staff) throw new AppError("Staff member not found.");

  // Stock lines
  const ids = input.stockLines.map((l) => l.itemId);
  if (new Set(ids).size !== ids.length) throw new AppError("The same stock item is listed twice.");
  if (ids.some((id) => !mongoose.isValidObjectId(id))) throw new AppError("Invalid stock item.");
  const items = ids.length ? await StockItem.find({ _id: { $in: ids } }).select("name unit isActive").lean() : [];
  const lines = input.stockLines.map((l) => {
    const item = items.find((i) => String(i._id) === l.itemId);
    if (!item) throw new AppError("A selected stock item no longer exists.");
    if (!item.isActive) throw new AppError(`${item.name} is inactive in Stock.`);
    return { item: item._id, itemName: item.name, unit: item.unit, qty: Math.round(l.qty * 1000) / 1000, unitCost: round2(l.unitCost) };
  });
  const stockValue = round2(lines.reduce((a, l) => a + l.qty * l.unitCost, 0));
  if (stockValue > amount + 0.01) {
    throw new AppError(`Stock added (₹${stockValue.toFixed(2)}) is more than the amount paid (₹${amount.toFixed(2)}).`);
  }

  const supplier = await findSupplier(input.supplierName);
  const fy = financialYearOf(date);
  const mon = MONTHS[date.getUTCMonth()];
  const seq = await nextSequence(`purchase:${fy}:${mon}`);
  const purchaseNumber = `${PURCHASE_PREFIX}/${fy}/${mon}-${String(seq).padStart(3, "0")}`;
  const purchaseId = new mongoose.Types.ObjectId();
  const undo: Undo[] = [];

  try {
    for (const l of lines) {
      const base = {
        itemId: String(l.item),
        unitCost: l.unitCost,
        date,
        purchaseId,
        purchaseNumber,
        supplierId: supplier?._id ?? null,
        billNumber: input.billNumber,
        userId: user.employeeId,
      };
      await moveStockForPurchase({ ...base, quantity: l.qty, note: "Bought in" });
      undo.push(() => moveStockForPurchase({ ...base, quantity: -l.qty, note: "Purchase not saved" }));
    }
    const purchase = await Purchase.create({
      _id: purchaseId,
      purchaseNumber,
      financialYear: fy,
      monthCode: mon,
      date,
      supplierName: input.supplierName.trim(),
      supplier: supplier?._id ?? null,
      particulars: input.particulars,
      mode: input.mode,
      amount,
      gstType: input.gstType,
      gstAmount: input.gstType === "inclusive" ? round2(input.gstAmount) : 0,
      billNumber: input.billNumber,
      forCustomer: input.forCustomer,
      remark: input.remark,
      stockLines: lines,
      paidBy: staff._id,
      paidByName: staff.name,
      createdBy: user.employeeId,
    });
    return purchase.toObject();
  } catch (error) {
    await rollback(undo);
    throw error;
  }
}

/** Delete a purchase and take its stock back out (fails if that stock was already used). */
export async function deletePurchase(id: string, userId: string) {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) return null;
  const p = await Purchase.findById(id).lean();
  if (!p) return null;
  const undo: Undo[] = [];
  try {
    for (const l of p.stockLines) {
      const base = {
        itemId: String(l.item),
        unitCost: l.unitCost,
        date: p.date,
        purchaseId: p._id,
        purchaseNumber: p.purchaseNumber,
        supplierId: p.supplier ?? null,
        billNumber: p.billNumber,
        userId,
      };
      await moveStockForPurchase({ ...base, quantity: -l.qty, note: "Purchase deleted, taken back from" });
      undo.push(() => moveStockForPurchase({ ...base, quantity: l.qty, note: "Delete not completed" }));
    }
    await Purchase.deleteOne({ _id: p._id });
    return p;
  } catch (error) {
    await rollback(undo);
    throw error;
  }
}

export async function updatePurchase(id: string, input: Record<string, unknown>) {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) return null;
  const update: Record<string, unknown> = { ...input };
  if (typeof input.supplierName === "string") {
    update.supplier = (await findSupplier(input.supplierName))?._id ?? null;
  }
  if (input.gstType === "exclusive") update.gstAmount = 0;
  return Purchase.findByIdAndUpdate(id, update, { new: true, runValidators: true }).lean();
}

export interface PurchaseFilters {
  from?: string;
  to?: string;
  mode?: string;
  gstType?: string;
  stock?: string;
  search?: string;
}

export function readPurchaseFilters(sp: URLSearchParams): PurchaseFilters {
  return {
    from: sp.get("from") || undefined,
    to: sp.get("to") || undefined,
    mode: sp.get("mode") || undefined,
    gstType: sp.get("gstType") || undefined,
    stock: sp.get("stock") || undefined,
    search: sp.get("search") || undefined,
  };
}

export async function listPurchases(filters: PurchaseFilters, onlyStaffId?: string) {
  await connectDB();
  const query: Record<string, unknown> = {};
  const range: Record<string, Date> = {};
  if (filters.from) range.$gte = parseBusinessDate(filters.from);
  if (filters.to) range.$lte = parseBusinessDate(filters.to);
  if (Object.keys(range).length) query.date = range;
  if (filters.mode && filters.mode !== "all") query.mode = filters.mode;
  if (filters.gstType && filters.gstType !== "all") query.gstType = filters.gstType;
  if (filters.stock === "yes") query["stockLines.0"] = { $exists: true };
  if (filters.stock === "no") query["stockLines.0"] = { $exists: false };
  if (onlyStaffId && mongoose.isValidObjectId(onlyStaffId)) query.paidBy = new mongoose.Types.ObjectId(onlyStaffId);
  if (filters.search?.trim()) {
    const rx = searchRegex(filters.search);
    query.$or = [{ particulars: rx }, { supplierName: rx }, { purchaseNumber: rx }, { remark: rx }, { forCustomer: rx }, { billNumber: rx }];
  }
  const [purchases, byMode, bySupplier] = await Promise.all([
    Purchase.find(query).sort({ date: 1, purchaseNumber: 1 }).limit(5000).lean(),
    Purchase.aggregate<{ _id: string; total: number; count: number; gst: number; inclusive: number }>([
      { $match: query },
      {
        $group: {
          _id: "$mode",
          total: { $sum: "$amount" },
          count: { $sum: 1 },
          gst: { $sum: "$gstAmount" },
          inclusive: { $sum: { $cond: [{ $eq: ["$gstType", "inclusive"] }, "$amount", 0] } },
        },
      },
    ]),
    Purchase.aggregate<{ _id: string; total: number; count: number }>([
      { $match: query },
      { $group: { _id: { $cond: [{ $eq: ["$supplierName", ""] }, "Not set", "$supplierName"] }, total: { $sum: "$amount" }, count: { $sum: 1 } } },
      { $sort: { total: -1 } },
      { $limit: 15 },
    ]),
  ]);
  const pick = (m: string) => round2(byMode.find((r) => r._id === m)?.total ?? 0);
  return {
    purchases,
    totals: {
      count: byMode.reduce((a, r) => a + r.count, 0),
      total: round2(byMode.reduce((a, r) => a + r.total, 0)),
      cash: pick("cash"),
      upi: pick("upi"),
      neft: pick("neft"),
      gst: round2(byMode.reduce((a, r) => a + r.gst, 0)),
      inclusive: round2(byMode.reduce((a, r) => a + r.inclusive, 0)),
    },
    bySupplier,
  };
}

/** Quick-pick lists for the purchase form. */
export async function getPurchaseSuggestions() {
  await connectDB();
  const [suppliers, used, stockItems] = await Promise.all([
    Supplier.find({ isActive: true }).select("name").sort({ name: 1 }).lean(),
    Purchase.aggregate<{ _id: string }>([
      { $match: { supplierName: { $ne: "" } } },
      { $group: { _id: "$supplierName", n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 300 },
    ]),
    listStockItemsForSales(),
  ]);
  const names = new Map<string, string>();
  for (const n of [...suppliers.map((s) => s.name), ...used.map((u) => u._id)]) {
    const key = n.trim().toUpperCase();
    if (!names.has(key)) names.set(key, n.trim());
  }
  return { suppliers: [...names.values()].sort((a, b) => a.localeCompare(b)), stockItems };
}
