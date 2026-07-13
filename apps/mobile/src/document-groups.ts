import type { BusinessDocumentItem, PublicBusinessDocument } from "@assist/shared";

export type PublicBusinessDocumentGroup = {
  id: string;
  document: PublicBusinessDocument;
  deliveries: PublicBusinessDocument[];
  firstSentAt: string;
  latestSentAt: string;
};

function normalizeText(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function normalizePhone(value: string | null | undefined) {
  return (value ?? "").replace(/\D/g, "");
}

function normalizeMoney(value: number) {
  return Number(value || 0).toFixed(2);
}

function normalizeItems(items: BusinessDocumentItem[]) {
  return JSON.stringify(
    items.map((item) => ({
      description: normalizeText(item.description),
      quantity: normalizeText(item.quantity),
      unitCost: normalizeMoney(Number(item.unitCost) || 0)
    }))
  );
}

function documentGroupKey(document: PublicBusinessDocument) {
  return [
    document.kind,
    normalizeText(document.customerName),
    normalizePhone(document.customerPhone),
    normalizeText(document.customerEmail),
    normalizeMoney(document.totalSold),
    normalizeMoney(document.amountPaid),
    normalizeMoney(document.balance),
    normalizeItems(document.items)
  ].join("|");
}

export function groupBusinessDocuments(documents: PublicBusinessDocument[]) {
  const grouped = new Map<string, PublicBusinessDocument[]>();
  for (const document of documents) {
    const key = documentGroupKey(document);
    grouped.set(key, [...(grouped.get(key) ?? []), document]);
  }

  return [...grouped.entries()]
    .map(([id, deliveries]): PublicBusinessDocumentGroup => {
      const sorted = [...deliveries].sort(
        (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
      );
      const firstSentAt = sorted[sorted.length - 1]?.createdAt ?? sorted[0]?.createdAt ?? "";
      const latestSentAt = sorted[0]?.createdAt ?? firstSentAt;
      return {
        id,
        document: sorted[0],
        deliveries: sorted,
        firstSentAt,
        latestSentAt
      };
    })
    .sort((left, right) => new Date(right.latestSentAt).getTime() - new Date(left.latestSentAt).getTime());
}
