# Frontend Mentor - Pomodoro app solution

This is a solution to the [Pomodoro app challenge on Frontend Mentor](https://www.frontendmentor.io/challenges/pomodoro-app-KBFnycJ6G).

## Overview

This is a simple pomodoro app, where users can:

- Set a pomodoro timer and short & long break timers
- Customize how long each timer runs for
- See a circular progress bar that updates every minute and represents how far through their timer they are
- Customize the appearance of the app with the ability to set preferences for colors and fonts

### Screenshot

![](./assets/images/screenshot.png)

### Links

- https://biruchenko.github.io/pomodoro-app/

### Built with

- Semantic HTML5 markup
- SCSS (Sass) — compiled to CSS
- Flexbox
- CSS Grid
- Vanilla JavaScript (DOM manipulation)
- BEM methodology
- Mobile-first workflow

### What I learned

- Accessible tab widget — Implemented the ARIA tablist/tab/tabpanel pattern for mode switching (pomodoro, short break, long break), including aria-selected, aria-controls, and aria-labelledby so screen readers understand the relationship between mode buttons and timer displays.
- <dialog> with focus trap — Used the native <dialog> element for settings, with a custom focus trap that cycles Tab/Shift+Tab inside the dialog, closes on Escape, and returns focus to the trigger button on close.
- Smooth progress ring — Drove the SVG ring with requestAnimationFrame interpolation instead of jumping once per second, so the ring drains continuously while the time text updates every second.
- Resume without flash — Calculated the ring's starting position from preserved elapsed time so resuming from pause doesn't flash the ring to full before snapping back.
- Per-mode timer state — Stored elapsed milliseconds per mode in a Map, so switching modes and returning resumes from the exact paused position.
- beforeunload guard — Warns the user if they try to navigate away while a timer is running.
- Alarm sound — Added a completion alarm that respects page visibility (doesn't play in background tabs) and stops on pause, restart, mode switch, or settings change.
- Pending settings state — Changes in the settings dialog are held in memory and only applied on "Apply"; closing or pressing Escape discards them.
- Theming with CSS custom properties — Switched fonts and colors via data-font and data-color attributes on <html>, consumed by CSS.

## Acknowledgments

- Challenge by [Frontend Mentor](https://www.frontendmentor.io).
