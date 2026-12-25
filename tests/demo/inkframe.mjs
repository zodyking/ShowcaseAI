// A film of InkFrame Studio with every decision written down, for checking footage, editing and rendering end to end.
export default {
  source: 'https://github.com/zodyking/Inkframe-Studio',
  brief: { style: 'professional', length: 60, ask: false },
  read: {
    name: 'Inkframe Studio', tagline: 'Make anime and manga series from an idea', web: true, why: 'Builds the pages once, then runs its own small server.', missing: '',
    what: 'Inkframe Studio is an app for making anime and manga series. It keeps the cast, the world, the pages and the episodes of a series in one project.',
    run: { cwd: '', install: 'npm ci', build: 'npm run build', start: 'npm start', port: 8797, env: { INKFRAME_NO_OPEN: '1' } },
    features: [{ name: 'Characters', what: 'A wiki page and model sheet for everyone in the cast.' }, { name: 'Manga', what: 'Pages from storyboard to a reader that turns right to left.' }, { name: 'Anime', what: 'A timeline editor for episodes.' }],
  },
  plan: {
    name: 'Inkframe Studio', tagline: 'Make anime and manga series from an idea', scenes: [
      { title: 'The project', goal: 'Open the sample series and end on its home page.', why: 'A series is one project with every stage in it.' },
      { title: 'The cast', goal: 'Open Characters, open Suzu and scroll through her page.', why: 'Characters stay the same everywhere because one page defines them.' },
      { title: 'The manga', goal: 'Open the finished chapter in the reader and turn two pages.', why: 'A chapter reads like a printed book.' },
      { title: 'The episode', goal: 'Open episode 1 on the timeline and pick a shot.', why: 'The same story is cut as anime.' }],
  },
  scenes: {
    'The project': [{ do: 'press', key: 'Enter', keep: false, label: 'Close the launch screen' }, { do: 'wait', seconds: 2, keep: false }, { do: 'click', on: '"Skip"', maybe: true, keep: false, label: 'Skip the welcome' }, { do: 'wait', seconds: 2, keep: false }, { do: 'click', on: 'Open the sample|Thirteenth Bell', label: 'Open the sample series' }, { do: 'wait', for: 'Next up', seconds: 15, label: 'The series opens' }, { do: 'hover', on: '"Manga 1 of 1', label: 'Every stage and how far it is' }],
    'The cast': [{ do: 'click', on: 'button "Characters', label: 'Open the cast' }, { do: 'wait', seconds: 1.5, keep: false }, { do: 'click', on: '"Suzu Amagiri"', label: 'Open Suzu' }, { do: 'scroll', by: 620, label: 'Her model sheet' }],
    'The manga': [{ do: 'click', on: 'button "Manga', label: 'Open the manga' }, { do: 'click', on: 'button "Read"', label: 'Open the reader' }, { do: 'press', key: 'ArrowLeft', label: 'Turn the page' }, { do: 'press', key: 'ArrowLeft', label: 'Turn another page' }],
    'The episode': [{ do: 'press', key: 'Escape', keep: false, label: 'Close the reader' }, { do: 'click', on: 'button "Home', maybe: true, keep: false, label: 'Back to the start' }, { do: 'wait', seconds: 1.5, keep: false }, { do: 'click', on: 'button "Anime', label: 'Open the anime' }, { do: 'click', on: 'button "Open"', label: 'Open episode 1' }, { do: 'wait', for: 'Dialogue', seconds: 10, keep: false }, { do: 'click', on: '3 · Duel in the works', label: 'Go to scene three' }, { do: 'click', on: 'Oboro Tsukuda Forgive', label: 'Pick a line of dialogue' }],
  },
  write: {
    open: { title: 'Inkframe Studio', line: 'Anime and manga, from one project', say: 'This is Inkframe Studio. It takes one story idea and carries it all the way to a manga chapter and an anime episode.' },
    close: { line: 'Bring the idea', say: "It's free, it runs on your own PC, and it's on GitHub." },
    scenes: {
      'The project': { title: 'One project per series', beats: [[0, "Everything about a series lives in one place. This one's called Thirteenth Bell, and it comes with the app."], [2, 'The track shows each stage, from story to anime, and how much of it is done.']] },
      'The cast': { title: 'A cast that stays the same', beats: [[0, 'Here are all six characters, drawn to scale.'], [1, "Suzu has her own page. Hair, eyes, even the scar on her eyebrow are written down, so every drawing starts from the same facts."], [2, 'Her model sheet holds the angles artists would ask for.']] },
      'The manga': { title: 'Read it like a book', beats: [[0, 'The first chapter is twenty finished pages.'], [1, 'Open the reader, and it runs right to left, the way manga is printed.'], [2, 'Each turn is a real spread, drawn from the same script the episode uses.']] },
      'The episode': { title: 'Cut the episode', beats: [[0, 'The same story is also an anime.'], [1, 'Twenty-four shots sit on a timeline, with dialogue and music on tracks of their own.'], [2, 'Jump to a scene and the script beside it follows.'], [3, "Pick a single line, and you can change who says it and when."]] },
    },
  },
};
