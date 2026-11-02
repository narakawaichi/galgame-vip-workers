@echo off
chcp 65001 >nul
cd /d "%~dp0"
set NODE_OPTIONS=

echo ============================================
echo   阿晨のSteam  -  构建并部署到 Cloudflare
echo ============================================
echo.

echo [1/3] 检查 Cloudflare 登录状态...
node node_modules\wrangler\bin\wrangler.js whoami
if errorlevel 1 (
  echo.
  echo 还没登录。浏览器马上会弹出一个授权页面，点 Allow 即可。
  echo.
  node node_modules\wrangler\bin\wrangler.js login
  if errorlevel 1 goto fail
)

echo.
echo [2/3] 构建（大约 2-5 分钟，别关窗口）...
node node_modules\@opennextjs\cloudflare\dist\cli\index.js build --dangerouslyUseUnsupportedNextVersion
if errorlevel 1 goto fail

echo.
echo [3/3] 上传到 Cloudflare...
node node_modules\wrangler\bin\wrangler.js deploy
if errorlevel 1 goto fail

echo.
echo ============================================
echo   完成！打开 https://steam.hoarfall.com 看效果
echo   （如果还是老样子，按 Ctrl+F5 强制刷新）
echo ============================================
pause
exit /b 0

:fail
echo.
echo ============================================
echo   失败了。把上面的报错截图发给阿晨。
echo ============================================
pause
exit /b 1
