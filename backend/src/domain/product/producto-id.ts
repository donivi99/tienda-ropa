const PREFIX = 'TR';
const PAD = 6;

export function formatProductoId(seq: number): string {
  return `${PREFIX}-${String(seq).padStart(PAD, '0')}`;
}

export function parseProductoIdNumber(code: string): number | null {
  if (!code.startsWith(`${PREFIX}-`)) return null;
  const n = parseInt(code.slice(PREFIX.length + 1), 10);
  return Number.isNaN(n) ? null : n;
}
