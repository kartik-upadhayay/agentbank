// All money in AgentBank is integer paise: 150000 paise = ₹1,500.
// Integers avoid floating-point rounding errors (0.1 + 0.2 !== 0.3).

export const PAISE_PER_RUPEE = 100;

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * PAISE_PER_RUPEE);
}

export function paiseToRupees(paise: number): number {
  return paise / PAISE_PER_RUPEE;
}

/** 150000 → "₹1,500" ; 149950 → "₹1,499.50" (Indian digit grouping). */
export function formatRupees(paise: number): string {
  const negative = paise < 0;
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / PAISE_PER_RUPEE);
  const rem = abs % PAISE_PER_RUPEE;
  const grouped = groupIndian(rupees);
  const body = rem === 0 ? grouped : `${grouped}.${String(rem).padStart(2, "0")}`;
  return `${negative ? "−" : ""}₹${body}`;
}

/** 1234567 → "12,34,567" — last three digits, then groups of two. */
function groupIndian(n: number): string {
  const s = String(n);
  if (s.length <= 3) return s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${last3}`;
}

export function sumPaise(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}
