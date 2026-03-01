@echo off
setlocal
set "ROOT=%~dp0"
cd /d "%ROOT%"

echo ============================================
echo  Skyline Tours - Push to GitHub
echo  Repo: skyline-tours-booking-system
echo ============================================
echo.

if not exist ".git" (
    echo Initializing git and adding remote...
    git init
    git remote add origin https://github.com/sureshbarach2001/skyline-tours-booking-system.git
    echo.
) else (
    echo .git found. Checking remote...
    git remote remove origin 2>nul
    git remote add origin https://github.com/sureshbarach2001/skyline-tours-booking-system.git
    echo.
)

echo Commit 1: Root and config...
git add .gitignore .env.example docker-compose.yml README.md 2>nul
git commit -m "chore(root): add gitignore, env example, docker-compose and README" 2>nul || echo (no change or already committed)
echo.

echo Commit 2: Documentation...
git add docs/
git commit -m "docs: add central documentation" 2>nul || echo (no change or already committed)
echo.

echo Commit 3: Backend...
git add backend/
git commit -m "feat(backend): Django 5.x REST API with all apps" 2>nul || echo (no change or already committed)
echo.

echo Commit 4: Mobile app...
git add mobile/
git commit -m "feat(mobile): React Native Expo app" 2>nul || echo (no change or already committed)
echo.

echo Commit 5: Shared package...
git add shared/
git commit -m "feat(shared): shared TypeScript package" 2>nul || echo (no change or already committed)
echo.

echo Creating branches: main, backend, frontend, shared, docs...
git branch -M main
git branch backend 2>nul
git branch frontend 2>nul
git branch shared 2>nul
git branch docs 2>nul
echo.

echo ============================================
echo  Push to GitHub (run these in order):
echo ============================================
echo   git push -u origin main
echo   git push -u origin backend
echo   git push -u origin frontend
echo   git push -u origin shared
echo   git push -u origin docs
echo.
echo Or push all: git push origin main backend frontend shared docs
echo ============================================
pause

endlocal
