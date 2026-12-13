import '../runtime/prepare.mjs';
import type {FilesystemSupervisor} from '../../../src/supervisor/filesystem.ts';

// Exercise the same fixed host-issued admission as a real install. Plain
// marker uploads remain covered separately and cannot execute a runtime.
export async function installReadingForTest(store:FilesystemSupervisor){
 const {token,sha256}=await store.readingBuiltinDetails();
 await store.installBuiltinReading(token,sha256);
 await store.setEnabled('knowledge.reading',true,(await store.status()).token);
}
