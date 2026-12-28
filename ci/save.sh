# Saves shots/ on the branch phone-apps-results, in a folder named after the job
set -e
git config user.name "github-actions[bot]"; git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
for try in 1 2 3; do
  git fetch -q origin phone-apps-results && git checkout -qfB phone-apps-results FETCH_HEAD || { git checkout -q --orphan phone-apps-results; git rm -rfq --cached .; }
  rm -rf "$1"; cp -r shots "$1"; git add -f "$1"; git commit -qm "$1 results for $GITHUB_SHA"
  git push -q origin phone-apps-results && exit 0; sleep 7
done; exit 1
