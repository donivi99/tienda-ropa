import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROTECTED_ADMIN_EMAIL,
  getProtectedAdminEmail,
  isProtectedAdminEmail,
} from '../../../domain/user/admin-policy.js';

describe('domain admin-policy', () => {
  it('recognizes default protected admin email', () => {
    assert.equal(isProtectedAdminEmail(PROTECTED_ADMIN_EMAIL), true);
    assert.equal(isProtectedAdminEmail('Admin@TiendaRopa.com'), true);
  });

  it('recognizes env override email', () => {
    assert.equal(isProtectedAdminEmail('boss@example.com', 'boss@example.com'), true);
    assert.equal(isProtectedAdminEmail('other@example.com', 'boss@example.com'), false);
  });

  it('rejects empty emails', () => {
    assert.equal(isProtectedAdminEmail(''), false);
    assert.equal(isProtectedAdminEmail(null), false);
  });

  it('getProtectedAdminEmail prefers env then default', () => {
    assert.equal(getProtectedAdminEmail('custom@x.com'), 'custom@x.com');
    assert.equal(getProtectedAdminEmail(null), PROTECTED_ADMIN_EMAIL);
  });
});
