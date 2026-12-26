<div align="center">

<img src="docs/logo.svg" width="170" alt="Logo: a firefly drawn with dots, its belly glowing gold.">

# luciérnaga

*A journal everyone can see and only some can read.*

<img src="docs/hero.webp" width="880" alt="A pink and gold galaxy made of points scatters under the cursor, gathers again, and turns into a glowing golden sphere.">

![Astro](https://img.shields.io/badge/Astro-1b1f2a?style=flat-square&logo=astro&logoColor=f5b942)
![TypeScript](https://img.shields.io/badge/TypeScript-1b1f2a?style=flat-square&logo=typescript&logoColor=f5b942)
![WebGL](https://img.shields.io/badge/WebGL-1b1f2a?style=flat-square&logo=webgl&logoColor=f5b942)
![No drawing libraries](https://img.shields.io/badge/drawing_libraries-none-1b1f2a?style=flat-square&labelColor=1b1f2a&color=f5b942)

</div>

*Luciérnaga* is Spanish for *firefly*. Fireflies talk in plain sight: anyone can watch the lights, but the message is for whoever knows how to read it.

This is a public journal that works the same way. To every visitor it is a cloud of up to sixteen thousand points that keeps inventing new figures. Type the right phrase, though, and the points spell a title and open an entry.

## Catch one

The live demo hides a message. Open it (the link is in this repository's sidebar), then type this anywhere on the page. There is no text box, just start typing:

```text
catch a light in the dark
```

Wait a moment and watch the points. Press <kbd>Esc</kbd> to go back, or reload the page on a phone.

## Play with it

| Do this | And |
| --- | --- |
| **Move** the pointer or a finger | The points scatter like dust, then find their way back |
| **Click or tap** | A small burst |
| **Drag** | Turns the figure |
| **Twist** with two fingers | Rolls it |
| **Type** anything | Every key reshapes it, and new words bring new figures. Stop, and it stays |
| **Do nothing** | It keeps evolving on its own until you type |

<div align="center">
<img src="docs/gallery.webp" width="880" alt="Six figures made of points: an anatomical heart, a duck on the water, a tyrannosaur, a butterfly, an eye, and a jellyfish.">
</div>

## How a figure is born

The figures are not a fixed list. Twenty-one families are only the raw material: some are recognizable, like a jellyfish, a hand, a duck, a tyrannosaur, or a beating anatomical heart, and others are written with random equations.

```mermaid
flowchart LR
    A[Figure on screen] --> C{Cross}
    B[Another family] --> C
    C --> D[Graft · nest · stack · orbit]
    D --> E[Bend · twist · ripple]
    E --> F[New palette and sky]
    F --> G[New figure]
    G -.-> A
```

Each new figure is often a child of the one before it, and it always brings its own colors. A refresh never opens with a recently seen family.

## Run it

You need Node 22.23.4 or later.

```sh
npm install
npm run dev
```

To try it on a phone on the same Wi-Fi, run `npm run dev -- --host` and open the network address it prints.

## Make it your own journal

Your writing stays in `local/`, which Git ignores. This repository only ever carries the demo.

1. Write entries as Markdown files: `local/diario/01.md`, `local/diario/02.md`, and so on.
2. Weave each one with its own phrase:

   ```sh
   npm run weave -- 01.md "five random words go here"
   ```

3. See it with `npm run dev:private`.
4. Run `npm run build:private` and upload the `local/site` folder to any static host.

| Command | What it does |
| --- | --- |
| `npm run weave -- 01.md "phrase"` | Encrypts an entry, or updates it with the same phrase |
| `npm run weave -- 01.md "phrase" --new` | Changes an entry's phrase |
| `npm run check -- 01.md "phrase"` | Tells you whether a phrase opens an entry |
| `npm run weave:demo -- hello.md "phrase"` | Rewrites the public demo from `demo/hello.md` |

The public demo publishes to GitHub Pages on every push to `main`. To turn that on, choose **GitHub Actions** as the source under **Settings → Pages**.

### How private is it?

Entries are encrypted with AES-256, using a key derived from the phrase with 600,000 rounds of PBKDF2. Anyone can download the encrypted text and try phrases on their own computer, so **the phrase is the only lock**. Use five or six words picked at random, never a quote, a lyric, or something people know about you. Visitors can also tell how many entries there are and roughly how long they are.

## Inside

| File | What it does |
| --- | --- |
| [`figures.ts`](src/lib/figures.ts) | The families, each one a bundle of strands |
| [`genome.ts`](src/lib/genome.ts) | Crosses families and mutates the result |
| [`shapes.ts`](src/lib/shapes.ts) | Lays up to 16,000 points along the strands |
| [`grower.ts`](src/lib/grower.ts) | Grows figures in a worker, so typing never stalls the animation |
| [`pace.ts`](src/lib/pace.ts) | Measures each device and adjusts points and sharpness to keep it fluid |
| [`palette.ts`](src/lib/palette.ts) | Invents the colors of each figure and its sky |
| [`hand.ts`](src/lib/hand.ts) | Pointer, touch, and inertia |
| [`cloud.ts`](src/lib/cloud.ts) | Moves everything, frame by frame |
| [`paint.ts`](src/lib/paint.ts) | Draws with WebGL, or a plain canvas where WebGL is blocked |
| [`phase.ts`](src/lib/phase.ts) | Encrypts and decrypts entries |
| [`weave.ts`](scripts/weave.ts) | Turns Markdown files into encrypted entries |

**Adding a family:** write a function in `figures.ts` that returns strands, then list it in `FIGURES`. It will start crossing with the others right away.

The page respects the system's light or dark theme and its reduced motion setting.
