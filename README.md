<div align="center">

<a href="https://github.com/zodyking/ShowcaseAI/releases/latest/download/ShowcaseAI.exe"><img src="docs/promo/hero.webp" alt="ShowcaseAI: give it a repo, get a finished demo film. A lens opens onto an app being filmed." width="100%"></a>

### You built the app. Let it show itself.

ShowcaseAI runs it, films it, writes the script, reads it out and cuts the film, all in one free Windows app.

<a href="https://github.com/zodyking/ShowcaseAI/releases/latest/download/ShowcaseAI.exe"><img src="docs/promo/download.webp" width="445" alt="Download for Windows"></a>

<sub>Windows 10 and 11 · Nothing to install · <a href="https://github.com/zodyking/ShowcaseAI/releases/latest">Latest release</a></sub>

</div>

<br>

## This is what comes out

<img src="docs/promo/demo.webp" alt="Clips from a demo film of Inkframe Studio: a title card, a character page, a manga reader and a close-up of a video timeline, with captions." width="100%">

**A 70-second film of [Inkframe Studio](https://github.com/zodyking/Inkframe-Studio),** filmed, edited and rendered by ShowcaseAI. The camera moves in on what matters, waiting is cut out, and the backdrop takes the app's own color.

<br>

## Start with an address

<img src="docs/promo/setup.webp" alt="Typing a repo address opens the lens on the Film it button. Style, length and quality are chosen by turning rings." width="100%">

**Paste a repo, a folder or a running app.** Add what people should know about it. Then turn the rings:

- **Style:** professional, YouTube, launch trailer or tutorial. It changes the script, the pace and the camera.
- **Length:** 30 seconds to 5 minutes.
- **Quality:** 1080p, 1440p or 4K.

<br>

## Watch it being filmed

<img src="docs/promo/film.webp" alt="The filming room: a ring shows the step, a list says what was done, and the hidden browser is shown live." width="100%">

**The app runs on a hidden screen, in a clean copy.** No notifications, no bookmarks, no desktop, none of your own files or accounts.

- **You see the commands first** and say yes before anything runs. You can change the scenes too.
- **It uses the app for real:** clicks, types, scrolls and waits for the result.
- **Close-ups stay sharp,** because it films at 2880×1620.
- **API keys are blurred** before they reach the picture.

<br>

## A script with no filler

**The narration is written after filming,** from what was really on screen. Every line is then checked against the footage. Lines like "seamless" and "game-changing" are thrown out.

Your narrator speaks through [Voicebox](https://github.com/jamiepine/voicebox), free and on your PC. You can also pick an OpenRouter voice, or a voice of your own that you made in Voicebox.

<br>

## Change a line, not the whole film

<img src="docs/promo/edit.webp" alt="The editor: the film ring is turned by hand, and a line of the script is rewritten." width="100%">

- **Rewrite any line.** Only that line is recorded again, and the film retimes itself.
- **Film one scene again** with a note, such as "open the calendar instead".
- **Leave a scene out,** or change the style, captions and click sounds.
- **What you see is what you get.** The preview and the final film are drawn by the same code.
- **Ready to upload:** an MP4, a subtitle file and YouTube chapters.

<br>

## Bring the AI you already use

The app is free. You pay only for the AI you use, through your ChatGPT plan or your OpenRouter account. One of the two is enough.

| | Planning and script | Narrator |
|---|:---:|:---:|
| ChatGPT (sign in with your plan) | ✓ | |
| OpenRouter (one key for everything) | ✓ | ✓ |
| [Voicebox](https://github.com/jamiepine/voicebox) (free, runs on your PC) | | ✓ |

## Your work stays yours

- **No ShowcaseAI account.** Download it, open it, start.
- **Stored on your PC.** Films and projects are in `Documents\ShowcaseAI`.
- **You choose what AI sees.** The AI service you connect receives the readable parts of the code, the text on the app's screens and your notes. Files that hold keys, such as `.env`, are never copied.
- **Sign-ins are sealed** with a key that only your Windows account can open.

## Questions

<details>
<summary><b>Which apps can it film?</b></summary>
<br>
Apps that open in a browser: web apps, dashboards, sites, and desktop apps that have a web interface. It can't film apps that only have a native window yet.
</details>

<details>
<summary><b>Is it safe to run any repo?</b></summary>
<br>
Only run code you trust. The clean copy keeps your personal files and keys out of the film, but it is not a security sandbox: the repo's commands run as you. That is why ShowcaseAI shows them and waits for a yes.
</details>

<details>
<summary><b>My app needs a login. What do I do?</b></summary>
<br>
Open <b>Details</b> and fill in a demo sign-in. Use a demo account, because the AI you connected reads it.
</details>

<details>
<summary><b>What does my PC need?</b></summary>
<br>
Windows 10 or 11 with Microsoft Edge or Google Chrome. Voicebox needs 4 GB of free space. Some repos need their own tools, such as Python or Docker; projects that use Node need nothing extra.
</details>

<details>
<summary><b>Windows says it protected my PC. What now?</b></summary>
<br>
Windows shows this for new apps that aren't signed yet. If you downloaded the file from this page, choose <b>More info</b>, then <b>Run anyway</b>.
</details>

<details>
<summary><b>Is there a Mac or Linux version?</b></summary>
<br>
The download is for Windows. On other systems you can run it from source, below.
</details>

<br>

<div align="center">

<a href="https://github.com/zodyking/ShowcaseAI/releases/latest/download/ShowcaseAI.exe"><img src="docs/promo/end.webp" alt="Your app is ready to film." width="100%"></a>

<br><br>

<a href="https://github.com/zodyking/ShowcaseAI/releases/latest/download/ShowcaseAI.exe"><img src="docs/promo/download.webp" width="445" alt="Download for Windows"></a>

</div>

<br>

<details>
<summary><b>For developers</b></summary>

<br>

```sh
npm install && npm run build && npm start   # http://127.0.0.1:8899
```

You need Node 22.16 or newer, FFmpeg, and Edge, Chrome or Chromium. `npm run dev` for development, `npm test` for tests, `sh desktop/build.sh` for `dist/ShowcaseAI.exe`. Every push to `main` builds the exe, tests it on Windows and puts it on the latest release (bump `version` in `package.json` for a new release).

- `server/studio.mjs`: the steps from address to film. Each one saves its result, so a film can stop and go on.
- `server/director.mjs`: everything the AI is asked, and how its answers are checked.
- `server/camera.mjs`, `server/eyes.js`: the hidden browser, the recorder and the hands that use the app.
- `server/workspace.mjs`: the clean copy the app runs in.
- `shared/timeline.js`: turns takes and spoken lines into a film. A pure function, so every edit retimes itself.
- `shared/compose.js`: draws one moment of the film, for the preview and the render.
- `web/`: React UI.
- `desktop/`: Windows shell (Go + WebView2).

Override the films folder with `SHOWCASE_HOME`.

</details>

<details>
<summary><b>Notices</b></summary>

<br>

ChatGPT sign-in uses OpenAI's Sign-in with ChatGPT DevKit (`server/vendor/chatgpt-devkit`), licensed for **noncommercial use only**. Remove that folder before any commercial release; the rest of the app keeps working. Other notices are in [`notices`](notices/THIRD-PARTY.txt).

</details>
