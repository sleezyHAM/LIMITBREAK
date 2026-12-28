import {
  Sun,
  CircleCheck,
  ChartNoAxesColumn,
  Swords,
  ShieldCheck,
  BookOpen,
  Dumbbell,
  Goal,
  Sparkles,
  NotebookPen,
  Wallet,
  Heart,
  Gift,
  Trophy,
  UsersRound,
  ScrollText,
  Soup,
  Droplets,
  FolderKanban,
  Brain,
  History,
  Timer,
  Smartphone,
  type LucideIcon,
} from 'lucide-react'
import { rules, activity } from './rules.ts'
import type { UI } from './ui.tsx'

type Guide = {
  title: string
  icon: LucideIcon
  where: string
  words?: string
  steps: [string, string, string]
  action: string
  launch: (ui: UI) => void
  art?: string
}
export const guides = {
  daily: {
    title: 'Log your first activity',
    icon: CircleCheck,
    where: 'Home · Log activity',
    art: 'citadel',
    steps: [
      'Choose something you actually did today. A reading session, family time or a workout all count.',
      'On Home, tap Log activity and find the matching action. Check the XP amount, then tap the checkmark. Some activities ask for details.',
      'Look for the gain on your character bar. If you logged the wrong thing, open XP history and review the undo option.',
    ],
    action: 'Open activity log',
    launch: (u) => u.open('log'),
  },
  levels: {
    title: 'Level up your character',
    icon: ChartNoAxesColumn,
    where: 'Skills · Attributes',
    art: 'ascent',
    words: 'xp curve rank mastery difficulty',
    steps: [
      'Your gold bar tracks character XP. A new player needs ' +
        rules.character.base +
        ' XP for Level 2. Later levels take more work.',
      'Tap an attribute to see its skills. A workout starts at ' +
        activity('workout').xp +
        ' character XP. Physical gets separate credit split between Strength and Endurance.',
      'Your first ' +
        rules.climb.dailyFull +
        ' base character XP each day earn your level rate. Later awards taper. See Profile → Progression for your exact rate.',
    ],
    action: 'Explore skills',
    launch: (u) => u.go('Skills'),
  },
  habits: {
    title: 'Build a repeatable habit',
    icon: Swords,
    where: 'Quests · New habit',
    art: 'library',
    words: 'recurring routine weekly monthly schedule streak rest days',
    steps: [
      'Open Quests and choose New habit. Give it a finish line you can recognize, like “Plan tomorrow’s top three priorities.”',
      'Choose how often it repeats. Leave it optional while you try the routine. Required commitments can cost XP after the grace period.',
      'Review the reward and tap Accept habit. Open it from Quests after doing the work and mark it complete.',
    ],
    action: 'Create a habit',
    launch: (u) => u.open('compose', 'Habit'),
  },
  backup: {
    title: 'Protect your progress',
    icon: ShieldCheck,
    where: 'Profile · Backup & recovery',
    art: 'ascent',
    words: 'backup local restore device cloud transfer passphrase privacy delete',
    steps: [
      'On Home, open Cloud saves → Create free account. Keep your private code somewhere safe off this device, then enable automatic saves.',
      'Wait for Saved to cloud before switching phones. On your new device, use Cloud saves → Recover account and preview the latest save. Play on one device at a time.',
      'For an extra copy, use Prepare backup and Check backup file. Local recovery points disappear if device data is cleared. Keep your guild invite separately.',
    ],
    action: 'Open backup & recovery',
    launch: (u) => u.open('protection'),
  },
  objectives: {
    title: 'Create a quest or project',
    icon: FolderKanban,
    where: 'Quests · New quest or New project',
    words: 'main boss side milestones tasks checklist deadlines priority',
    steps: [
      'Choose New quest for a goal or New project for a larger effort. Pick a title, attribute and skill.',
      'Break the work into tasks and subtasks. Set due dates or dependencies where one task must finish first.',
      'Review the XP and importance before accepting. Check off finished tasks in Quests, then complete the quest to collect its reward.',
    ],
    action: 'Open quests',
    launch: (u) => u.go('Quests'),
  },
  penalties: {
    title: 'Manage missed commitments',
    icon: Goal,
    where: 'Quests · Commitment details',
    words:
      'penalties required loss losing xp difficulty grace rest vacation illness pauses critical monthly',
    steps: [
      'Check the loss preview before making a quest required. Optional misses cost nothing. Casual mode has no XP deductions.',
      'If your plans change, open the commitment before grace ends. Use the reschedule or excuse controls. For a longer break, set planned rest in Settings.',
      'Check XP history for charges. Daily and weekly caps are separate. Repeated paid misses can cost more in the same month.',
    ],
    action: 'Review quests',
    launch: (u) => u.go('Quests'),
  },
  focus: {
    title: 'Run a focus session',
    icon: Timer,
    where: 'Quests · Focus timer',
    words: 'discipline productivity',
    steps: [
      'Pick one task to work on and open Focus timer in Quests.',
      'Choose your minutes and tap Start focus when you begin.',
      'When the timer ends, confirm the completed session for credit. Check today’s log before recording it again.',
    ],
    action: 'Open focus timer',
    launch: (u) => u.open('focusTimer'),
  },
  workouts: {
    title: 'Track a workout',
    icon: Dumbbell,
    where: 'Home · Training Hall',
    art: 'training',
    words: 'physical gym strength exercises set reps training program rest personal records',
    steps: [
      'In Training Hall, open Exercises. Search for a movement and tap Add to start or extend your workout.',
      'Enter your reps, weight or time. Mark each set complete as you finish it and use the rest timer between sets.',
      'Tap Finish workout, review the session and tap Save workout. Open Progress to see your records.',
    ],
    action: 'Open Training Hall',
    launch: (u) => u.go('Training'),
  },
  weekly: {
    title: 'Set a weekly workout goal',
    icon: Goal,
    where: 'Quests · Weekly workout goal',
    art: 'training',
    words: '3 days critical exercise recovery injury',
    steps: [
      'Choose the first day of your seven-day cycle. Train on three different days. Multiple sessions on one day count as one day.',
      'This is a required Critical commitment. Read the exact XP risk before accepting. Two days out of three can still incur the full charge.',
      'For illness, injury or recovery, open the goal and excuse the week before grace ends. Use a pause for a longer break.',
    ],
    action: 'Open quests',
    launch: (u) => u.go('Quests'),
  },
  duties: {
    title: 'Level up The Daily Five',
    icon: ScrollText,
    where: 'Home · The Daily Five',
    words:
      'daily tasks chores errands trash oil change dishes clean routine to do household penalty penalties required excuse grace',
    steps: [
      'Open The Daily Five on Home. Add at least five different tasks, such as taking out the trash or washing the dishes. Choose Repeat daily for routines.',
      'Check off five tasks in the same day to earn 5 Daily Five XP once. More tasks are welcome. Starting from zero, Level 2 takes 20 qualifying days. This level is separate from your character and coins.',
      'Choose Require The Daily Five to lose 1 Daily Five XP per task short of five, up to 5 a day. Finish by midnight or excuse a miss during grace. Casual mode and rest days are protected. See Daily history for deductions.',
    ],
    action: 'Open The Daily Five',
    launch: (u) => u.go('The Daily Five'),
  },
  faith: {
    title: 'Track faith and religious practices',
    icon: Sun,
    where: 'Settings · Faith & Religion',
    words:
      'church attendance daily prayer worship spiritual scripture religion temple mosque synagogue service gratitude',
    steps: [
      'Faith & Religion starts off. Turn it on in Settings, tap Save settings, then open Faith & Religion on Home.',
      'Choose a practice such as Daily prayer or Church attendance. Add a note if you like and save. Select a past date for history only. Tap a record to edit or remove it.',
      'With Mental enabled, the first practice today shares the daily mindfulness credit with Sanctuary. There are no missed-practice penalties. Turn the section off anytime in Settings to hide it and keep your history.',
    ],
    action: 'Open faith settings',
    launch: (u) => u.open('settings'),
  },
  hygiene: {
    title: 'Check off daily hygiene',
    icon: Droplets,
    where: 'Home · Hygiene',
    words: 'hygien teeth brush floss wash face shower clothes physical',
    steps: [
      'Look below Royal Library on Home or open Skills → Physical → Hygiene. If Physical is hidden, use Skills → Edit tracked attributes.',
      'Tap each task you finished. It gives 1 XP each to your character, Physical and Hygiene once per day. Tap a completed task to undo it.',
      'Tasks start optional. Tap Set missed-task penalty on a task to choose its importance. Review the loss before you accept.',
    ],
    action: 'Open hygiene',
    launch: (u) => u.go('Hygiene'),
  },
  food: {
    title: 'Keep a food diary',
    icon: Soup,
    where: 'Skills · Physical · Food log',
    words: 'nutrition meals drink healthy unhealthy calories',
    steps: [
      'Use Add entry for meals or drinks. Choose the date, meal and serving size, then save. Diary entries do not change XP.',
      'If you met your personal goal today, tap Healthy eating and confirm. It shares a daily reward with Nutrition habits practice.',
      'Off goal is a separate, voluntary check-in. Review the exact effect on all three XP bars before confirming.',
    ],
    action: 'Open food log',
    launch: (u) => u.go('Food log'),
  },
  books: {
    title: 'Track a book',
    icon: BookOpen,
    where: 'Home · Royal Library',
    art: 'library',
    words: 'knowledge reading pages ISBN audio timer highlights notes',
    steps: [
      'Open Books and tap Add book. Enter its details, choose the reading format and tap Save book.',
      'Open the book. Use Start timer before you read or Log session afterward. Save your progress once.',
      'When you finish, tap Finish book and confirm. Rate it or add a reflection while it’s fresh.',
    ],
    action: 'Open Royal Library',
    launch: (u) => u.go('Library'),
  },
  study: {
    title: 'Study with flashcards',
    icon: Brain,
    where: 'Royal Library · Study',
    art: 'library',
    words: 'learning language quizzes knowledge memory',
    steps: [
      'In Study, choose New subject. Set a goal in minutes and save the subject.',
      'Select the subject. Under Flashcards, tap Add card and enter a question and answer.',
      'Save the card. Try to recall the answer before revealing it, then record your study session.',
    ],
    action: 'Open Royal Library',
    launch: (u) => u.go('Library'),
  },
  mind: {
    title: 'Journal or check in',
    icon: NotebookPen,
    where: 'Home · Sanctuary',
    words: 'mental mood mindfulness energy stress breathing wellness reflection',
    steps: [
      'Choose Journal to write privately or Check-in to record your mood, energy and stress.',
      'Enter what you actually felt. The rating has no effect on the reward.',
      'Review Log participation when offered, then tap Save entry. Find earlier entries in Journal & history.',
    ],
    action: 'Open Sanctuary',
    launch: (u) => u.go('Sanctuary'),
  },
  money: {
    title: 'Plan a monthly budget',
    icon: Wallet,
    where: 'Home · Treasury',
    words: 'financial finance debt net worth savings',
    steps: [
      'Choose Budget and enter a spending category for this month.',
      'Set a planned amount, enter what you’ve spent and save the entry. Edit the same record as the month progresses.',
      'Only claim review credit after doing a review. Your balance and changes in wealth have no XP value.',
    ],
    action: 'Open Treasury',
    launch: (u) => u.go('Treasury'),
  },
  family: {
    title: 'Save family time',
    icon: Heart,
    where: 'Home · Hearth · Records',
    words: 'kids children spouse marriage fatherhood nicknames profiles memories album',
    steps: [
      'Tap Log family time. Select everyone who joined or add a nickname. You can leave the list empty.',
      'Give the memory a title. Add notes or a photo if you like, then tap Save entry. The daily XP is the same for every group size.',
      'Tap a name under Family members to see shared memories. Open any memory to change who was there.',
    ],
    action: 'Open Hearth',
    launch: (u) => u.go('Hearth'),
  },
  ai: {
    title: 'Build a plan with AI',
    icon: Sparkles,
    where: 'AI · Quest Builder',
    words: 'assistant local on device download project roadmap offline',
    steps: [
      'On your phone, use Download AI on Wi-Fi for on-device drafts. You can also use a manual template without downloading anything.',
      'Describe a concrete goal and tap Plan my goal. Answer the follow-up, set hours per week and generate a draft or choose Use manual template.',
      'Check the milestones, timing and reward. Edit anything you like. Only Approve & activate adds the plan to Quests.',
    ],
    action: 'Open Quest Builder',
    launch: (u) => u.go('AI'),
  },
  guild: {
    title: 'Compete with friends',
    icon: UsersRound,
    where: 'Home · Live Rivals',
    words: 'guild join leaderboard duel challenge invite season standings championships',
    steps: [
      'Choose a nickname and review which scores you’ll share. Start a guild with Found guild or paste a private invite in Join guild.',
      'Share the invite only with people you trust. Anyone with the full link can join. Connect to the internet to update standings.',
      'Open Duels to challenge another player. Check Champions for season results and earned trophies.',
    ],
    action: 'Open Live Rivals',
    launch: (u) => u.go('Weekly rivals'),
  },
  rewards: {
    title: 'Spend Limit Coins',
    icon: Gift,
    where: 'Profile · Reward shop',
    words: 'rewards redemption budget coins',
    steps: [
      'Every ' +
        rules.perCoin +
        ' whole positive character XP in a single award gives one coin. Check your balance at the top of the screen.',
      'Tap New reward. Name a treat, set a coin price and tap Save reward.',
      'When you’ve saved enough, tap Redeem and confirm. This records the choice and spends coins. Your levels stay the same and no purchase is made.',
    ],
    action: 'Open reward shop',
    launch: (u) => u.go('Rewards'),
  },
  inventory: {
    title: 'Equip unlocked gear',
    icon: Trophy,
    where: 'Profile · Inventory',
    words: 'achievements trophy trophies outfits cosmetics frame title themes',
    steps: [
      'Open Inventory to see your trophies and available gear.',
      'Look for the trophy name on a locked item. Scroll to Trophies to see how to earn it.',
      'Tap an unlocked outfit, title, frame or theme to equip it. Return to Home to see the change.',
    ],
    action: 'Open inventory',
    launch: (u) => u.go('Inventory'),
  },
  timeline: {
    title: 'Review your progress',
    icon: ScrollText,
    where: 'Profile · Life timeline',
    words: 'chronicle statistics yearly weekly monthly recap seasonal',
    steps: [
      'Choose Week, Month, 90 days, Year or Lifetime.',
      'Review XP and milestones for that period. Switch periods to compare your activity.',
      'Use Search timeline to find a specific event or date.',
    ],
    action: 'Open life timeline',
    launch: (u) => u.go('Chronicle'),
  },
  undo: {
    title: 'Undo an incorrect log',
    icon: History,
    where: 'Home · XP history',
    words: 'reverse mistake ledger transaction coins penalties',
    steps: [
      'Tap the coin balance or XP history. Search for the activity and check the time and amount.',
      'Choose Undo award if available. Read the warning about associated records, XP, coins and linked quests.',
      'Confirm only if the log was a mistake. The reversal stays in history. To correct workout sets, use Edit workout in Training Hall.',
    ],
    action: 'Open XP history',
    launch: (u) => u.open('history'),
  },
  install: /Android/i.test(globalThis.navigator?.userAgent ?? '')
    ? {
        title: 'Use LIMITBREAK on Android',
        icon: Smartphone,
        where: 'Settings · Android app & offline access',
        words:
          'apk install chrome phone android cloud recovery rivals guild biometrics health connect',
        steps: [
          'The dedicated Android app bundles the full game for offline play in its own private app storage without depending on Chrome.',
          'On Home, choose Cloud saves to link or recover your character, or use Profile → Backup & recovery to export and share an encrypted copy off the phone.',
          'In Settings, you can enable optional device biometric lock, and in Training Hall you can review read-only Health Connect imports.',
        ],
        action: 'Open settings',
        launch: (u) => u.open('settings'),
      }
    : {
        title: 'Install on your iPhone',
        icon: Smartphone,
        where: 'Settings · Install on iPhone',
        words: 'home screen safari offline pwa ios update old version 120',
        steps: [
          'If your character already exists in Safari or on another address, export a backup there first.',
          'Open limitbreak-ascent.pages.dev in Safari. Use Share → Add to Home Screen, enable Open as Web App and tap Add.',
          'Open the new icon online first. Restore your backup inside that icon. Verify progress before removing an older installation.',
        ],
        action: 'Open settings',
        launch: (u) => u.open('settings'),
      },
} satisfies Record<string, Guide>
export type Topic = keyof typeof guides
export const topics = Object.keys(guides) as Topic[]
export const tour: Topic[] = ['daily', 'levels', 'habits', 'backup']
export function matches(topic: Topic, query: string) {
  const g: Guide = guides[topic]
  const text = [g.title, g.where, g.words, ...g.steps, g.action].join(' ').toLowerCase()
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((term) => text.includes(term))
}
