#!/bin/zsh
# Двоен клик пуска студиото, Ctrl-C го спира. caffeinate пази Mac-а буден, докато работи.
cd "${0:A:h}/studio" || exit 1
export PATH="/opt/homebrew/bin:$HOME/.local/bin:$PATH"

stop() { print -r -- "$1"; [[ -t 0 ]] && read -sk1 "?Натисни клавиш за изход."; exit 1; }

for program in uv ffmpeg acemusic; do
  command -v $program >/dev/null || stop "Липсва програмата $program. Виж docs/INSTALIRANE.md."
done
[[ " $* " == *" --port"* ]] || ! lsof -nP -iTCP:8443 -sTCP:LISTEN >/dev/null || stop "Студиото вече работи (порт 8443 е зает)."
curl -s -m 3 http://127.0.0.1:11434/api/tags >/dev/null || print "Ollama не е пусната: песните по описание няма да станат, докато не я отвориш."

exec caffeinate -i uv run --python 3.12 --with numpy --with faster-whisper python server.py "$@"
