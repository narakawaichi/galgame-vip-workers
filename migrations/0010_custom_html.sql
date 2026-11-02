-- 自定义 HTML 注入：允许管理员在前台 <body> 末尾注入任意 HTML
-- 典型用途：右下角悬浮图、公告条、统计代码（GA/百度）、客服挂件等。
-- 仅 SUPER_ADMIN/ADMIN 可保存，属「管理员信任自己」场景。
ALTER TABLE site_config ADD COLUMN custom_html TEXT;
