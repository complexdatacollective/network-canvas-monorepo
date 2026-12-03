// Prints the interview hash of protocol version documents (ResourceTrait.php):
//   tsx scripts/media-hash.ts <version.json>...
import fs from 'node:fs';

import { hashProtocol, validateProtocol } from '@codaco/protocol-validation';

for (const file of process.argv.slice(2)) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a version document that ResourceTrait.php stored
  const doc = JSON.parse(fs.readFileSync(file, 'utf8')) as { protocol: string };
  const v = await validateProtocol(JSON.parse(doc.protocol));
  console.log(
    file.split('/').pop(),
    v.success ? hashProtocol(v.data) : 'invalid',
  );
}
