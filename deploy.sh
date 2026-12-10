#!/bin/bash
# bump build version, commit, push (deploy key, repo-scoped)
set -e
cd "$(dirname "$0")"
CUR=$(grep -o "const V = '[0-9]*'" js/app.js | grep -o "[0-9]*")
NEW=$((CUR+1))
sed -i "s/const V = '$CUR'/const V = '$NEW'/" js/app.js
sed -i "s/app.css?v=$CUR/app.css?v=$NEW/; s/app.js?v=$CUR/app.js?v=$NEW/" index.html
sed -i "s/hgm-v$CUR/hgm-v$NEW/" sw.js
git add -A
git commit -qm "${1:-update}" || true
GIT_SSH_COMMAND='ssh -i /home/sandbox/.ssh/games_deploy -o IdentitiesOnly=yes' git push -q git@github.com:vet-m-agent/games.git main
echo "deployed build $NEW"
