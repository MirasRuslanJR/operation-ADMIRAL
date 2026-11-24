@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist node_modules (
  echo Установка зависимостей...
  call npm install
)
echo Сборка и запуск ADMIRAL COMMAND CENTER...
call npm run build
start "" http://localhost:4173/
call npx vite preview --port 4173 --strictPort
