/** Random id in the same base-36 alphabet the prototype always used. */
export function getRandId(length = 15): string {
  return Array.from({ length }, () => Math.random().toString(36)[2] ?? "").join("");
}
