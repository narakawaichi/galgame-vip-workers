'use client';

import { useEffect, useRef } from 'react';

/**
 * 自定义 HTML 注入（仅前台渲染）。
 *
 * 管理员在后台「设置 → 常规 → 自定义 HTML」粘贴的任意 HTML 会原样插入到前台
 * <body> 末尾。用途：右下角悬浮图、公告条、统计代码（GA/百度）、客服挂件等。
 *
 * 关键：React 的 dangerouslySetInnerHTML / 直接 innerHTML 赋值**不会执行**注入的
 * <script> 标签，因此这里手动把每个 <script> 节点 clone 进 document，使其在浏览器中
 * 真正执行（含外链 src 与内联脚本）。
 *
 * 安全边界：此内容由 SUPER_ADMIN/ADMIN 保存，属「管理员信任自己」场景；
 * 注入脚本以访客浏览器身份运行，无法读取 httpOnly 的 session cookie。
 * 请勿粘贴来源不明的代码。
 */
export function CustomHtmlInject({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // 整体替换，避免重复叠加；重复渲染时旧内容随 innerHTML 被覆盖
    el.innerHTML = html;
    // 手动重挂 <script>，否则浏览器不会执行通过 innerHTML 写入的脚本
    el.querySelectorAll('script').forEach((oldScript) => {
      const newScript = document.createElement('script');
      Array.from(oldScript.attributes).forEach((attr) =>
        newScript.setAttribute(attr.name, attr.value),
      );
      newScript.textContent = oldScript.textContent ?? '';
      oldScript.parentNode?.replaceChild(newScript, oldScript);
    });
  }, [html]);

  if (!html?.trim()) return null;
  return <div ref={ref} data-custom-html aria-hidden={false} />;
}
