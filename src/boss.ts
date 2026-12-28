export type BossParticipant = {
  id: string
  name: string
  score: number
}

export type BossContributor = {
  id: string
  name: string
  damage: number
  share: number
}

export type WeeklyBossState = {
  name: string
  title: string
  tier: number
  defeatedCount: number
  totalDamage: number
  tierHp: number
  tierDamage: number
  remainingHp: number
  progress: number
  contributors: BossContributor[]
  mvp?: BossContributor
}

const ROSTER: Array<[string, string]> = [
  ['Iron Colossus', 'Forged Sentinel of Consistency'],
  ['Obsidian Warden', 'Keeper of the Deep Vault'],
  ['Dread Leviathan', 'Tidebreaker of Endurance'],
  ['Cinder Titan', 'Ember Lord of Volume'],
  ['Frost Behemoth', 'Glacier Giant of Resolve'],
  ['Storm Archon', 'Tempest Herald of Discipline'],
  ['Gilded Gargoyle', 'Stone Watcher of Streaks'],
  ['Ash Wyvern', 'Winged Sovereign of Grit'],
  ['Granite Sentinel', 'Bulwark of the Heavy Bar'],
  ['Valkyrie Phantom', 'Swift Blade of Momentum'],
  ['Abyssal Kraken', 'Depth Terror of Fatigue'],
  ['Solar Juggernaut', 'Radiant Champion of Ascent'],
]

function hashWeek(weekKey: string | number): number {
  const s = String(weekKey)
  let h = 0
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0
  }
  return h
}

export function weeklyBoss(
  weekKey: string | number,
  participants: BossParticipant[],
): WeeklyBossState {
  const idx = hashWeek(weekKey) % ROSTER.length
  const [name, title] = ROSTER[idx]
  const memberCount = Math.max(1, participants.length)
  const baseHp = memberCount * 350

  const rawContribs = participants
    .map((p) => ({
      id: p.id,
      name: p.name,
      damage: Number.isFinite(p.score) ? Math.max(0, Math.round(p.score)) : 0,
    }))
    .sort((a, b) => b.damage - a.damage)

  const totalDamage = rawContribs.reduce((sum, c) => sum + c.damage, 0)
  const contributors: BossContributor[] = rawContribs.map((c) => ({
    ...c,
    share: totalDamage > 0 ? Math.round((c.damage / totalDamage) * 100) : 0,
  }))

  let tier = 1
  let spent = 0
  let tierHp = baseHp
  while (totalDamage >= spent + tierHp && tier < 99) {
    spent += tierHp
    tier++
    tierHp = Math.round(baseHp * (1 + (tier - 1) * 0.5))
  }
  const tierDamage = Math.max(0, totalDamage - spent)
  const remainingHp = Math.max(0, tierHp - tierDamage)

  return {
    name,
    title,
    tier,
    defeatedCount: tier - 1,
    totalDamage,
    tierHp,
    tierDamage,
    remainingHp,
    progress: tierHp > 0 ? Math.min(1, tierDamage / tierHp) : 0,
    contributors,
    mvp: contributors[0]?.damage ? contributors[0] : undefined,
  }
}
