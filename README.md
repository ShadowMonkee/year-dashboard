# Year Dashboard: a private life planner for you, your partner and your family

Goals, habits, calendar, meals, chores, money and trips on one page. It is self-hosted: it runs on your own computer, with no cloud and no account.

[![Tests](https://github.com/ShadowMonkee/year-dashboard/actions/workflows/test.yml/badge.svg)](https://github.com/ShadowMonkee/year-dashboard/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![A tour of Year Dashboard: the year dial, habits, goals, the week plan, the household, a trip, and the three looks](docs/img/tour.gif)

**On this page:** [Why I built it](#why-i-built-it) · [Try it](#try-it-in-one-minute) · [Install it](#install-it) · [Use it](#how-to-use-it) · [Everything it does](#everything-it-does) · [Good to know](#good-to-know) · [Questions](#questions)

## Why I built it

Lately it has been a trend of people building personal dashboards to get ready for next year. To help easily track their goals, their money and how far they have come. I wanted that too, for my wife and me. A Dashboard I can self host, have a direct view at home, ensuring I don't forget about things, which I tend to do often when they are out of sight. So, I decided to make not just a dashboard, but a central hub that will keep track of my day to day, my habits as I grow them, financial goals, personal goals, etc... 

I wanted three things from it:

- **Something we share.** Some goals are mine, some are hers, and many are ours. The app had to know the difference.
- **Something private.** Our money, our health and our plans should stay on our own computer where I have full ownership of it. So there is no cloud, no account and no tracking.
- **Something nice to open.** We only keep up with a planner if we like to look at it. That is why the year is a watch dial, each habit is a stone that lights up, etc... Nothing gives you a dopamine hit like watching a nice animation when you hit "Done".

It started with goals, habits, a calendar and a budget. Then it grew with daily life: meals and groceries, chores, trips, birthdays, workouts. Later came an assistant that can run on your own computer, with one strict rule: it never changes anything unless you confirm it.

It works for one person, a couple, a family or a shared home, with up to 8 people. I built it with the help of Claude Code.

## Try it in one minute

You need [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 22.13 or newer. There is nothing else to install.

```bash
git clone https://github.com/ShadowMonkee/year-dashboard.git
cd year-dashboard
npm run demo
```

Open `http://127.0.0.1:4340`, choose Ana, and type the PIN `demo`. You see half a year of invented data. Click anything you like, because the demo keeps nothing. `Ctrl + C` stops it.

## Install it

It takes about 2 minutes. If you did not try the demo, run the first two commands above to get the files.

1. In the `year-dashboard` folder, run:

   ```bash
   ./setup.sh
   ```

2. Answer the questions: your name, how many more people use it, and the currency. Press Return to keep the value in brackets.
3. Open `http://localhost:4330` if the browser does not open by itself, and set a PIN.

The Today page then shows your first five steps.

| Later | What to do |
|---|---|
| Start the app again | `./setup.sh` or `npm start`. Your data stays |
| Stop it | `Ctrl + C` in Terminal |
| Start it by itself after login (Mac) | `npm run autostart` |
| You forgot the PIN | `npm run reset-password`. Your data stays |
| Get a new version | Run `git pull`, then start the app again. Your data is in `data/`, and Git ignores that folder |

**Which computers?** Tested on a Mac. Linux should work, because the app needs only Node.js. On Windows, run `npm run setup`. Nobody has tested that yet, so please [tell me](https://github.com/ShadowMonkee/year-dashboard/issues) how it goes.

### Put it on your phone

1. Keep the computer awake, and connect the phone to the same Wi-Fi.
2. On the phone, open the `192.168.x.x` address of the computer, with `:4330` at the end.
3. On an iPhone, tap Share › Add to Home Screen. It then opens like an app.

![Year Dashboard on a phone: the dial, habits and meals](docs/img/phones.webp)

With [Tailscale](docs/guide.md#reminders-on-your-phones) it also works away from home, and it can send reminders.

## How to use it

**On the first day,** add one habit and one goal. Hide the pages you do not need in Settings › **Pages in the menu**.

**Each day (a few minutes)**

1. Open **Today** and fill in the daily check: sleep, mood and energy.
2. In **Plan**, pick up to three things that matter.
3. Tap your habits when you do them. Their stones light up on the dial.
4. In the evening, use **Close the day** to move or drop what is still open.

**Each Sunday,** use **Plan the week together**, and give each part of your life a score in **Check-in**.

**At any time**

- Type a thought in the bar at the top. It waits in Notes until you sort it.
- Press `⌘K` to go to a page, add something or find something.
- Use the switch at the top to see everyone, one person, or only what you share.

## Everything it does

### Today

![The Today page with the year dial](docs/img/today-sapphire.webp)

- **The dial:** a watch for the whole year, with the day, the date, the real moon and one stone for each habit.
- **Daily check:** sleep, mood, energy, medicine and supplements, in about 20 seconds.
- **Your day:** a timeline, habit tiles, a water glass, a countdown and your life balance.
- **A forest** that grows with the points you get for habits, tasks and more.

### Plan your time

| | |
|---|---|
| ![Week planner](docs/img/plan.webp) | ![Shared family calendar](docs/img/calendar.webp) |

- **Plan:** three things for a day, the load of each day in the week, and a warning when a day is too full.
- **What now?** Say how much time and energy you have, and get one task with a reason. It can cut a big task into small steps, and it has a timer.
- **Calendar:** month and week, repeating events, tasks and deadlines. Send it to your phone calendar as an .ics file or a link.
- **Routines:** checklists for the morning, the day and the evening, shown one step at a time.
- **Notes:** each thought can become a task, an event, a grocery item, a wish or a gift idea.

### Goals and habits

| | |
|---|---|
| ![Goals sorted by life area](docs/img/goals.webp) | ![Habit tracker with streaks and a heat map](docs/img/habits.webp) |

- **Goals:** sorted by life area. Track them by steps, by a number such as km or books, or by a savings goal.
- **Habits:** one tap to log, streaks, a timer, and a heat map of 38 weeks.
- **Challenges:** a fixed number of days, alone or together, with a reward at the end.
- **Vision board and bucket list:** pictures of what you work towards, and wishes that can become a trip, a date or a goal.
- **Day wrapped:** any past day as a short story, with a search.

### Take care of yourself

- **Journal:** mood, energy, three good things and a free note. Everyone who uses the app can read it.
- **Check-in:** a weekly score for each part of your life, with a balance chart.
- **Health:** the values of a smart scale, with a line for each one. It imports JSON, and has a text you can give to an AI to turn screenshots into that JSON.
- **Workouts:** training plans, your last weights filled in, a rest clock and new bests.

### Run the home

| | |
|---|---|
| ![Chores that take turns](docs/img/household.webp) | ![Budget and savings plan](docs/img/money.webp) |

- **Household:** chores that take turns, rare upkeep, and warranties and documents with a reminder before they end.
- **Meals:** a week plan, saved dishes, and a shared grocery list that fills itself after a cupboard check.
- **Money:** income, fixed costs, debts, budgets and savings goals, and what is free to spend until the next payday. At first, only the first person sees this page.

### Trips, people and books

![Trip planner with a countdown](docs/img/travel.webp)

- **Travel:** a day plan, bookings, a packing list per person and a budget for each trip.
- **People:** birthdays, gift ideas, what you talked about, and a reminder to stay in touch.
- **Library:** what you read now, what you want to read, and a yearly reading goal.

### Reminders

Appointments, a morning summary, an evening nudge, things that run out, and the Sunday plan. Each phone chooses its own. They need Tailscale, and the computer must be awake.

### An AI assistant, only if you want one

Ask what fits into today, or say "dentist on Friday at ten". Connect a local model with **Ollama** or **LM Studio**, or an online one: **Claude, ChatGPT, Gemini, Grok, Mistral** or OpenRouter. The app guides you, and a short form gives your assistant its own character.

It can only suggest. Each change is a card, and nothing happens without your tap. With a local model, your data stays at home. With an online one, the app tells you what it sends.

### Three looks, or your own

| Sapphire | Emerald | Porcelain |
|---|---|---|
| ![Blue look](docs/img/today-sapphire.webp) | ![Green and gold look](docs/img/today-emerald.webp) | ![Light look](docs/img/today-porcelain.webp) |

You can also make two looks of your own from five colours, with a live preview.

### Your data

- Everything you type is in one SQLite file on your computer. Pictures are next to it.
- The app makes a copy every day, and you can go back to one in Settings.
- It is plain JavaScript with zero dependencies and no build step.

The [full guide](docs/guide.md) has every detail, from backups to the API.

## Good to know

- It is for people who trust each other. One PIN opens the app, and everyone sees everything except the Money page.
- It is for a home network. Do not open its port to the internet. For access from outside, use Tailscale.
- It never connects to your bank, and it moves no money.
- Reminders come only while the computer is awake.

## Questions

**Is it a free alternative to a Notion life planner or a paper planner?** Yes. It works at once, without building templates.

**Does it send my data anywhere?** No, there is no tracking. Data leaves your computer only if you connect an online AI. Reminders, if you turn them on, go encrypted through the push service of your phone.

**Can other programs use it?** Yes, there is a [small REST API](docs/guide.md#for-other-programs).

## Help and ideas

Found a problem or missing something? [Open an issue](https://github.com/ShadowMonkee/year-dashboard/issues). Changes are welcome: run `npm test` before a pull request. If you like it, a star helps other people find it.

## License

[MIT](LICENSE). You can use it, change it and share it.
