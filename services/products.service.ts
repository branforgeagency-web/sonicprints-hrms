import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb/connect";
import { Product } from "@/models/Product";
import { StockItem } from "@/models/StockItem";
import { AppError } from "@/lib/utils/errors";
import { searchRegex } from "@/lib/utils/regex";
import type { ProductInput } from "@/lib/validations/schemas";
import { STARTER_PRODUCTS } from "@/lib/data/products-seed";
import { matchStockItem } from "@/lib/utils/stock-match";

export const nameKey = (name: string) => name.trim().replace(/\s+/g, " ").toUpperCase();
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Which rate column a customer type uses. */
export function rateFieldFor(customerType: string): "agentRate" | "regularRate" | "tfRate" | "customerRate" {
  const t = customerType.trim().toLowerCase();
  if (t.includes("agent")) return "agentRate";
  if (t.includes("regular")) return "regularRate";
  if (t === "tf" || t.includes("thought")) return "tfRate";
  return "customerRate";
}

async function nextCode() {
  const rows = await Product.find({ code: /^SP\d+$/ }).select("code").lean();
  const max = rows.reduce((m, r) => Math.max(m, Number(r.code.slice(2)) || 0), 0);
  return `SP${String(max + 1).padStart(3, "0")}`;
}

async function resolveStock(stockItemId: string | null | undefined) {
  if (!stockItemId) return null;
  if (!mongoose.isValidObjectId(stockItemId)) throw new AppError("Invalid stock item.");
  const item = await StockItem.findById(stockItemId).select("_id").lean();
  if (!item) throw new AppError("Stock item not found.");
  return item._id;
}

function toDoc(input: Partial<ProductInput>) {
  const doc: Record<string, unknown> = {};
  for (const k of ["machine", "uom", "notes", "isActive"] as const) if (input[k] !== undefined) doc[k] = input[k];
  for (const k of ["agentRate", "regularRate", "tfRate", "customerRate"] as const) if (input[k] !== undefined) doc[k] = round2(input[k]!);
  if (input.name !== undefined) {
    doc.name = input.name.trim().replace(/\s+/g, " ");
    doc.nameKey = nameKey(input.name);
  }
  return doc;
}

export async function listProducts(filters: { search?: string; machine?: string; includeInactive?: boolean }) {
  await connectDB();
  const query: Record<string, unknown> = {};
  if (!filters.includeInactive) query.isActive = true;
  if (filters.machine && filters.machine !== "all") query.machine = filters.machine;
  if (filters.search?.trim()) {
    const rx = searchRegex(filters.search);
    query.$or = [{ name: rx }, { code: rx }, { machine: rx }];
  }
  const [products, machines] = await Promise.all([
    Product.find(query).populate("stockItem", "name unit").sort({ code: 1 }).lean(),
    Product.distinct("machine", { machine: { $ne: "" } }),
  ]);
  return { products, machines: (machines as string[]).sort() };
}

export async function createProduct(input: ProductInput) {
  await connectDB();
  const code = input.code?.trim() ? input.code.trim().toUpperCase() : await nextCode();
  if (await Product.exists({ code })) throw new AppError(`Item code ${code} is already used.`, 409);
  if (await Product.exists({ nameKey: nameKey(input.name) })) throw new AppError(`"${input.name}" is already in the list.`, 409);
  const stockItem = await resolveStock(input.stockItemId);
  const product = await Product.create({
    ...toDoc(input),
    code,
    stockItem,
    stockPerUnit: stockItem ? input.stockPerUnit || 1 : 0,
  });
  return product.toObject();
}

export async function updateProduct(id: string, input: Partial<ProductInput>) {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) return null;
  const update = toDoc(input);
  if (input.code !== undefined && input.code.trim()) {
    const code = input.code.trim().toUpperCase();
    if (await Product.exists({ code, _id: { $ne: id } })) throw new AppError(`Item code ${code} is already used.`, 409);
    update.code = code;
  }
  if (update.nameKey && (await Product.exists({ nameKey: update.nameKey, _id: { $ne: id } }))) {
    throw new AppError(`"${input.name}" is already in the list.`, 409);
  }
  if (input.stockItemId !== undefined) {
    const stockItem = await resolveStock(input.stockItemId);
    update.stockItem = stockItem;
    update.stockPerUnit = stockItem ? input.stockPerUnit || 1 : 0;
  } else if (input.stockPerUnit !== undefined) {
    update.stockPerUnit = input.stockPerUnit;
  }
  return Product.findByIdAndUpdate(id, update, { new: true, runValidators: true }).populate("stockItem", "name unit").lean();
}

export async function deleteProduct(id: string) {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) return null;
  return Product.findByIdAndDelete(id).lean();
}

/** Load the 147-product starter list; existing codes / names are skipped. */
export async function importStarterProducts() {
  await connectDB();
  const existing = await Product.find().select("code nameKey").lean();
  const codes = new Set(existing.map((p) => p.code));
  const names = new Set(existing.map((p) => p.nameKey));
  const toAdd = STARTER_PRODUCTS.filter((p) => !codes.has(p.code) && !names.has(nameKey(p.name))).map((p) => ({
    code: p.code,
    machine: p.machine,
    name: p.name,
    nameKey: nameKey(p.name),
    uom: p.uom || "NOS",
  }));
  if (toAdd.length) await Product.insertMany(toAdd, { ordered: false });
  const { linked } = await autoLinkProductsToStock();
  return { added: toAdd.length, skipped: STARTER_PRODUCTS.length - toAdd.length, linked };
}

/** Match unlinked products (e.g. "130 GSM - SS") to active Stock items (e.g. "130 GSM") at 1 per unit. */
export async function autoLinkProductsToStock() {
  await connectDB();
  const [products, stockItems] = await Promise.all([
    Product.find({ $or: [{ stockItem: null }, { stockItem: { $exists: false } }] })
      .select("_id name")
      .lean(),
    StockItem.find({ isActive: true }).select("_id name").lean(),
  ]);
  if (!products.length || !stockItems.length) {
    return { linked: 0, unmatched: products.length };
  }
  const ops: mongoose.AnyBulkWriteOperation[] = [];
  for (const p of products) {
    const matched = matchStockItem(p.name, stockItems);
    if (matched) {
      ops.push({
        updateOne: {
          filter: { _id: p._id },
          update: { $set: { stockItem: matched._id, stockPerUnit: 1 } },
        },
      });
    }
  }
  if (ops.length) await Product.bulkWrite(ops);
  return { linked: ops.length, unmatched: products.length - ops.length };
}

/** Active products for the sale form. */
export async function listProductsForSales() {
  await connectDB();
  const rows = await Product.find({ isActive: true })
    .select("code name uom agentRate regularRate tfRate customerRate stockItem stockPerUnit")
    .sort({ code: 1 })
    .lean();
  return rows.map((p) => ({
    code: p.code,
    name: p.name,
    uom: p.uom,
    rates: { agentRate: p.agentRate, regularRate: p.regularRate, tfRate: p.tfRate, customerRate: p.customerRate },
    stockItemId: p.stockItem ? String(p.stockItem) : "",
    stockPerUnit: p.stockPerUnit,
  }));
}
