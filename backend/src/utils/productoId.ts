export { formatProductoId, parseProductoIdNumber } from '../domain/product/producto-id.js';

import { parseProductoIdNumber } from '../domain/product/producto-id.js';

export async function getMaxProductoIdNumber(
  db: FirebaseFirestore.Firestore,
): Promise<number> {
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
