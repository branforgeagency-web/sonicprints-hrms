import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb/connect";
import { StockItem, type IStockItem } from "@/models/StockItem";
import { StockMovement, type AdjustmentReason } from "@/models/StockMovement";
import { Supplier } from "@/models/Supplier";
import { Order } from "@/models/Order";
import { AppError } from "@/lib/utils/errors";
import { searchRegex } from "@/lib/utils/regex";
import { businessDate, parseBusinessDate } from "@/lib/utils/dates";
import type { StockMovementInput } from "@/lib/validations/schemas";
import { assertStockOption } from "@/services/stock-options.service";

const { ObjectId } = mongoose.Types;

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const round2 = (n: number) => Math.round(n * 100) / 100;

const CATEGORY_PREFIX: Record<string, string> = {
  paper: "PAP",
  ink: "INK",
  toner: "TON",
  vinyl: "VIN",
  flex: "FLX",
  plates: "PLT",
  lamination: "LAM",
  packaging: "PKG",
  other: "OTH",
};

/** Orders in these states can no longer receive material. */
const CLOSED_ORDER_STATUSES = ["delivered", "cancelled"];

function toObjectId(id: string, label: string) {
  if (!mongoose.isValidObjectId(id)) throw new AppError(`Invalid ${label}.`);
  return new ObjectId(id);
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

export async function listStockItems(filters?: {
  search?: string;
  category?: string;
  lowStock?: boolean;
  includeInactive?: boolean;
}) {
  await connectDB();
  const query: Record<string, unknown> = {};
  if (!filters?.includeInactive) query.isActive = true;
  if (filters?.category && filters.category !== "all") query.category = String(filters.category);
  if (filters?.search && filters.search.trim()) {
    const regex = searchRegex(filters.search);
    query.$or = [{ name: regex }, { sku: regex }, { location: regex }];
  }
  if (filters?.lowStock) {
    query.$expr = { $lte: ["$currentQty", "$reorderLevel"] };
  }
  const items = await StockItem.find(query)
    .populate("preferredSupplier", "name phone")
    .sort({ category: 1, name: 1 })
    .lean();
  return items.map((i) => ({
    ...i,
    stockValue: round2(i.currentQty * i.avgCost),
    isLow: i.currentQty <= i.reorderLevel,
  }));
}

export async function getLowStockItems(limit = 10) {
  await connectDB();
  return StockItem.find({
    isActive: true,
    $expr: { $lte: ["$currentQty", "$reorderLevel"] },
  })
    .select("sku name unit currentQty reorderLevel category")
    .sort({ currentQty: 1 })
    .limit(limit)
    .lean();
}

export async function getStockSummary() {
  await connectDB();
  const [agg] = await StockItem.aggregate<{
    totalItems: number;
    totalValue: number;
    lowStockCount: number;
    outOfStockCount: number;
  }>([
    { $match: { isActive: true } },
    {
      $group: {
        _id: null,
        totalItems: { $sum: 1 },
        totalValue: { $sum: { $multiply: ["$currentQty", "$avgCost"] } },
        lowStockCount: {
          $sum: { $cond: [{ $lte: ["$currentQty", "$reorderLevel"] }, 1, 0] },
        },
        outOfStockCount: { $sum: { $cond: [{ $lte: ["$currentQty", 0] }, 1, 0] } },
      },
    },
  ]);
  return {
    totalItems: agg?.totalItems ?? 0,
    totalValue: round2(agg?.totalValue ?? 0),
    lowStockCount: agg?.lowStockCount ?? 0,
    outOfStockCount: agg?.outOfStockCount ?? 0,
  };
}

async function generateSku(category: string): Promise<string> {
  const custom = category.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase();
  const prefix = CATEGORY_PREFIX[category] ?? (custom.length === 3 ? custom : "STK");
  const existing = await StockItem.find({ sku: new RegExp(`^${prefix}-\\d+$`) })
    .select("sku")
    .lean();
  const max = existing.reduce((acc, i) => {
    const n = Number(i.sku.split("-")[1]);
    return Number.isFinite(n) && n > acc ? n : acc;
  }, 0);
  return `${prefix}-${String(max + 1).padStart(4, "0")}`;
}

export async function createStockItem(
  input: {
    sku?: string;
    name: string;
    category: IStockItem["category"];
    unit: IStockItem["unit"];
    reorderLevel: number;
    location?: string;
    preferredSupplierId?: string | null;
    notes?: string;
    isActive?: boolean;
    openingQty?: number;
    openingUnitCost?: number;
  },
  userId: string
) {
  await connectDB();
  if (input.preferredSupplierId && !(await Supplier.exists({ _id: input.preferredSupplierId }))) {
    throw new AppError("Selected supplier not found.");
  }
  await assertStockOption("category", input.category);
  await assertStockOption("unit", input.unit);
  const sku = input.sku?.trim() ? input.sku.trim().toUpperCase() : await generateSku(input.category);

  const item = await StockItem.create({
    sku,
    name: input.name,
    category: input.category,
    unit: input.unit,
    reorderLevel: input.reorderLevel,
    location: input.location ?? "",
    preferredSupplier: input.preferredSupplierId || null,
    notes: input.notes ?? "",
    isActive: input.isActive ?? true,
    currentQty: 0,
    avgCost: 0,
  });

  // Opening stock is recorded as a movement so the ledger always explains the balance.
  if (input.openingQty && input.openingQty > 0) {
    await recordMovement(
      {
        type: "adjustment",
        itemId: String(item._id),
        quantity: input.openingQty,
        reason: "opening-stock",
        notes: "Opening stock",
        date: undefined,
      },
      userId,
      { openingUnitCost: input.openingUnitCost ?? 0 }
    );
  }

  return StockItem.findById(item._id).lean();
}

export async function updateStockItem(
  id: string,
  input: Record<string, unknown>
) {
  await connectDB();
  const existing = await StockItem.findById(id).lean();
  if (!existing) return null;

  const update: Record<string, unknown> = { ...input };
  // Only validate list values that actually change, so items on a since-hidden value can still be edited.
  if (typeof input.category === "string" && input.category !== existing.category) {
    await assertStockOption("category", input.category);
  }
  if (typeof input.unit === "string" && input.unit !== existing.unit) {
    await assertStockOption("unit", input.unit);
  }
  // Quantity and cost can only change through stock movements.
  delete update.currentQty;
  delete update.avgCost;
  delete update.openingQty;
  delete update.openingUnitCost;
  delete update.preferredSupplierId;
  if ("preferredSupplierId" in input) {
    const supplierId = input.preferredSupplierId as string | null | undefined;
    if (supplierId && !(await Supplier.exists({ _id: supplierId }))) {
      throw new AppError("Selected supplier not found.");
    }
    update.preferredSupplier = supplierId || null;
  }
  if (typeof update.sku === "string") {
    if (!update.sku.trim()) delete update.sku;
    else update.sku = update.sku.trim().toUpperCase();
  }
  if (update.unit && update.unit !== existing.unit && (await StockMovement.exists({ item: id }))) {
    throw new AppError(
      "The unit cannot be changed after stock has been recorded. Create a new item instead."
    );
  }

  return StockItem.findByIdAndUpdate(id, update, { new: true, runValidators: true })
    .populate("preferredSupplier", "name phone")
    .lean();
}

export async function deleteStockItem(id: string) {
  await connectDB();
  if (await StockMovement.exists({ item: id })) {
    throw new AppError(
      "This item has stock history. Mark it inactive instead of deleting it.",
      409
    );
  }
  return StockItem.findByIdAndDelete(id).lean();
}

// ---------------------------------------------------------------------------
// Movements (the only way quantities change)
// ---------------------------------------------------------------------------

/** Atomically add stock and recompute weighted-average cost. */
async function addStock(
  itemId: mongoose.Types.ObjectId,
  quantity: number,
  unitCost: number,
  requireActive = true
) {
  const newQty = { $add: ["$currentQty", quantity] };
  return StockItem.collection.findOneAndUpdate(
    requireActive ? { _id: itemId, isActive: true } : { _id: itemId },
    [
      {
        $set: {
          avgCost: {
            $cond: [
              { $gt: [newQty, 0] },
              {
                $round: [
                  {
                    $divide: [
                      {
                        $add: [
                          { $multiply: [{ $max: ["$currentQty", 0] }, "$avgCost"] },
                          quantity * unitCost,
                        ],
                      },
                      newQty,
                    ],
                  },
                  4,
                ],
              },
              "$avgCost",
            ],
          },
          currentQty: { $round: [newQty, 3] },
          updatedAt: "$$NOW",
        },
      },
    ],
    { returnDocument: "after" }
  );
}

/** Atomically remove stock; fails (returns null) if there is not enough on hand. */
async function removeStock(itemId: mongoose.Types.ObjectId, quantity: number) {
  return StockItem.collection.findOneAndUpdate(
    { _id: itemId, isActive: true, currentQty: { $gte: quantity } },
    [
      {
        $set: {
          currentQty: { $round: [{ $subtract: ["$currentQty", quantity] }, 3] },
          updatedAt: "$$NOW",
        },
      },
    ],
    { returnDocument: "after" }
  );
}

/** Net quantity and cost of an item issued to an order (issues minus returns). */
async function getOrderItemBalance(orderId: mongoose.Types.ObjectId, itemId: mongoose.Types.ObjectId) {
  const rows = await StockMovement.aggregate<{ _id: string; qty: number; cost: number }>([
    { $match: { order: orderId, item: itemId, type: { $in: ["issue", "return"] } } },
    { $group: { _id: "$type", qty: { $sum: { $abs: "$quantity" } }, cost: { $sum: "$totalCost" } } },
  ]);
  const issued = rows.find((r) => r._id === "issue");
  const returned = rows.find((r) => r._id === "return");
  return {
    netQty: round3((issued?.qty ?? 0) - (returned?.qty ?? 0)),
    netCost: round2((issued?.cost ?? 0) - (returned?.cost ?? 0)),
  };
}

export async function recordMovement(
  input: StockMovementInput,
  userId: string,
  options?: { openingUnitCost?: number }
) {
  await connectDB();
  const itemId = toObjectId(input.itemId, "stock item");
  const item = await StockItem.findById(itemId).lean();
  if (!item) throw new AppError("Stock item not found.", 404);
  if (!item.isActive) throw new AppError("This stock item is inactive. Re-activate it first.");

  const date = input.date ? parseBusinessDate(input.date) : businessDate();
  if (Number.isNaN(date.getTime())) throw new AppError("Invalid date.");
  if (date.getTime() > businessDate().getTime()) {
    throw new AppError("Stock entries cannot be dated in the future.");
  }

  const quantity = round3(input.quantity);
  let signedQty = 0;
  let unitCost = 0;
  let orderId: mongoose.Types.ObjectId | null = null;
  let supplierId: mongoose.Types.ObjectId | null = null;
  let billNumber = "";
  let reason: AdjustmentReason | null = null;
  let updated: Awaited<ReturnType<typeof addStock>> = null;

  switch (input.type) {
    case "purchase": {
      if (input.supplierId) {
        supplierId = toObjectId(input.supplierId, "supplier");
        if (!(await Supplier.exists({ _id: supplierId }))) throw new AppError("Supplier not found.");
      }
      billNumber = input.billNumber ?? "";
      unitCost = input.unitCost;
      signedQty = quantity;
      updated = await addStock(itemId, quantity, unitCost);
      break;
    }
    case "issue": {
      orderId = toObjectId(input.orderId, "order");
      const order = await Order.findById(orderId).select("status orderNumber").lean();
      if (!order) throw new AppError("Order not found.");
      if (CLOSED_ORDER_STATUSES.includes(order.status)) {
        throw new AppError(`Order ${order.orderNumber} is ${order.status}; material cannot be issued to it.`);
      }
      unitCost = item.avgCost;
      signedQty = -quantity;
      updated = await removeStock(itemId, quantity);
      if (!updated) {
        const fresh = await StockItem.findById(itemId).select("currentQty unit").lean();
        throw new AppError(
          `Not enough stock. Available: ${fresh?.currentQty ?? 0} ${fresh?.unit ?? item.unit}, requested: ${quantity}.`
        );
      }
      break;
    }
    case "return": {
      orderId = toObjectId(input.orderId, "order");
      if (!(await Order.exists({ _id: orderId }))) throw new AppError("Order not found.");
      const balance = await getOrderItemBalance(orderId, itemId);
      if (quantity > balance.netQty) {
        throw new AppError(
          `Only ${balance.netQty} ${item.unit} of this item is issued to the order, so you cannot return ${quantity}.`
        );
      }
      // Return at the cost it was issued at, so the order's material cost stays accurate.
      unitCost = balance.netQty > 0 ? round2(balance.netCost / balance.netQty) : item.avgCost;
      signedQty = quantity;
      updated = await addStock(itemId, quantity, unitCost);
      break;
    }
    case "adjustment": {
      reason = input.reason;
      if (quantity > 0) {
        const isOpening = input.reason === "opening-stock";
        unitCost = isOpening ? options?.openingUnitCost ?? item.avgCost : item.avgCost;
        signedQty = quantity;
        updated = await addStock(itemId, quantity, unitCost);
      } else {
        const remove = Math.abs(quantity);
        unitCost = item.avgCost;
        signedQty = -remove;
        updated = await removeStock(itemId, remove);
        if (!updated) {
          const fresh = await StockItem.findById(itemId).select("currentQty unit").lean();
          throw new AppError(
            `Cannot remove ${remove}. Only ${fresh?.currentQty ?? 0} ${fresh?.unit ?? item.unit} in stock.`
          );
        }
      }
      break;
    }
  }

  if (!updated) throw new AppError("Stock item could not be updated. It may be inactive.");

  try {
    const movement = await StockMovement.create({
      item: itemId,
      type: input.type,
      quantity: signedQty,
      unitCost: round2(unitCost),
      totalCost: round2(Math.abs(signedQty) * unitCost),
      balanceAfter: updated.currentQty as number,
      date,
      order: orderId,
      supplier: supplierId,
      billNumber,
      reason,
      notes: input.notes ?? "",
      createdBy: userId,
    });
    return StockMovement.findById(movement._id)
      .populate("item", "sku name unit")
      .populate("order", "orderNumber title")
      .populate("supplier", "name")
      .populate("createdBy", "name")
      .lean();
  } catch (error) {
    // Undo the quantity change so stock and ledger never disagree.
    await StockItem.collection.updateOne(
      { _id: itemId },
      [{ $set: { currentQty: { $round: [{ $max: [{ $subtract: ["$currentQty", signedQty] }, 0] }, 3] } } }]
    );
    throw error;
  }
}

export async function listMovements(filters?: {
  itemId?: string;
  orderId?: string;
  supplierId?: string;
  type?: string;
  from?: string;
  to?: string;
  limit?: number;
}) {
  await connectDB();
  const query: Record<string, unknown> = {};
  if (filters?.itemId && mongoose.isValidObjectId(filters.itemId)) query.item = filters.itemId;
  if (filters?.orderId && mongoose.isValidObjectId(filters.orderId)) query.order = filters.orderId;
  if (filters?.supplierId && mongoose.isValidObjectId(filters.supplierId)) query.supplier = filters.supplierId;
  if (filters?.type && filters.type !== "all") query.type = String(filters.type);
  if (filters?.from || filters?.to) {
    const range: Record<string, Date> = {};
    if (filters.from) range.$gte = parseBusinessDate(filters.from);
    if (filters.to) range.$lte = parseBusinessDate(filters.to);
    query.date = range;
  }
  return StockMovement.find(query)
    .populate("item", "sku name unit")
    .populate("order", "orderNumber title")
    .populate("supplier", "name")
    .populate("createdBy", "name")
    .sort({ date: -1, createdAt: -1 })
    .limit(Math.min(filters?.limit ?? 500, 5000))
    .lean();
}

/** Material cost per order (issues minus returns). */
export async function getOrderMaterialCosts(orderIds?: mongoose.Types.ObjectId[]) {
  await connectDB();
  const match: Record<string, unknown> = { type: { $in: ["issue", "return"] }, order: { $ne: null } };
  if (orderIds) match.order = { $in: orderIds };
  const rows = await StockMovement.aggregate<{ _id: mongoose.Types.ObjectId; cost: number }>([
    { $match: match },
    {
      $group: {
        _id: "$order",
        cost: {
          $sum: { $cond: [{ $eq: ["$type", "issue"] }, "$totalCost", { $multiply: ["$totalCost", -1] }] },
        },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), round2(r.cost)]));
}

// ---------------------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------------------

export async function listSuppliers(search?: string, includeInactive = false) {
  await connectDB();
  const query: Record<string, unknown> = {};
  if (!includeInactive) query.isActive = true;
  if (search && search.trim()) {
    const regex = searchRegex(search);
    query.$or = [{ name: regex }, { contactPerson: regex }, { phone: regex }, { gstNumber: regex }];
  }
  return Supplier.find(query).sort({ name: 1 }).lean();
}

export async function deleteSupplier(id: string) {
  await connectDB();
  const [used, preferred] = await Promise.all([
    StockMovement.exists({ supplier: id }),
    StockItem.exists({ preferredSupplier: id }),
  ]);
  if (used || preferred) {
    throw new AppError(
      "This supplier is linked to purchases or stock items. Mark it inactive instead.",
      409
    );
  }
  return Supplier.findByIdAndDelete(id).lean();
}

// ---------------------------------------------------------------------------
// Monthly Register (day-by-day USED / WASTE / PURCHASED per material)
// ---------------------------------------------------------------------------

export const REGISTER_KINDS = ["used", "waste", "purchased"] as const;
export type RegisterKind = (typeof REGISTER_KINDS)[number];

export interface RegisterDay {
  used: number;
  waste: number;
  purchased: number;
  /** Net of count corrections / opening-stock / other adjustments (signed). */
  adjusted: number;
}

export interface RegisterItem {
  _id: string;
  sku: string;
  name: string;
  unit: string;
  category: string;
  reorderLevel: number;
  isActive: boolean;
  opening: number;
  days: Record<number, RegisterDay>;
  totals: RegisterDay;
  closing: number;
}

export interface MonthlyRegister {
  month: string;
  daysInMonth: number;
  /** Last day of the month that can be edited (days after today are locked). 0 = whole month is in the future. */
  lastEditableDay: number;
  items: RegisterItem[];
}

const WASTE_REASONS = ["wastage", "damage"];

/** Aggregation expression that puts each movement in a register bucket. */
const BUCKET_EXPR = {
  $switch: {
    branches: [
      { case: { $eq: ["$type", "purchase"] }, then: "purchased" },
      { case: { $in: ["$type", ["issue", "return", "usage"]] }, then: "used" },
      {
        case: { $and: [{ $eq: ["$type", "adjustment"] }, { $in: ["$reason", WASTE_REASONS] }] },
        then: "waste",
      },
    ],
    default: "adjusted",
  },
};

/** used/waste are shown as positive "taken out" numbers; purchased/adjusted as "added". */
const BUCKET_SIGN: Record<keyof RegisterDay, number> = {
  used: -1,
  waste: -1,
  purchased: 1,
  adjusted: 1,
};

function parseMonth(month: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) throw new AppError("Month must be in YYYY-MM format.");
  const year = Number(m[1]);
  const mon = Number(m[2]);
  if (mon < 1 || mon > 12) throw new AppError("Invalid month.");
  const start = new Date(Date.UTC(year, mon - 1, 1));
  const end = new Date(Date.UTC(year, mon, 1));
  const daysInMonth = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  return { start, end, daysInMonth };
}

const emptyDay = (): RegisterDay => ({ used: 0, waste: 0, purchased: 0, adjusted: 0 });

export async function getMonthlyRegister(month: string, filters?: { category?: string }): Promise<MonthlyRegister> {
  await connectDB();
  const { start, end, daysInMonth } = parseMonth(month);

  const [openingRows, monthRows] = await Promise.all([
    StockMovement.aggregate<{ _id: mongoose.Types.ObjectId; qty: number }>([
      { $match: { date: { $lt: start } } },
      { $group: { _id: "$item", qty: { $sum: "$quantity" } } },
    ]),
    StockMovement.aggregate<{
      _id: { item: mongoose.Types.ObjectId; day: number; bucket: keyof RegisterDay };
      qty: number;
    }>([
      { $match: { date: { $gte: start, $lt: end } } },
      {
        $group: {
          _id: { item: "$item", day: { $dayOfMonth: "$date" }, bucket: BUCKET_EXPR },
          qty: { $sum: "$quantity" },
        },
      },
    ]),
  ]);

  const itemsWithActivity = new Set(monthRows.map((r) => String(r._id.item)));
  const itemQuery: Record<string, unknown> = {
    $or: [{ isActive: true }, { _id: { $in: [...itemsWithActivity].map((id) => new ObjectId(id)) } }],
  };
  if (filters?.category && filters.category !== "all") itemQuery.category = String(filters.category);
  const items = await StockItem.find(itemQuery)
    .select("sku name unit category reorderLevel isActive")
    .sort({ category: 1, name: 1 })
    .lean();

  const opening = new Map(openingRows.map((r) => [String(r._id), round3(r.qty)]));
  const byItem = new Map<string, Record<number, RegisterDay>>();
  for (const r of monthRows) {
    const key = String(r._id.item);
    const days = byItem.get(key) ?? {};
    const day = days[r._id.day] ?? emptyDay();
    day[r._id.bucket] = round3(day[r._id.bucket] + BUCKET_SIGN[r._id.bucket] * r.qty);
    days[r._id.day] = day;
    byItem.set(key, days);
  }

  const today = businessDate();
  const lastEditableDay =
    today.getTime() >= end.getTime() ? daysInMonth : today.getTime() < start.getTime() ? 0 : today.getUTCDate();

  return {
    month,
    daysInMonth,
    lastEditableDay,
    items: items.map((i) => {
      const id = String(i._id);
      const days = byItem.get(id) ?? {};
      const totals = emptyDay();
      for (const d of Object.values(days)) {
        totals.used = round3(totals.used + d.used);
        totals.waste = round3(totals.waste + d.waste);
        totals.purchased = round3(totals.purchased + d.purchased);
        totals.adjusted = round3(totals.adjusted + d.adjusted);
      }
      const open = opening.get(id) ?? 0;
      return {
        _id: id,
        sku: i.sku,
        name: i.name,
        unit: i.unit,
        category: i.category,
        reorderLevel: i.reorderLevel,
        isActive: i.isActive,
        opening: open,
        days,
        totals,
        closing: round3(open + totals.purchased - totals.used - totals.waste + totals.adjusted),
      };
    }),
  };
}

/**
 * Set one register cell (item + day + kind) to a new total.
 * The difference from the current total is posted to the ledger as a correction movement,
 * so the ledger always explains the register and current stock stays in sync.
 */
export async function setRegisterCell(
  input: { itemId: string; date: string; kind: RegisterKind; value: number; unitCost?: number | null },
  userId: string
) {
  await connectDB();
  const itemId = toObjectId(input.itemId, "stock item");
  const item = await StockItem.findById(itemId).lean();
  if (!item) throw new AppError("Stock item not found.", 404);
  if (!item.isActive) throw new AppError(`${item.name} is inactive. Re-activate it first.`);

  const date = parseBusinessDate(input.date);
  if (Number.isNaN(date.getTime())) throw new AppError("Invalid date.");
  if (date.getTime() > businessDate().getTime()) {
    throw new AppError("Stock entries cannot be dated in the future.");
  }

  const value = round3(input.value);
  if (value < 0) throw new AppError("Value cannot be negative.");

  // Current total for this cell, and the part that came from order issues/returns (not editable here).
  const rows = await StockMovement.aggregate<{
    _id: { bucket: string; type: string; linked: boolean };
    qty: number;
  }>([
    { $match: { item: itemId, date } },
    {
      $group: {
        _id: {
          bucket: BUCKET_EXPR,
          type: "$type",
          linked: {
            $or: [
              { $ne: [{ $ifNull: ["$sale", null] }, null] },
              { $ne: [{ $ifNull: ["$purchase", null] }, null] },
            ],
          },
        },
        qty: { $sum: "$quantity" },
      },
    },
  ]);
  const sign = BUCKET_SIGN[input.kind];
  const inBucket = rows.filter((r) => r._id.bucket === input.kind);
  const current = round3(inBucket.reduce((acc, r) => acc + sign * r.qty, 0));
  const delta = round3(value - current);
  if (delta === 0) return { changed: false };

  if (input.kind === "used") {
    // Use from orders and Daily Sales entries can only be changed at its source.
    const fromOrders = round3(
      inBucket.filter((r) => r._id.type !== "usage" || r._id.linked).reduce((acc, r) => acc - r.qty, 0)
    );
    if (value < fromOrders) {
      throw new AppError(
        `${formatNum(fromOrders)} ${item.unit} of this day's use came from orders or Daily Sales entries. ` +
          `To go below that, change those entries instead.`
      );
    }
  }

  if (input.kind === "purchased") {
    const fromPurchases = round3(inBucket.filter((r) => r._id.linked).reduce((acc, r) => acc + r.qty, 0));
    if (value < fromPurchases) {
      throw new AppError(
        `${formatNum(fromPurchases)} ${item.unit} of this day's purchases came from Daily Purchases entries. ` +
          `To go below that, change those entries instead.`
      );
    }
  }

  // Signed change to stock: used/waste up => stock down; purchased up => stock up.
  const stockChange = round3(input.kind === "purchased" ? delta : -delta);
  const type = input.kind === "used" ? "usage" : input.kind === "waste" ? "adjustment" : "purchase";

  let unitCost = item.avgCost;
  if (input.kind === "purchased" && stockChange > 0 && input.unitCost != null && input.unitCost >= 0) {
    unitCost = input.unitCost;
  }

  const updated =
    stockChange > 0 ? await addStock(itemId, stockChange, unitCost) : await removeStock(itemId, -stockChange);
  if (!updated) {
    const fresh = await StockItem.findById(itemId).select("currentQty unit").lean();
    throw new AppError(
      `Not enough stock of ${item.name}. Available now: ${formatNum(fresh?.currentQty ?? 0)} ${
        fresh?.unit ?? item.unit
      }, needed: ${formatNum(Math.abs(stockChange))}.`
    );
  }

  const isCorrection = current > 0;
  try {
    await StockMovement.create({
      item: itemId,
      type,
      quantity: stockChange,
      unitCost: round2(unitCost),
      totalCost: round2(Math.abs(stockChange) * unitCost),
      balanceAfter: updated.currentQty as number,
      date,
      reason: input.kind === "waste" ? "wastage" : null,
      notes: isCorrection
        ? `Daily register correction (${formatNum(current)} → ${formatNum(value)})`
        : "Daily register entry",
      createdBy: userId,
    });
  } catch (error) {
    await StockItem.collection.updateOne(
      { _id: itemId },
      [{ $set: { currentQty: { $round: [{ $max: [{ $subtract: ["$currentQty", stockChange] }, 0] }, 3] } } }]
    );
    throw error;
  }

  return { changed: true, previous: current, value, currentQty: updated.currentQty as number };
}

function formatNum(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 }).format(n);
}

// ---------------------------------------------------------------------------
// Daily Sales -> stock
// ---------------------------------------------------------------------------

/**
 * Change stock for a Daily Sales entry. quantity < 0 uses stock (sale), > 0 puts it back
 * (sale edited or deleted). Recorded as "usage" linked to the sale, so it shows as USED
 * in the Monthly Register.
 */
export async function moveStockForSale(params: {
  itemId: string;
  quantity: number;
  date: Date;
  saleId: mongoose.Types.ObjectId;
  saleNumber: string;
  userId: string;
  note: string;
}) {
  await connectDB();
  const itemId = toObjectId(params.itemId, "stock item");
  const quantity = round3(params.quantity);
  if (quantity === 0) return;
  const item = await StockItem.findById(itemId).lean();
  if (!item) throw new AppError("The stock item for this sale no longer exists.");

  let updated: Awaited<ReturnType<typeof addStock>>;
  if (quantity < 0) {
    if (!item.isActive) throw new AppError(`${item.name} is inactive in Stock.`);
    updated = await removeStock(itemId, -quantity);
    if (!updated) {
      const fresh = await StockItem.findById(itemId).select("currentQty unit").lean();
      throw new AppError(
        `Not enough ${item.name} in stock. Available: ${formatNum(fresh?.currentQty ?? 0)} ${
          fresh?.unit ?? item.unit
        }, needed: ${formatNum(-quantity)}.`
      );
    }
  } else {
    // Returning stock works even if the item was made inactive since.
    updated = await addStock(itemId, quantity, item.avgCost, false);
    if (!updated) throw new AppError("Could not return stock for this sale.");
  }

  try {
    await StockMovement.create({
      item: itemId,
      type: "usage",
      quantity,
      unitCost: round2(item.avgCost),
      totalCost: round2(Math.abs(quantity) * item.avgCost),
      balanceAfter: Math.max(0, updated.currentQty as number),
      date: params.date,
      sale: params.saleId,
      notes: `${params.note} ${params.saleNumber}`,
      createdBy: params.userId,
    });
  } catch (error) {
    await StockItem.collection.updateOne({ _id: itemId }, [
      { $set: { currentQty: { $round: [{ $max: [{ $subtract: ["$currentQty", quantity] }, 0] }, 3] } } },
    ]);
    throw error;
  }
}

/** Active stock items for the sale form (no costs). */
export async function listStockItemsForSales() {
  await connectDB();
  const items = await StockItem.find({ isActive: true }).select("name unit currentQty").sort({ name: 1 }).lean();
  return items.map((i) => ({ _id: String(i._id), name: i.name, unit: i.unit, currentQty: i.currentQty }));
}

// ---------------------------------------------------------------------------
// Daily Purchases -> stock
// ---------------------------------------------------------------------------

/**
 * Add stock for a Daily Purchases entry (quantity > 0), or take it back when the entry is
 * deleted (quantity < 0). Recorded as a "purchase" linked to the entry, so it shows as
 * PURCHASED in the Monthly Register and updates the average cost.
 */
export async function moveStockForPurchase(params: {
  itemId: string;
  quantity: number;
  unitCost: number;
  date: Date;
  purchaseId: mongoose.Types.ObjectId;
  purchaseNumber: string;
  supplierId?: mongoose.Types.ObjectId | null;
  billNumber?: string;
  userId: string;
  note: string;
}) {
  await connectDB();
  const itemId = toObjectId(params.itemId, "stock item");
  const quantity = round3(params.quantity);
  if (quantity === 0) return;
  const item = await StockItem.findById(itemId).lean();
  if (!item) throw new AppError("Stock item not found.");

  let updated: Awaited<ReturnType<typeof addStock>>;
  if (quantity > 0) {
    if (!item.isActive) throw new AppError(`${item.name} is inactive in Stock.`);
    updated = await addStock(itemId, quantity, params.unitCost);
    if (!updated) throw new AppError(`Could not add ${item.name} to stock.`);
  } else {
    updated = await removeStock(itemId, -quantity);
    if (!updated) {
      const fresh = await StockItem.findById(itemId).select("currentQty unit").lean();
      throw new AppError(
        `${item.name}: only ${formatNum(fresh?.currentQty ?? 0)} ${fresh?.unit ?? item.unit} left in stock, ` +
          `so the ${formatNum(-quantity)} bought in ${params.purchaseNumber} can't be taken back (some was already used).`
      );
    }
  }

  try {
    await StockMovement.create({
      item: itemId,
      type: "purchase",
      quantity,
      unitCost: round2(params.unitCost),
      totalCost: round2(Math.abs(quantity) * params.unitCost),
      balanceAfter: Math.max(0, updated.currentQty as number),
      date: params.date,
      purchase: params.purchaseId,
      supplier: params.supplierId ?? null,
      billNumber: params.billNumber ?? "",
      notes: `${params.note} ${params.purchaseNumber}`,
      createdBy: params.userId,
    });
  } catch (error) {
    await StockItem.collection.updateOne({ _id: itemId }, [
      { $set: { currentQty: { $round: [{ $max: [{ $subtract: ["$currentQty", quantity] }, 0] }, 3] } } },
    ]);
    throw error;
  }
}
