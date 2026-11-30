@echo off
REM ============================================================
REM Build ApexGrid Bundle
REM Build tu apex-library va copy sang 1. WebACS/wwwroot/lib/apex
REM ============================================================

echo.
echo ========================================
echo   Building ApexGrid v2.0 Bundle
echo ========================================
echo.

REM Delete old files in destination folder
echo Deleting old files in 1. WebACS/wwwroot/lib/apex...
del /Q /F "%~dp0..\1. WebACS\wwwroot\lib\apex\*.*" >nul
rmdir /S /Q "%~dp0..\1. WebACS\wwwroot\lib\apex\core" >nul
rmdir /S /Q "%~dp0..\1. WebACS\wwwroot\lib\apex\editors" >nul
rmdir /S /Q "%~dp0..\1. WebACS\wwwroot\lib\apex\ui" >nul
rmdir /S /Q "%~dp0..\1. WebACS\wwwroot\lib\apex\css" >nul

REM Build bundle tu apex-library
echo Building from apex-library...
node "%~dp0build.js"

REM Copy all JS and CSS files to 1. WebACS/wwwroot/lib/apex (including subdirs)
echo.
echo Copying all files to 1. WebACS/wwwroot/lib/apex...
xcopy /Y /E /I "%~dp0core" "%~dp0..\1. WebACS\wwwroot\lib\apex\core" >nul
xcopy /Y /E /I "%~dp0editors" "%~dp0..\1. WebACS\wwwroot\lib\apex\editors" >nul
xcopy /Y /E /I "%~dp0ui" "%~dp0..\1. WebACS\wwwroot\lib\apex\ui" >nul
echo   Copying CSS files to css folder...
xcopy /Y /E /I "%~dp0css" "%~dp0..\1. WebACS\wwwroot\lib\apex\css" >nul
echo   Copying JS files...
copy /Y "%~dp0*.js" "%~dp0..\1. WebACS\wwwroot\lib\apex\" >nul
echo   Done copying files!

echo.
echo Done!
pause
