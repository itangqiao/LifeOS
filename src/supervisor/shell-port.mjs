export const DEFAULT_SHELL_PORT = 43127;

export function parseShellPort(value = String(DEFAULT_SHELL_PORT)) {
  const port = Number(value);
  if (!/^[1-9][0-9]{0,4}$/.test(value) || port > 65535 || port === 3001) {
    throw new Error('LIFEOS_SHELL_PORT must be a port from 1 to 65535 other than the static preview port 3001');
  }
  return port;
}
