export function parseShellPort(value = '3000') {
  const port = Number(value);
  if (!/^[1-9][0-9]{0,4}$/.test(value) || port > 65535 || port === 3001) {
    throw new Error('LIFEOS_SHELL_PORT must be a port from 1 to 65535 other than 3001');
  }
  return port;
}
