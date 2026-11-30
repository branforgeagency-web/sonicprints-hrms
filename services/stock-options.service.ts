import { connectDB } from "@/lib/mongodb/connect";
import { StockOption, type StockOptionKind } from "@/models/StockOption";
import { StockItem, STOCK_CATEGORIES, STOCK_UNITS } from "@/models/StockItem";
import { AppError } from "@/lib/utils/errors";

const DEFAULTS: Record<StockOptionKind, readonly string[]> = {
  category: STOCK_CATEGORIES,
  unit: STOCK_UNITS,
};

const KIND_LABEL: Record<StockOptionKind, string> = { category: "Category", unit: "Unit" };

function defaultLabel(kind: StockOptionKind, value: string) {
  // Categories read better capitalised ("Paper"); units stay as typed ("sheets", "sq-ft").
  return kind === "category" ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/** Stored value for a user-entered label: "Sticker Avery" -> "sticker-avery". */
export function toOptionValue(label: string) {
  return label
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

/** Insert built-in values once (idempotent), so existing items keep working. */
async function ensureDefaults() {
  const ops = (Object.keys(DEFAULTS) as StockOptionKind[]).flatMap((kind) =>
    DEFAULTS[kind].map((value) => ({
      updateOne: {
        filter: { kind, value },
        update: { $setOnInsert: { kind, value, label: defaultLabel(kind, value), isActive: true } },
        upsert: true,
      },
    }))
  );
  await StockOption.bulkWrite(ops, { ordered: false });
}

let defaultsReady: Promise<void> | null = null;

export async function listStockOptions(includeInactive = false) {
  await connectDB();
  defaultsReady ??= ensureDefaults().catch((e) => {
    defaultsReady = null;
    throw e;
  });
  await defaultsReady;

  const query = includeInactive ? {} : { isActive: true };
  const [options, usage] = await Promise.all([
    StockOption.find(query).sort({ kind: 1, label: 1 }).lean(),
    StockItem.aggregate<{ _id: { kind: string; value: string }; count: number }>([
      {
        $facet: {
          category: [{ $group: { _id: "$category", count: { $sum: 1 } } }],
          unit: [{ $group: { _id: "$unit", count: { $sum: 1 } } }],
        },
      },
      {
        $project: {
          all: {
            $concatArrays: [
              { $map: { input: "$category", in: { _id: { kind: "category", value: "$$this._id" }, count: "$$this.count" } } },
              { $map: { input: "$unit", in: { _id: { kind: "unit", value: "$$this._id" }, count: "$$this.count" } } },
            ],
          },
        },
      },
      { $unwind: "$all" },
      { $replaceRoot: { newRoot: "$all" } },
    ]),
  ]);
  const used = new Map(usage.map((u) => [`${u._id.kind}:${u._id.value}`, u.count]));
  const rows = options.map((o) => ({
    _id: String(o._id),
    kind: o.kind,
    value: o.value,
    label: o.label,
    isActive: o.isActive,
    itemCount: used.get(`${o.kind}:${o.value}`) ?? 0,
  }));
  return {
    categories: rows.filter((r) => r.kind === "category"),
    units: rows.filter((r) => r.kind === "unit"),
  };
}

export async function createStockOption(input: { kind: StockOptionKind; label: string }, userId: string) {
  await connectDB();
  const label = input.label.trim().replace(/\s+/g, " ");
  const value = toOptionValue(label);
  if (!value) throw new AppError("Enter a name.");

  const existing = await StockOption.findOne({ kind: input.kind, value }).lean();
  if (existing) {
    if (existing.isActive) {
      throw new AppError(`${KIND_LABEL[input.kind]} "${existing.label}" already exists.`, 409);
    }
    // Re-activate a previously removed value instead of failing.
    return StockOption.findByIdAndUpdate(existing._id, { isActive: true, label }, { new: true }).lean();
  }
  return (await StockOption.create({ kind: input.kind, value, label, createdBy: userId })).toObject();
}

/** Remove a value from the dropdown. Values still used by items are hidden, not deleted. */
export async function removeStockOption(id: string) {
  await connectDB();
  const option = await StockOption.findById(id).lean();
  if (!option) throw new AppError("Option not found.", 404);
  const inUse = await StockItem.countDocuments({ [option.kind]: option.value });
  if (inUse > 0) {
    throw new AppError(
      `${inUse} stock item${inUse === 1 ? " uses" : "s use"} "${option.label}". Change ${
        inUse === 1 ? "that item" : "those items"
      } first.`,
      409
    );
  }
  await StockOption.deleteOne({ _id: option._id });
  return { removed: true };
}

/** Throws unless `value` is an active option of `kind`. */
export async function assertStockOption(kind: StockOptionKind, value: string) {
  await listStockOptions(); // makes sure defaults exist
  const ok = await StockOption.exists({ kind, value: value.toLowerCase(), isActive: true });
  if (!ok) throw new AppError(`${KIND_LABEL[kind]} "${value}" is not in the list. Add it first.`);
}
