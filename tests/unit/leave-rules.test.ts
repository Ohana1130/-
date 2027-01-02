import { describe, expect, it } from 'vitest';
import { countDays, validateRange } from '../../src/domain/leave-rules';

// 纯规则的单元测试：天数与上限先在这里红，再实现到绿；验收测试只复一遍入口链路。
describe('leave-rules 天数与上限', () => {
  it('含首尾计天数：12-28 至 12-30 记 3 天', () => {
    expect(countDays('2026-12-28', '2026-12-30')).toBe(3);
  });

  it('起止同日记 1 天（不是 0 也不是 2）', () => {
    expect(countDays('2026-12-29', '2026-12-29')).toBe(1);
  });

  it('跨月仍按含首尾算：12-31 至 01-02 记 3 天', () => {
    expect(countDays('2026-12-31', '2027-01-02')).toBe(3);
  });

  it('结束早于开始返回 invalid_range，不给天数', () => {
    expect(validateRange('2026-12-30', '2026-12-28', 7)).toEqual({ ok: false, code: 'invalid_range' });
  });

  it('正好 7 天合格，第 8 天返回 over_limit 并带上限', () => {
    expect(validateRange('2026-12-21', '2026-12-27', 7)).toEqual({ ok: true, days: 7 });
    expect(validateRange('2026-12-21', '2026-12-28', 7)).toEqual({ ok: false, code: 'over_limit', limit: 7 });
  });
});
