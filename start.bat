@echo off
setlocal
set "ROOT_DIR=%~dp0"
set "NODE_BIN=%ROOT_DIR%.node\node.exe"
if not exist "%NODE_BIN%" set "NODE_BIN=node"
"%NODE_BIN%" "%ROOT_DIR%studio.mjs" start %*
exit /b %ERRORLEVEL%
