# See Through Their Eyes

A one-minute walk down a market street by the sea, seen through changing eyes. The street stays the same from start to finish. Only the eyesight changes.

The film runs live in the browser, in 3D. After it, or instead of it, you can open **Explore**, choose a condition and drag a line across the picture to compare it with clear sight.

| | |
| --- | --- |
| ![A sunny market street with pink houses, washing lines and a fruit stall, with the sea at the end](docs/street.jpg) | ![The fruit stall in dull yellow and grey, with the caption: Colour blindness. Red and green apples look the same.](docs/colour-blindness.jpg) |
| Clear sight | Colour blindness |
| ![A woman in a red scarf waves beside a blue door, her face hidden by a dark blur, with the caption: Macular degeneration. You can see everything but her face.](docs/macular-degeneration.jpg) | ![The same woman close up, her face now clear, smiling](docs/her-face.jpg) |
| Macular degeneration | The end of the walk |

> **These are artistic simulations.** Everyone sees differently, and the same condition can look very different from one person to the next. This is not a medical tool and cannot be used to test or diagnose anyone's sight.

## The six conditions

| Condition | In the film |
| --- | --- |
| Short sight | Near stays sharp. The distance melts away. |
| Colour blindness | Red and green apples look the same. |
| Glaucoma | Parts of the world go missing. |
| Diabetic retinopathy | Dark spots drift wherever you look. |
| Cataract | Light scatters into a pale yellow fog. |
| Macular degeneration | You can see everything but her face. |

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer.

```sh
npm ci
npm run dev
```

Then open http://localhost:5199.

To make the finished site in `dist` and look at it:

```sh
npm run build
npm run preview
```

Add these to the address to change how it plays:

| Address | What it does |
| --- | --- |
| `?cut=30` | Plays the 30 second version |
| `?record=1` | Starts by itself with the controls hidden, for screen recording |
| `?webgl` | Uses WebGL 2 even when WebGPU is available |

In the film, `M` turns the sound off and on, and `Esc` goes back to the start. In Explore, the left and right arrow keys move the line, and up and down change the condition.

So far it has been tested only in Chrome on one Windows laptop. Safari, Firefox and real phones have not been tested.

### When you change the street

The street, the people and the sound are heavy to make, so they are made once and stored ready to use in `src/baked` and `public/people`. `npm run build` makes them again only if their source has changed. That step also needs [ffmpeg](https://ffmpeg.org) and Google Chrome on your computer. A normal build needs neither.

