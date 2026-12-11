// Read-only operator preflight for the single LifeOS host; never provisions or opens a listener.
import {checkNativeDeployment} from '../../plugins/webdeck/server/native-runtime.mjs';
import {parseShellPort} from '../../src/supervisor/shell-port.mjs';
try{
 await checkNativeDeployment(process.env,parseShellPort(process.env.LIFEOS_SHELL_PORT));
 console.log('LifeOS native deployment preflight passed: host TLS, PG17 roles and initialized schema. No listener started.');
 console.log('Browser trust, DNS and port availability require runtime verification.');
}catch{console.error('WebDeck native deployment preflight blocked; verify host certificate, runtime dependencies and dedicated PG17 roles. No database changes were performed.');process.exitCode=1;}
