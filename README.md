# Dev Digest AI Marketplace

Маркетплейс плагінів для [Claude Code](https://code.claude.com/docs/en/plugins/create-marketplace).
Назва маркетплейсу (те, що пишеться після `@`): **`dev-digest`**.

## Встановлення

У сесії Claude Code:

```
/plugin marketplace add Grenkin1988/dev-digest-ai-marketplace
/plugin install example-plugin@dev-digest
```

Або з терміналу:

```
claude plugin marketplace add Grenkin1988/dev-digest-ai-marketplace
claude plugin install example-plugin@dev-digest
```

Автооновлення для сторонніх маркетплейсів за замовчуванням вимкнене. Увімкніть його в `/plugin` → Marketplaces або оновлюйте вручну: `claude plugin marketplace update dev-digest`.

### Для команди

Додайте в `.claude/settings.json` вашого проєкту:

```json
{
  "extraKnownMarketplaces": {
    "dev-digest": {
      "source": { "source": "github", "repo": "Grenkin1988/dev-digest-ai-marketplace" },
      "autoUpdate": true
    }
  },
  "enabledPlugins": {
    "example-plugin@dev-digest": true
  }
}
```

`enabledPlugins` сам нічого не встановлює: кожен учасник один раз виконує
`claude plugin install example-plugin@dev-digest --scope project`.

## Плагіни

| Плагін | Опис |
|---|---|
| [example-plugin](plugins/example-plugin) | Приклад структури плагіна зі skill-ом `hello` |

## Структура

```
.claude-plugin/marketplace.json     каталог: назва маркетплейсу і список плагінів
plugins/<plugin-name>/
  .claude-plugin/plugin.json        маніфест: name, version, description
  skills/<skill>/SKILL.md           skills (викликаються як /<plugin-name>:<skill>)
  agents/*.md                       субагенти
  hooks/hooks.json                  хуки (події загорнуті в ключ "hooks")
  .mcp.json                         MCP-сервери
scripts/check-marketplace.mjs       перевірки, яких немає в claude plugin validate
.github/workflows/validate.yml      CI
```

## Як додати плагін

1. Скопіюйте `plugins/example-plugin` у `plugins/<new-name>`.
2. У `plugin.json` задайте `name` (kebab-case) і `version` `0.1.0`.
3. Додайте запис у `.claude-plugin/marketplace.json` з тим самим `name` і `"source": "./plugins/<new-name>"`.
4. Перевірте локально:
   ```
   claude plugin validate . --strict
   node scripts/check-marketplace.mjs .
   claude --plugin-dir ./plugins/<new-name>
   ```
5. Додайте рядок у таблицю плагінів вище.

## Правила

- **Версія лише в `plugin.json`**, не в `marketplace.json`. Користувачі отримують оновлення тільки після зміни `version`, тому піднімайте її (semver) у кожному PR, що змінює плагін.
- **Імена `name` у записі маркетплейсу і в `plugin.json` однакові.** Після релізу плагін не перейменовуємо: для підпису є `displayName`, для перейменування — `renames` у `marketplace.json`.
- **Плагін самодостатній.** У кеш користувача копіюється лише тека плагіна: жодних `../`, симлінків назовні чи спільних файлів поза текою. Шляхи в хуках і MCP — через `${CLAUDE_PLUGIN_ROOT}`, постійні дані — у `${CLAUDE_PLUGIN_DATA}`.
- **Без власних полів у JSON.** Невідомі ключі Claude Code ігнорує (одруківка мовчки не спрацює), а `--strict` у CI їх відхиляє. Довільні дані — у `metadata`.
- **Без Git LFS і сабмодулів** для файлів плагінів.
- **Шляхи через `/`**, кінці рядків LF (див. `.gitattributes`).
- **Назви плагінів не починаються з `claude-`, `anthropic-`, `cc-plugin-`**: вони зарезервовані.
- **Жодних секретів у репозиторії.** Токени плагін запитує через `userConfig` з `sensitive: true`.
- `CLAUDE.md` всередині плагіна не завантажується; інструкції кладіть у skill.
