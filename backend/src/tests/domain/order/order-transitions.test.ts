import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getAdminAllowedStatuses,
  isAdminCancelWithStockRestore,
  isAdminOrderTransitionAllowed,
} from '../../../domain/order/order-transitions.js';

describe('domain order transitions', () => {
  it('blocks pendiente_pago → pagado', () => {
    assert.equal(isAdminOrderTransitionAllowed('pendiente_pago', 'pagado'), false);
  });

  it('allows pendiente_pago → cancelado', () => {
    assert.equal(isAdminOrderTransitionAllowed('pendiente_pago', 'cancelado'), true);
  });

  it('allows pagado → enviado and entregado', () => {
    assert.equal(isAdminOrderTransitionAllowed('pagado', 'enviado'), true);
    assert.equal(isAdminOrderTransitionAllowed('pagado', 'entregado'), true);
    assert.deepEqual(getAdminAllowedStatuses('pagado'), ['enviado', 'entregado', 'cancelado']);
  });

  it('blocks entregado → any', () => {
    assert.deepEqual(getAdminAllowedStatuses('entregado'), []);
    assert.equal(isAdminOrderTransitionAllowed('entregado', 'cancelado'), false);
  });

  it('allows reembolso_pendiente → cancelado only', () => {
    assert.deepEqual(getAdminAllowedStatuses('reembolso_pendiente'), ['cancelado']);
  });

  it('restores stock only for pagado or enviado cancels', () => {
    assert.equal(isAdminCancelWithStockRestore('pagado'), true);
    assert.equal(isAdminCancelWithStockRestore('enviado'), true);
    assert.equal(isAdminCancelWithStockRestore('pendiente_pago'), false);
  });

  it('rejects undefined current status', () => {
    assert.equal(isAdminOrderTransitionAllowed(undefined, 'cancelado'), false);
    assert.deepEqual(getAdminAllowedStatuses(undefined), []);
  });
});
