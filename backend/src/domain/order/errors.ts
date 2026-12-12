export class StockInsufficientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StockInsufficientError';
  }
}

export function isStockInsufficientError(err: unknown): boolean {
  return err instanceof StockInsufficientError;
}
