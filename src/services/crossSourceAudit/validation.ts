/**
 * Phase 9B.2 — 协议与比较验证（设计阶段，只读检查，无网络/无写入）。
 *
 * 提供：
 *  - 禁止字段扫描（sourceWinner / mergedValue / 静默平均 / 来源胜负等）；
 *  - 协议 hash 完整性验证（重算并与存储值比对）。
 */
import type { CrossSourceAuditProtocol } from "./protocolHash";
import { computeProtocolHash } from "./protocolHash";

/**
 * 禁止项表达：任何静默合并、来源胜负、自动选源、统一真值。
 * 扫描以序列化后的协议文本为对象，命中即违规。
 */
export const FORBIDDEN_PATTERNS: string[] = [
  "sourceWinner",
  "mergedValue",
  "mergedValues",
  "silentAverage",
  "silent average",
  "automaticReconciliation",
  "automatic reconciliation",
  "(WDI+IMF)/2",
];

/** 返回协议文本中出现的禁止模式（空数组表示通过）。 */
export function findForbidden(protocol: CrossSourceAuditProtocol): string[] {
  const serialized = JSON.stringify(protocol);
  return FORBIDDEN_PATTERNS.filter((p) => serialized.includes(p));
}

/** 断言协议不含任何禁止字段/表达；命中则抛错。 */
export function assertNoForbidden(protocol: CrossSourceAuditProtocol): void {
  const hits = findForbidden(protocol);
  if (hits.length > 0) {
    throw new Error(`Protocol contains forbidden patterns: ${hits.join(", ")}`);
  }
}

/** 重算协议 hash 并与存储值比对（剔除 protocolHash/generatedAt）。 */
export function verifyProtocolHash(protocol: CrossSourceAuditProtocol): boolean {
  return computeProtocolHash(protocol) === protocol.protocolHash;
}

/** 断言协议 hash 完整性；不一致则抛错并附重算值。 */
export function assertProtocolHashIntegrity(protocol: CrossSourceAuditProtocol): void {
  if (!verifyProtocolHash(protocol)) {
    const recomputed = computeProtocolHash(protocol);
    throw new Error(
      `Protocol hash mismatch: stored=${protocol.protocolHash} recomputed=${recomputed}`,
    );
  }
}
