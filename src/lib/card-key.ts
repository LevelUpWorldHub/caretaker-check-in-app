import type { CheckIn } from "@/lib/types";

/**
 * React key for a check-in card. It includes `updatedAt` so the card remounts
 * after every saved change and its local draft state resets to the stored
 * wording (see f92b6b8).
 */
export function checkInCardKey(item: Pick<CheckIn, "id" | "updatedAt">): string {
  return `${item.id}:${item.updatedAt}`;
}
