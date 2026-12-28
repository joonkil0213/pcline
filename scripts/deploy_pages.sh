#!/usr/bin/env bash
# 피씨라인 웹앱을 GitHub Pages(gh-pages 브랜치 → https://joonkil0213.github.io/pcline/)로 배포한다.
#
# 사용법:  bash scripts/deploy_pages.sh
#   - pcline/web/.env 의 VITE_KAKAO_MAP_KEY 가 빌드에 주입된다 (.env 는 커밋되지 않음).
#   - dist/ 를 gh-pages 브랜치 루트에 강제 푸시한다 (GitHub Pages 설정: Deploy from a branch → gh-pages / (root)).
#   - GitHub App 토큰은 .github/workflows/ 파일을 푸시하지 못하므로(workflows 권한 없음)
#     Actions 워크플로 대신 빌드 산출물을 gh-pages 브랜치로 직접 올린다.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v node >/dev/null 2>&1; then
  for d in ".local/node/bin" "../../.local/node/bin"; do
    if [ -x "$d/node" ]; then export PATH="$(cd "$d" && pwd):$PATH"; break; fi
  done
fi
command -v node >/dev/null 2>&1 || { echo "node 를 찾을 수 없습니다." >&2; exit 1; }

rm -rf dist
VITE_BASE=/pcline/ npm run build
touch dist/.nojekyll

WT=".local/pages-deploy"
rm -rf "$WT"
git worktree prune
git worktree add --no-checkout "$WT" HEAD >/dev/null
(
  cd "$WT"
  git checkout --orphan pages-deploy >/dev/null 2>&1
  git rm -rf --cached -q . >/dev/null 2>&1 || true
  find . -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
  cp -r ../../dist/. .
  git add -A
  git -c user.name="박규태" -c user.email="374552117+joonkil0213@users.noreply.github.com" \
    commit -q -m "🚀 피씨라인 GitHub Pages 배포 ($(date '+%Y-%m-%d %H:%M %Z'))"
  GIT_TERMINAL_PROMPT=0 git push -f origin HEAD:gh-pages
)
git worktree remove --force "$WT"
git worktree prune
git branch -D pages-deploy >/dev/null 2>&1 || true
echo "배포 완료 → https://joonkil0213.github.io/pcline/"
