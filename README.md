# Pathway Builder

**[Try the live demo](https://arhamj951.github.io/pathway-builder/)**

A flowchart editor with real version history. Draw a flow, walk through it one answer at a time, save versions, then compare any two and build a new one from the changes you accept.

![Pathway Builder comparing two versions: added steps outlined in green, a removed step dashed in red, renamed steps in amber showing their old name, and a list of changes with checkboxes to accept or reject each one](docs/screenshot.png)

I built version history, track changes and compare-and-build for a production flowchart editor built on React Flow. This is a standalone rebuild of the idea, written from scratch.

## What you can do

- **Draw quickly.** Double-click the canvas to add a step, or drag from a step and let go on empty space to create the next one. Rename on the canvas, duplicate, undo and redo, and tidy the whole layout in one click.
- **Walk through a flow.** Answer each question as a user would. Your route lights up on the canvas and is written out beside it.
- **See problems as you build.** Dead ends, steps nothing leads to, questions with one answer or unlabelled answers, and loops with no way out. Select a problem to jump to it.
- **Compare versions.** One canvas shows what was added, removed, edited or only moved. Accept or reject each change, preview the result, and build a new version from it.
- **Share it.** Copy a link that holds the whole flow, download a PNG, SVG or JSON file, or copy it as Mermaid text, which GitHub draws as a diagram.
- **Keep several flows**, starting from a template, a blank canvas or a file.

## The interesting part

The logic is plain, tested functions in `src/lib`, separate from React and React Flow:

- **`compare.ts` matches by id, not position.** Renaming a step is an edit, not a delete plus an add, and dragging a step is layout, not a change. Building starts from the older version and applies only the accepted changes. If you accept a connection but reject a step it needs, the connection is left out and the app says so.
- **`route.ts` draws connections around steps.** It tries the direct lines first, then lanes beside each step, and picks the shortest one that crosses nothing. The canvas and the exported pictures use the same function.
- **`layout.ts` tidies a flow into rows.** Every step sits below whatever leads to it. Loops are found first, so they can't push steps down forever.
- **`check.ts` finds problems** by walking forward from the start and backward from every end.
- **`io.ts` treats links and files as untrusted.** Everything is validated before it is opened, and a small link that unpacks into something huge is refused.

## Run it yourself

```sh
npm install
npm run dev      # http://localhost:5173
npm test
```

Everything runs in the browser and is saved to local storage. There is no server.

## Stack

React 19, TypeScript, React Flow (`@xyflow/react` 13), Vite, Vitest.

## License

MIT
