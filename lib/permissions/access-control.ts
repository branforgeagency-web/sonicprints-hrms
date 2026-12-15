import { connectDB } from "@/lib/mongodb/connect";
import { AccessControl } from "@/models/AccessControl";
import type { UserRole } from "./roles";
import {
  defaultAccessMatrix,
  findSectionByApiPath,
  findSectionByPath,
  normalizeAccessMatrix,
  visibleSectionKeys,
  type AccessMatrix,
  type SidebarSectionKey,
} from "./sidebar";

/**
 * Server-only helpers for the admin-managed sidebar access matrix.
 * The matrix is cached in memory for a short time (it is read on every page
 * and on section-owned API calls) and the cache is cleared on every save.
 */
const CACHE_TTL_MS = 30_000;

interface AccessCache {
  matrix: AccessMatrix;
  updatedAt: string | null;
  expires: number;
}

declare global {
  var accessControlCache: AccessCache | undefined;
}

export async function getAccessMatrix(): Promise<{ matrix: AccessMatrix; updatedAt: string | null }> {
  const cached = globalThis.accessControlCache;
  if (cached && cached.expires > Date.now()) {
    return { matrix: cached.matrix, updatedAt: cached.updatedAt };
  }
  try {
    await connectDB();
    const doc = await AccessControl.findOne({ key: "global" }).lean();
    const matrix = normalizeAccessMatrix(doc?.sections);
    const updatedAt = doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : null;
    globalThis.accessControlCache = { matrix, updatedAt, expires: Date.now() + CACHE_TTL_MS };
    return { matrix, updatedAt };
  } catch (error) {
    // If the database cannot be read, fall back to the built-in defaults
    // (the same access the app had before this module existed).
    console.error("[AccessControl] Failed to load access matrix", error);
    return { matrix: defaultAccessMatrix(), updatedAt: null };
  }
}

export interface AccessChange {
  section: SidebarSectionKey;
  role: UserRole;
  enabled: boolean;
}

/**
 * Applies only the given changes (section + role on/off) to the stored matrix.
 * Reads the latest copy from the database (not the cache) so changes made by
 * another admin in the meantime are kept.
 */
export async function applyAccessChanges(
  changes: readonly AccessChange[],
  updatedBy: string
): Promise<{ matrix: AccessMatrix; updatedAt: string | null }> {
  await connectDB();
  const current = await AccessControl.findOne({ key: "global" }).lean();
  const matrix = normalizeAccessMatrix(current?.sections);
  for (const { section, role, enabled } of changes) {
    const roles = matrix[section].filter((r) => r !== role);
    matrix[section] = enabled ? [...roles, role] : roles;
  }
  const next = normalizeAccessMatrix(matrix);
  const doc = await AccessControl.findOneAndUpdate(
    { key: "global" },
    { key: "global", sections: next, updatedBy },
    { upsert: true, returnDocument: "after", runValidators: true }
  ).lean();
  clearAccessCache();
  return { matrix: next, updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : null };
}

export function clearAccessCache() {
  globalThis.accessControlCache = undefined;
}

export async function getVisibleSections(role: UserRole): Promise<SidebarSectionKey[]> {
  const { matrix } = await getAccessMatrix();
  return visibleSectionKeys(matrix, role);
}

/** False when the page at this path belongs to a section turned off for the role. */
export async function canRoleOpenPath(role: UserRole, pathname: string): Promise<boolean> {
  const section = findSectionByPath(pathname);
  if (!section) return true;
  const { matrix } = await getAccessMatrix();
  return matrix[section.key].includes(role);
}

/** False when the API path is owned by a section turned off for the role. */
export async function canRoleCallApi(role: UserRole, pathname: string): Promise<boolean> {
  const section = findSectionByApiPath(pathname);
  if (!section) return true;
  const { matrix } = await getAccessMatrix();
  return matrix[section.key].includes(role);
}
