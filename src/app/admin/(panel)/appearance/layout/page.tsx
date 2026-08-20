import { getAllLayoutBlocks, ensureHomeBlocksSeeded } from '@/lib/layout/server';
import { LayoutEditorClient } from './layout-editor-client';
import { getContentRepository } from '@/lib/content-repository';

export const dynamic = 'force-dynamic';
export const metadata = { title: '首页布局' };

/**
 * 后台 — 首页可视化布局编辑器
 *
 * - 自动种子：第一次进入时如果 home scope 一个块都没有，就插入与原硬编码首页一致的 3 个块
 * - 把分类列表（auto 模式 + 单分类下拉）下发给前端，避免前端再写一个分类拉取请求
 */
export default async function HomeLayoutPage() {
  await ensureHomeBlocksSeeded();
  const repository = await getContentRepository();
  const [blocks, categories] = await Promise.all([
    getAllLayoutBlocks('home'),
    repository.listCategories({ includeEmpty: true }),
  ]);
  return (
    <LayoutEditorClient
      scope="home"
      initialBlocks={blocks}
      categories={categories.map((c) => ({ slug: c.slug, name: c.name, type: c.type }))}
    />
  );
}
