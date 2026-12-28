# Brain bench

Learn electronics by building things. Wire an Arduino circuit on screen, see why it works, then make it on your desk with a starter kit.

## What's inside

- **Learn:** 12 short lessons on current, breadboards, sensors, code, sound and motors, each with something to try.
- **Fun builds:** 12 projects, including a night light, a pocket piano, a music screen, a robotic arm and a little motorised robot.
- **Brain tasks:** 7 small experiments, including reaction time, go / no-go, sequence span and a Stroop task.
- **Fault clinic:** 6 broken circuits to diagnose and mend.
- **Free build:** an empty board, with rules you set yourself and Arduino code written to match.
- **Surprise faults:** finish a circuit and the page can secretly break one thing for you to find.

Every build comes with real Arduino code to copy into the Arduino IDE.

## Run it

It's a plain web page with nothing to install. Download the files and open `index.html` in a browser.

To put it online with GitHub Pages, go to **Settings**, then **Pages**, choose **Deploy from a branch**, and pick `main` and `/ (root)`.

Your progress is saved in your own browser, so it doesn't follow you to another device.

## Good to know

- The sketches have been tested in simulation, not yet on real boards. Check your wiring before you plug in.
- Power motors and servos from their own battery pack, not the Arduino's 5V pin, and join the grounds.
- The brain tasks are for learning. They have no norms and aren't clinical assessments.
- The colour screen builds need the FastLED library, from the Arduino IDE's Library Manager.

## Files

| File | What it holds |
| --- | --- |
| `index.html`, `style.css` | The page and its look |
| `app.js` | The workbench: board, tools, running sketches, results, saving |
| `engine.js` | The circuit solver and wiring checks |
| `home.js` | The welcome page |
| `lessons.js`, `notes.js` | Lessons and explanations |
| `missions.js`, `fun.js`, `screen.js`, `makers.js`, `colour.js`, `robot.js`, `stroop.js` | The builds, with their Arduino code |
| `free.js`, `fault.js` | Free build and surprise faults |

The scripts load in the order listed in `index.html`, and that order matters.
