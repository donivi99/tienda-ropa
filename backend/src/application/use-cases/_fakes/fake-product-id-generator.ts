import type { ProductIdGenerator } from '../../ports/product-id-generator.js';

export class FakeProductIdGenerator implements ProductIdGenerator {
  private counter = 0;
  readonly ids: string[] = [];

  setNextIds(...ids: string[]): void {
    this.ids.push(...ids);
  }

  async nextProductoId(): Promise<string> {
    if (this.ids.length > 0) {
      return this.ids.shift()!;
    }
    this.counter += 1;
    return `PRD-${String(this.counter).padStart(4, '0')}`;
  }
}