# Инсталиране

Моделите не са в хранилището. Тук е откъде се взима всяко нещо и как се слага.
Командите се пускат една по една в Terminal.

Проверено на Mac с M4 Max, 128 GB памет и macOS 27.2, с ACE Music 0.4.4. На друга машина не е пробвано.

## Какво ще инсталираш

| Какво | За какво служи | Откъде | Размер |
| --- | --- | --- | --- |
| uv, ffmpeg, cmake, ninja | пускане на студиото, звук, сглобяване | [Homebrew](https://brew.sh) | малък |
| ACE Music V1 Flash | прави песните | [GitHub](https://github.com/ACE-Music/ACE-Music-V1-Flash), [модели](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash) | около 11 GB |
| HTDemucs | отделя гласа от музиката | [Hugging Face](https://huggingface.co/audio-cpp/audio.cpp-gguf) | 62 MB |
| SoulX-Singer SVC | сменя гласа с твоя | [Hugging Face](https://huggingface.co/audio-cpp/SoulX-Singer-GGUF) | 1,6 GB |
| SheetSage2 | разпознава мелодия от тананикане или запис | сваля го ACE Music | около 3 GB |
| Whisper large-v3-turbo | намира кога се пее всяка дума | [Hugging Face](https://huggingface.co/mobiuslabsgmbh/faster-whisper-large-v3-turbo) | 1,5 GB |
| Ollama и qwen3.6:27b | превръща описанието ти в музикален език | [ollama.com](https://ollama.com/download), [модел](https://ollama.com/library/qwen3.6:27b) | 17 GB |

Остави поне 40 GB свободно място. Езиковият модел (последният ред) не е задължителен: виж стъпка 6.

## 1. Основните програми

Инсталирай Homebrew от [brew.sh](https://brew.sh), ако го нямаш. После:

```bash
brew install uv ffmpeg cmake ninja git
```

За сглобяването в стъпка 4 трябва и Xcode от App Store. Отвори го веднъж, за да довърши настройката си.

## 2. Студиото

```bash
git clone https://github.com/dizag/muzikalno-studio.git ~/projects/muzikalno-studio
```

Хранилището е частно, затова трябва да си влязъл в GitHub с акаунт, който има достъп.

## 3. ACE Music

Тази команда слага програмата в `~/.local/bin/acemusic`, приготвя средата ѝ и сваля моделите:

```bash
curl -fsSL https://github.com/ACE-Music/ACE-Music-V1-Flash/releases/latest/download/install.sh | sh
```

Ако свалянето прекъсне, продължава оттам, докъдето е стигнало:

```bash
~/.local/bin/acemusic download
```

Ползвай командата, а не приложението `.dmg`: студиото търси програмата точно на този адрес.

## 4. Отделяне и смяна на гласа

Двата модела работят с допълнителна програма, която се сглобява от кода на ACE Music:

```bash
git clone --depth 1 --branch v0.4.4 https://github.com/ACE-Music/ACE-Music-V1-Flash.git ~/ace-music-kod
```

```bash
cd ~/ace-music-kod && uv run --no-project --python 3.12 python src/tools/audiocpp/install.py --backend metal --models "$HOME/.local/share/acemusic/models" --add htdemucs --add soulx-svc
```

Командата сглобява програмата, сваля моделите и проверява дали са цели. Без тази стъпка няма караоке,
качване на песни и пеене с твоя глас.

## 5. Мелодия от тананикане или запис

```bash
~/.local/bin/acemusic download --sheetsage2
```

```bash
~/.local/bin/acemusic setup --sheetsage2
```

Без нея студиото само измисля мелодията.

## 6. Описание с твои думи (по желание)

Нужно е само за бутона „Превърни в музикален език“. Без него избираш готов стил или сам пишеш
на английски инструментите и ритъма.

Инсталирай Ollama от [ollama.com/download](https://ollama.com/download), отвори я и свали модела:

```bash
ollama pull qwen3.6:27b
```

Ollama трябва да е отворена, докато ползваш бутона. За по-малък модел смени името в
`studio/describer.py`. С други модели не е пробвано.

## 7. Разпознаване на думите

Сваля се само при първата песен и тя отнема повече време. Ако искаш да стане предварително:

```bash
uv run --no-project --python 3.12 --with faster-whisper python -c "from faster_whisper import WhisperModel; WhisperModel('large-v3-turbo', device='cpu', compute_type='int8')"
```

## 8. Първо пускане

Двоен клик на `Пусни студиото.command`. Ако macOS откаже да го отвори, пусни го от Terminal:

```bash
~/projects/muzikalno-studio/Пусни\ студиото.command
```

В прозореца излизат адресът и кодът за достъп. При първото пускане студиото само прави кода,
ключовете и сертификата. ACE Music тръгва сама, когато потрябва.

Ако macOS попита дали да разреши входящи връзки, разреши ги. Иначе другите компютри няма да го виждат.

## 9. От другите компютри

1. Компютърът трябва да е в същата домашна мрежа.
2. Отвори адреса в Chrome или Edge. Адресът започва с `https://`.
3. Браузърът ще предупреди, че не познава сертификата, защото той е направен у дома. Провери дали адресът е
   същият като в прозореца на студиото и тогава продължи.
4. Въведи кода.

## Смяна на кода за достъп

Напиши новия код във файла `studio/danni/kod.txt` и пусни студиото отново.

## Архив и преместване

Копирай папката `studio/danni/`. В нея са гласовете, песните, миксовете и семплите, но също и кодът и
ключовете, затова не я споделяй. Изтритото от страниците е в `studio/danni/koshche/`.

## Ако нещо не тръгне

| Какво виждаш | Какво да направиш |
| --- | --- |
| „Липсва програмата …“ | Върни се на стъпка 1 или 3 |
| „Студиото вече работи (порт 8443 е зает)“ | Вече е пуснато в друг прозорец. Ползвай него или го спри с Ctrl-C |
| „Ollama не е пусната“ | Отвори Ollama. Всичко друго работи и без нея |
| „Преводачът не отговаря“ | Ollama е затворена или моделът от стъпка 6 липсва |
| „Музикалният модел не тръгна“ | Пусни `~/.local/bin/acemusic service start` и виж какво пише |
| Песента спира при отделянето или смяната на гласа | Повтори стъпка 4 |
| Другият компютър не отваря адреса | Провери дали е в същата мрежа, а не в мрежа за гости, и дали защитната стена на Mac-а пуска връзката |
| Няма микрофон | Адресът трябва да е с `https://`. Разреши микрофона от иконата до адреса |
| Много грешни кодове | Изчакай 5 минути |
