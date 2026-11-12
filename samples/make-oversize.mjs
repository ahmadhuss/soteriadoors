// Creates samples/invalid/oversize-6mb.pdf: a valid PDF header followed by padding, 6 MB in total.
// Used to confirm the 5 MB upload limit. Run:  node samples/make-oversize.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const target = fileURLToPath(new URL("./invalid/oversize-6mb.pdf", import.meta.url));
const size = 6 * 1024 * 1024;
const buffer = Buffer.alloc(size, 0x20);
buffer.write("%PDF-1.4\n", 0, "latin1");
buffer.write("\n%%EOF\n", size - 7, "latin1");
writeFileSync(target, buffer);
console.log(`Wrote ${target} (${(size / 1024 / 1024).toFixed(1)} MB)`);
