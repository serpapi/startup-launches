const UNIT_VALUES: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9 };

export function formatAmount(amount = "") {
  if (/undisclosed|unknown|n\/a/i.test(amount)) return "";
  const short = amount
    .replace(/^(?:USD\s?|US\$)/i, "$")
    .replace(/\s?million\b/i, "M")
    .replace(/\s?billion\b/i, "B")
    .replace(/\s?thousand\b/i, "K")
    .replace(/\s?([kmb])$/i, (_, unit: string) => unit.toUpperCase());
  const hasUnit = /[KMB]$/.test(short);
  return hasUnit || Number(short.replace(/[^\d.]/g, "")) >= 1000 ? short : "";
}

export function amountValue(amount = "") {
  const match = /([\d.,]+)\s*([KMB])?/i.exec(amount);
  if (!match) return 0;
  return Number(match[1].replace(/,/g, "")) * (UNIT_VALUES[(match[2] ?? "").toUpperCase()] ?? 1);
}

export function fundingSummary(round: { amount: string; stage: string; purpose: string }) {
  const money = formatAmount(round.amount);
  const kind = round.stage ? `${round.stage.toLowerCase()} funding` : "";
  const raised = money ? `Raised ${money}${kind ? ` in ${kind}` : ""}` : `Raised ${kind || "money"}`;
  return round.purpose ? `${raised} to ${round.purpose}` : raised;
}
