// Cutest Kitten Picture Showdown — entry program.
// Copies the AI-generated kitten image (entry.png, shipped beside this
// file) to MAKEFUN_OUTPUT_DIR (default '/output').
// Node 22, standard library only. Deterministic: the output is a
// byte-for-byte copy of the shipped entry.png.

import { copyFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1_048_576;
const MAX_DIMENSION = 1024;

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

// Resolve entry.png from beside this file, never from the working directory.
const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = join(here, "entry.png");

// Validate the shipped image before copying.
let sourceBytes: Buffer;
try {
  sourceBytes = readFileSync(sourcePath);
} catch {
  fail(`cannot read ${sourcePath}`);
}

if (sourceBytes.length > MAX_BYTES) {
  fail(
    `entry.png is ${sourceBytes.length} bytes, over the 1,048,576 byte limit`,
  );
}

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
if (!sourceBytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
  fail("entry.png is not a PNG file (bad signature)");
}

const ihdrLength = sourceBytes.readUInt32BE(8);
const ihdrType = sourceBytes.toString("ascii", 12, 16);
if (ihdrType !== "IHDR" || ihdrLength !== 13) {
  fail("entry.png has no valid IHDR chunk");
}
const width = sourceBytes.readUInt32BE(16);
const height = sourceBytes.readUInt32BE(20);
if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
  fail(`entry.png is ${width}x${height}, over the 1024x1024 limit`);
}
if (width === 0 || height === 0) {
  fail("entry.png has a zero dimension");
}

// A whole PNG ends with an IEND chunk: 4-byte length (0), the ASCII
// type "IEND", and its CRC. Check the tail so a truncated file fails.
const IEND_TAIL = Buffer.from([
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);
if (
  sourceBytes.length < 12 ||
  !sourceBytes.subarray(sourceBytes.length - 12).equals(IEND_TAIL)
) {
  fail("entry.png is truncated (no IEND chunk at the end)");
}

const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const outputPath = join(outputDir, "entry.png");

mkdirSync(outputDir, { recursive: true });
copyFileSync(sourcePath, outputPath);

// Validate the copy after writing. Re-read the copied file's own
// header (signature, IHDR dimensions) and size and fail if any of
// them differ from the source's, instead of only comparing bytes.
const copiedBytes = readFileSync(outputPath);
if (!copiedBytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
  fail("output entry.png is not a PNG file (bad signature)");
}
const copiedIhdrLength = copiedBytes.readUInt32BE(8);
const copiedIhdrType = copiedBytes.toString("ascii", 12, 16);
if (copiedIhdrType !== "IHDR" || copiedIhdrLength !== 13) {
  fail("output entry.png has no valid IHDR chunk");
}
const copiedWidth = copiedBytes.readUInt32BE(16);
const copiedHeight = copiedBytes.readUInt32BE(20);
if (copiedWidth !== width || copiedHeight !== height) {
  fail(
    `output entry.png is ${copiedWidth}x${copiedHeight}, ` +
      `expected ${width}x${height}`,
  );
}
const outputSize = statSync(outputPath).size;
if (outputSize !== sourceBytes.length) {
  fail(
    `output entry.png is ${outputSize} bytes, ` +
      `expected ${sourceBytes.length}`,
  );
}
if (!copiedBytes.equals(sourceBytes)) {
  fail("output entry.png differs from the shipped entry.png");
}

console.log(
  `wrote ${outputPath} (${outputSize} bytes, ${width}x${height} PNG)`,
);
