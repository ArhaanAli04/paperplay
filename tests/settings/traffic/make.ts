/** Made example.json once:  node tests/settings/traffic/make.ts */
import { writeFileSync } from "node:fs";
import { randomFrom } from "../../../trial/random.ts";

const SECONDS = 600;
const random = randomFrom(5);
const north: number[] = [];
const east: number[] = [];
for (let second = 0; second < SECONDS; second++) {
  if (random() < 0.2) north.push(second);
  if (random() < 0.12) east.push(second);
}
writeFileSync(new URL("example.json", import.meta.url), `${JSON.stringify({ seconds: SECONDS, north, east })}\n`);
