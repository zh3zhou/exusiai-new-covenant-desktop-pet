import assert from "node:assert/strict";
import test from "node:test";
import { webpDimensions } from "./webp-utils.mjs";

function losslessHeader(width, height) {
  const widthMinusOne = width - 1;
  const heightMinusOne = height - 1;
  const payload = Buffer.alloc(5);
  payload[0] = 0x2f;
  payload[1] = widthMinusOne & 0xff;
  payload[2] = ((widthMinusOne >> 8) & 0x3f) | ((heightMinusOne & 0x03) << 6);
  payload[3] = (heightMinusOne >> 2) & 0xff;
  payload[4] = (heightMinusOne >> 10) & 0x0f;
  const buffer = Buffer.alloc(26);
  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(18, 4);
  buffer.write("WEBP", 8, "ascii");
  buffer.write("VP8L", 12, "ascii");
  buffer.writeUInt32LE(payload.length, 16);
  payload.copy(buffer, 20);
  return buffer;
}

test("decodes VP8L dimensions above 1024 pixels", () => {
  assert.deepEqual(webpDimensions(losslessHeader(1536, 2288)), { width: 1536, height: 2288 });
});
