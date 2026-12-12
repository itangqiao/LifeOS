import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SHELL_PORT, parseShellPort } from '../src/supervisor/shell-port.mjs';

test('default Shell port avoids common development ports while custom ports remain supported', () => {
  assert.equal(DEFAULT_SHELL_PORT, 43127);
  assert.equal(parseShellPort(), 43127);
  assert.equal(parseShellPort('3002'), 3002);
  assert.throws(() => parseShellPort('3001'), /static preview port/);
  for (const value of ['0', '-1', '65536', '43127;anything', '']) {
    assert.throws(() => parseShellPort(value));
  }
});
