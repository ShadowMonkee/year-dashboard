# Year Dashboard: the full guide

Back to the [front page](../README.md).

Jump to: [Set it up](#set-it-up) · [Phones](#use-it-on-your-phones) · [Pages](#the-pages) · [Reminders](#reminders-on-your-phones) · [Your data](#your-data) · [Assistant](#the-assistant-optional) · [API](#for-other-programs)

## Set it up

You need a Mac or a Linux computer with [Node.js](https://nodejs.org) 22.13 or newer. The setup takes about 2 minutes.

1. Open Terminal in the app folder.
2. Run this command:

   ```bash
   ./setup.sh
   ```

3. Answer the questions. Press Return to keep the value in brackets.
   - Your name.
   - How many more users do you want to add? `[0]` means that only you use it. Type `3` for a partner and two children, and then type their names.
   - The currency and, on a Mac, automatic start.
4. In the browser, set a PIN. With more than one user, choose your name first. If the page does not open by itself, open `http://localhost:4330`.

The Today page then shows the first five steps. Start with one habit.

The setup asks its questions only once. Later, `./setup.sh` or `npm start` starts the app, and your data stays. To stop the app, press `Ctrl + C` in Terminal.

**Windows:** the app needs only Node.js, so `npm run setup` should work there. Nobody has tested it.

## The people

- **Add a user later:** Settings › **Add a user**. The limit is 8 people.
- **Change a name:** Settings › **Basics**.
- **Remove a user:** the app cannot do this. The goals, habits and history of that person would lose their owner.
- **One user:** the app shows no names and asks no "who" questions. They appear when you add a second user.
- **Two or more users:** each thing belongs to one person or to "Us", which means everyone together. Chores can go around, one person after the other.
- **What others see:** everyone sees everything, except the Money page. Remember this before you add children or roommates. The app has no private journal and no child account.

## The looks

| Look | Colours |
|---|---|
| Sapphire (default) | Blue enamel and platinum (dark). The pictures show a clear night with warm lamps |
| Emerald | Green lacquer and gold (dark). The pictures show golden hour in a green valley |
| Porcelain | White porcelain and oxblood (light). The pictures show a spring morning with a cherry tree |

Change the look with the round buttons at the bottom of the menu. On a phone they are in **More**. They are also in Settings › **Look**. Each device keeps its own look.

### Make your own look

You can add up to 2 looks. You need no code.

1. Open Settings › **Look** and choose **Make your own look**.
2. Give it a name, and choose five colours: page, cards, text, buttons and dial. Tap a square, or type a code such as `#1d3a6b` or `rgb(29, 58, 107)`.
3. Look at the sample page. It changes while you type.
4. Choose **Save look**.

- The app works out all other colours, so small text and buttons stay readable. If your text or buttons are hard to see, it tells you and offers to fix it.
- The dial always stays dark, because its numbers are light.
- The app chooses the pictures that fit: spring for a light page, and golden hour or night for a dark page.
- Everyone can choose your look on their own device. To change or delete it, use the **Change** button in the same place.

To change the three built-in looks, edit `public/palettes.css`.

## The dial

The large dial on Today is a watch for the whole year.

- The hand shows the day of the year.
- Each habit is a stone. It lights up when you do the habit. You choose its cut and colour in the form of the habit.
- The small window at the top shows the real moon. The window at the bottom shows the date.

## Start it automatically

1. Stop the app in Terminal with `Ctrl + C`.
2. Run `npm run autostart`.

From then on the app starts when you log in to the Mac. It starts again by itself after a crash, and it needs no Terminal window.

- `npm run status` shows if it runs.
- `npm run restart` restarts it. Do this after a change to the server files.
- `npm run autostart-off` stops it and switches automatic start off.
- Messages and errors are in `data/app.log`.
- If you move the app folder, run `npm run autostart` again in the new place.

While the Mac sleeps, phones cannot reach the app.

## Use it on your phones

1. Keep the Mac awake and the app running.
2. On the phone, connect to the same Wi-Fi.
3. Open the `192.168.x.x` address in Safari.
4. Tap Share › Add to Home Screen. It now opens like an app.

The app refreshes every 20 seconds, so changes on one device show on the other.

## PIN

- At sign-in you choose your name, then type the PIN. With one user there is only the PIN. The device stays signed in as that person. The name decides whose reminders the device gets, and whose plan opens first.
- To change the person on a device, tap **Switch** in the menu (on a phone: More).
- One shared PIN opens the app on every device. Anyone who knows it can choose any name, so the names do not protect Money or anything else from the others. Letters, numbers and any length are fine. Until you set it, the app is locked everywhere.
- After 5 wrong tries a device must wait: 30 seconds at first, then up to 15 minutes. This is what protects a short PIN, so do not use 123456 or a birthday.
- Set the first PIN on the Mac, at `http://localhost:4330`. Other devices cannot set it.
- A device stays signed in for 180 days after its last use.
- Change the PIN in Settings. This signs out all other devices.
- Forgot it? Run `npm run reset-password` in the app folder. Your data stays. Then set a new PIN on the Mac.
- `data/auth.json` holds a scrambled form (hash) of the PIN, not the PIN itself. A person who can copy this file could work out a short PIN. Backups from Settings do not contain it.

What it does not do: the app uses plain `http`, so a skilled person on your Wi-Fi could read the traffic. A person who can use your Mac account can read the data file. Do not write passport or account numbers in the app. Do not forward port 4330 on your router.

## The pages

| Page | What it does |
|---|---|
| Today | The dial, the daily check, habit tiles, water, sleep, your day as a timeline, life balance, the XP forest, countdown and mood |
| Day wrapped | Any past day as a short story: what you did, events, meals, habits and how each person was. Search finds the day when something happened |
| Calendar | Month and week views. Events, dated tasks and deadlines. Repeating events. Tick "Count down to this" for the Today countdown |
| Goals | The year board, then goals by life area. Track by steps, a number (km, books) or a savings fund. "Quick break-down" turns a list into steps |
| Habits | Tap tiles to log, timer for minute habits, 38-week consistency, week dots and 12-week grid per habit |
| What now? | Say how much time and energy you have, and get one task with a reason. "Make it smaller" cuts it into small steps. A timer runs on every page until you stop |
| Plan | Pick up to three things for a day, with a warning when the day is too full. "Close the day" asks about each open task: tomorrow, another day, some day, or let it go. The week shows the load of each day, and warns when a day is too full for one person. On Sunday, "Plan the week" goes through appointments, tasks without a day, full days and one shared goal |
| Routines | Ordered checklists for the morning, the day and the evening. "Start" shows one step at a time, with a timer for steps that have minutes. A shared routine is one list for everyone |
| Workouts | Training plans, a page to tick sets with the weights of last time filled in, a rest clock, new bests, and progress per exercise. Each person keeps their own weights |
| Challenges | A fixed number of days, marked day by day. In a shared challenge each person marks their own days. You can allow a few missed days and set a reward |
| Journal | Daily mood, energy, three good things and a free note for each person. Mood line for 30 days |
| Check-in | Weekly 1–10 score per life area for each person, wins, focus and a balance chart |
| Health | Values of a smart scale per day and person, with a line for each value. "Import results" reads JSON for one or many days, and has the text and example to give to an AI with your screenshots |
| Meals | Week plan for breakfast, lunch and dinner, saved dishes with ingredients, a cupboard check, and one shared grocery list grouped by part of the shop |
| Household | Chores with turns (or a fixed person), rare upkeep, who did what in 30 days, warranties and documents with a reminder before they end. The house lights a window for each chore done |
| Bucket list | Wishes with no date. Turn one into a trip, a date, a goal or a savings goal. "Pick one for us" chooses at random. Done wishes become memories with a photo |
| Travel | One page per trip: day plan, bookings still to make, packing list per person, budget and spending. Trips show on the calendar and in the countdown by themselves |
| People | Birthdays on a string of lights, gift ideas, what you talked about, and a reminder to stay in touch. Birthdays show on the calendar by themselves |
| Notes | Thoughts you caught, ready to become a task, event, grocery item, wish, gift idea or note. Pinned and coloured notes |
| Money | A savings plan: income minus fixed costs, debts and everyday money, split over your savings goals. Also budgets, quick entry of spending, and "free to spend" until the next payday. See "Money is for one person" below |
| Library | Reading now, want to read, finished shelf, yearly reading goal |
| Vision board | Polaroid pictures of what you are working towards. Upload photos from a phone |

The bar at the top (or the + button on a phone) catches a thought from any page. It waits in Notes until you sort it.

Settings › **Pages in the menu** hides pages you do not use. The setting applies to everyone, and the data stays.

Press ⌘K (or the search button) to jump anywhere, add anything or find an item. XP: habit 10, task 10, journal 20, check-in 30, deposit 10, finished book 25, chore 10, wish come true 40, routine 10, workout 20, challenge day 5.

The switch at the top (Everyone, each name, Us) filters every page. On a phone with three or more users it is a list. With one user it is not there. A name shows the items of that person plus the shared ones.

### Money is for one person

At first, only the first person sees the Money page. The server does not send its data to the other people. To change this, edit one line in `public/js/nav.js`, then restart the app:

```js
export const ONLY = { money: ['me', 'p2'] }; // the first two people
export const ONLY = {};                      // everyone
```

Use only one of the two lines. `me` is the first person, `p2` the second, `p3` the third, and so on.

Set your payday on the Money page. The money month then starts on that day.

## The daily check

The first card on Today asks for hours slept, mood, energy and medicine. It takes about 20 seconds and becomes one line when it is done. The values are the same ones as in Sleep and Journal. Add medicine and supplements in the card or on Health. A time gives a reminder on your phone. The Mac must be awake for it, so do not use it as the only reminder for medicine that you must not miss.

## Reminders on your phones

The app can send notifications: appointments, a morning summary, an evening nudge, things that run out, and on Sunday the plan for the week. Each phone has its own choices in Settings › **Reminders**.

Who gets what: a thing for one person goes to the devices where that person is signed in. A thing for "Us" goes to everyone. A chore goes to the person whose turn it is.

An iPhone accepts them only from a secure address, from an app on the Home Screen, with iOS 16.4 or newer. Tailscale gives the Mac such an address. Only devices in your own Tailscale network can open it.

1. Install Tailscale on the Mac and on each phone. Sign in with the same account on all of them.
2. On the Mac, run `tailscale serve --bg 4330`. It prints an address that starts with `https://`. The first time, it can ask you to switch on HTTPS in a browser.
3. On each phone, open that address in Safari, choose your name and type the PIN.
4. Tap Share › Add to Home Screen. Open the app from there.
5. In Settings › **Reminders**, tap **Turn on reminders**. Then tap **Send a test**.

- The Mac must be awake and online. Settings › **Keep the Mac awake** does this while it is plugged in and the lid is open. After sleep, late reminders still come when they are still useful.
- An appointment can have its own reminder time, or none. Set it in the event.
- Apple delivers the messages but cannot read them, because the Mac encrypts them for your phone.
- `data/push.json` holds the keys and the phones. It is not in a backup. After a move to another Mac, switch reminders on again.
- The Tailscale address becomes part of a public list of certificates. It contains the name of your Mac, so rename the Mac in Tailscale first if you do not want that.

## Calendar on your phones

- Calendar page › **Download .ics** imports all events once, with trips, timed trip plans and birthdays.
- Calendar page › **Copy subscribe link** gives a `webcal://` link. On iPhone: Settings › Calendar › Accounts › Add Account › Other › Add Subscribed Calendar. It updates only while the phone is on home Wi-Fi. The link contains a secret key, because calendar apps cannot type a password. Do not share it. Settings › **Make a new link** stops the old one. 

## Your data

- Everything is in one file: `data/dashboard.db`.
- Vision board pictures are separate files in `data/uploads/`.
- The app saves a copy of everything once a day in `data/backups/auto/`, with the pictures. It does this the first time the Mac is awake after 03:00.
- It keeps the last 30 daily copies, and one copy per month for a year.
- Settings › **Go back to a copy** replaces all data with one of these copies. It saves the data of that moment first, so you can undo it.
- These copies are on the same Mac. If the Mac breaks or gets lost, they are lost too. Use Settings › **Download a copy** on your phone now and then, or copy the `data` folder to another disk. The download has no pictures.
- The PIN is not in these copies.

## The assistant (optional)

The Assistant page needs an AI model. At first there is none. Open **Assistant** and tap **Connect to an AI**. The rest of the app works without it.

**1. Choose where the AI runs**

| | On this computer | Online |
|---|---|---|
| Choices | Ollama, LM Studio, or another program that talks like the OpenAI API | Claude, ChatGPT, Gemini, Grok, Mistral, OpenRouter, or another service |
| Cost | Free | You pay the provider for what you use |
| You need | At least 8 GB of memory, 16 GB is better | A key from the website of the provider |
| Your data | Stays at home | Goes to the provider with each message |

- Ollama: install it from [ollama.com/download](https://ollama.com/download). The app then shows the models that fit your computer, and downloads one for you.
- Online: with each message go the names, tasks, events, habits, goals, groceries and chores of everyone, and what the assistant remembers. The Money page goes along only if you check that box. The journal, health values and pictures never go.
- The key is in `data/ai.json` on this computer. It is not in the backups, and the app never shows it again. If you copy the `data` folder, the key goes along.
- Change or disconnect it in Settings › Assistant. One connection serves everyone in the app.

**2. Create its character**

Answer a few questions: its name, how it treats you, what it cares about, what it should never do. Tap **Hear an answer** to try it. The app writes `SOUL.md` for everyone and one text for you. You can also change both by hand.

**How it works**

- It can only suggest. Each change is a card, and only a tap of the signed-in person on that card runs it. Undo is on the card.
- Money: for the person with the Money page, it can write down spending, budgets, fixed costs, debts and savings goals, always as a card to tap. The other people get no money data. The sums, the ideas and "can I afford it" come from the app, not from the model.
- Each person has a private chat. Chats are not saved. They end when the app restarts, or when you connect another AI.
- The texts are in `data/assistant`: `SOUL.md`, one file per person (`me.md`, `p2.md`, `p3.md` and so on), and `MEMORY.md` for facts. They are part of the backup.
- A model in Ollama leaves the memory after 30 minutes without a message.
- For experts: `OLLAMA_URL` gives another address for Ollama. `ASSISTANT_MODEL=name` connects a model in Ollama without the guide.

## If something does not work

| Problem | What to do |
|---|---|
| "Port 4330 is in use" | The app may run already: open `http://localhost:4330`. For another port, run `PORT=4331 ./setup.sh` |
| "Node.js is too old" | Install 22.13 or newer from [nodejs.org](https://nodejs.org) |
| The phone cannot open the page | Use the same Wi-Fi, keep the computer awake, and allow Node in the firewall of the computer |
| You forgot the PIN | Run `npm run reset-password`. Your data stays |
| You want to start again from zero | Stop the app and rename the `data` folder. Then run `./setup.sh` |

## For other programs

Every change in the app goes through a small REST API. Another program can use the same API. It needs a key: run `npm run api-key`, and send the key with each request as `Authorization: Bearer <key>`.

- `owner` is `me` for the first person, `p2` to `p8` for the others, and `us` for everyone together. `GET /api/settings` gives the names.
- `GET /api/schema` describes every table, field and endpoint.
- `GET /api/all` returns all data in one response.
- `POST /api/tasks` with `{"title": "Walk 20 min", "owner": "us", "recurrence": {"freq": "weekly", "days": [1,3,5]}}` adds a task.
- `POST /api/tasks/step` with `{"task_id": 1, "date": "2027-01-10", "step": "Open the letter", "done": true}` ticks a small step. A task takes `steps`, `energy` (low, normal, high) and `state` (open, someday, dropped).
- `POST /api/grocery_items/add` with `{"title": "2 l milk"}` adds to the grocery list, and joins the amounts of the same item.
- `POST /api/chores/done` with `{"chore_id": 1, "date": "2027-01-10"}` marks a chore done, and moves the next date and the turn.
- `POST /api/routines/check` with `{"routine_id": 1, "date": "2027-01-10", "step": "Make the bed", "done": true}` ticks a step.
- `POST /api/workouts/start` with `{"plan_id": 1, "owner": "me", "date": "2027-01-10"}` starts a workout. `POST /api/workouts/finish` with `{"workout_id": 1}` closes it.
- `PATCH /api/{table}/{id}` and `DELETE /api/{table}/{id}` edit and delete.

Example:

```bash
curl -X POST http://localhost:4330/api/tasks -H 'Authorization: Bearer YOUR_KEY' -H 'Content-Type: application/json' -d '{"title":"Book dentist","owner":"me","due_date":"2027-01-10"}'
```

## Files

- `setup.sh`, `server/setup.js` — the first setup
- `server/demo.js` — the demo with invented people
- `server.js` — web server and API routes
- `server/db.js` — database schema and data access
- `server/assistant-money.js` — the money cards and money data for the assistant
- `server/assistant.js`, `server/assistant/` — the assistant and its original texts
- `server/ai.js` — the connection to the AI models
- `server/character.js` — turns the answers of the character form into `SOUL.md`
- `public/js/ai-setup.js`, `public/js/character.js` — the guide and the character form
- `server/ics.js` — calendar export
- `server/auth.js`, `server/login-page.js`, `server/auth-cli.js` — PIN, sign-in page, and the two commands
- `public/` — the app (plain HTML, CSS and JavaScript, no build step)
- `public/palettes.css`, `public/look.js` — the colours of the looks
- `public/js/who.js` — the people: keys, names and turns
- `public/js/dial.js`, `public/js/gem.js` — the dial and the stones
- `test/` — run them with `npm test`

Options: `PORT=5000 npm start` changes the port. `DB_FILE=/path/file.db npm start` uses another data file.

`data/` holds everything you typed. Git ignores it. If you copy the folder for somebody else, leave `data/` out.
