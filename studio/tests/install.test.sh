#!/bin/bash
# Пробва install.sh на измислен празен Mac: подставени програми, без мрежа и без запис извън временна папка.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
T="$(cd "$(mktemp -d "${TMPDIR:-/tmp}/studio-test.XXXXXX")" && pwd -P)"
trap 'rm -rf "$T"' EXIT
FAILED=0
RULES="(version 1)(allow default)(deny network*)(deny file-write*)(allow file-write* (subpath \"$T\") (subpath \"/dev\"))"

fresh() {
  M="$T/$1"; mkdir -p "$M/home/.local/bin" "$M/brew/bin" "$M/stub" "$M/tmp" "$M/project/studio"
  cp "$ROOT/install.sh" "$M/project/"
  cat > "$M/stub/tool" <<'S'
#!/bin/bash
# Една подставена програма за всички имена: записва извикването и оставя каквото истинската би оставила.
me="$(basename "$0")"; echo "$me $*" >> "$LOG"
ace="$HOME/.local/share/acemusic"
case "$me $*" in
  "brew install --cask"*) mkdir -p "$OLLAMA_APP/Contents/Resources"; cp "$STUB" "$OLLAMA_APP/Contents/Resources/ollama" ;;
  "brew install"*) shift; for p in "$@"; do cp "$STUB" "$HOMEBREW_PREFIX/bin/$p"; done ;;
  curl*install.sh) while [ "$1" != -o ]; do shift; done
    echo 'cp "$STUB" "$HOME/.local/bin/acemusic"; acemusic setup; acemusic download' > "$2" ;;
  curl*11434*) [ -e "$HOME/ollama-up" ] ;;
  "acemusic --version") echo "acemusic 0.4.4 (ACE Music V1 Flash)" ;;
  "acemusic download --dry-run --json"*) n=1; [ -e "$ace/models/main$4" ] && n=0; echo "{\"remaining_bytes\":$n,\"x\":1}" ;;
  "acemusic download"*) [ ! -e "$HOME/fail" ] || exit 7; mkdir -p "$ace/models"; touch "$ace/models/main${2:-}" ;;
  "acemusic setup --sheetsage2") mkdir -p "$ace/models/sheetsage2"; touch "$ace/models/sheetsage2/ready" ;;
  "acemusic setup") d="$HOME/Library/Application Support/acemusic/runtime/a"; mkdir -p "$d"; touch "$d/ready" ;;
  "git clone"*) for d in "$@"; do :; done; mkdir -p "$d" ;;
  "uv run"*audiocpp*) mkdir -p "$ace/audiocpp/b" "$ace/models/audio.cpp"; cp "$STUB" "$ace/audiocpp/b/audiocpp_server"
    for f in htdemucs.json htdemucs-q8_0.gguf soulx-svc.json soulx-singer-svc-q8_0.gguf; do echo x > "$ace/models/audio.cpp/$f"; done ;;
  "uv run"*) d="$HOME/.cache/huggingface/hub/models--mobiuslabsgmbh--faster-whisper-large-v3-turbo/snapshots/a"; mkdir -p "$d"; echo x > "$d/model.bin" ;;
  "ollama pull"*) d="$HOME/.ollama/models/manifests/registry.ollama.ai/library/qwen3.6"; mkdir -p "$d"; echo x > "$d/27b" ;;
  *) echo "непознато извикване: $me $*" >&2; exit 99 ;;
esac
S
  chmod +x "$M/stub/tool"; cp "$M/stub/tool" "$M/brew/bin/brew"
  for p in curl git; do cp "$M/stub/tool" "$M/stub/$p"; done
}
run() {
  OUT="$(env -i HOME="$M/home" TMPDIR="$M/tmp" LOG="$M/log" STUB="$M/stub/tool" HOMEBREW_PREFIX="$M/brew" \
    OLLAMA_APP="$M/Ollama.app" LANG=en_US.UTF-8 PATH="$M/stub:/usr/bin:/bin:/usr/sbin:/sbin" \
    sandbox-exec -p "$RULES" /bin/bash "$M/project/install.sh" "$@" 2>&1)"
  CODE=$?
}
check() { if eval "$2"; then echo "ok   $1"; else echo "НЕ   $1"; echo "$OUT"; FAILED=1; fi; }
tree() { (cd "$M" && find . -type f ! -name log -exec shasum {} + | sort); }
KOD=project/studio/danni/kod.txt

fresh prazen; before="$(tree)"
run --proverka; check "проверката показва липси и не променя нищо" '[ $CODE -eq 1 ] && [ "$before" = "$(tree)" ]'
run < /dev/null; check "без съгласие не се променя нищо" '[ $CODE -eq 1 ] && [ "$before" = "$(tree)" ]'
run --kod 12ab; check "лош код се отказва" '[ $CODE -eq 1 ] && [ "$before" = "$(tree)" ]'
run --da --kod 555666; check "инсталира всичко на празен Mac" '[ $CODE -eq 0 ] && [ "$(cat "$M/$KOD")" = 555666 ]'
check "кодът се чете само от собственика" '[ "$(stat -f %Lp "$M/$KOD")" = 600 ]'
check "временните файлове са изчистени" '[ -z "$(ls -A "$M/tmp")" ]'
check "езиковият модел не се слага без --ollama" '! grep -q "ollama pull" "$M/log"'
before="$(tree)"; : > "$M/log"
run --da --kod 777888; check "второ пускане не променя нищо, и кода" '[ $CODE -eq 0 ] && [ "$before" = "$(tree)" ]'
check "второ пускане не сваля нищо" '! grep -vq -- "--dry-run" "$M/log"'
run --da --ollama; check "с затворена Ollama спира с обяснение" '[ $CODE -eq 1 ] && [[ "$OUT" == *"Отвори приложението"* ]]'
touch "$M/home/ollama-up"
run --da --ollama; check "--ollama сваля езиковия модел" '[ $CODE -eq 0 ] && grep -q "ollama pull qwen3.6:27b" "$M/log"'

fresh greshka; touch "$M/home/fail"
run --da --kod 555666; check "при грешка спира и не продължава" '[ $CODE -eq 1 ] && ! grep -q "git clone" "$M/log" && [ ! -e "$M/$KOD" ] && [ -z "$(ls -A "$M/tmp")" ]'
rm "$M/home/fail"; : > "$M/log"
run --da --kod 555666; check "после продължава, без да слага програмата пак" '[ $CODE -eq 0 ] && ! grep -q "^curl.*install.sh" "$M/log"'

fresh bez-brew; rm "$M/brew/bin/brew"
run --da; check "без Homebrew казва откъде се взима" '[ $CODE -eq 1 ] && [[ "$OUT" == *brew.sh* ]]'

fresh vapros
run <<< $'д\n12\n123456'; check "пита за код и не приема къс" '[ $CODE -eq 0 ] && [ "$(cat "$M/$KOD")" = 123456 ]'
exit $FAILED
