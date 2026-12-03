/**
 * Legacy end-to-end encrypted (E2EE) Firestore sync engine for device-link mode.
 * Encrypts each `AppData` record client-side with AES-GCM before writing to
 * `privateDatabases/{collectionId}/records` and enforces optimistic revision checks.
 *
 * Connected to:
 * - Instantiated by `src/stores/expenses.ts` when a sync key is connected (`src/lib/sync-link.ts`).
 * - Uses `encrypt`/`decrypt`/`databaseId` from `src/lib/encryption.ts`, `parseBackup` from
 *   `src/lib/storage.ts`, and `getSharedFirestore` from `src/lib/firebase-client.ts`.
 */
import {
  collection,
  doc,
  getDocsFromServer,
  onSnapshot,
  runTransaction,
  writeBatch,
  type Unsubscribe,
  type Firestore,
} from "firebase/firestore";
import type { AppData } from "@/lib/types";
import { emptyData, parseBackup } from "@/lib/storage";
import { databaseId, encrypt, decrypt } from "@/lib/encryption";
import { getSharedFirestore } from "@/lib/firebase-client";

const db = getSharedFirestore();

const LIST_RECORD_KINDS = [
  "expenses",
  "products",
  "shops",
  "frequentPayments",
  "savingsRecords",
  "incomes",
  "goals",
  "sales",
  "stockMovements",
  "dailyCloses",
] as const;

type ListRecordKind = (typeof LIST_RECORD_KINDS)[number];
type RecordValue = {
  kind: ListRecordKind | "settings";
  value: unknown;
};
type CloudRecord = { revision: string; payload: string };

// Firestore caps transactions and write batches at 500 operations; keep safety headroom.
const MAX_TRANSACTION_MUTATIONS = 400;
const BATCH_CHUNK_SIZE = 350;

function canonical(value: unknown): string {
  function ordered(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(ordered);
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, child]) => [key, ordered(child)]),
      );
    }
    return value;
  }
  return JSON.stringify(ordered(value));
}

function records(data: AppData): Map<string, RecordValue> {
  const result = new Map<string, RecordValue>();
  for (const kind of LIST_RECORD_KINDS) {
    const items = (data[kind] ?? []) as Array<{ id: string }>;
    for (const value of items) {
      result.set(`${kind}_${value.id}`, { kind, value });
    }
  }
  result.set("settings", {
    kind: "settings",
    value: {
      profile: data.profile,
      accountsList: data.accountsList ?? [],
      allocationPlan: data.allocationPlan,
      weeklyLimit: data.weeklyLimit,
      limits: data.limits,
      categoryLimits: data.categoryLimits ?? [],
      accounts: data.accounts ?? { globalInitialNZD: 0, nzInitialNZD: 0 },
      salary: data.salary ?? { weeklyAverageNZD: 0, payDayOfWeek: 1 },
      customCategories: data.customCategories ?? [],
    },
  });
  return result;
}

function isListRecordKind(kind: string): kind is ListRecordKind {
  return (LIST_RECORD_KINDS as readonly string[]).includes(kind);
}

export class CloudDatabase {
  private revisions = new Map<string, string>();
  private values = new Map<string, RecordValue>();
  private stop?: Unsubscribe;
  private sequence = 0;
  private collectionId = "";
  private ready = false;
  constructor(
    private secret: string,
    private changed: (data: AppData) => void,
    private status: (message: string) => void,
    private database: Firestore = db,
  ) {}
  async start(seed?: AppData) {
    this.collectionId = await databaseId(this.secret);
    const target = collection(
      this.database,
      "privateDatabases",
      this.collectionId,
      "records",
    );
    const initial = await getDocsFromServer(target);
    if (initial.empty) {
      if (!seed)
        throw new Error("Database not found. Check your connection link.");
      const entries = [...records(seed)];
      // Keep settings last, so a partially uploaded database never looks complete.
      for (let offset = 0; offset < entries.length; offset += 100) {
        const batch = writeBatch(this.database);
        for (const [id, value] of entries.slice(offset, offset + 100)) {
          batch.set(doc(target, id), {
            revision: crypto.randomUUID(),
            payload: await encrypt(this.secret, value, id),
          });
        }
        await batch.commit();
      }
    }
    await new Promise<void>((resolve, reject) => {
      this.stop = onSnapshot(
        target,
        { includeMetadataChanges: true },
        (snapshot) => {
          if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites)
            return;
          const sequence = ++this.sequence;
          void (async () => {
            const next = emptyData();
            const revisions = new Map<string, string>();
            const values = new Map<string, RecordValue>();
            for (const document of snapshot.docs) {
              const record = document.data() as CloudRecord;
              const value = (await decrypt(
                this.secret,
                record.payload,
                document.id,
              )) as RecordValue;
              if (value.kind === "settings") {
                Object.assign(next, value.value);
              } else if (isListRecordKind(value.kind)) {
                (next[value.kind] as unknown[]).push(value.value);
              } else {
                throw new Error("Unexpected database record.");
              }
              revisions.set(document.id, record.revision);
              values.set(document.id, value);
            }
            if (!values.has("settings"))
              throw new Error(
                "Database setup is incomplete. Reconnect from the original device.",
              );
            const validated = parseBackup(JSON.stringify(next));
            if (sequence !== this.sequence) return;
            this.values = records(validated);
            this.revisions = revisions;
            this.ready = true;
            this.changed(validated);
            this.status("Synced");
            resolve();
          })().catch((reason) => {
            this.status("Sync error: " + errorMessage(reason));
            reject(reason);
          });
        },
        (reason) => {
          this.status("Sync error: " + errorMessage(reason));
          reject(reason);
        },
      );
    });
  }
  async save(data: AppData) {
    if (!this.ready) throw new Error("Wait for the database to connect.");
    if (navigator.onLine === false)
      throw new Error(
        "You are offline. Your form is kept open; reconnect to save on all devices.",
      );
    const next = records(data);
    const mutations = [
      ...new Set([...next.keys(), ...this.values.keys()]),
    ].filter(
      (id) => canonical(next.get(id)) !== canonical(this.values.get(id)),
    );
    if (!mutations.length) return;

    const expected = new Map(this.revisions);
    const encrypted = new Map<string, CloudRecord>();
    for (const id of mutations) {
      if (next.has(id)) {
        encrypted.set(id, {
          revision: crypto.randomUUID(),
          payload: await encrypt(this.secret, next.get(id), id),
        });
      }
    }

    if (!this.ready) {
      throw new Error("Database disconnected before save could commit.");
    }

    this.status("Saving…");
    try {
      if (mutations.length <= MAX_TRANSACTION_MUTATIONS) {
        // Optimistic concurrency check via transaction for normal edits
        await runTransaction(this.database, async (transaction) => {
          const references = mutations.map((id) =>
            doc(
              this.database,
              "privateDatabases",
              this.collectionId,
              "records",
              id,
            ),
          );
          const current = await Promise.all(
            references.map((reference) => transaction.get(reference)),
          );
          current.forEach((document, index) => {
            if (document.data()?.revision !== expected.get(mutations[index]))
              throw new Error(
                "Another device changed this record. Review the latest data and try again.",
              );
          });
          references.forEach((reference, index) => {
            const record = encrypted.get(mutations[index]);
            if (record) transaction.set(reference, record);
            else transaction.delete(reference);
          });
        });
      } else {
        // Chunked sequential write batches for large restores/imports (> 400 records)
        const orderedMutations = [
          ...mutations.filter((id) => id !== "settings"),
          ...(mutations.includes("settings") ? ["settings"] : []),
        ];
        for (let offset = 0; offset < orderedMutations.length; offset += BATCH_CHUNK_SIZE) {
          const chunk = orderedMutations.slice(offset, offset + BATCH_CHUNK_SIZE);
          const batch = writeBatch(this.database);
          for (const id of chunk) {
            const reference = doc(
              this.database,
              "privateDatabases",
              this.collectionId,
              "records",
              id,
            );
            const record = encrypted.get(id);
            if (record) batch.set(reference, record);
            else batch.delete(reference);
          }
          await batch.commit();
        }
      }

      for (const id of mutations) {
        const value = next.get(id);
        if (value) {
          this.values.set(id, value);
          this.revisions.set(id, encrypted.get(id)!.revision);
        } else {
          this.values.delete(id);
          this.revisions.delete(id);
        }
      }
      const merged = emptyData();
      for (const record of this.values.values()) {
        if (record.kind === "settings") {
          Object.assign(merged, record.value);
        } else if (isListRecordKind(record.kind)) {
          (merged[record.kind] as unknown[]).push(record.value);
        }
      }
      this.changed(parseBackup(JSON.stringify(merged)));
      this.status("Synced");
    } catch (reason) {
      this.status("Changes not synced");
      throw reason;
    }
  }
  close() {
    this.stop?.();
    this.sequence++;
    this.ready = false;
  }
}

function errorMessage(reason: unknown) {
  return reason instanceof Error ? reason.message : "Please reconnect.";
}
