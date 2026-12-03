/**
 * Firestore triggers keeping denormalized `users/{uid}.memberships` summaries and
 * `ownerUid` synchronized with workspace and member documents.
 * Triggered automatically on `workspaces/{workspaceId}` updates and
 * `workspaces/{workspaceId}/members/{memberUid}` writes (`src/lib/workspace-cloud.ts`).
 */
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { onDocumentUpdated, onDocumentWritten } from "firebase-functions/v2/firestore";

/**
 * Trigger: Firestore `onDocumentUpdated` on `workspaces/{workspaceId}`.
 * Auth: Internal Admin SDK trigger (no client caller).
 * Collections: Reads `workspaces/{workspaceId}/members`; batch-merges `users/{uid}.memberships.{workspaceId}`
 * so workspace switchers and access gates stay consistent across all staff accounts.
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

/**
 * Trigger: Firestore `onDocumentWritten` on `workspaces/{workspaceId}/members/{memberUid}`.
 * Auth: Internal Admin SDK trigger (client member writes gated by `firestore.rules`).
 * Collections: Reads `workspaces/{workspaceId}` & `users/{memberUid}`; updates or prunes `users/{memberUid}.memberships.{workspaceId}`
 * and completes `workspace.ownerUid` transfer when an invited `store_owner` joins.
 */
export const onMemberWritten = onDocumentWritten(
  {
    document: "workspaces/{workspaceId}/members/{memberUid}",
    region: "australia-southeast1",
  },
  async (event) => {
    const db = getFirestore();
    const workspaceId = event.params.workspaceId;
    const memberUid = event.params.memberUid;
    const after = event.data?.after.data() as
      | { uid?: string; email?: string; role?: string; status?: string }
      | undefined;

    const userRef = db.collection("users").doc(memberUid);

    if (!after || after.status !== "active") {
      // Member removed or deactivated: prune stale entry from `users/{uid}.memberships`.
      const userSnap = await userRef.get();
      if (!userSnap.exists) return;
      await userRef.update({
        [`memberships.${workspaceId}`]: FieldValue.delete(),
      });
      return;
    }

    const wsRef = db.collection("workspaces").doc(workspaceId);
    const wsSnap = await wsRef.get();
    if (!wsSnap.exists) return;

    const ws = wsSnap.data() as Record<string, unknown>;
    const normalizedMemberEmail = String(after.email ?? "").trim().toLowerCase();
    const normalizedOwnerEmail = String(ws.ownerEmail ?? "").trim().toLowerCase();

    // If a white-glove store was created before the owner registered, `ownerUid` temporarily
    // pointed to the Platform Owner. Transfer `ownerUid` once the invited store_owner joins.
    if (
      after.role === "store_owner" &&
      normalizedMemberEmail &&
      normalizedMemberEmail === normalizedOwnerEmail &&
      ws.ownerUid !== memberUid
    ) {
      await wsRef.update({
        ownerUid: memberUid,
        updatedAt: Date.now(),
      });
    }

    await userRef.set(
      {
        memberships: {
          [workspaceId]: {
            workspaceId,
            workspaceName: String(ws.name ?? "Workspace"),
            mode: String(ws.mode ?? "business"),
            role: String(after.role ?? "staff"),
            lifecycleStatus: String(ws.lifecycleStatus ?? "active"),
          },
        },
      },
      { merge: true },
    );
  },
);
