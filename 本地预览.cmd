@echo off
chcp 65001 >nul
cd /d "%~dp0"
set NODE_OPTIONS=

echo ============================================
echo   阿晨のSteam  -  本地预览（改完先在这看）
echo ============================================
echo.

echo [1/3] 检查 Cloudflare 登录...
node node_modules\wrangler\bin\wrangler.js whoami >nul 2>&1
if errorlevel 1 (
  echo.
  echo   还没登录。浏览器会弹出授权页，点「允许」就好（只需一次）。
  echo.
  node node_modules\wrangler\bin\wrangler.js login
  if errorlevel 1 goto fail
)

echo [2/3] 把线上的数据同步到本地...
if not exist ".local-d1" mkdir ".local-d1"
node node_modules\wrangler\bin\wrangler.js d1 export galgame-vip --remote --output=.local-d1\dump.sql
if errorlevel 1 goto fail
if exist ".wrangler\state\v3\d1" rmdir /s /q ".wrangler\state\v3\d1"
node node_modules\wrangler\bin\wrangler.js d1 execute galgame-vip --local --command "SELECT 1" >nul 2>&1
node scripts\local-sync.mjs
if errorlevel 1 goto fail

echo.
echo [3/3] 启动本地预览（改代码会自动刷新，不用重启）
echo       地址：http://localhost:3000
echo       关掉这个黑窗口 = 停止预览
echo.
start "" http://localhost:3000
npm run dev
goto end

:fail
echo.
echo ============================================
echo   出错了。常见原因：
echo     - 浏览器授权没点完（重新双击本文件再试）
echo     - 没联网
echo   把上面的红字截图发给阿晨。
echo ============================================
pause

:end
