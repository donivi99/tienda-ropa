import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import {
  validate,
  validateCheckEmail,
  validateContactMessage,
  validateRegister,
} from '../../../adapters/http/middleware/validate.js';

function mockRes() {
  const res = {
    statusCode: 200,
    body: null as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  } as Response & { statusCode: number; body: unknown };
  return res;
}

describe('adapters http validate middleware', () => {
  it('validate() returns 400 when schema fails', () => {
    const middleware = validate(() => 'campo inválido');
    const res = mockRes();
    let nextCalled = false;
    middleware({ body: {} } as Request, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.body, { error: 'campo inválido' });
  });

  it('validate() calls next when schema passes', () => {
    const middleware = validate(() => null);
    const res = mockRes();
    let nextCalled = false;
    middleware({ body: {} } as Request, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
  });

  it('validateCheckEmail requires a valid email', () => {
    assert.equal(validateCheckEmail({ email: 'bad' }), 'Email válido requerido');
    assert.equal(validateCheckEmail({ email: 'a@b.com' }), null);
  });

  it('validateRegister and validateContactMessage enforce length rules', () => {
    assert.match(validateRegister({ email: 'a@b.com', nombre: 'A' }) ?? '', /Nombre/);
    assert.equal(validateRegister({ email: 'a@b.com', nombre: 'Ana' }), null);
    assert.match(validateContactMessage({ clientName: 'Ana', message: 'corto' }) ?? '', /Mensaje/);
    assert.equal(
      validateContactMessage({ clientName: 'Ana', message: 'Mensaje de contacto válido' }),
      null,
    );
  });
});
