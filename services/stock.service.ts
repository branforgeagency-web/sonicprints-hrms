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
  const prefix = CATEGORY_PREFIX[category] ?? "STK";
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
async function addStock(itemId: mongoose.Types.ObjectId, quantity: number, unitCost: number) {
  const newQty = { $add: ["$currentQty", quantity] };
  return StockItem.collection.findOneAndUpdate(
    { _id: itemId, isActive: true },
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
