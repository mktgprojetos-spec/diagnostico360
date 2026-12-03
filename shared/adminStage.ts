/** Em que ponto do caminho a cliente está. É isso que decide o que a administradora pode fazer no painel. */
export type Stage = "answering" | "awaiting_payment" | "to_review" | "released";

export function stageOf(row: { status: string; paymentStatus: string }): Stage {
  if (row.status === "approved") return "released";
  if (row.status === "draft") return "answering";
  if (row.paymentStatus !== "paid") return "awaiting_payment";
  return "to_review";
}
