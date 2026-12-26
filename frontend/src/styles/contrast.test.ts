import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(__dirname, "tokens.css"), "utf8");
const tokens: Record<string, string> = {};
for (const m of css.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) tokens[m[1]] = m[2];
const tints: Record<string, [string, number]> = {};
for (const m of css.matchAll(/--tint-([\w-]+):\s*rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/g)) {
  tints[m[1]] = [`#${[m[2], m[3], m[4]].map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`, Number(m[5])];
}

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const over = (fg: RGB, alpha: number, bg: RGB): RGB => fg.map((c, i) => c * alpha + bg[i] * (1 - alpha)) as RGB;
const luminance = ([r, g, b]: RGB) => {
  const [R, G, B] = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
};
const ratio = (a: RGB, b: RGB) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const color = (name: string): RGB => (name === "white" ? [255, 255, 255] : rgb(tokens[name]));
/** A badge's background: the tint over white. */
const tint = (name: string): RGB => over(rgb(tints[name][0]), tints[name][1], [255, 255, 255]);

const WHITE = "white";

// [text, background, minimum]. 4.5 for small text; 3 only where the text is large or bold.
const SMALL_TEXT: [string, string, number][] = [
  ["ink", "white", 4.5],
  ["ink", "page", 4.5],
  ["ink-muted", "white", 4.5],
  ["ink-muted", "page", 4.5],
  ["sea-green-text", "white", 4.5],
  ["sea-green-text", "page", 4.5],
  ["marigold-text", "white", 4.5],
  ["marigold-text", "page", 4.5],
  ["coral-text", "white", 4.5],
  ["coral-text", "page", 4.5],
  ["cerulean-text", "white", 4.5],
  ["cerulean-text", "page", 4.5],
  ["raspberry-text", "white", 4.5],
  ["raspberry-text", "page", 4.5],
  // buttons and fills with text on them
  ["ink", "sea-green", 4.5],
  ["ink", "marigold", 4.5],
  ["ink", "coral", 4.5],
  ["ink", "slate", 4.5],
  ["white", "ink", 4.5],
  ["white", "raspberry-text", 4.5],
  ["white", "cerulean-text", 4.5],
  ["ink-on-dark", "ink", 4.5],
];

test.each(SMALL_TEXT)("%s on %s meets %s:1", (fg, bg, min) => {
  expect(ratio(color(fg), color(bg))).toBeGreaterThanOrEqual(min);
});

const BADGES: [string, string][] = [
  ["sea-green-text", "sea-green"],
  ["marigold-text", "marigold"],
  ["coral-text", "coral"],
  ["cerulean-text", "cerulean"],
  ["raspberry-text", "raspberry"],
  ["ink", "midnight"],
  ["ink-muted", "slate"],
];

test.each(BADGES)("%s on its badge tint (%s) meets 4.5:1", (fg, tintName) => {
  expect(ratio(color(fg), tint(tintName))).toBeGreaterThanOrEqual(4.5);
});

test("the full brand colors are only for fills and large text: white on Cerulean and Raspberry would fail small text", () => {
  expect(ratio(color(WHITE), color("cerulean"))).toBeLessThan(4.5);
  expect(ratio(color(WHITE), color("raspberry"))).toBeLessThan(4.5);
  expect(ratio(color(WHITE), color("cerulean"))).toBeGreaterThanOrEqual(3);
});
