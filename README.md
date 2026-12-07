# startup-launches

One page with the startups that raised money in the last few days and the ones that launched today, picked for the topic you care about.

- **Raised money** comes from Google News and Google AI Mode through [SerpApi](https://serpapi.com/matthes). Each refresh uses 2 searches, plus up to 5 to find the sites of new companies, so the free plan (250 a month) covers a daily look.
- **Launched today** comes from Hacker News and Product Hunt. Free, no key.
- **Just for fun** collects the games, toys and side projects.

When several articles report the same round, they become one row. Rounds are matched on the company's own site, so "Northwind" and "Northwind Dev", both on northwind.dev, are one row. Companies with the same name stay one row, as before. A round whose site isn't known is matched on the name, with "Inc", "AI", "Labs" and similar endings left off. When a startup's site is found, its name links to the site and the outlet links to the article.

A company's site is first looked for in what the refresh already has: the links in the AI Mode answer, then the links in the round's article, which is loaded once and also used for the preview. Only when neither has it does finding the site take one Google search through SerpApi, for the company's name in quotes. A site counts only when its name is the company's: the same name (acme.com, acme.ai), the full name ("Acme AI" on acmeai.com), the name with a usual word in front (get, try, use, join, the, run, go, hello, with) or behind (hq, app, labs, ai, inc, co, io, tech, dev), or a shorter name that is most of the company's. News, social, startup database and job sites, and shared hosts like github.io or vercel.app, never count. From the search, a site is taken only when the match is clear: the knowledge graph's website, or the one site of that name whose result mentions what the round says the company does, or, for names of 5 letters or more, the only site of that name when it's the top result that isn't news. When several companies share the name and the results don't tell them apart, no site is taken and the round stays matched on its name. Names under 3 letters aren't looked up.

Each refresh searches for at most 5 new companies (`maxDomainLookups`), biggest rounds first, and only ones that make the page. Sites found in the answer or the article cost no search. The answers are kept in `data/domains.json`, so a company found once costs no more searches. A company with no site found is tried again after a week. Every press of Refresh can spend those searches again on companies not seen before, so one refresh uses at most 7 searches. Without a key there are no funding rounds. With `maxDomainLookups` set to 0, or when a lookup fails, rounds are matched on the company's name.

The page runs on your machine. Your key and results stay in your local files. The page loads its fonts from Google Fonts, site icons from Google, and startup pictures from the startups' and news sites.

## What you need

- **git**, to clone the repo.
- **Node 22.18 or newer.** Check with `node -v`. If it's missing or older, install it with [Homebrew](https://brew.sh) on a Mac (`brew install node`) or from [nodejs.org](https://nodejs.org). npm comes with it.
- **A SerpApi key** for the funding news. [Get a free one](https://serpapi.com/matthes) (250 searches a month). Without a key you still see the launches.

## Set it up with your agent (easiest)

The setup asks you three things: your SerpApi key, the kind of startups you want to see, and how far back to look for funding news. Your agent asks you those questions and does the rest.

1. Clone the repo:

   ```bash
   git clone https://github.com/serpapi/startup-launches
   ```

2. Open Claude Code (or any coding agent that can run commands) in the `startup-launches` folder.
3. Paste:

   ```
   Set up this project for me.
   1. Check `node -v`. If Node is missing or older than 22.18, install it.
   2. Run `npm run setup`. It asks three questions: my SerpApi key, the kind of startups I want to see, and how far back to look for funding news. Ask me each one, show me the options it lists, and pass my answers in.
   3. Run `npm link` so I can start it from any folder with `startup-launches`.
   4. Run `startup-launches` to open the page.
   ```

## Set it up by hand

1. Install Node 22.18 or newer if you don't have it (see [What you need](#what-you-need)).
2. Clone the repo and open the folder:

   ```bash
   git clone https://github.com/serpapi/startup-launches
   cd startup-launches
   ```

3. Answer the setup questions in your terminal: your SerpApi key (or Enter to skip), the kind of startups you want (pick a number or type your own), and how far back to look for funding news.

   ```bash
   npm run setup
   ```

   It saves your key in `.env` and your answers in `config.json`.

4. Add the `startup-launches` command, so you can start it from any folder:

   ```bash
   npm link
   ```

5. Open the page:

   ```bash
   startup-launches
   ```

## Every day

Run `startup-launches` from any folder. The page opens in your browser at `http://127.0.0.1:4321` (or the next free port, shown in the terminal) and shows your last results without spending anything. Press **Refresh** for today's startups. Stop it with `Ctrl+C`.

To change your key or topic, run `startup-launches setup`, then start the page again.

## Settings

Setup writes your answers to `config.json`. Until you run it, the defaults in `config.example.json` apply. Both hold the numbers you can tune:

| Setting | What it does |
| --- | --- |
| `minPoints` | Skip Hacker News launches with fewer points |
| `maxLaunches` | How many launches to look at per source |
| `maxRounds` | How many funding headlines to keep |
| `maxDomainLookups` | How many new companies to look up the site of per refresh, one search each. 0 turns lookups off, and `data/domains.json` is then not used either |

## How it's built

TypeScript that Node runs directly, with no dependencies. `npm install && npm run typecheck` checks the types, and `npm test` runs the headline, amount and domain tests in `tests/`.

```
src/
  sources/     one file per source: SerpApi, Google News, AI Mode, Hacker News, Product Hunt, page previews
  startups/    reading headlines, amounts and keywords, and merging everything into one list
  view/        the page, built from small components, and its styles
  lib/         small helpers for text, HTML, URLs, lists and time
  collect.ts   fetches all sources and builds the list
  config.ts    reads and saves config.json and your key in .env
  store.ts     saves the last results in data/startups.json and company sites in data/domains.json
  topics.ts    the topics setup offers, and keywords for your own
  server.ts    the local page and its Refresh button
  setup.ts     the setup questions
```

## License

MIT, see [LICENSE](LICENSE).
