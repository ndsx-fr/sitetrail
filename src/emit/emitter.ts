import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Trail } from "../core/types";

export interface OutputFile {
  path: string;
  content: string;
}

/** An emitter is a pure function of the trail. See docs/adr/0002-trail-json-single-contract.md. */
export interface Emitter {
  readonly name: string;
  render(trail: Trail): OutputFile[];
}

export async function writeOutputs(
  outDir: string,
  files: readonly OutputFile[],
): Promise<string[]> {
  await Promise.all(
    files.map(async (file) => {
      const full = join(outDir, file.path);
      await mkdir(dirname(full), { recursive: true });
      await writeFile(full, file.content, "utf8");
    }),
  );
  return files.map((f) => f.path);
}
