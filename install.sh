#!/bin/bash
# Инсталира и настройва студиото. Само добавя липсващото: не обновява, не презаписва и не трие
# нищо налично, не ползва sudo и не пипа настройките на терминала. Може да се пуска многократно.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA="$HERE/studio/danni"
BREW="${HOMEBREW_PREFIX:-/opt/homebrew}/bin"
ACE="$HOME/.local/bin/acemusic"
ACE_HOME="$HOME/.local/share/acemusic"
MODELS="$ACE_HOME/models"
ACE_SITE="https://github.com/ACE-Music/ACE-Music-V1-Flash"
WHISPER="${HF_HOME:-$HOME/.cache/huggingface}/hub/models--mobiuslabsgmbh--faster-whisper-large-v3-turbo"
OLLAMA_APP="${OLLAMA_APP:-/Applications/Ollama.app}"
OLLAMA_URL="http://127.0.0.1:11434/api/tags"
LLM="qwen3.6:27b"
TOOLS="uv ffmpeg cmake ninja git"

export PATH="$HOME/.local/bin:$BREW:$PATH"
# Homebrew да сложи само поисканото: без обновяване на другите програми и без чистене.
export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_UPGRADE=1 HOMEBREW_NO_INSTALL_CLEANUP=1

say() { printf '%s\n' "$@"; }
stop() { say "" "$@" >&2; exit 1; }
has() { command -v "$1" >/dev/null 2>&1; }

usage() {
  cat <<'T'
Инсталира и настройва музикалното студио.

  ./install.sh               показва какво липсва, пита и го инсталира
  ./install.sh --proverka    само показва какво има и какво липсва
  ./install.sh --da          не пита
  ./install.sh --ollama      добавя и езиковия модел (17 GB, по желание)
  ./install.sh --kod 123456  задава код за достъп при първа инсталация
T
}

# --- Стъпките. Всяка има три части: има ли я, колко GB сваля, как се слага. ---
# Нова стъпка: name_X, have_X, size_X и get_X, и името ѝ в STEPS.

name_tools() { say "Основни програми ($TOOLS)"; }
size_tools() { say 1; }
have_tools() { local t; for t in $TOOLS; do has "$t" || return 1; done; }
get_tools() {
  local t missing=""
  for t in $TOOLS; do has "$t" || missing="$missing $t"; done
  [ -x "$BREW/brew" ] || stop "Липсва Homebrew. Инсталирай го от https://brew.sh и пусни този файл отново."
  # Без кавички: списък от имена.
  "$BREW/brew" install $missing
}

name_ace() { say "ACE Music: прави песните"; }
size_ace() { say 11; }
have_ace() {
  [ -x "$ACE" ] && ready_ace_runtime && complete_models
}
ready_ace_runtime() {
  local f
  for f in "$HOME/Library/Application Support/acemusic/runtime"/*/ready; do [ -e "$f" ] && return 0; done
  return 1
}
complete_models() { "$ACE" download --dry-run --json "$@" 2>/dev/null | grep -Eq '"remaining_bytes": ?0[,}]'; }
get_ace() {
  if [ -x "$ACE" ]; then
    ready_ace_runtime || "$ACE" setup
    "$ACE" download
  else
    # Целият файл се сваля, преди да се пусне.
    curl -fsSL --retry 3 -o "$WORK/ace-install.sh" "$ACE_SITE/releases/latest/download/install.sh"
    sh "$WORK/ace-install.sh"
  fi
}

name_voice() { say "Отделяне и смяна на гласа"; }
size_voice() { say 3; }
have_voice() {
  local f engine=""
  for f in "$ACE_HOME/audiocpp"/*/audiocpp_server; do [ -x "$f" ] && engine=1; done
  [ -n "$engine" ] || return 1
  for f in htdemucs.json htdemucs-q8_0.gguf soulx-svc.json soulx-singer-svc-q8_0.gguf; do
    [ -s "$MODELS/audio.cpp/$f" ] || return 1
  done
}
get_voice() {
  xcode-select -p >/dev/null 2>&1 ||
    stop "Липсват инструментите на Apple. Пусни: xcode-select --install , изчакай и пусни този файл отново."
  local version
  version="$("$ACE" --version | sed -nE 's/^acemusic ([0-9][0-9.]*).*/\1/p')"
  [ -n "$version" ] || stop "Не разбирам коя версия на ACE Music е инсталирана."
  git clone -q -c advice.detachedHead=false --depth 1 --branch "v$version" "$ACE_SITE.git" "$WORK/ace"
  (cd "$WORK/ace" && uv run --no-project --python 3.12 python src/tools/audiocpp/install.py \
    --backend metal --models "$MODELS" --add htdemucs --add soulx-svc)
}

name_melody() { say "Мелодия от тананикане или запис"; }
size_melody() { say 4; }
have_melody() { [ -x "$ACE" ] && [ -e "$MODELS/sheetsage2/ready" ] && complete_models --sheetsage2; }
get_melody() {
  "$ACE" download --sheetsage2
  "$ACE" setup --sheetsage2
}

name_words() { say "Разпознаване на думите (Whisper)"; }
size_words() { say 2; }
have_words() {
  local f
  for f in "$WHISPER"/snapshots/*/model.bin; do [ -s "$f" ] && return 0; done
  return 1
}
get_words() {
  uv run --no-project --python 3.12 --with faster-whisper python -c \
    "from faster_whisper import download_model; download_model('large-v3-turbo')"
}

name_llm() { say "Ollama и $LLM: описание с твои думи"; }
size_llm() { say 18; }
ollama_cli() { if has ollama; then command -v ollama; else say "$OLLAMA_APP/Contents/Resources/ollama"; fi; }
ollama_up() { curl -fs -m 3 -o /dev/null "$OLLAMA_URL"; }
have_llm() {
  [ -s "${OLLAMA_MODELS:-$HOME/.ollama/models}/manifests/registry.ollama.ai/library/${LLM/://}" ]
}
get_llm() {
  if ! has ollama && [ ! -d "$OLLAMA_APP" ]; then
    [ -x "$BREW/brew" ] || stop "Инсталирай Ollama от https://ollama.com/download и пусни този файл отново."
    "$BREW/brew" install --cask ollama-app
  fi
  ollama_up || stop "Отвори приложението Ollama и пусни отново: ./install.sh --ollama"
  "$(ollama_cli)" pull "$LLM"
}

# --- Настройка ---

valid_code() { case "$1" in *[!0-9]*) return 1 ;; esac; [ "${#1}" -ge 6 ] && [ "${#1}" -le 12 ]; }

configure() {
  local file="$DATA/kod.txt" code="$CODE"
  if [ -e "$file" ]; then
    say "Кодът за достъп вече е зададен и остава същият."
    [ -z "$CODE" ] || say "За да го смениш, редактирай studio/danni/kod.txt."
    return
  fi
  if [ -z "$code" ] && [ -z "$YES" ]; then
    while :; do
      printf 'Код за достъп, 6 до 12 цифри (Enter: студиото ще измисли): '
      read -r code || code=""
      [ -n "$code" ] || break
      valid_code "$code" && break
      say "Само цифри, от 6 до 12."
    done
  fi
  [ -n "$code" ] || { say "Студиото ще измисли код при първото пускане и ще го покаже."; return; }
  # umask: само собственикът чете; noclobber: наличен файл не се презаписва.
  mkdir -p "$DATA"
  (umask 077; set -o noclobber; say "$code" > "$file")
  say "Кодът за достъп е записан."
}

# --- Ход ---

ask() {
  [ -z "$YES" ] || return 0
  local answer
  printf '%s [д/н] ' "$1"
  read -r answer || return 1
  case "$answer" in д|Д|да|Да|ДА|y|Y|yes) return 0 ;; *) return 1 ;; esac
}

report() {
  MISSING="" NEED=0
  local s
  for s in $STEPS; do
    if "have_$s"; then say "  има      $("name_$s")"
    else
      say "  липсва   $("name_$s"), до $("size_$s") GB"
      MISSING="$MISSING $s" NEED=$((NEED + $("size_$s")))
    fi
  done
}

machine() {
  [ "$(uname -s)-$(uname -m)" = Darwin-arm64 ] || stop "Нужен е Mac с Apple silicon."
  [ "$(id -u)" -ne 0 ] || stop "Пусни го без sudo."
}

space() {
  local free
  free="$(df -g "$HOME" | awk 'NR == 2 { print $4 }')"
  [ "$free" -ge $((NEED + 5)) ] || stop "Трябват поне $((NEED + 5)) GB свободни, а има $free GB."
}

main() {
  YES="" CHECK="" CODE="" STEPS="tools ace voice melody words"
  while [ $# -gt 0 ]; do
    case "$1" in
      --proverka) CHECK=1 ;;
      --da) YES=1 ;;
      --ollama) STEPS="$STEPS llm" ;;
      --kod) [ $# -ge 2 ] && valid_code "$2" || stop "След --kod трябват от 6 до 12 цифри."; CODE="$2"; shift ;;
      -h|--help) usage; return ;;
      *) usage >&2; stop "Непозната настройка: $1" ;;
    esac
    shift
  done
  machine

  say "Какво има на този Mac:"
  report
  if [ -n "$CHECK" ]; then [ -z "$MISSING" ]; return; fi

  if [ -n "$MISSING" ]; then
    space
    say "" "Ще се добави само липсващото. Наличните програми и файлове остават както са."
    ask "Да започвам ли?" || stop "Нищо не е променено."
    WORK="$(mktemp -d "${TMPDIR:-/tmp}/studio-install.XXXXXX")"
    trap 'rm -rf "$WORK"' EXIT
    trap 'exit 130' INT TERM
    local s
    for s in $MISSING; do
      say "" "== $("name_$s")"
      # В отделен процес и извън условие, за да спре при първата грешка.
      set +e; (set -e; "get_$s"); local result=$?; set -e
      [ $result -eq 0 ] || stop "Стъпката не завърши. Поправи посоченото и пусни отново: готовото няма да се сваля пак."
      "have_$s" || stop "Стъпката мина, но проверката не намира всичко. Виж docs/INSTALIRANE.md."
    done
  fi

  say ""
  configure
  say "" "Готово. Пусни студиото с двоен клик на „Пусни студиото.command“."
  case " $STEPS " in *" llm "*) ;; *) have_llm || say "По желание: ./install.sh --ollama добавя описание с твои думи." ;; esac
}

main "$@"
