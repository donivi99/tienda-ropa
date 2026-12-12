import { getAppRoot } from '../app-root.js';

const products = () => getAppRoot().useCases.products;

export const getAllProducts = (...args: Parameters<ReturnType<typeof products>['getAllProducts']>) =>
  products().getAllProducts(...args);
export const getAllProductsAdmin = (
  ...args: Parameters<ReturnType<typeof products>['getAllProductsAdmin']>
) => products().getAllProductsAdmin(...args);
export const getProductById = (...args: Parameters<ReturnType<typeof products>['getProductById']>) =>
  products().getProductById(...args);
export const createProduct = (...args: Parameters<ReturnType<typeof products>['createProduct']>) =>
  products().createProduct(...args);
export const updateProduct = (...args: Parameters<ReturnType<typeof products>['updateProduct']>) =>
  products().updateProduct(...args);
export const deleteProduct = (...args: Parameters<ReturnType<typeof products>['deleteProduct']>) =>
  products().deleteProduct(...args);
export const toggleProductActive = (
  ...args: Parameters<ReturnType<typeof products>['toggleProductActive']>
) => products().toggleProductActive(...args);
export const getProductsByUser = (
  ...args: Parameters<ReturnType<typeof products>['getProductsByUser']>
) => products().getProductsByUser(...args);
