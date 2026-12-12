import { formatProductoId, parseProductoIdNumber } from '../../domain/product/producto-id.js';
import type { ProductIdGenerator } from '../../application/ports/product-id-generator.js';
import { getAdminDb } from './firebase.js';

const COUNTER_DOC = 'counters/products';

export async function getMaxProductoIdNumber(): Promise<number> {
  const db = getAdminDb();
  const snapshot = await db.collection('products').get();
  let max = 0;
  for (const doc of snapshot.docs) {
    const code = doc.data().productoId as string | undefined;
    if (!code) continue;
    const n = parseProductoIdNumber(code);
    if (n !== null && n > max) max = n;
  }
  return max;
}

async function ensureProductoIdCounter(): Promise<void> {
  const db = getAdminDb();
  const counterRef = db.doc(COUNTER_DOC);
  const snap = await counterRef.get();
  if (snap.exists && typeof snap.data()?.last === 'number') return;
  const max = await getMaxProductoIdNumber();
  await counterRef.set({ last: max }, { merge: true });
}

export function createFirestoreProductIdGenerator(): ProductIdGenerator {
  return {
    async nextProductoId(): Promise<string> {
      const db = getAdminDb();
      const counterRef = db.doc(COUNTER_DOC);
      await ensureProductoIdCounter();
      return db.runTransaction(async (tx) => {
        const counterSnap = await tx.get(counterRef);
        const last = counterSnap.data()?.last as number;
        const next = last + 1;
        const productoId = formatProductoId(next);
        tx.update(counterRef, { last: next });
        return productoId;
      });
    },
  };
}
