# Browser support

Tested on every pull request by `playwright.browsers.config.ts` (CI job `browsers`, real browsers with their system libraries):

| Project | Engine | What it is | Tests |
|---|---|---|---|
| chromium | Chromium | Chrome on a 1366x768 desktop | site, room, drawing, 11 screen sizes |
| msedge | Chromium (real Microsoft Edge build) | Edge on desktop | site, room, drawing |
| firefox | Gecko | Firefox on desktop | site, room, drawing, 11 screen sizes |
| webkit | WebKit | Safari's engine on desktop | site, room, drawing, 11 screen sizes |
| android-chrome | Chromium, Pixel 7 emulation | Android Chrome: screen, touch, mobile user agent | site, room, drawing |
| iphone-safari | WebKit, iPhone 14 emulation | iPhone Safari: screen, touch, mobile user agent | site, room, drawing |
| mixed | all four together | Chrome hosts, Firefox + WebKit + Edge join one room | quick chat with voices, a game, consistent state |

Screen sizes: 320x568, 360x800, 375x812, 390x844, 430x932, 768x1024, 1024x768, 1280x720, 1366x768, 1440x900, 1920x1080.

**Minimum versions** (the CSS the design is built on, Tailwind CSS 4): Safari / iOS 16.4, Chrome / Edge / Samsung Internet 111, Firefox 128.

**Not covered by automation:** a physical iPhone or Android phone, and Samsung Internet (it uses Chromium's engine, so the
Chromium and Android projects cover its rendering and JavaScript, but its own browser UI is not tested). Real iOS audio
also follows the phone's silent switch, which no emulator has.

Run one project locally: `npx playwright test -c playwright.browsers.config.ts --project=chromium`.
