/** Regenerates public/icon*.{svg,png} from the mark. Run: pnpm exec tsx scripts/make-icons.ts */
import { writeFile } from "node:fs/promises";
import sharp from "sharp";
import { MARK_COLORS } from "../src/components/brand/mark";

const strokes = (fill?: string) =>
  MARK_COLORS.map(
    (c, i) =>
      `<rect x="27.5" y="8" width="9" height="21" rx="4.5" fill="${fill ?? c}" transform="rotate(${i * 60} 32 32)"/>`,
  ).join("");
const icon = (radius: number, inset: number) => {
  const k = (512 - inset * 2) / 64;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="#141a3c"/><g transform="translate(${inset} ${inset}) scale(${k})">${strokes()}</g></svg>`;
};
const png = (svg: string, size: number, file: string) =>
  sharp(Buffer.from(svg)).resize(size, size).png().toFile(`public/${file}`);

async function main() {
  await writeFile("public/icon.svg", icon(112, 36));
  await writeFile(
    "public/icon-mono.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${strokes("#000")}</svg>`,
  );
  await png(icon(112, 36), 192, "icon-192.png");
  await png(icon(112, 36), 512, "icon-512.png");
  await png(icon(0, 84), 512, "icon-maskable-512.png");
  await png(icon(0, 52), 180, "apple-touch-icon.png");
}
void main();
