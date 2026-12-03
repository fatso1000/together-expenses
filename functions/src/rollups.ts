/**
 * Firestore document triggers maintaining pre-computed monthly P&L and GST rollups.
 * Triggered automatically on writes to `workspaces/{workspaceId}/sales/{saleId}` and
 * `workspaces/{workspaceId}/expenses/{expenseId}` (from `src/lib/workspace-cloud.ts`).
 * Reads before/after snapshots and increments `workspaces/{id}/monthlyAggregates/{YYYY-MM}`.
 */
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onDocumentWritten } from "firebase-functions/v2/firestore";

/**
 * Trigger: Firestore `onDocumentWritten` on `workspaces/{workspaceId}/sales/{saleId}`.
 * Auth: Internal Admin SDK trigger (client writes gated by `firestore.rules` `canWriteLedger`).
 * Collections: Reads sale before/after snapshots; increments `workspaces/{workspaceId}/monthlyAggregates/{YYYY-MM}`.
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
      rec:
        | { date?: string; amount?: number; costTotal?: number; gstAmount?: number; status?: string }
        | undefined,
      sign: 1 | -1,
    ) => {
      // Exclude voided/refunded sales to stay consistent with `calculateBusinessPnL` (`src/lib/finance-business.ts`).
      if (!rec || rec.status === "void" || rec.status === "refunded") return;
      const month = rec.date?.slice(0, 7);
      if (!month) return;
      const cur = deltas.get(month) ?? {
        salesCents: 0,
        cogsCents: 0,
        gstCollectedCents: 0,
        count: 0,
      };
      cur.salesCents += sign * (Number.isFinite(Number(rec.amount)) ? Number(rec.amount) : 0);
      cur.cogsCents += sign * (Number.isFinite(Number(rec.costTotal)) ? Number(rec.costTotal) : 0);
      cur.gstCollectedCents += sign * (Number.isFinite(Number(rec.gstAmount)) ? Number(rec.gstAmount) : 0);
      cur.count += sign;
      deltas.set(month, cur);
    };

    apply(before, -1);
    apply(after, 1);

    for (const [month, d] of deltas.entries()) {
      if (d.salesCents === 0 && d.cogsCents === 0 && d.gstCollectedCents === 0 && d.count === 0) {
        continue;
      }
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

/**
 * Trigger: Firestore `onDocumentWritten` on `workspaces/{workspaceId}/expenses/{expenseId}`.
 * Auth: Internal Admin SDK trigger (client writes gated by `firestore.rules` `canWriteLedger`).
 * Collections: Reads expense before/after snapshots; increments `workspaces/{workspaceId}/monthlyAggregates/{YYYY-MM}`.
 */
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
      cur.expensesCents += sign * (Number.isFinite(Number(rec?.amount)) ? Number(rec?.amount) : 0);
      cur.gstPaidCents += sign * (Number.isFinite(Number(rec?.gstAmount)) ? Number(rec?.gstAmount) : 0);
      cur.count += sign;
      deltas.set(month, cur);
    };

    apply(before, -1);
    apply(after, 1);

    for (const [month, d] of deltas.entries()) {
      if (d.expensesCents === 0 && d.gstPaidCents === 0 && d.count === 0) {
        continue;
      }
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
