import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onDocumentWritten } from "firebase-functions/v2/firestore";

/**
 * Maintains pre-computed `workspaces/{workspaceId}/monthlyAggregates/{YYYY-MM}`
 * rollups whenever sales or expenses are created, edited, or deleted.
 * Allows medium-client 12-month reports to read 12 docs instead of 20,000+ records.
 */
export const onSaleWrite = onDocumentWritten(
  {
    document: "workspaces/{workspaceId}/sales/{saleId}",
    region: "australia-southeast1",
  },
  async (event) => {
    const db = getFirestore();
    const workspaceId = event.params.workspaceId;
    const before = event.data?.before.data() as
      | { date?: string; amount?: number; costTotal?: number; gstAmount?: number; status?: string }
      | undefined;
    const after = event.data?.after.data() as
      | { date?: string; amount?: number; costTotal?: number; gstAmount?: number; status?: string }
      | undefined;

    const deltas = new Map<
      string,
      { salesCents: number; cogsCents: number; gstCollectedCents: number; count: number }
    >();

    const apply = (
      rec: { date?: string; amount?: number; costTotal?: number; gstAmount?: number } | undefined,
      sign: 1 | -1,
    ) => {
      const month = rec?.date?.slice(0, 7);
      if (!month) return;
      const cur = deltas.get(month) ?? {
        salesCents: 0,
        cogsCents: 0,
        gstCollectedCents: 0,
        count: 0,
      };
      cur.salesCents += sign * Number(rec?.amount ?? 0);
      cur.cogsCents += sign * Number(rec?.costTotal ?? 0);
      cur.gstCollectedCents += sign * Number(rec?.gstAmount ?? 0);
      cur.count += sign;
      deltas.set(month, cur);
    };

    apply(before, -1);
    apply(after, 1);

    for (const [month, d] of deltas.entries()) {
      await db
        .collection("workspaces")
        .doc(workspaceId)
        .collection("monthlyAggregates")
        .doc(month)
        .set(
          {
            month,
            salesCents: FieldValue.increment(d.salesCents),
            cogsCents: FieldValue.increment(d.cogsCents),
            gstCollectedCents: FieldValue.increment(d.gstCollectedCents),
            saleCount: FieldValue.increment(d.count),
            updatedAt: Date.now(),
          },
          { merge: true },
        );
    }
  },
);

export const onExpenseWrite = onDocumentWritten(
  {
    document: "workspaces/{workspaceId}/expenses/{expenseId}",
    region: "australia-southeast1",
  },
  async (event) => {
    const db = getFirestore();
    const workspaceId = event.params.workspaceId;
    const before = event.data?.before.data() as
      | { date?: string; amount?: number; gstAmount?: number }
      | undefined;
    const after = event.data?.after.data() as
      | { date?: string; amount?: number; gstAmount?: number }
      | undefined;

    const deltas = new Map<
      string,
      { expensesCents: number; gstPaidCents: number; count: number }
    >();

    const apply = (
      rec: { date?: string; amount?: number; gstAmount?: number } | undefined,
      sign: 1 | -1,
    ) => {
      const month = rec?.date?.slice(0, 7);
      if (!month) return;
      const cur = deltas.get(month) ?? {
        expensesCents: 0,
        gstPaidCents: 0,
        count: 0,
      };
      cur.expensesCents += sign * Number(rec?.amount ?? 0);
      cur.gstPaidCents += sign * Number(rec?.gstAmount ?? 0);
      cur.count += sign;
      deltas.set(month, cur);
    };

    apply(before, -1);
    apply(after, 1);

    for (const [month, d] of deltas.entries()) {
      await db
        .collection("workspaces")
        .doc(workspaceId)
        .collection("monthlyAggregates")
        .doc(month)
        .set(
          {
            month,
            expensesCents: FieldValue.increment(d.expensesCents),
            gstPaidCents: FieldValue.increment(d.gstPaidCents),
            expenseCount: FieldValue.increment(d.count),
            updatedAt: Date.now(),
          },
          { merge: true },
        );
    }
  },
);
