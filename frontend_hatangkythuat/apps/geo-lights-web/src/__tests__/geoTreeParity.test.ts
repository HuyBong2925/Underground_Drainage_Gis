/**
 * @deprecated Thay bằng geoLightsParity.test.ts
 * Test này đã được thay thế bởi geoLightsParity.test.ts có logic chính xác hơn.
 * geo-lights-web KHÔNG nên giống hệt geo-tree-web — chỉ nên có cùng cấu trúc
 * nhưng dùng Streetlight DocTypes thay vì Green Tree DocTypes.
 */
import { describe, expect, it } from 'vitest';

describe('geo-lights-web (deprecated parity test)', () => {
  it('xem geoLightsParity.test.ts để biết các test parity đúng', () => {
    // Các test thực sự nằm ở src/__tests__/geoLightsParity.test.ts
    expect(true).toBe(true);
  });
});
