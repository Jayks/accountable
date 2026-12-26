import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const SRC = resolve(__dirname);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

function importsOf(file: string): string[] {
  const source = readFileSync(file, "utf8");
  const found = [...source.matchAll(/(?:from|import)\s+["'](\.[^"']*)["']/g)].map((m) => m[1]);
  return found.map((spec) => relative(SRC, resolve(dirname(file), spec)));
}

const violations = (from: string, forbidden: string[]) =>
  files(join(SRC, from)).flatMap((file) =>
    importsOf(file)
      .filter((target) => forbidden.some((f) => target === f || target.startsWith(`${f}/`)))
      .map((target) => `${relative(SRC, file)} imports ${target}`),
  );

test("shared/ never imports from a feature or from app/ (C20)", () => {
  expect(violations("shared", ["features", "app"])).toEqual([]);
});

test("no feature imports from app/ (C20)", () => {
  expect(violations("features", ["app"])).toEqual([]);
});
