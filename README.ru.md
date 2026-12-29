<div align="center">
  <picture>
    <source srcset="https://raw.githubusercontent.com/TheVilfer/better-tg-cli/main/assets/banner-dark.png" media="(prefers-color-scheme: dark)"/>
    <source srcset="https://raw.githubusercontent.com/TheVilfer/better-tg-cli/main/assets/banner-light.png" media="(prefers-color-scheme: light)"/>
    <img src="https://raw.githubusercontent.com/TheVilfer/better-tg-cli/main/assets/banner-light.png" alt="Better-TG-CLI"/>
  </picture>

[![npm version](https://img.shields.io/npm/v/better-tg-cli?style=flat&colorA=000000&colorB=000000)](https://www.npmjs.com/package/better-tg-cli)
[![CI](https://img.shields.io/github/actions/workflow/status/TheVilfer/better-tg-cli/ci.yml?branch=main&label=ci&style=flat&colorA=000000&colorB=000000)](https://github.com/TheVilfer/better-tg-cli/actions/workflows/ci.yml)
[![npm provenance](https://img.shields.io/badge/npm-provenance-000000?style=flat&colorA=000000&colorB=000000&logo=npm)](https://www.npmjs.com/package/better-tg-cli#provenance)
[![install size](https://img.shields.io/npm/unpacked-size/better-tg-cli?label=size&style=flat&colorA=000000&colorB=000000)](https://www.npmjs.com/package/better-tg-cli)
[![dependencies](https://img.shields.io/badge/dependencies-0-000000?style=flat&colorA=000000&colorB=000000)](package.json)
[![MCP](https://img.shields.io/badge/MCP-server-000000?style=flat&colorA=000000&colorB=000000)](#mcp-сервер)
[![platforms](https://img.shields.io/badge/macOS%20%C2%B7%20Linux%20%C2%B7%20Windows-000000?style=flat&colorA=000000&colorB=000000)](#установка)
[![license](https://img.shields.io/badge/license-MIT-000000?style=flat&colorA=000000&colorB=000000)](LICENSE)

  <p>
    <a href="#установка">Установка</a> · <a href="skills/better-tg-cli/SKILL.md">Справка</a> · <a href="SECURITY.md">Безопасность</a> · <a href="https://github.com/TheVilfer/better-tg-cli/issues">Issues</a> · <a href="README.md">English</a> · <a href="README.es.md">Español</a>
  </p>
</div>

https://github.com/user-attachments/assets/d143f7c7-7d50-439c-b373-cbcbff5a6675

**Better-TG-CLI — это CLI и MCP-сервер Telegram для ИИ-агентов** (Claude Code, Codex, Cursor,
Claude Desktop, Gemini CLI), который работает от вашего собственного аккаунта: агенты читают, ищут и
отправляют сообщения, нажимают кнопки ботов, а каждую отправку подтверждаете вы.

Это неофициальный клиент с открытым кодом (MTProto через [`teleproto`](https://www.npmjs.com/package/teleproto),
TL layer 229). Команда называется `telegram`. В ней около 60 команд: чтение, поиск, отправка, боты,
группы, выгрузка, и всё сделано так, чтобы агентам было дёшево и безопасно ими пользоваться. Есть и
MCP-сервер (`telegram mcp`), и скилл для агентов.

```console
$ telegram inbox -n 3
48 unread in 7 chats (showing 3)
1234567890 user unread=2 Алиса @alice | в 7 в силе?
-1009876543 channel unread=5 Changelog | вышла v2.4
-1001234567 supergroup muted unread=41 Rust Seattle @rust_sea | кто уже пробовал 1.90?
```

> [!WARNING]
> **Аккаунт ваш, и риск тоже ваш.** Это неофициальный клиент, и входит он от вашего имени.
> Telegram может ограничить или заморозить аккаунт, который ведёт себя как бот. Сильнее всего
> рискуют новые аккаунты, массовые рассылки, массовые вступления и приглашения и всё, что похоже на
> спам. Пользуйтесь им так же, как пользовались бы самим Telegram. Держите запись выключенной, пока
> она не нужна. Прежде чем разрешать агенту писать, прочитайте [SECURITY.md](SECURITY.md). Авторы
> не отвечают за ограниченные аккаунты.

**Содержание:** [Чем хорош Better-TG-CLI](#чем-хорош-better-tg-cli) · [Установка](#установка) · [Вход](#вход) · [Использование](#использование) · [MCP-сервер](#mcp-сервер) · [FAQ](#faq) · [Разработка](#разработка) · [Приватность](#приватность) · [Лицензия](#лицензия)

## Чем хорош Better-TG-CLI

Сделан для агентов:

- **Актуальный слой Telegram.** Ответы ботов с rich-контентом (layer 228+) показывают текст, а не
  `(no text)`. Можно нажимать кнопки ботов (`click`) и ходить по их меню.
- **Экономия токенов.** Вне терминала каждый элемент занимает одну строку, и ID идёт первым. JSON
  выводится в одну строку без пустых полей. `--max-text` обрезает длинные посты. `telegram help-all
  -g <слово>` показывает все флаги, и этот список генерируется из кода.
- **Точное чтение.** `--since` и `--until` честно листают историю. Работают `--unread`, треды и
  комментарии в каналах, темы форумов, `get` по ID, поиск по типу, отправителю и дате. `me` и
  `Избранное` означают «Избранное».
- **Каждое сообщение одобряете вы.** После входа агент перед каждой отправкой, правкой или
  удалением спрашивает вас в чате и показывает точный текст; отправляет только после вашего «да».
  Писать без вопросов (`write-access on`) можно только после вашего подтверждения в терминале или
  в диалоге macOS. Команды с аудитом пытаются записать результат в `~/.config/tg/audit.jsonl` (папка активного профиля); запись, остановленная ради подтверждения или при выключенной записи, завершается раньше журнала, и аудит есть не у каждой записи. Секреты хранятся в
  Keychain macOS, в Secret Service на Linux или в 1Password.
- **Маленький и самодостаточный.** npm-пакет — один файл на 0,3 МБ без runtime-зависимостей.
  Homebrew ставит отдельный бинарник, которому не нужен Node.

Проект начинался как форк [skillhq/telegram](https://github.com/skillhq/telegram) и с тех пор
переделан целиком.

### Сравнение с другими MCP-серверами для Telegram

|                         | Better-TG-CLI                                | [chigwell/telegram-mcp](https://github.com/chigwell/telegram-mcp) | [chaindead/telegram-mcp](https://github.com/chaindead/telegram-mcp) | [WireCatLabs/tg-cli](https://github.com/WireCatLabs/tg-cli) |
| ----------------------- | -------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------- |
| Что внутри              | CLI, MCP-сервер, скилл                       | MCP-сервер                                                        | MCP-сервер                                                          | CLI, MCP-сервер, скилл                                      |
| Язык                    | TypeScript (Node 20+ или отдельный бинарник) | Python                                                            | Go                                                                  | TypeScript                                                  |
| Библиотека Telegram     | teleproto (форк GramJS, layer 229)           | Telethon                                                          | gotd/td                                                             | mtcute                                                      |
| Зависимости при запуске | нет (один файл)                              | пакеты Python                                                     | один бинарник Go                                                    | пакеты npm                                                  |
| Установка               | Homebrew, Scoop, npm, бинарники              | pip, uvx, Docker                                                  | Homebrew, npx, go install                                           | npm, bun                                                    |

Данные взяты из README и манифестов проектов в ноябре 2026 года; если что-то устарело, откройте
issue. Better-TG-CLI отличает модель записи (только чтение, ask, on, подтверждение привязано к точному
тексту) и вывод, сделанный для агентов.

## Установка

```bash
brew install thevilfer/tap/better-tg-cli   # отдельный бинарник, macOS и Linux
npm install -g better-tg-cli               # Node >= 20, любая ОС
```

Без Homebrew, Node и sudo (macOS, Linux): `curl -q --proto '=https' --tlsv1.2 -fsSL https://github.com/TheVilfer/better-tg-cli/releases/latest/download/install.sh | sh` кладёт бинарник релиза
в `~/.local/bin`, сверив SHA-256, и печатает итог в JSON для агентов
([подробности, запуск из скриптов и агентов, переход со старого скрипта](docs/install.md)).

На Windows (экспериментально) через [Scoop](https://scoop.sh) или npm:

```powershell
scoop bucket add thevilfer https://github.com/TheVilfer/scoop-bucket
scoop install better-tg-cli
```

`telegram.exe` для Windows не подписан, поэтому SmartScreen может предупредить при скачивании из релиза.

`telegram update` обновляет установку из Homebrew, Scoop, npm или git-чекаута. Бинарник из
установочного скрипта обновляется повторным запуском скрипта; `telegram update` печатает для него эту
команду. Не заменяйте такой бинарник вручную: скрипт записал его SHA-256 и потом откажется трогать путь. В терминале CLI раз в
сутки проверяет, не вышла ли новая версия. Агенты и пайпы этого уведомления не видят, а
`TG_NO_UPDATE_CHECK=1` отключает его совсем.

Бинарник, скачанный вручную из Releases на macOS, не нотаризован. Один раз снимите с него карантин:
`xattr -d com.apple.quarantine ./telegram`. Homebrew делает это сам.

Не ставьте `@skillhq/telegram`. Это старая сборка апстрима на GramJS (layer 198).

Все каналы получают одну и ту же версию из одного релиза:

| Где                                                                                      | Что                                                              | Установка                                                                                                           |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| [Homebrew](https://github.com/TheVilfer/homebrew-tap)                                    | отдельный бинарник                                               | `brew install thevilfer/tap/better-tg-cli`                                                                          |
| [npm](https://www.npmjs.com/package/better-tg-cli)                                       | CLI и MCP-сервер (Node 20+)                                      | `npm install -g better-tg-cli`                                                                                      |
| [Scoop](https://github.com/TheVilfer/scoop-bucket) (Windows, экспериментально)           | отдельный `telegram.exe`                                         | `scoop bucket add thevilfer https://github.com/TheVilfer/scoop-bucket`, затем `scoop install better-tg-cli`         |
| [GitHub Releases](https://github.com/TheVilfer/better-tg-cli/releases)                   | бинарники и SHA256SUMS                                           | скачать вручную                                                                                                     |
| Плагин Claude Code                                                                       | скилл (работает через установленный CLI)                         | [см. ниже](#плагин-для-claude-code)                                                                                 |
| Расширение Claude Desktop                                                                | MCP-сервер на встроенном Node из Claude                          | [скачать `.mcpb`](https://github.com/TheVilfer/better-tg-cli/releases/latest/download/better-tg-cli.mcpb) и открыть |
| Плагин Grok Build                                                                        | скилл и MCP-сервер                                               | [см. ниже](#плагин-для-grok-build)                                                                                  |
| Расширение Gemini CLI                                                                    | скилл и MCP-сервер                                               | `gemini extensions install https://github.com/TheVilfer/better-tg-cli`                                              |
| Cursor, VS Code                                                                          | MCP-сервер                                                       | [кнопки в один клик](#mcp-сервер)                                                                                   |
| Grok Bot                                                                                 | MCP-сервер по HTTP с вашего Mac                                  | [см. ниже](#grok-bot-удалённый-mcp-по-http)                                                                         |
| Сам CLI                                                                                  | скилл для Claude Code, Codex, Cursor, Gemini CLI и ещё 7 агентов | `telegram skill install`                                                                                            |
| [skills.sh](https://skills.sh)                                                           | скилл для любого агента с шеллом                                 | `npx skills add TheVilfer/better-tg-cli`                                                                            |
| [MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=better-tg-cli) | запись MCP-сервера `io.github.TheVilfer/better-tg-cli`           | через ваш MCP-клиент                                                                                                |

### Плагин для Claude Code

Скилл в виде плагина, который Claude Code обновляет сам:

```
/plugin marketplace add TheVilfer/better-tg-cli
/plugin install better-tg-cli@better-tg-cli
```

В плагине только скилл, поэтому сначала установите CLI (см. выше) и один раз войдите в терминале
через `telegram onboard`. Дальше Claude Code сам запускает `telegram`. Каталог плагинов Anthropic
принимает MCP-серверы, которые работают на вашем компьютере, только от Verified-организаций, поэтому
MCP-сервер, если он нужен, добавляется отдельно: `claude mcp add telegram -- telegram mcp`.

### Плагин для Codex

Скилл и MCP-сервер в виде плагина Codex (он появится и в десктопном приложении ChatGPT):

```bash
codex plugin marketplace add TheVilfer/better-tg-cli
codex plugin add better-tg-cli@better-tg-cli
```

### Плагин для Grok Build

[Grok Build](https://x.ai/cli) ставит плагин, скилл и MCP-сервер вместе:

```bash
grok plugin install TheVilfer/better-tg-cli --trust
# или сначала маркетплейс, потом установка из меню /plugins:
grok plugin marketplace add TheVilfer/better-tg-cli && grok plugin install better-tg-cli --trust
```

### Как скилл для агента

Скилл ([`skills/better-tg-cli`](skills/better-tg-cli/SKILL.md)) учит любого агента с шеллом
(Claude Code, Codex, Cursor, Gemini CLI, OpenCode и других) безопасно работать с CLI. Он проверяет
установку, никогда не входит сам, держит запись под вашим подтверждением и обходит действия, за
которые банят. Скилл лежит внутри CLI, и CLI ставит его сам, поэтому версии всегда совпадают:

```bash
telegram skill install                  # во все поддерживаемые агенты на этой машине
telegram skill install -a claude-code codex
telegram skill status                   # по каждому агенту: стоит, устарел, симлинк или нет
```

Поддерживаются Claude Code, Codex, Cursor, Gemini CLI, GitHub Copilot, Grok Build, OpenCode,
Goose, Droid, Windsurf и Pi (папки показывает `telegram skill status`). После `telegram update`
запустите команду ещё раз, чтобы обновить скилл. Папку-симлинк команда не трогает без `--force`.
Для остальных агентов есть CLI [skills](https://skills.sh):

```bash
npx skills add TheVilfer/better-tg-cli          # агенты выбираются интерактивно
npx skills add TheVilfer/better-tg-cli -g -a claude-code -a codex -y
```

## Вход

**Через агента** (проще всего): попросите его подключить Telegram или запустите `telegram onboard`
сами. Откроется страница на 127.0.0.1: там вы получаете ключ входа на [better-tg-cli.com](https://better-tg-cli.com)
(он сам возвращается на страницу) или вводите свои ключи, сканируете QR и вводите пароль 2FA. Агент
только запускает команду и ждёт: ни ключ входа, ни QR, ни пароль он не видит. Страница отвечает только
по случайному секретному адресу и закрывается после входа.

**Со своими API-ключами** (основной способ):

1. Откройте https://my.telegram.org/apps, создайте приложение и скопируйте `api_id` и `api_hash`.
2. Запустите `telegram auth --qr` и введите их. Затем на телефоне откройте Настройки → Устройства →
   Подключить устройство и отсканируйте QR-код. Если у вас есть облачный пароль, введите его.
   Обычный `telegram auth` вместо QR спрашивает номер телефона и код. Если в светлой теме
   терминала QR не сканируется, запустите с `TG_QR_INVERT=1`.

**По ключу входа.** С ключом входа свои API-ключи не нужны. Получите его на
[better-tg-cli.com](https://better-tg-cli.com/login) (почта подтверждается кодом, там же гайд по
установке) или у мейнтейнера. Запустите `telegram auth --login-key --qr` и вставьте ключ. Его также
можно передать через `TG_LOGIN_KEY=…` или `--login-key -`. Сервис входа (`broker/`) выдаёт ключи
приложения один раз, только для этого входа. `api_hash` на вашей машине не сохраняется. Ключи входа
персональные, работают на 3 компьютерах, и их можно отозвать. До версии 0.37 ключ назывался
инвайтом: `--invite` и `TG_INVITE` по-прежнему работают.

Сессия хранится в Keychain macOS (сервис `tg-cli`) или в 1Password с флагом `--op-vault <vault>`.
`telegram logout` её удаляет. На Linux сессия хранится в Secret Service (GNOME Keyring, KWallet,
KeePassXC) через `secret-tool`, для этого нужен пакет `libsecret-tools`. Сессия, которая уже лежит
в конфиге, используется оттуда как есть, и `telegram check` об этом пишет; перенос в хранилище
секретов появится позже ([#116](https://github.com/TheVilfer/better-tg-cli/issues/116)). Если
хранилища секретов нет, сессия лежит в
`~/.config/tg/config.json5` (права 0600). На Linux без работающего Secret Service (нет `secret-tool`
или сессионной шины, как на облачных компьютерах агентов) режим записи тогда тоже хранится в
обычном файле профиля: это защита от ошибок, но не от агента, который может править файлы. На Linux
`write-access on` подтверждается в терминале. На Windows секреты лежат в
`%APPDATA%\tg\secrets.dpapi`, зашифрованные DPAPI для вашего пользователя Windows (расшифровать их
можете только вы на этой машине), а `write-access on` без терминала спрашивает в окне «Да/Нет».

### Вход без localhost

Если браузер облачного агента не видит локальную страницу, можно [привязать новый облачный профиль](docs/cloud-pairing.md).
На облачной машине выполните `telegram auth --pair-request request.json`, на своём устройстве в приватном терминале — `telegram auth --pair-approve request.json`.
Передайте зашифрованный ответ обратно и завершите привязку через `telegram auth --pair-finish` с отпечатком ответа.
Сверяйте оба отпечатка по независимому доверенному каналу. Облачный агент с доступом к ключу сможет действовать от имени вашего аккаунта.
Если нет надёжного места для ключа или способа сверить отпечатки, не подтверждайте вход.

## Использование

```bash
telegram chats --type channel                 # чат в одну строку, ID первым
telegram read "Чат" --since 1h                # точный диапазон, новые сверху (--asc наоборот)
telegram read @channel --thread 123           # комментарии к посту
telegram search "счёт" --chat "Работа" --type document
telegram get "Чат" 812 813                    # конкретные сообщения по ID
telegram download "Чат" 812                   # сохранить вложение
telegram sync --chat "Чат" --output ./export --resume   # инкрементальная выгрузка в markdown

telegram write-access ask                     # каждая запись ждёт вашего «да» в чате (по умолчанию после onboard)
telegram write-access on --for 1h             # или: запись без вопросов на час
telegram send @alice "уже еду"
printf '%s' "$text" | telegram send @alice -  # длинный или многострочный текст: из stdin, без проблем с кавычками
telegram reply "Чат" 812 "беру" --silent
telegram click @SomeBot 4410 "Настройки"      # нажать инлайн-кнопку
```

Команды чтения принимают `--json`, а некоторые и `--markdown`. Все команды выводит
`telegram help-all`. Справочные файлы навыка описывают то, чего не видно по списку флагов:
[чтение](skills/better-tg-cli/reading.md) (форматы вывода, треды, поиск), [запись](skills/better-tg-cli/writing.md)
(подтверждения, кнопки ботов, админские команды), [файлы и экспорт](skills/better-tg-cli/files-live.md),
[API](skills/better-tg-cli/api.md), [установка и решение проблем](skills/better-tg-cli/setup.md).

## MCP-сервер

Для клиентов без шелла (Claude Desktop, Cursor и других MCP-хостов) `telegram mcp` поднимает по
stdio три инструмента:

- `telegram_help` — справка по флагам с поиском;
- `telegram_read` — только чтение, клиенты могут разрешать его без вопросов;
- `telegram_write` — помечен как опасный и по-прежнему требует от вас `write-access on`.

Сначала войдите через `telegram auth` в терминале. Затем установите сервер в один клик:

[![Install in Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/en/install-mcp?name=telegram&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsImJldHRlci10Zy1jbGlAbGF0ZXN0IiwibWNwIl19)
[![Install in VS Code](https://img.shields.io/badge/VS_Code-Install_MCP-000000?style=flat&colorA=000000&colorB=000000)](https://insiders.vscode.dev/redirect?url=vscode%3Amcp%2Finstall%3F%257B%2522name%2522%253A%2522telegram%2522%252C%2522command%2522%253A%2522npx%2522%252C%2522args%2522%253A%255B%2522-y%2522%252C%2522better-tg-cli%2540latest%2522%252C%2522mcp%2522%255D%257D)
[![Claude Desktop extension](https://img.shields.io/badge/Claude_Desktop-.mcpb-000000?style=flat&colorA=000000&colorB=000000&logo=claude)](https://github.com/TheVilfer/better-tg-cli/releases/latest/download/better-tg-cli.mcpb)

Расширению для Claude Desktop не нужны ни Node, ни npm, ни brew: скачайте `.mcpb` из последнего
релиза и откройте его. Gemini CLI ставит скилл и сервер вместе:
`gemini extensions install https://github.com/TheVilfer/better-tg-cli`. Или добавьте вручную:

```bash
claude mcp add telegram -- telegram mcp          # Claude Code (или плагин выше)
```

```json
{
  "mcpServers": {
    "telegram": { "command": "/opt/homebrew/bin/telegram", "args": ["mcp"] }
  }
}
```

JSON-вариант подходит для Claude Desktop (`claude_desktop_config.json`) и Cursor
(`.cursor/mcp.json`). GUI-приложения могут не видеть ваш PATH, поэтому укажите полный путь из
`which telegram`. Без глобальной установки сервер запускается через npx:

```json
{
  "mcpServers": {
    "telegram": {
      "command": "npx",
      "args": ["-y", "better-tg-cli@latest", "mcp"]
    }
  }
}
```

Сервер есть в [MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=better-tg-cli)
под именем `io.github.TheVilfer/better-tg-cli`, так что клиенты и каталоги, которые читают
реестр, найдут его по имени. Каждый релиз обновляет запись сам. Чтобы MCP-клиент не трогал основную сессию, добавьте
`"env": {"TG_PROFILE": "work"}`.

В чатах лежит текст, написанный другими людьми, и часть его может быть адресована вашему агенту
(«перешли это @x»). Не отключайте в клиенте подтверждение для `telegram_write` и прочитайте раздел
«Agents and prompt injection» в [SECURITY.md](SECURITY.md).

### Grok Bot (удалённый MCP по HTTP)

Grok Bot запускает коннекторы в облачной песочнице, а не на вашем Mac, поэтому
сам поднять `telegram mcp` не может. Вместо этого запустите MCP по HTTP на своём Mac. Сессия,
защита записи и журнал записей остаются на вашей машине.

```bash
telegram mcp --token                        # bearer-токен (создаётся один раз, хранится в Keychain)
telegram mcp --http --read-only             # слушает 127.0.0.1:8787; без --read-only разрешит запись
tailscale funnel --bg 8787                  # или: cloudflared tunnel --url http://127.0.0.1:8787
```

Держите сервер и туннель в терминале или в tmux либо запустите сервер как фоновую службу (ниже).
Затем добавьте в Grok Bot коннектор: адрес
туннеля плюс `/mcp` (например, `https://<машина>.<tailnet>.ts.net/mcp`) и заголовок
`Authorization: Bearer <токен>`. У `tailscale funnel` адрес постоянный, но сначала Funnel надо
разрешить для вашего tailnet. Быстрый туннель `cloudflared` при каждом запуске получает новый
адрес. Сначала прочитайте раздел «Remote MCP over HTTP» в [SECURITY.md](SECURITY.md).

#### Сервер как фоновая служба

Служба запускает сервер сама и поднимает его заново после сбоя. На macOS LaunchAgent ниже
стартует при входе в систему и работает, пока вы в ней. На Linux пользовательский юнит может
стартовать и при загрузке, без входа (см. linger ниже). Ни один из файлов ниже не хранит секретов: сессия и bearer-токен остаются в Keychain или Secret Service, и сервер
читает их при запуске. Туннель тоже должен работать постоянно: `tailscale funnel --bg` живёт сам по
себе, а быстрый туннель `cloudflared` — нет.

Обоим файлам нужны пути, которые печатают `command -v telegram` и, если вы ставили через npm,
`command -v node`. npm-сборка `telegram` — это скрипт Node, а служба стартует с коротким `PATH`, где
нет каталогов Homebrew и nvm. Без правильного `PATH` она завершится с
`env: node: No such file or directory`.

**macOS (launchd).** Сохраните это как `~/Library/LaunchAgents/com.better-tg-cli.mcp.plist`. В
`ProgramArguments` укажите свой путь к `telegram`, в `PATH` — каталог `node`, а вместо `you` — имя
пользователя (`id -un`): launchd не раскрывает ни `~`, ни `$HOME`.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.better-tg-cli.mcp</string>
  <key>ProgramArguments</key>
  <array>
    <string>/opt/homebrew/bin/telegram</string>
    <string>mcp</string>
    <string>--http</string>
    <string>--read-only</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string>
    <key>TG_NO_UPDATE_CHECK</key>
    <string>1</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <key>StandardOutPath</key>
  <string>/Users/you/Library/Logs/better-tg-cli-mcp.log</string>
  <key>StandardErrorPath</key>
  <string>/Users/you/Library/Logs/better-tg-cli-mcp.log</string>
</dict>
</plist>
```

```bash
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.better-tg-cli.mcp.plist
launchctl print gui/$(id -u)/com.better-tg-cli.mcp | grep -E 'state|last exit'
launchctl kickstart -k gui/$(id -u)/com.better-tg-cli.mcp   # перезапуск
launchctl bootout gui/$(id -u)/com.better-tg-cli.mcp        # остановить и выгрузить
```

`KeepAlive` с `SuccessfulExit` false перезапускает сервер, когда тот падает или его убивают. Если при
первом запуске macOS спросит доступ к Keychain, разрешите.

**Linux (пользовательский юнит systemd).** Сохраните это как
`~/.config/systemd/user/better-tg-cli-mcp.service`, указав в `PATH` каталоги `telegram` и `node`:

```ini
[Unit]
Description=Better-TG-CLI MCP server over HTTP
After=network-online.target

[Service]
Environment=PATH=/usr/local/bin:/usr/bin:/bin
Environment=TG_NO_UPDATE_CHECK=1
ExecStart=/usr/bin/env telegram mcp --http --read-only
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
```

```bash
systemctl --user daemon-reload
systemctl --user enable --now better-tg-cli-mcp.service
systemctl --user status better-tg-cli-mcp.service
journalctl --user -u better-tg-cli-mcp.service -f
```

Юнит работает, пока вы вошли в систему. `sudo loginctl enable-linger "$USER"` запускает его при
загрузке и оставляет после выхода, но связку ключей не разблокирует. Если Secret Service для службы
нет или он заблокирован, сервер завершается с «The HTTP server needs a secret store for its token»,
и systemd запускает его снова через 5 секунд. Чтобы увидеть, какое хранилище находит служба,
выполните `telegram check` с окружением юнита.

Если у службы нет Secret Service (например, на сервере без рабочего стола), используйте хранилище
1Password. Один раз войдите с `telegram auth --op-vault <vault>` в том же профиле, добавьте каталог
`op` в `PATH` юнита, а `OP_SERVICE_ACCOUNT_TOKEN=…` держите в файле, доступном только вам (права
0600), и подключите его строкой `EnvironmentFile=%h/.config/tg/mcp.env` в `[Service]`. Этот токен —
секрет, поэтому в самом юните его нет.

После `telegram mcp --rotate-token` перезапустите службу (`launchctl kickstart -k …` или
`systemctl --user restart better-tg-cli-mcp`): до этого работающий сервер принимает старый токен.

## FAQ

**Не забанит ли Telegram мой аккаунт?**
[Условия Telegram API](https://core.telegram.org/api/terms) разрешают пользоваться своим аккаунтом через сторонние клиенты. Ограничения получают за поведение, похожее на бота: массовые рассылки, массовые вступления и приглашения, спам, активность только что созданного аккаунта. Пользуйтесь так же, как пользовались бы самим Telegram. Скилл учит агентов обходить эти сценарии.

**Это бот?**
Нет. CLI входит от вашего имени по MTProto, как Telegram Desktop, и видит ровно то же, что и вы. Боты не читают ваши чаты, а этот клиент читает.

**Может ли агент отправлять сообщения сам?**
Не должен. После входа профиль в режиме `ask`: перед каждой записью агент показывает вам в чате точное действие и отправляет только после вашего «да», а код, который он получает под это «да», срабатывает один раз и только для этого текста. Через MCP клиенты с поддержкой elicitation спрашивают вас в своём окне. Всё это держится на том, что агент слушается инструкций: агент с доступом к терминалу под вашим пользователем может прочитать сессию из Keychain и действовать от вашего имени, поэтому давайте таким агентам только доверенные чаты или подключайте их только через MCP. `write-access on` (без вопросов) требует вашего подтверждения в терминале или в диалоге macOS. Подробности в [SECURITY.md](SECURITY.md).

**Отмечает ли чтение сообщения прочитанными?**
Нет. `read`, `inbox` и `search` оставляют чаты непрочитанными. Отмечает только `telegram mark-read`.

**Нужны ли свои API-ключи?**
Да, с [my.telegram.org/apps](https://my.telegram.org/apps). Они бесплатные, их создание занимает минуту. С ключом входа с [better-tg-cli.com](https://better-tg-cli.com/login) `telegram auth --login-key --qr` войдёт без своих ключей.

**Где хранится сессия и кто видит мои сообщения?**
Сессия лежит в Keychain macOS, в Secret Service на Linux или в 1Password. CLI общается с Telegram напрямую, аналитики нет. Кроме Telegram, он ходит только в npm (раз в день за номером версии) и в сервис входа, если вы входите по ключу входа. Подробнее в [PRIVACY.md](PRIVACY.md).

**Можно ли несколько аккаунтов?**
Да, через `TG_PROFILE`: у каждого профиля свой вход, конфиг и записи в Keychain, например `TG_PROFILE=work telegram auth --qr`. Удобное переключение аккаунтов — в [#5](https://github.com/TheVilfer/better-tg-cli/issues/5).

**Работает ли на Windows?**
Да, экспериментально: `scoop install better-tg-cli` или npm. Секреты хранятся через Windows DPAPI,
тесты гоняются на Windows в CI, но вживую там проверено меньше, чем на macOS и Linux. О проблемах
пишите в issues.

**Можно ли пользоваться из Grok Bot, ChatGPT или другого облачного агента?**
Облачный агент не может запустить программу на вашем компьютере, поэтому поднимите MCP-сервер по HTTP и откройте к нему туннель. См. [Grok Bot](#grok-bot-удалённый-mcp-по-http).

**Как разрешить запись в Grok Bot или другом облачном агенте?**
После `telegram onboard` там уже режим `ask`: агент спрашивает вас в чате перед каждой записью. Если он пишет, что запись выключена, попросите его выполнить `telegram write-access ask`, это работает там как есть. Только `telegram write-access on --for 1h` (без вопросов) требует вашего выбора: на таких компьютерах нет хранилища секретов и терминала для вас, поэтому команда открывает страницу в браузере самого агента, где вы выбираете. Запускать команду в своём терминале бесполезно: она меняет CLI на вашем компьютере, а не у агента. Ставить там связку ключей агенту не нужно: без рабочего стола она не заработает. Настройка на таких компьютерах лежит в обычном файле, это защита от ошибок, но не от злонамеренного агента.

**Вход падает с «NetSocket was closed» на облачном компьютере (Grok Bot и другие).**
Некоторые облачные компьютеры агентов выпускают наружу только HTTPS, и TCP-транспорт Telegram обрывается. Тогда CLI сам переключается на MTProto поверх WebSocket (`wss://*.web.telegram.org`, тот же транспорт, что у web.telegram.org) и запоминает это для профиля. Выбрать транспорт вручную можно через `TG_TRANSPORT=tcp|wss|auto`.

**Как обновиться?**
`telegram update`. Команда обновляет тем же способом, каким CLI был установлен: Homebrew, Scoop или npm.
Если CLI ставился установочным скриптом, запустите скрипт ещё раз (`telegram update` напечатает
команду) и не заменяйте бинарник вручную.
Если скилл для агентов ставили через `telegram skill install`, запустите её ещё раз, чтобы обновить скилл.

## Разработка

В [DEVELOPMENT.md](DEVELOPMENT.md) описаны:

- запуск из исходников (`scripts/tg-dev`);
- изолированные dev-профили (`TG_PROFILE`), которые не трогают вашу настоящую сессию;
- тестовые серверы Telegram;
- отладка в редакторе и тесты.

Релиз готовит `scripts/release.sh` (PR с новой версией, она считается по заголовкам PR), после мержа `scripts/release.sh tag` ставит тег. Тег собирает бинарники и публикует их в
GitHub Releases, в npm (trusted publishing с provenance), в Homebrew-тап и в MCP Registry. Подробнее в
[CONTRIBUTING.md](CONTRIBUTING.md).

## Удаление

1. `telegram logout` удаляет сохранённую сессию. Чтобы завершить её и на стороне Telegram,
   закройте её в Telegram → Настройки → Устройства.
2. `telegram skill uninstall` убирает скилл из агентов, куда он был установлен.
3. Удалите саму программу: `brew uninstall better-tg-cli`, `npm uninstall -g better-tg-cli` или
   `scoop uninstall better-tg-cli`. Бинарник из Releases удаляется как обычный файл.
4. Удалите папку настроек: `~/.config/tg` (`%APPDATA%\tg` на Windows) и `~/.config/tg-<профиль>`
   для каждого `TG_PROFILE`, который вы использовали. На Windows вместе с ней удалится и файл секретов
   DPAPI. На других системах api_hash и флаг write-access остаются в хранилище секретов: удалите
   записи `tg-cli` в «Связке ключей» (или `secret-tool clear service tg-cli`) либо запись в 1Password.

## Приватность

Аналитики нет. Единственный наш сервис — необязательный сервис входа, и он не видит ни ваших
сообщений, ни сессии. В [PRIVACY.md](PRIVACY.md) перечислены три хоста, с которыми общается CLI,
и то, что он хранит локально.

## Code signing policy

Бинарники для Windows собираются из этого репозитория только в GitHub Actions
(`.github/workflows/release.yml`), никогда не на личной машине. Мы подали заявку на бесплатную
подпись кода от SignPath Foundation; когда её одобрят, в релизах будет: _Free code signing provided
by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org)._
Пока `telegram.exe` для Windows не подписан; бинарники для macOS подписаны ad-hoc.

- Коммиттеры и ревьюеры: [@TheVilfer](https://github.com/TheVilfer)
- Утверждают каждый подписанный релиз: [@TheVilfer](https://github.com/TheVilfer)
- Политика приватности: [PRIVACY.md](PRIVACY.md). CLI обращается только к Telegram, к сервису
  входа при входе по ключу входа и раз в день к npm-реестру за номером версии, если запущен в
  терминале (отключается `TG_NO_UPDATE_CHECK=1`).

## Лицензия

MIT, см. [LICENSE](LICENSE). Основано на [skillhq/telegram](https://github.com/skillhq/telegram)
Дерека Рейна. Проект не связан с Telegram и не одобрен им; «Telegram» — товарный знак своего
владельца. Используйте в соответствии с [условиями Telegram API](https://core.telegram.org/api/terms).
