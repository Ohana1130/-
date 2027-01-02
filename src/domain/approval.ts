/**
 * 审批的纯规则：只判断，不碰库、不看角色。
 *
 * AC-3.2 的唯一判据入口：驳回理由"非空且非纯空白"才算填了。
 * 空串、空格、制表符、换行都不算——PRD §4.3 的 1–100 字里，1 字至少得是可见字符。
 */
export function isRejectReasonFilled(reason: unknown): boolean {
  return typeof reason === 'string' && reason.trim().length > 0;
}
