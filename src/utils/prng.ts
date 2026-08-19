/** 把字符串散列为 32 位无符号整数种子（FNV-1a） */
export function hashStringToSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32：小巧、确定性、周期足够长的伪随机数发生器 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 由字符串或数字种子生成确定性随机函数（刷新后结果一致） */
export function makeRng(seed: string | number): () => number {
  const s = typeof seed === "string" ? hashStringToSeed(seed) : seed >>> 0;
  return mulberry32(s);
}
