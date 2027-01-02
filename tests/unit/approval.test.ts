import { describe, expect, it } from 'vitest';
import { isRejectReasonFilled } from '../../src/domain/approval';

// 纯规则：驳回理由是"非空且非纯空白"才算填了；入口与用例都只调这一处判断。
describe('approval 驳回理由', () => {
  it('空串不算填', () => {
    expect(isRejectReasonFilled('')).toBe(false);
  });

  it('只有空格 / 制表符 / 换行也不算填', () => {
    expect(isRejectReasonFilled('   ')).toBe(false);
    expect(isRejectReasonFilled('\t\n ')).toBe(false);
  });

  it('有实际文字的算填了（两端空白不计）', () => {
    expect(isRejectReasonFilled('  材料不全  ')).toBe(true);
  });
});
