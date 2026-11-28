/**
 * Детерминированный UUID из строки: одинаковый вход → одинаковый ID на любом устройстве.
 * Нужен, чтобы два устройства не создавали дубликаты одних и тех же автоматических записей.
 */
export function stableUuid(input: string): string {
  const h = (seed: number) => {
    let x = seed ^ 0x9e3779b9;
    for (let i = 0; i < input.length; i++) {
      x = Math.imul(x ^ input.charCodeAt(i), 0x5bd1e995);
      x ^= x >>> 15;
    }
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    return (x ^ (x >>> 16)) >>> 0;
  };
  const hex = [h(1), h(2), h(3), h(4)].map((v) => v.toString(16).padStart(8, '0')).join('');
  const v = hex.split('');
  v[12] = '4';
  v[16] = ((parseInt(v[16], 16) & 0x3) | 0x8).toString(16);
  const s = v.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}

export function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // RFC4122 v4 fallback
  const b = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
