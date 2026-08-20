/**
 * 批量删除的统一辅助：
 *
 *   - `bulkDeleteSchema`：约束请求体形如 `{ ids: string[] }`（最少 1 个、最多 1000 个）
 *   - `readBulkDeleteIds(req)`：从 Request 解析并校验，返回去重后的 ids
 *
 * 所有 batch DELETE 端点都应当复用这套，确保：
 *   - 入参格式统一（前端 `api(url, { method: 'DELETE', body: { ids } })`）
 *   - 单次最多 1000 个，避免一次性扫巨表
 *   - 自动去重 / 过滤空串
 */
import { z } from 'zod';

export const DANGEROUS_DELETE_CONFIRMATION = 'CONFIRM_DELETE';

export const bulkDeleteSchema = z.object({
  ids: z
    .array(z.string().trim().min(1))
    .min(1, '请至少选择 1 项')
    .max(1000, '单次最多删除 1000 项'),
});

const dangerousDeleteSchema = z.object({
  confirmation: z.literal(DANGEROUS_DELETE_CONFIRMATION),
});

const bulkDeleteWithConfirmationSchema = bulkDeleteSchema.extend({
  confirmation: z.literal(DANGEROUS_DELETE_CONFIRMATION).optional(),
});

export type BulkDeleteInput = z.infer<typeof bulkDeleteSchema>;

/**
 * 从 Request 读取并解析 batch-delete body。
 * 失败时抛 `ZodError`，调用方 catch 后由 `errorResponse(e)` 统一返回 400。
 *
 * 已做的清洗：trim → 去空 → 去重。
 */
export async function readBulkDeleteIds(req: Request): Promise<string[]> {
  const raw = (await req.json().catch(() => null)) as unknown;
  const parsed = bulkDeleteSchema.parse(raw);
  return Array.from(new Set(parsed.ids));
}

export async function readDangerousDeleteConfirmation(req: Request): Promise<void> {
  const raw = (await req.json().catch(() => null)) as unknown;
  dangerousDeleteSchema.parse(raw);
}

export async function readBulkDeleteIdsWithConfirmation(req: Request): Promise<{
  ids: string[];
  confirmed: boolean;
}> {
  const raw = (await req.json().catch(() => null)) as unknown;
  const parsed = bulkDeleteWithConfirmationSchema.parse(raw);
  return {
    ids: Array.from(new Set(parsed.ids)),
    confirmed: parsed.confirmation === DANGEROUS_DELETE_CONFIRMATION,
  };
}
