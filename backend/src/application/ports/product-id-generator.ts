export interface ProductIdGenerator {
  nextProductoId(): Promise<string>;
}
