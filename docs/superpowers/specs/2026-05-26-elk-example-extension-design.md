# ELK Example Extension — Design (v1)

**Date:** 2026-05-26
**Status:** Approved (pending final spec review)

## Goal

VSCode-расширение, которое программно вызывает уже существующее расширение [`Hakan-6666.java-elk-extension`](https://marketplace.visualstudio.com/items?itemName=Hakan-6666.java-elk-extension) для обсчёта ELK-лэйаута и записывает результат в файл.

Сценарий: пользователь правым кликом по `*.json`-файлу в Explorer вызывает команду «Run ELK Layout». Результат пишется рядом, в `<stem>.layout.json`.

Проект задуман как пример (отсюда название `elk-example-extension`) программной интеграции с upstream-расширением через колбэчный API `PyPTO.elkLayout`.

## Non-goals (v1)

- UI для редактирования графов и предпросмотра лэйаута.
- Поддержка форматов кроме JSON (elkt, elkg).
- Batch-обработка нескольких файлов за один вызов.
- Автоматизированные тесты (`@vscode/test-electron`) — только ручной чек-лист.
- Webpack/esbuild — собираем простым `tsc` для v1.

## Upstream API (что мы интегрируем)

`java-elk-extension` регистрирует одну команду:

```
PyPTO.elkLayout(id: string, data: string, callbackCommand: string)
```

Поведение (см. [исходник](https://github.com/Hakan6666/java-elk-extension/blob/master/src/extension.ts)):

1. Спавнит забандлённый бинарник `elk-server-<platform>` через `child_process.spawn`.
2. Пишет `data` в stdin процесса, закрывает stdin.
3. Накапливает stdout в строку.
4. По завершении процесса вызывает `vscode.commands.executeCommand(callbackCommand, id, result)`:
   - **успех** (`exit code 0`): `result` — строка stdout (ожидается JSON ELK-графа с координатами).
   - **ошибка** (`exit != 0` или ошибка spawn): `result` — объект `{type: "error", error: string, data: any}`.

Ключевой момент: API колбэчный — нет Promise/return. Наш плагин обязан зарегистрировать команду-приёмник и сопоставлять ответы по `id`.

## Architecture

Всё в одном файле `src/extension.ts`. Структура:

```
src/extension.ts
├── pending: Map<string, {resolve, reject, timer}>   // module-scoped
├── runElkLayout(jsonString: string): Promise<string>
├── handleElkResult(id, result)                      // регистрируется как elk-example._elkResult
├── handleRunLayout(uri: vscode.Uri)                 // регистрируется как elk-example.runLayout
└── activate(context) / deactivate()
```

### `runElkLayout(jsonString)`

1. `id = crypto.randomUUID()`
2. Создаёт Promise; сохраняет `{resolve, reject, timer}` в `pending` под ключом `id`.
3. `timer = setTimeout(..., config.timeoutMs)` — по таймауту удаляет запись, reject с `Error("ELK layout timed out after Xms")`.
4. `await vscode.commands.executeCommand("PyPTO.elkLayout", id, jsonString, "elk-example._elkResult")`.
   Если `executeCommand` упадёт синхронно — reject промиса, удаление из `pending`, очистка `timer`.
5. Возвращает Promise.

### `handleElkResult(id, result)`

1. `entry = pending.get(id)`; если нет — `return` (поздний/двойной колбэк, например после таймаута).
2. `clearTimeout(entry.timer); pending.delete(id);`
3. Если `result` — объект с `type === "error"`: `entry.reject(new Error(result.error))`.
4. Иначе: `entry.resolve(result as string)`.

### `handleRunLayout(uri)`

1. Если `uri` не передан (запуск из Command Palette, хотя в Explorer-меню всегда есть) — `vscode.window.showErrorMessage("Run from Explorer right-click on a .json file"); return;`
2. `inputContent = await vscode.workspace.fs.readFile(uri)` → `Buffer.toString("utf8")`.
3. Вычислить `outputUri`: `path.dirname(uri.fsPath) / (path.basename(uri.fsPath, path.extname(uri.fsPath)) + ".layout.json")`.
4. Если `outputUri` существует — `showWarningMessage("X.layout.json already exists. Overwrite?", {modal: true}, "Overwrite")`. Если ответ ≠ "Overwrite" — `return`.
5. Обернуть вызов в `withProgress({location: Notification, title: "Running ELK layout..."}, async () => runElkLayout(inputContent))`.
6. На success: `vscode.workspace.fs.writeFile(outputUri, Buffer.from(result, "utf8"))`, затем `showInformationMessage("Layout written to <name>.layout.json", "Open")`. По нажатию "Open" — `vscode.window.showTextDocument(outputUri)`.
7. На любой ошибке: `showErrorMessage(err.message, "Show Details")`. По нажатию "Show Details" — открыть/создать `OutputChannel` `"ELK Example"`, записать туда контекст ошибки (timestamp, тип, `err.stack` или сырой ELK-ответ — что есть), `channel.show()`. Для timeout/fs-ошибок это просто stack; для ELK-ошибки — `JSON.stringify(rawResult, null, 2)`. Канал создаётся лениво при первой ошибке.

### Lifecycle

- `activate`: регистрирует две команды (`runLayout`, `_elkResult`), пушит их в `context.subscriptions`.
- `deactivate`: пустой. Disposables на `context.subscriptions` зачищаются автоматически. `pending`-Map модульный — при выгрузке модуля исчезает вместе с ним.

## Package manifest (`package.json`)

```jsonc
{
  "name": "elk-example-extension",
  "displayName": "ELK Example Extension",
  "description": "Programmatically invokes Hakan-6666.java-elk-extension to compute ELK layout and writes the result to a file.",
  "version": "0.0.1",
  "publisher": "TBD-publisher",
  "engines": { "vscode": "^1.80.0" },
  "main": "./out/extension.js",
  "extensionDependencies": ["Hakan-6666.java-elk-extension"],
  "activationEvents": [],
  "contributes": {
    "commands": [
      { "command": "elk-example.runLayout", "title": "Run ELK Layout" },
      { "command": "elk-example._elkResult", "title": "ELK Example: Internal Result Handler" }
    ],
    "menus": {
      "commandPalette": [
        { "command": "elk-example._elkResult", "when": "false" },
        { "command": "elk-example.runLayout", "when": "false" }
      ],
      "explorer/context": [
        {
          "command": "elk-example.runLayout",
          "when": "resourceExtname == .json",
          "group": "7_modification"
        }
      ]
    },
    "configuration": {
      "title": "ELK Example",
      "properties": {
        "elkExample.timeoutMs": {
          "type": "number",
          "default": 60000,
          "minimum": 1000,
          "description": "Timeout in milliseconds for the ELK layout request."
        }
      }
    }
  },
  "scripts": {
    "compile": "tsc -p ./",
    "watch": "tsc -watch -p ./",
    "vscode:prepublish": "npm run compile"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "@types/vscode": "^1.80.0",
    "typescript": "^5.0.0"
  }
}
```

Заметки:
- Команда `runLayout` скрыта из Command Palette (`when: false`) — она должна вызываться только из Explorer (там есть URI). Если бы запускалась из палитры, `uri` был бы `undefined` и пришлось бы городить fallback на `activeTextEditor`. Для v1 не нужно.
- `publisher` — оставляем placeholder, при публикации заменим.

## `tsconfig.json`

```jsonc
{
  "compilerOptions": {
    "module": "commonjs",
    "target": "ES2020",
    "lib": ["ES2020"],
    "outDir": "out",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "sourceMap": true
  },
  "exclude": ["node_modules", ".vscode-test"]
}
```

## `.vscodeignore`

Стандартный — исключить `src/**`, `**/*.ts`, `tsconfig.json`, `docs/**` из VSIX.

## Error & edge case matrix

| Случай | Поведение |
|---|---|
| Файл не читается (нет прав, бинарный) | `showErrorMessage` с текстом fs-ошибки |
| Невалидный JSON во входе | Не парсим перед отправкой — ELK сам валидирует; его ошибка показывается через стандартный error-flow |
| ELK вернул `{type: "error", ...}` | `showErrorMessage(result.error)`, кнопка "Show Details" → OutputChannel |
| Таймаут (`elkExample.timeoutMs`) | reject с `"ELK layout timed out after Nms"`, запись удаляется из `pending` |
| Пользователь выбрал Cancel в Overwrite-диалоге | Тихо завершаем, ничего не пишем, никаких уведомлений |
| `java-elk-extension` не установлен | Невозможно — `extensionDependencies` гарантирует. VSCode сам покажет ошибку при активации |
| `PyPTO.elkLayout` отсутствует (внезапно) | `executeCommand` отклоняет — ловим в try/catch, `showErrorMessage("ELK extension not available")` |
| Два параллельных запуска на разных файлах | Каждый со своим UUID; Map маршрутизирует независимо |
| Поздний колбэк после таймаута | `handleElkResult` не находит `id` в Map — тихо игнорирует |

## Manual test checklist (v1)

1. `npm install && npm run compile` без ошибок.
2. F5 в VSCode открывает Extension Development Host с уже установленным `java-elk-extension`.
3. Открыть валидный пример ELK-графа (см. [eclipse.dev/elk JSON format](https://eclipse.dev/elk/documentation/tooldevelopers/graphdatastructure/jsonformat.html)). Правый клик в Explorer → "Run ELK Layout" появляется в меню.
4. Клик по пункту → прогресс-уведомление → создаётся `<stem>.layout.json` с координатами нод/эдж.
5. Уведомление "Layout written…" с кнопкой "Open" → открывает файл.
6. Повторный запуск на том же файле → модальный диалог Overwrite/Cancel; обе ветки ведут себя корректно.
7. Невалидный JSON (например, `{not json`) → error notification с понятным текстом; "Show Details" открывает OutputChannel.
8. Временно поставить `elkExample.timeoutMs: 100` в settings → запуск на достаточно большом графе должен дать таймаут-ошибку.
9. Параллельно запустить лэйаут на двух файлах через два правых клика подряд → оба завершаются корректно, результаты не путаются.

## Open questions

- `publisher`: нужен реальный идентификатор перед публикацией в Marketplace. Для разработки и F5-тестирования не нужен.
- Иконка расширения: для v1 опускаем.
- Локализация сообщений: только английский в v1.

## References

- Upstream: <https://github.com/Hakan6666/java-elk-extension>
- ELK JSON format: <https://eclipse.dev/elk/documentation/tooldevelopers/graphdatastructure/jsonformat.html>
- VSCode extension API: <https://code.visualstudio.com/api>
