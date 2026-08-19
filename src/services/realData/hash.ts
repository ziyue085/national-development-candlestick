import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

/** 计算字符串/Buffer 的 sha256（十六进制）。用于原始快照不可变性与可追溯性。 */
export function sha256(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

/** 计算文件的 sha256。 */
export function sha256File(path: string): string {
  return sha256(readFileSync(path));
}
