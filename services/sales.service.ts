import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb/connect";
import { Sale } from "@/models/Sale";
import { nextSequence } from "@/models/Counter";
import { Employee } from "@/models/Employee";
import { AppError } from "@/lib/utils/errors";
import { businessDate, parseBusinessDate } from "@/lib/utils/dates";
import { searchRegex } from "@/lib/utils/regex";
import type { SaleInput } from "@/lib/validations/schemas";
import { StockItem } from "@/models/StockItem";
import { creditKey, getCreditBalance, refundCredit, spendCredit } from "@/services/credits.service";
import { listStockItemsForSales, moveStockForSale } from "@/services/stock.service";
import { listProductsForSales } from "@/services/products.service";

const round2 = (n: number) => Math.round(n * 100) / 100;

export const SALE_PREFIX = "SP/S";

/** Indian financial year (Apr–Mar) of a date, e.g. 2026-10-05 -> "26-27". */
export function financialYearOf(date: Date) {
  const y = date.getUTCFullYear();
  const start = date.getUTCMonth() >= 3 ? y : y - 1;
  return `${String(start % 100).padStart(2, "0")}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** All money fields worked out on the server, so the report always adds up. */
export function computeSale(
  input: Pick<SaleInput, "qty" | "rate" | "designingCharges" | "cuttingCharges" | "gstRate" | "cash" | "upi" | "neft"> & {
    credit?: number;
  }
) {
  const subTotal = round2(input.qty * input.rate);
  const taxable = round2(subTotal + (input.designingCharges ?? 0) + (input.cuttingCharges ?? 0));
  const gstAmount = round2((taxable * (input.gstRate ?? 0)) / 100);
  const total = round2(taxable + gstAmount);
  const paid = round2((input.cash ?? 0) + (input.upi ?? 0) + (input.neft ?? 0) + (input.credit ?? 0));
  const balance = round2(total - paid);
  if (balance < 0) {
    throw new AppError(`Payments (${paid.toFixed(2)}) are more than the total (${total.toFixed(2)}).`);
  }
  return { subTotal, gstAmount, total, paid, balance };
}

function checkDate(value: string, label: string) {
  const d = parseBusinessDate(value);
  if (Number.isNaN(d.getTime())) throw new AppError(`Invalid ${label}.`);
  if (d.getTime() > businessDate().getTime()) throw new AppError(`${label} cannot be in the future.`);
  return d;
}

async function resolveStaff(staffId: string | null | undefined, fallbackId: string) {
  const id = staffId || fallbackId;
  if (!mongoose.isValidObjectId(id)) throw new AppError("Invalid staff member.");
  const emp = await Employee.findById(id).select("name").lean();
  if (!emp) throw new AppError("Staff member not found.");
  return { id: emp._id, name: emp.name };
}

type Undo = () => Promise<unknown>;

/** Run undo steps (latest first) after a failure; never throws. */
async function rollback(undo: Undo[]) {
  for (const step of undo.reverse()) {
    try {
      await step();
    } catch (e) {
      console.error("[Sales] rollback step failed", e);
    }
  }
}

async function resolveStockItem(stockItemId: string | null | undefined) {
  if (!stockItemId) return null;
  if (!mongoose.isValidObjectId(stockItemId)) throw new AppError("Invalid stock item.");
  const item = await StockItem.findById(stockItemId).select("name unit currentQty isActive").lean();
  if (!item) throw new AppError("Stock item not found.");
  return item;
}

const fmtQty = (n: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 }).format(n);

export async function createSale(input: SaleInput, user: { employeeId: string; canManage: boolean }) {
  await connectDB();
  const date = checkDate(input.date, "Sale date");
  const totals = computeSale(input);
  const staff = await resolveStaff(user.canManage ? input.staffId : null, user.employeeId);
  const stockItem = await resolveStockItem(input.stockItemId);
  const stockQty = stockItem ? Math.round((input.stockQty ?? 0) * 1000) / 1000 : 0;
  const credit = round2(input.credit ?? 0);

  // Check up front so a failed sale does not use up an SL number.
  if (stockItem && stockQty > 0) {
    if (!stockItem.isActive) throw new AppError(`${stockItem.name} is inactive in Stock.`);
    if (stockItem.currentQty < stockQty) {
      throw new AppError(
        `Not enough ${stockItem.name} in stock. Available: ${fmtQty(stockItem.currentQty)} ${stockItem.unit}, needed: ${fmtQty(stockQty)}.`
      );
    }
  }
  if (credit > 0) {
    const { balance } = await getCreditBalance(input.customerName);
    if (balance < credit) {
      throw new AppError(
        balance > 0
          ? `${input.customerName.trim()} has only ₹${balance.toFixed(2)} credit.`
          : `${input.customerName.trim()} has no credit available.`
      );
    }
  }

  const fy = financialYearOf(date);
  const seq = await nextSequence(`sale:${fy}`);
  const saleNumber = `${SALE_PREFIX}/${fy}/${String(seq).padStart(3, "0")}`;
  const saleId = new mongoose.Types.ObjectId();
  const undo: Undo[] = [];

  try {
    if (credit > 0) {
      await spendCredit({ name: input.customerName, amount: credit, saleId, saleNumber, userId: user.employeeId });
      undo.push(() =>
        refundCredit({ name: input.customerName, amount: credit, saleId, saleNumber, userId: user.employeeId, note: "Sale not saved" })
      );
    }
    if (stockItem && stockQty > 0) {
      const base = { itemId: String(stockItem._id), date, saleId, saleNumber, userId: user.employeeId };
      await moveStockForSale({ ...base, quantity: -stockQty, note: "Sold in" });
      undo.push(() => moveStockForSale({ ...base, quantity: stockQty, note: "Sale not saved, returned from" }));
    }
    const sale = await Sale.create({
      _id: saleId,
      saleNumber,
      financialYear: fy,
      date,
      staff: staff.id,
      staffName: staff.name,
      customerType: input.customerType,
      customerName: input.customerName,
      product: input.product,
      uom: input.uom || "NOS",
      qty: input.qty,
      rate: input.rate,
      designingCharges: input.designingCharges,
      cuttingCharges: input.cuttingCharges,
      gstRate: input.gstRate,
      cash: input.cash,
      upi: input.upi,
      neft: input.neft,
      credit,
      ...totals,
      stockItem: stockItem?._id ?? null,
      stockItemName: stockItem?.name ?? "",
      stockUnit: stockItem?.unit ?? "",
      stockQty,
      remarks: input.remarks,
      paymentDate: input.paymentDate ? checkDate(input.paymentDate, "Payment date") : null,
      notes: input.notes,
      createdBy: user.employeeId,
    });
    return sale.toObject();
  } catch (error) {
    await rollback(undo);
    throw error;
  }
}

export async function updateSale(id: string, input: Partial<SaleInput>, userId: string) {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) return null;
  const existing = await Sale.findById(id).lean();
  if (!existing) return null;
  const saleId = existing._id;
  const saleNumber = existing.saleNumber;

  const merged = {
    qty: input.qty ?? existing.qty,
    rate: input.rate ?? existing.rate,
    designingCharges: input.designingCharges ?? existing.designingCharges,
    cuttingCharges: input.cuttingCharges ?? existing.cuttingCharges,
    gstRate: input.gstRate ?? existing.gstRate,
    cash: input.cash ?? existing.cash,
    upi: input.upi ?? existing.upi,
    neft: input.neft ?? existing.neft,
    credit: round2(input.credit ?? existing.credit ?? 0),
  };
  const update: Record<string, unknown> = { ...merged, ...computeSale(merged), updatedBy: userId };
  for (const key of ["customerType", "customerName", "product", "uom", "remarks", "notes"] as const) {
    if (input[key] !== undefined) update[key] = input[key];
  }
  // The number keeps its original financial year even if the date is corrected.
  const newDate = input.date ? checkDate(input.date, "Sale date") : existing.date;
  update.date = newDate;
  if (input.paymentDate !== undefined) {
    update.paymentDate = input.paymentDate ? checkDate(input.paymentDate, "Payment date") : null;
  }
  if (input.staffId) {
    const staff = await resolveStaff(input.staffId, input.staffId);
    update.staff = staff.id;
    update.staffName = staff.name;
  }

  const undo: Undo[] = [];
  try {
    // ---- Credit ----
    const oldName = existing.customerName;
    const newName = (input.customerName ?? oldName) as string;
    const oldCredit = round2(existing.credit ?? 0);
    const newCredit = merged.credit;
    const creditArgs = { saleId, saleNumber, userId };
    if (creditKey(oldName) === creditKey(newName)) {
      const delta = round2(newCredit - oldCredit);
      if (delta > 0) {
        await spendCredit({ ...creditArgs, name: newName, amount: delta });
        undo.push(() => refundCredit({ ...creditArgs, name: newName, amount: delta, note: "Edit not saved" }));
      } else if (delta < 0) {
        await refundCredit({ ...creditArgs, name: newName, amount: -delta, note: "Sale edited" });
        undo.push(() => spendCredit({ ...creditArgs, name: newName, amount: -delta }));
      }
    } else {
      if (oldCredit > 0) {
        await refundCredit({ ...creditArgs, name: oldName, amount: oldCredit, note: "Sale moved to another customer" });
        undo.push(() => spendCredit({ ...creditArgs, name: oldName, amount: oldCredit }));
      }
      if (newCredit > 0) {
        await spendCredit({ ...creditArgs, name: newName, amount: newCredit });
        undo.push(() => refundCredit({ ...creditArgs, name: newName, amount: newCredit, note: "Edit not saved" }));
      }
    }

    // ---- Stock ----
    const oldItem = existing.stockItem ? String(existing.stockItem) : "";
    const oldQty = existing.stockQty ?? 0;
    const newItemDoc =
      input.stockItemId !== undefined ? await resolveStockItem(input.stockItemId) : oldItem ? { _id: existing.stockItem } : null;
    const newItem = newItemDoc ? String(newItemDoc._id) : "";
    const newQty = newItem ? Math.round((input.stockQty ?? oldQty) * 1000) / 1000 : 0;
    const sameDay = newDate.getTime() === new Date(existing.date).getTime();
    const stockArgs = { saleId, saleNumber, userId };

    if (oldItem && oldItem === newItem && sameDay) {
      const delta = Math.round((newQty - oldQty) * 1000) / 1000;
      if (delta !== 0) {
        const base = { ...stockArgs, itemId: newItem, date: newDate };
        await moveStockForSale({ ...base, quantity: -delta, note: delta > 0 ? "Sale edited (more used)" : "Sale edited (returned)" });
        undo.push(() => moveStockForSale({ ...base, quantity: delta, note: "Edit not saved" }));
      }
    } else {
      if (oldItem && oldQty > 0) {
        const base = { ...stockArgs, itemId: oldItem, date: existing.date };
        await moveStockForSale({ ...base, quantity: oldQty, note: "Sale edited, returned from" });
        undo.push(() => moveStockForSale({ ...base, quantity: -oldQty, note: "Edit not saved" }));
      }
      if (newItem && newQty > 0) {
        const base = { ...stockArgs, itemId: newItem, date: newDate };
        await moveStockForSale({ ...base, quantity: -newQty, note: "Sold in" });
        undo.push(() => moveStockForSale({ ...base, quantity: newQty, note: "Edit not saved" }));
      }
    }
    if (input.stockItemId !== undefined || input.stockQty !== undefined) {
      const full = newItem ? await StockItem.findById(newItem).select("name unit").lean() : null;
      update.stockItem = newItem ? newItemDoc!._id : null;
      update.stockItemName = full?.name ?? "";
      update.stockUnit = full?.unit ?? "";
      update.stockQty = newQty;
    }

    const saved = await Sale.findByIdAndUpdate(id, update, { new: true, runValidators: true }).lean();
    if (!saved) throw new AppError("Sale not found.", 404);
    return saved;
  } catch (error) {
    await rollback(undo);
    throw error;
  }
}

/** Delete a sale, giving back any credit used and returning stock. */
export async function deleteSale(id: string, userId: string) {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) return null;
  const existing = await Sale.findById(id).lean();
  if (!existing) return null;
  const args = { saleId: existing._id, saleNumber: existing.saleNumber, userId };
  const undo: Undo[] = [];
  try {
    if ((existing.credit ?? 0) > 0) {
      await refundCredit({ ...args, name: existing.customerName, amount: existing.credit, note: "Sale deleted" });
      undo.push(() => spendCredit({ ...args, name: existing.customerName, amount: existing.credit }));
    }
    if (existing.stockItem && (existing.stockQty ?? 0) > 0) {
      const base = { ...args, itemId: String(existing.stockItem), date: existing.date };
      await moveStockForSale({ ...base, quantity: existing.stockQty, note: "Sale deleted, returned from" });
      undo.push(() => moveStockForSale({ ...base, quantity: -existing.stockQty, note: "Delete not saved" }));
    }
    await Sale.deleteOne({ _id: existing._id });
    return existing;
  } catch (error) {
    await rollback(undo);
    throw error;
  }
}

export interface SalesFilters {
  from?: string;
  to?: string;
  staffId?: string;
  customerType?: string;
  payment?: "all" | "due" | "paid";
  search?: string;
}

function buildQuery(filters: SalesFilters, onlyStaffId?: string) {
  const query: Record<string, unknown> = {};
  const range: Record<string, Date> = {};
  if (filters.from) range.$gte = parseBusinessDate(filters.from);
  if (filters.to) range.$lte = parseBusinessDate(filters.to);
  if (Object.keys(range).length) query.date = range;
  const staff = onlyStaffId ?? filters.staffId;
  if (staff && mongoose.isValidObjectId(staff)) query.staff = new mongoose.Types.ObjectId(staff);
  if (filters.customerType && filters.customerType !== "all") query.customerType = filters.customerType;
  if (filters.payment === "due") query.balance = { $gt: 0 };
  if (filters.payment === "paid") query.balance = { $lte: 0 };
  if (filters.search?.trim()) {
    const rx = searchRegex(filters.search);
    query.$or = [{ customerName: rx }, { product: rx }, { saleNumber: rx }, { remarks: rx }];
  }
  return query;
}

const SUM_FIELDS = ["qty", "subTotal", "designingCharges", "cuttingCharges", "gstAmount", "total", "cash", "upi", "neft", "credit", "balance"] as const;
type Totals = Record<(typeof SUM_FIELDS)[number], number> & { count: number };

export async function listSales(filters: SalesFilters, onlyStaffId?: string) {
  await connectDB();
  const query = buildQuery(filters, onlyStaffId);
  const group = Object.fromEntries(SUM_FIELDS.map((f) => [f, { $sum: `$${f}` }]));
  const [sales, totalsAgg, byStaff, byType] = await Promise.all([
    Sale.find(query).sort({ date: 1, saleNumber: 1 }).limit(5000).lean(),
    Sale.aggregate<Totals>([{ $match: query }, { $group: { _id: null, count: { $sum: 1 }, ...group } }]),
    Sale.aggregate<{ _id: string; count: number; total: number; balance: number }>([
      { $match: query },
      { $group: { _id: "$staffName", count: { $sum: 1 }, total: { $sum: "$total" }, balance: { $sum: "$balance" } } },
      { $sort: { total: -1 } },
    ]),
    Sale.aggregate<{ _id: string; count: number; total: number }>([
      { $match: query },
      { $group: { _id: "$customerType", count: { $sum: 1 }, total: { $sum: "$total" } } },
      { $sort: { total: -1 } },
    ]),
  ]);
  const empty = Object.fromEntries([...SUM_FIELDS, "count"].map((f) => [f, 0])) as Totals;
  const raw = totalsAgg[0] ?? empty;
  const totals = Object.fromEntries(
    [...SUM_FIELDS, "count"].map((f) => [f, round2((raw as Record<string, number>)[f] ?? 0)])
  ) as Totals;
  return { sales, totals, byStaff, byType };
}

/** Previously used values, for quick-pick suggestions in the form. */
export async function getSaleSuggestions() {
  await connectDB();
  const since = new Date(businessDate().getTime() - 365 * 86400000);
  const [customerTypes, customers, products, uoms, stockItems, catalog] = await Promise.all([
    Sale.distinct("customerType", { customerType: { $ne: "" } }),
    Sale.aggregate<{ _id: string; customerType: string }>([
      { $match: { date: { $gte: since } } },
      { $sort: { date: -1 } },
      { $group: { _id: "$customerName", customerType: { $first: "$customerType" }, n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 500 },
    ]),
    Sale.aggregate<{ _id: string; rate: number; uom: string; stockItem: unknown; stockQty: number; qty: number }>([
      { $match: { date: { $gte: since } } },
      { $sort: { date: -1 } },
      {
        $group: {
          _id: "$product",
          rate: { $first: "$rate" },
          uom: { $first: "$uom" },
          stockItem: { $first: "$stockItem" },
          stockQty: { $first: "$stockQty" },
          qty: { $first: "$qty" },
          n: { $sum: 1 },
        },
      },
      { $sort: { n: -1 } },
      { $limit: 500 },
    ]),
    Sale.distinct("uom", { uom: { $ne: "" } }),
    listStockItemsForSales(),
    listProductsForSales(),
  ]);
  const defaults = ["Agent", "Regular Customer", "TF", "Customer", "Walk-in", "Google", "Referral", "Staff"];
  return {
    customerTypes: [...new Set([...defaults, ...customerTypes])],
    customers: customers.map((c) => ({ name: c._id, customerType: c.customerType })),
    // Remembered material per product: which stock item, and how much one unit uses.
    products: products.map((p) => ({
      name: p._id,
      rate: p.rate,
      uom: p.uom,
      stockItemId: p.stockItem ? String(p.stockItem) : "",
      stockPerUnit: p.stockItem && p.qty ? Math.round((p.stockQty / p.qty) * 1000) / 1000 : 0,
    })),
    stockItems,
    /** Product list with rates by customer type. */
    catalog,
    uoms: [...new Set(["NOS", "SQFT", "SET", "BOOK", "PKT", "MTR", ...uoms])],
  };
}

/** Filters from a request's query string. */
export function readSalesFilters(searchParams: URLSearchParams): SalesFilters {
  const payment = searchParams.get("payment");
  return {
    from: searchParams.get("from") || undefined,
    to: searchParams.get("to") || undefined,
    staffId: searchParams.get("staffId") || undefined,
    customerType: searchParams.get("customerType") || undefined,
    payment: payment === "due" || payment === "paid" ? payment : "all",
    search: searchParams.get("search") || undefined,
  };
}

// ---------------------------------------------------------------------------
// Payments received later (Payments section)
// ---------------------------------------------------------------------------

/** Case/space-insensitive exact match for a customer name. */
export function customerNameRegex(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^\\s*${words.join("\\s+")}\\s*$`, "i");
}

/** Unpaid Daily Sales of a customer, oldest first. */
export async function getOutstandingSales(name: string) {
  await connectDB();
  if (!name.trim()) return [];
  return Sale.find({ customerName: customerNameRegex(name), balance: { $gt: 0 } })
    .select("saleNumber date product total balance customerName")
    .sort({ date: 1, saleNumber: 1 })
    .limit(200)
    .lean();
}

/**
 * Add (amount > 0) or remove (amount < 0) a later payment on a sale, in the given mode.
 * Returns false if the sale cannot take it (not enough balance / payment no longer there).
 */
export async function changeSalePayment(
  saleId: mongoose.Types.ObjectId | string,
  mode: "cash" | "upi" | "neft",
  amount: number,
  paymentDate: Date | null
) {
  const amt = round2(amount);
  const guard = amt > 0 ? { balance: { $gte: amt - 0.001 } } : { [mode]: { $gte: -amt - 0.001 } };
  const set: Record<string, unknown> = {
    [mode]: { $round: [{ $add: [`$${mode}`, amt] }, 2] },
    paid: { $round: [{ $add: ["$paid", amt] }, 2] },
    balance: { $round: [{ $subtract: ["$balance", amt] }, 2] },
    updatedAt: "$$NOW",
  };
  if (amt > 0 && paymentDate) set.paymentDate = paymentDate;
  const res = await Sale.collection.updateOne({ _id: new mongoose.Types.ObjectId(String(saleId)), ...guard }, [{ $set: set }]);
  return res.modifiedCount === 1;
}
