# elk-example-extension

VSCode extension that runs the [Hakan-6666.java-elk-extension](https://marketplace.visualstudio.com/items?itemName=Hakan-6666.java-elk-extension) ELK layout on a JSON file via right-click in Explorer, writing the result to `<stem>.layout.json` alongside.

## Develop

```
npm install
npm run compile
```

Press `F5` in VSCode to launch an Extension Development Host. Right-click any `.json` file in Explorer and pick **Run ELK Layout**.

## Configuration

- `elkExample.timeoutMs` (default `60000`) — abort the ELK request after this many ms.
