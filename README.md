# startup-launches

One page with the startups that raised money in the last few days and the ones that launched today, picked for the topic you care about.

- **Raised money** comes from Google News and Google AI Mode through [SerpApi](https://serpapi.com/users/sign_up?utm_source=github&utm_campaign=startup-launches). Each refresh uses 2 searches, so the free plan (250 a month) covers a daily look.
- **Launched today** comes from Hacker News and Product Hunt. Free, no key.
- **Just for fun** collects the games, toys and side projects.

The page runs on your machine. Your key and results stay in your local files.

## Set it up

You need Node 22.18 or newer and git.

### With Claude Code

Open Claude Code (or any coding agent that can run commands) in the folder where you keep projects and paste:

```
Clone https://github.com/serpapi/startup-launches and open the folder. Run `npm run setup`.
It asks three questions: my SerpApi key, the kind of startups I want to see, and how far back to look.
Ask me each one, show me the options it lists, and pass my answers in. Then run `npm start`.
```

### By hand

```bash
git clone https://github.com/serpapi/startup-launches
cd startup-launches
npm run setup
npm start
```

`npm run setup` asks for your SerpApi key (with a link to get a free one), the kind of startups you want to see (pick one or type your own), and how far back to look for funding news.

## Every day

Run `npm start`. The page opens in your browser at `http://localhost:4321` and shows your last results without spending anything. Press **Refresh** for today's startups. Stop it with `Ctrl+C`.

To change your topic, run `npm run setup` again.

## Settings

`config.json` holds what setup wrote, plus three numbers you can tune:

| Setting | What it does |
| --- | --- |
| `minPoints` | Skip Hacker News launches with fewer points |
| `maxLaunches` | How many launches to look at per source |
| `maxRounds` | How many funding headlines to keep |

## How it's built

TypeScript that Node runs directly, with no dependencies. `npm install && npm run typecheck` checks the types.

```
src/
  sources/     one file per source: SerpApi, Google News, AI Mode, Hacker News, Product Hunt, page previews
  startups/    reading headlines, amounts and keywords, and merging everything into one list
  view/        the page, built from small components, and its styles
  collect.ts   fetches all sources and builds the list
  server.ts    the local page and its Refresh button
  setup.ts     the setup questions
```
