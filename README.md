# Pathway Builder

**[Try the live demo](https://arhamj951.github.io/pathway-builder/)**

A flowchart editor with real version history. Draw a flow, save versions, then compare any two: the canvas highlights what was added, removed and edited, and you can build a new version by accepting or rejecting each change, one by one.

![Pathway Builder comparing two versions: added steps outlined in green, a removed step dashed in red, renamed steps in amber showing their old name, and a list of changes with checkboxes to accept or reject each one](docs/screenshot.png)

I built version history, track changes and compare-and-build for a production flowchart editor built on React Flow. This is a standalone rebuild of the idea, written from scratch.

## What you can do

- **Edit:** add start, step, question and end shapes, connect them by dragging, label connections ("Yes" / "No"), rename or delete anything.
- **Save versions** with a note. The app counts unsaved changes, and moving steps around doesn't count as one.
- **Track changes:** pick any two versions (or your unsaved draft) and see one combined canvas. New steps and connections are green, removed ones are red and dashed, and renamed steps show their old name crossed out. Steps that were only moved are marked but not counted.
- **Compare and build:** every change is listed in plain words with a checkbox. Untick the ones you don't want and build a new version from the rest.

## The interesting part

All the logic lives in `src/lib/compare.ts`, as plain functions with tests, separate from React Flow:

- **Stable ids, not positions.** Steps and connections are matched across versions by id, so renaming a step is an *edit* rather than a delete plus an add, and dragging a step is layout, not a change.
- **Build starts from the older version** and applies only the accepted changes. Accepting everything reproduces the newer version exactly, and accepting nothing gives back the older one.
- **No broken flows.** If you reject a step but accept a connection to it, that connection is left out and the app tells you how many and why, instead of producing an arrow that points at nothing.

## Run it yourself

```sh
npm install
npm run dev      # http://localhost:5173
npm test
```

Everything runs in the browser and is saved to local storage. "Start over" resets the demo.

## Stack

React 19, TypeScript, React Flow (`@xyflow/react` 13), Vite, Vitest.

## License

MIT
