#!/usr/bin/env bash
# Looks at every changed or new file before a commit. Prints file and line, never the secret itself.
# Exit 0: clean. Exit 1: something was found, so commit nothing.
# Extra private words, one regular expression a line, come from a file outside the repository.
set -u
cd "$(git rev-parse --show-toplevel)" || exit 1
WORDS="${PRIVATE_WORDS:-/mnt/project-files/concept-visuals/private-words.txt}"
hits=0
hit() { echo "STOP  $1  $2"; hits=1; }

SECRETS='sk-or-v1-[A-Za-z0-9]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|[ps]k-lf-[A-Za-z0-9-]{20,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|(postgres(ql)?|rediss?|mysql)://[^ :/@]+:[^ @]+@|api\.render\.com/deploy/srv-[A-Za-z0-9]+\?key='
NAMES='(OPENROUTER_API_KEY|ANTHROPIC_API_KEY|CLOUDFLARE_API_TOKEN|RENDER_DEPLOY_HOOK_URL|DATABASE_URL|VISUALS_SAVE_KEY|OPENALEX_API_KEY|LANGFUSE_SECRET_KEY)["'"'"']?[[:space:]]*[:=][[:space:]]*["'"'"']?[A-Za-z0-9_./:@+-]{16,}'
EMAIL='[A-Za-z0-9._%+-]+@(gmail|googlemail|outlook|hotmail|yahoo|icloud|proton|protonmail)\.[a-z]{2,}'

while IFS= read -r -d '' f; do
  [ -f "$f" ] || continue
  case "$f" in
    .env.example|*/.env.example) ;;
    .env|*/.env|.env.*|*/.env.*) hit "$f" "environment file" ;;
    *.db|*.sqlite|*.sqlite3|*.log|*.pem|*.key) hit "$f" "this kind of file never goes in" ;;
    tests/*.pdf) ;;
    *.pdf) hit "$f" "papers are linked, never stored" ;;
    learning/*|*/learning/*|COSTS.md|*/COSTS.md|private-words.txt|*/private-words.txt) hit "$f" "belongs in the project notes" ;;
  esac
  [ "$(wc -c < "$f")" -gt 5242880 ] && hit "$f" "over 5 MB"
  grep -Iq . "$f" 2>/dev/null || continue
  while IFS= read -r n; do [ -n "$n" ] && hit "$f:$n" "looks like a key"; done < <(grep -nE -- "$SECRETS" "$f" | cut -d: -f1)
  while IFS= read -r n; do [ -n "$n" ] && hit "$f:$n" "a key's name with a value"; done < <(grep -nE -- "$NAMES" "$f" | grep -vE 'process\.env|os\.environ|import\.meta\.env|secrets\.|settings\.|env\.' | cut -d: -f1)
  while IFS= read -r n; do [ -n "$n" ] && hit "$f:$n" "a real email address"; done < <(grep -nE -- "$EMAIL" "$f" | cut -d: -f1)
  if [ -s "$WORDS" ]; then
    while IFS= read -r n; do [ -n "$n" ] && hit "$f:$n" "a private word"; done < <(grep -niE -f <(grep -v '^#' "$WORDS" | grep .) -- "$f" | cut -d: -f1)
  fi
done < <({ git diff HEAD --name-only -z --diff-filter=d 2>/dev/null; git ls-files -o --exclude-standard -z; } | sort -zu)

[ -s "$WORDS" ] || echo "NOTE  the list of private words can't be opened, so only the general checks ran"
[ "$hits" -eq 0 ] && echo "clean"
exit "$hits"
