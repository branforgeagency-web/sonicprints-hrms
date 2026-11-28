/** Escape user input before using it inside a RegExp (prevents crashes / ReDoS). */
export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function searchRegex(input: string): RegExp {
  return new RegExp(escapeRegex(input.trim().slice(0, 100)), "i");
}
