import { getFirestore } from "firebase-admin/firestore";
import { onDocumentUpdated } from "firebase-functions/v2/firestore";

/**
 * Fans out workspace identity & lifecycleStatus updates into every member's
 * `users/{uid}.memberships.{workspaceId}` summary document so workspace switchers
 * and access gates stay consistent across all staff accounts, not only the owner.
 */
export const onWorkspaceUpdated = onDocumentUpdated(
  {
    document: "workspaces/{workspaceId}",
    region: "australia-southeast1",
  },
  async (event) => {
    const before = event.data?.before.data() as Record<string, unknown> | undefined;
    const after = event.data?.after.data() as Record<string, unknown> | undefined;
    if (!before || !after) return;

    const changed =
      before.name !== after.name ||
      before.mode !== after.mode ||
      before.lifecycleStatus !== after.lifecycleStatus;
    if (!changed) return;

    const db = getFirestore();
    const workspaceId = event.params.workspaceId;
    const membersSnap = await db
      .collection("workspaces")
      .doc(workspaceId)
      .collection("members")
      .get();

    if (membersSnap.empty) return;

    const batch = db.batch();
    for (const memberDoc of membersSnap.docs) {
      const m = memberDoc.data() as { uid?: string; role?: string };
      const uid = m.uid || memberDoc.id;
      batch.set(
        db.collection("users").doc(uid),
        {
          memberships: {
            [workspaceId]: {
              workspaceId,
              workspaceName: String(after.name ?? "Workspace"),
              mode: String(after.mode ?? "business"),
              role: String(m.role ?? "staff"),
              lifecycleStatus: String(after.lifecycleStatus ?? "active"),
            },
          },
        },
        { merge: true },
      );
    }
    await batch.commit();
  },
);
