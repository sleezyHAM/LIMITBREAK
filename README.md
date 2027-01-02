# LIMITBREAK

Become your highest-level self.

An iPhone-first, local-first RPG progression app. This workspace contains web release 0.7.0 and a read-only HealthKit adapter for a future native iOS host. [Open LIMITBREAK](https://limitbreak-ascent.pages.dev/) or read the [installation, privacy and release checklist](docs/release.md).

## Warrior

Open **Home → Warrior** or **Training → Warrior tracker**. Set daily goals and an optional birthday checkpoint. Under **Progress**, add monthly weight and body fat targets. **Food log → Add entry → Nutrition & notes** takes per-serving values. The diary and Warrior use the same entries and selected date. Training history and available Health records fill in check-ins. Warrior XP rewards logging and recovery and is separate from character XP.

To move from the standalone tracker, use **Export backup** there, then **Warrior → Import Warrior backup** here. Confirm the preview to replace goals and merge check-ins. Existing manual fields take priority. Dates with food already logged skip imported foods to prevent duplicates. Keep backups private and check your totals before removing the original.

## Daily life

Open **The Daily Five** from Home for chores and errands. Finish five different tasks in the same local day to earn 5 Daily Five XP once. Starting from zero, Level 2 takes 20 qualifying days. Repeating tasks return daily. Unfinished errands stay on your list. Choose **Require The Daily Five** in Balanced or Hardcore to lose 1 Daily Five XP for each task short of five per day after grace.

Under **Settings → Faith & Religion**, enable the optional section and tap **Save settings**. Home now shows prayer, church attendance and other practices. Hiding the section preserves history. Search Tutorials for “prayer” or “chores”.

## Protect your progress

On [Home](https://limitbreak-ascent.pages.dev/), select **Cloud saves → Create free account**. Keep the recovery code privately outside the phone. Enable automatic saves and wait for **Saved to cloud**. For a replacement phone, choose **Cloud saves → Recover account**. The [cloud guide](docs/cloud.md) covers limits, encryption and recovery.

For an independent backup, open **Profile → Backup & recovery**. Prepare an encrypted file and save it outside the app in iCloud Drive. Keep its passphrase separately. Select **Check backup file** and choose the actual saved file. Without a linked cloud account a reminder appears on Home after a week if the save has changed. These are in-app reminders. The app cannot check iCloud sync or write there automatically. Export again after big milestones.

The same screen offers local recovery points for recent changes. They share the device's storage and are erased along with local data. To move a character to another phone, restore the file through Settings inside the installed app. See the [release checklist](docs/release.md).

## Open the app

For Android, [download LIMITBREAK.apk](https://limitbreak-ascent.pages.dev/android/LIMITBREAK.apk) and follow the [Android guide](docs/android.md). The APK opens the same production game as iPhone. Each player should use their own private cloud recovery code.

For iPhone, open the game link in Safari and choose **Share → Add to Home Screen**. Enable **Open as Web App**, tap **Add**, then launch online once. You can also scan [this QR code](public/iphone.png). Each installation starts with an independent character. Recover a linked account in Cloud saves or transfer with **Settings → Export save** and **Settings → Restore from backup** after installing.

For AI with your PC switched off, launch the installed Home Screen app, open **AI** and tap **Download AI · 353 MB** on Wi-Fi. Wait for **On-device AI ready**. Prompts stay on this device. The [phone AI guide](docs/phone-ai.md) covers setup, limitations, testing and removal.

For the larger PC model, use [the local preview](http://127.0.0.1:4173/) while the server is running. On this Windows machine, double-click **Start LIMITBREAK.cmd** to restart the server if needed. Close its terminal to stop it. Always use the same host, port and browser profile to access a particular local save.

New players see **Welcome to the journey** after saving a character. Take the four-step quick tour or choose **Begin journey** to play. The question mark beside Settings and **Profile → Tutorials** open the searchable offline guide. **Replay welcome** is available after character creation.

Start with **Create character**. Set a name, pick or upload a portrait, choose goals and attributes, record optional baseline notes, and select difficulty. The initial Adventurer is a playable Level 1 character with no fabricated progress. Setup keeps any progress earned before personalization.

- **Home** has optional objectives, XP, coins, a lifetime milestone and upcoming commitments. Tap a starter checkmark to log it. The workout title opens Training hall. Confirm an undo carefully, as reversing a detailed workout removes its sets and associated bonuses.
- **Hygiene** opens from Home or Skills → Physical. Each item gives 1 XP per day. Use **Set missed-task penalty** to require it and review its price before accepting. [Progression](docs/progression.md) explains the 500 XP first level, 15 base character XP workouts and daily limits.
- **Training hall** also opens from Skills → Physical. Build a split, choose from 103 exercises, log timed or weighted sets, resume a saved session, and check personal records. See [the Phase 3 guide](docs/phase3.md).
- **Royal library** opens from Home and Skills → Knowledge. Track books and audiobooks, take notes, save reading and study time, create subjects, review flashcards and set a yearly challenge. See [the Phase 4 guide](docs/phase4.md).
- **Skills** shows each attribute’s progress and skill ranks. A workout splits its skill XP between Strength and Endurance. Other skills without a standard activity use a separate practice entry.
- **Quests** groups quests, projects and recurring habits. Use the weekly calendar to plan ahead, Map to see major milestones and History to revisit outcomes. Tap an open item to check tasks, finish, reschedule, pause or excuse it. Quick commitments remain available.
- **AI** opens Quest Builder. Describe a goal, answer the scope question, enter hours per week and allow local inference. Edit or revise the draft. Only **Approve & activate** saves it. The manual template stays available without any model.
- **Profile** edits the character and shows lifetime and net totals. Tap the coin in the header for a searchable ledger. To correct a log, undo the award and log the correct activity. Historical entries remain visible.
- **Sanctuary** tracks daily wellness, private writing, breathing and mindfulness. **Treasury** organizes monthly budgets, financial goals and progress. **Hearth** organizes plans, memories, family profiles and an optional nearby search. Choose **Log family time** to add nicknames or select people. Open a family member under Records to see their memories. The daily reward stays the same for every group size.
- **Rewards** opens your shop, **Inventory** equips unlocked gear, and **Chronicle** explores a searchable timeline and weekly, monthly, seasonal, annual and lifetime statistics.
- **Settings** provides local JSON export, validated replacement and local deletion. Export before switching devices, browsers, origins or clearing site data. Treat backups as private. They contain the portrait, baseline notes, quest history, project images, attachments, workout data, private recovery entries, book covers, notes, study logs and flashcards plus your journal, finances, memories and custom audio. Enable **Protect save with passphrase** to encrypt the local save and future exports. Otherwise exports are plaintext. The browser build has no native HealthKit access.

See [the Phase 2 guide](docs/phase2.md) for schedules, completion rules, project controls, model setup and verification.

## Scope and test checklist

| Area | Implemented and checked | Remaining |
| --- | --- | --- |
| Design & navigation | Responsive controls, original artwork, five destinations, reduced motion, optional vibration API | Physical iPhone, VoiceOver, native haptics and original audio |
| Character | Four-step setup, portrait presets and photo upload, goals, unit preference, baseline notes, attribute visibility | Typed measurements and individual tracker preferences with their respective modules |
| Progression | Three independent XP curves, ranks, Level 100 branch caps, regression, transaction reversals, activity identity checks | Long-term performance profiling and later reward balancing |
| Penalties | Three difficulties, required-only allowlist, grace, day and week limits, rest dates, excuses, rescheduling, streaks | Free-text classification depends on honest activity selection |
| Dashboard | Real totals, starter activities, active commitments, First Ascent milestone and history | More dashboard customization |
| Training | Templates, calendar, programs, exercise search, custom exercises, live sets, timers, corrections, records, graphs, recovery, simulated HealthKit imports | Native host, signed iPhone tests and long-term storage profiling |
| Knowledge | Bookshelves, progress, timers, notes, subject goals, spaced review, challenges, statistics and local AI drafts | Physical iPhone verification, large library performance |
| Storage | IndexedDB, versioned schema and backup, rejection of incompatible files, restoration, deletion, offline Chrome restart, two-tab duplicate prevention | physical iPhone storage and eviction testing |
| Wellness, finances and family | Voluntary logs, budgets, trends, memory photos, ideas and calendar, controlled nearby search responses | Live venue verification and event listings |
| Rewards and recaps | Purchase ledger, trophies, equipment, timed reviews, timeline search, optional trophy bonus | Bundled original audio and physical iPhone testing |
| Privacy | Opt-in passphrase, encrypted export, wrong-password handling, offline unlock, manual restore | Independent security review and native biometrics |

### Progression decisions

- Quick activities earn one award per type per local day. Supplementary practice is limited to once per branch per day. Each distinct detailed workout has one award, shared with a matching import or that day’s unpaired quick workout. Log distinct sessions only. Every 20 cumulative reading minutes or 10 study minutes per local day unlocks a time award. The first award of each type shares the daily shortcut. A first confirmed book completion after logging a session earns an extra 150 XP.
- Balanced is the default. Optional starters never incur penalties. Penalties apply to a short list of study, work and planning actions after explicit opt-in. Coins are earned at one per five positive XP. Optional currency penalties are off. Redeeming a reward spends only Limit Coins. Correcting an already-spent award leaves spendable coins at zero until new earnings cover the difference.
- Grace starts at local midnight after the due date and lasts 24 elapsed hours by default. The app checks deadlines on launch, focus, writes and every 30 seconds while running. Penalties count against the local expiry date and Monday-based week. A rest date covering the deadline or grace expiration protects the commitment.
- A commitment streak counts consecutive successful commitments of that activity. Days without a commitment do not break it. The First Ascent tracks lifetime legitimate awards, so losing XP cannot erase the milestone. Reversing an incorrect award can correct its progress.
- Local data is intended for one player. The engine reads the device clock and trusts user reports. Export validation is for structural errors and compatibility. Local save files are not tamper-proof.

## Build and test

Developed with Node 26 and npm 11. Run these commands from the workspace in PowerShell. Install dependencies once for a fresh checkout.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run dev
```

The dev server and production preview have separate browser storage. Only the production build registers the offline service worker.

```powershell
npm.cmd run build
npm.cmd test
npm.cmd run test:browser
npm.cmd run test:webkit
npm.cmd run test:phase2
npm.cmd run test:phase3
npm.cmd run test:phase4
npm.cmd run test:release
npm.cmd run test:live
npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

The Chrome suite expects installed Chrome. Both browser suites start isolated preview servers and use separate browser saves. For a fresh WebKit setup run the following before its suite.

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $PWD 'test-results\browsers'
.\node_modules\.bin\playwright-core.cmd install webkit
```

The engine and API suite covers 72 scenarios. Use **npm.cmd run test:all** to rebuild and run every release suite, including live local planning, revision, quiz, learning roadmap and family activity generation. The live test requires the local model. Chrome covers the main player journey, backup round trip, offline browser restart, expired commitments, concurrency and nine viewport widths from 320 to 1440 CSS pixels. WebKit uses an iPhone 13 device profile for touch input, photo upload, reload and navigation. These are emulations. The build can be hosted at the root of a dedicated HTTPS origin for Safari and Add to Home Screen testing. Localhost on Windows is not remotely accessible from an iPhone.

## Implementation references

- [Library and study guide](docs/phase4.md)
- [Training guide and iOS handoff](docs/phase3.md)
- [Quest journal and AI guide](docs/phase2.md)
- [Architecture and database](docs/architecture.md)
- [Visual system](docs/design.md)
- [Delivery roadmap](docs/roadmap.md)
- [Balancing rules](src/rules.ts)
- [Progression engine](src/engine.ts)
- [Persistence and backup validation](src/storage.ts)
