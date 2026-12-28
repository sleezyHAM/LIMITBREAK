export const groups = [
  'Chest',
  'Back',
  'Shoulders',
  'Arms',
  'Legs',
  'Core',
  'Full body',
  'Cardio',
  'Mobility',
  'Rehabilitation',
] as const
export const equipment = [
  'Bodyweight',
  'Barbell',
  'Dumbbells',
  'Kettlebell',
  'Cable',
  'Machine',
  'Band',
  'Pull-up bar',
  'Cardio equipment',
  'Other',
] as const
export type Equipment = (typeof equipment)[number]
export const methods = [
  'Weight & reps',
  'Reps',
  'Duration',
  'Distance + time',
  'Weighted bodyweight',
  'Assisted bodyweight',
] as const
export type Method = (typeof methods)[number]
export const hasWeight = (m: Method) =>
  m === 'Weight & reps' || m === 'Weighted bodyweight' || m === 'Assisted bodyweight'
export const isTimedMethod = (m: Method) => m === 'Duration' || m === 'Distance + time'
export const isDistanceMethod = (m: Method) => m === 'Distance + time'
export type Exercise = {
  id: string
  name: string
  group: (typeof groups)[number]
  equipment: Equipment
  method: Method
  description: string
}
const list: Exercise[] = []
function add(
  group: Exercise['group'],
  equipment: Equipment,
  method: Method,
  entries: Record<string, string>,
) {
  for (const [name, description] of Object.entries(entries))
    list.push({
      id: name.toLowerCase().replaceAll(' ', '-'),
      name,
      description,
      group,
      equipment,
      method,
    })
}
const weighted = methods[0],
  reps = methods[1],
  time = methods[2]
add('Chest', 'Barbell', weighted, {
  'Bench press': 'A flat bench press with a barbell moving from chest level to extended arms.',
  'Incline bench press': 'A barbell press on an angled bench with the torso elevated.',
})
add('Chest', 'Dumbbells', weighted, {
  'Dumbbell bench press':
    'A flat press with one dumbbell in each hand. Record their combined weight.',
  'Dumbbell floor press':
    'A horizontal press lying on the floor with the upper arms returning to the floor.',
  'Incline dumbbell press': 'Two dumbbells travel up from chest height on an inclined bench.',
  'Dumbbell fly': 'A wide arc brings the arms together above the chest.',
})
add('Chest', 'Bodyweight', reps, {
  'Push-up': 'A horizontal press from the floor with the body moving as a unit.',
  'Incline push-up': 'A push-up performed with the hands on an elevated support.',
  'Wall push-up': 'A standing push away from a wall.',
  'Knee push-up': 'A floor press with support from the knees and hands.',
})
add('Chest', 'Cable', weighted, {
  'Cable crossover': 'Two handles move toward the midline in front of the chest.',
})
add('Chest', 'Machine', weighted, {
  'Chest press': 'A seated forward press against the resistance of a machine.',
  'Pec deck': 'A seated fly bringing handles or forearm pads together.',
})
add('Back', 'Pull-up bar', reps, {
  'Pull-up': 'A vertical bodyweight pull using an overhand grip.',
  'Chin-up': 'A vertical pull using an underhand grip.',
  'Scapular pull-up': 'A small shoulder-blade movement while hanging from the bar.',
})
add('Back', 'Cable', weighted, {
  'Seated cable row': 'A seated horizontal pull toward the torso.',
  'Lat pulldown': 'An overhead bar is drawn toward the upper chest.',
  'Straight-arm pulldown': 'A downward sweep of a cable handle toward hip height.',
  'Face pull': 'A rope attachment is drawn toward face height with elbows moving out.',
})
add('Back', 'Barbell', weighted, {
  'Barbell row': 'A two-handed pull toward the torso from a hinged position.',
  Deadlift: 'A barbell is lifted from a stationary start to a standing position.',
})
add('Back', 'Dumbbells', weighted, {
  'Dumbbell row':
    'A dumbbell is drawn toward the side of the torso. For one-sided work log each side separately.',
  'Chest supported row': 'A horizontal pull with the chest supported by an incline bench.',
  'Dumbbell pullover': 'A weight travels through an arc over the head toward the chest.',
})
add('Back', 'Band', reps, {
  'Band row': 'A horizontal pull against elastic resistance.',
  'Band pull-apart': 'The hands move apart against a band at chest level.',
})
add('Back', 'Machine', weighted, {
  'Machine row': 'A supported horizontal pull using a lever or weight stack.',
})
add('Shoulders', 'Dumbbells', weighted, {
  'Dumbbell shoulder press': 'Two dumbbells move from shoulder height overhead.',
  'Lateral raise': 'The arms raise the weights outward to the sides.',
  'Front raise': 'The weights move in front of the body through an upward arc.',
  'Reverse fly': 'The arms open out to the sides from a forward-leaning position.',
  'Dumbbell shrug': 'The shoulders elevate and lower with dumbbells held at the sides.',
})
add('Shoulders', 'Barbell', weighted, {
  'Overhead press': 'A standing barbell press from upper chest height overhead.',
})
add('Shoulders', 'Machine', weighted, {
  'Machine shoulder press': 'A seated overhead press along a fixed path.',
})
add('Arms', 'Barbell', weighted, {
  'Barbell curl': 'The forearms flex toward the upper arms with a shared bar.',
  'Close grip bench press': 'A flat bench press with a narrower hand position.',
})
add('Arms', 'Dumbbells', weighted, {
  'Biceps curl': 'A palm-up curl with a dumbbell in each hand.',
  'Hammer curl': 'A curl with palms facing one another.',
  'Triceps extension': 'Elbow extension against a dumbbell held overhead.',
  'Concentration curl': 'A single-arm curl with the upper arm braced against the thigh.',
})
add('Arms', 'Cable', weighted, {
  'Triceps pushdown': 'An elbow extension pressing a cable attachment down.',
  'Cable curl': 'An elbow curl against a low cable attachment.',
})
add('Arms', 'Band', reps, { 'Band curl': 'An elbow curl against elastic resistance.' })
add('Legs', 'Barbell', weighted, {
  'Back squat': 'A squat with the bar supported across the upper back.',
  'Front squat': 'A squat with the bar supported at the front of the shoulders.',
  'Romanian deadlift': 'A hip hinge starting from standing with the bar traveling along the legs.',
  'Hip thrust': 'A hip extension with the upper back supported and load across the hips.',
  'Sumo deadlift': 'A wide-stance barbell lift with the hands inside the legs.',
})
add('Legs', 'Dumbbells', weighted, {
  'Goblet squat': 'A squat holding a single weight in front of the chest.',
  'Dumbbell lunge': 'A split-stance stepping movement with weights at the sides.',
  'Dumbbell Romanian deadlift': 'A standing hip hinge with dumbbells traveling near the legs.',
  'Weighted step-up': 'A step onto an elevated platform carrying external weights.',
  'Bulgarian split squat': 'A split squat with the rear foot elevated.',
})
add('Legs', 'Bodyweight', reps, {
  'Bodyweight squat': 'A standing squat with no additional load.',
  'Reverse lunge': 'A step backward into a split stance followed by a return to standing.',
  'Glute bridge': 'The hips lift from a lying position with the feet planted.',
  'Calf raise': 'The heels lift and lower in a standing position.',
  'Step-up': 'A step onto a raised surface and back down.',
  'Sit to stand': 'A transition from a seated position to standing and back.',
})
add('Legs', 'Bodyweight', time, {
  'Wall sit': 'A stationary seated position with the back supported by a wall.',
})
add('Legs', 'Machine', weighted, {
  'Leg press': 'A push against a loaded footplate from a supported position.',
  'Leg extension': 'A seated knee extension against a lever pad.',
  'Leg curl': 'The knees bend against the resistance of a padded lever.',
  'Hack squat': 'A squat along a guided machine track.',
  'Seated calf raise': 'A seated heel raise against a loaded knee pad.',
  'Hip abduction': 'A seated outward movement of the thighs against pads.',
})
add('Legs', 'Band', reps, {
  'Lateral band walk': 'Side steps against a loop of elastic resistance.',
})
add('Core', 'Bodyweight', reps, {
  'Dead bug': 'Alternating arm and leg reaches from a lying position.',
  'Bird dog': 'Opposite arm and leg reaches from hands and knees.',
  Crunch: 'An upper torso curl from a lying position.',
  'Reverse crunch': 'A curl of the pelvis toward the torso from a lying position.',
  'Bicycle crunch': 'Alternating knee and opposite shoulder movements.',
  'Heel tap': 'Alternating reaches toward each heel from the floor.',
})
add('Core', 'Bodyweight', time, {
  Plank: 'A stationary hold supported by forearms or hands and feet.',
  'Side plank': 'A stationary side-facing hold with one arm supporting the torso.',
  'Hollow hold': 'A timed floor hold with limbs raised.',
})
add('Core', 'Cable', weighted, {
  'Pallof press': 'A forward press resisting sideways cable tension.',
  'Cable crunch': 'A torso curl against a high cable.',
})
add('Full body', 'Kettlebell', weighted, {
  'Kettlebell swing': 'A hip-driven movement carrying a kettlebell through a forward arc.',
  'Kettlebell deadlift': 'A kettlebell is lifted between the feet to a standing position.',
  'Kettlebell squat': 'A squat with a kettlebell held in front of the chest.',
})
add('Full body', 'Bodyweight', reps, {
  Burpee: 'A transition between standing and a floor support position.',
  'Jumping jack': 'An outward step or jump paired with an overhead arm reach.',
  'Mountain climber': 'Alternating knee drives from a high plank position.',
})
add('Full body', 'Dumbbells', time, {
  'Farmer carry': 'A timed walk holding weights at the sides.',
})
add('Cardio', 'Bodyweight', time, {
  Walking: 'A timed walk outdoors or indoors.',
  Running: 'A timed run over a route or track.',
  Hiking: 'A timed walk over varied terrain.',
  Swimming: 'A timed swim or series of laps.',
  Dancing: 'A timed movement session to a rhythm.',
  'Stair climbing': 'A timed session on a flight of stairs.',
})
add('Cardio', 'Cardio equipment', time, {
  Treadmill: 'Walking or running on a motorized belt.',
  Cycling: 'Riding a bicycle or stationary bike.',
  'Rowing machine': 'Repeated leg drives and handle pulls on an ergometer.',
  Elliptical: 'A standing continuous stride on guided pedals.',
  'Jump rope': 'A timed session of skips over a rotating rope.',
})
add('Mobility', 'Bodyweight', time, {
  'Shoulder circles': 'A timed series of controlled shoulder rotations.',
  'Hip circles': 'A timed series of hip rotations.',
  'Ankle mobility': 'A timed session of ankle movements.',
  'Cat cow': 'Alternating spinal positions on hands and knees.',
  'Mobility flow': 'A self-selected sequence of mobility movements.',
})
add('Rehabilitation', 'Other', time, {
  'Prescribed activity':
    'Record a rehabilitation activity already assigned by your clinician. No treatment guidance is provided.',
})
export const library = list
export const setKinds = ['working', 'warmup', 'drop', 'failure'] as const
export type SetKind = (typeof setKinds)[number]
export type SetLine = {
  weight: number
  reps: number
  seconds: number
  rest: number
  done: boolean
  distance?: number
  kind?: SetKind
  rpe?: number
}
export type Block = { exercise: string; sets: SetLine[]; superset?: string }
export type Template = {
  id: string
  name: string
  goal: string
  unit: 'lb' | 'kg'
  blocks: Block[]
}
export const goals = [
  'Strength',
  'Endurance',
  'Mobility',
  'General fitness',
  'Recovery',
  'Custom',
] as const
export function newLine(method: Method): SetLine {
  const line: SetLine = {
    weight: 0,
    reps: 0,
    seconds: 0,
    rest: isTimedMethod(method) ? 0 : 60,
    done: false,
  }
  if (isDistanceMethod(method)) line.distance = 0
  return line
}
function starter(id: string, name: string, goal: string, ids: string[]): Template {
  return {
    id,
    name,
    goal,
    unit: 'kg',
    blocks: ids.map((exercise) => {
      const method = list.find((x) => x.id === exercise)!.method
      return { exercise, sets: [newLine(method)] }
    }),
  }
}
export const starters = [
  starter('starter-body', 'Bodyweight basics', 'General fitness', [
    'bodyweight-squat',
    'incline-push-up',
    'glute-bridge',
    'bird-dog',
  ]),
  starter('starter-push', 'Push day', 'Strength', [
    'bench-press',
    'dumbbell-shoulder-press',
    'triceps-pushdown',
  ]),
  starter('starter-pull', 'Pull day', 'Strength', [
    'lat-pulldown',
    'seated-cable-row',
    'hammer-curl',
  ]),
  starter('starter-legs', 'Leg day', 'Strength', ['back-squat', 'leg-curl', 'calf-raise']),
  starter('starter-db', 'Full body dumbbells', 'Strength', [
    'goblet-squat',
    'dumbbell-floor-press',
    'dumbbell-row',
  ]),
  starter('starter-engine', 'Endurance circuit', 'Endurance', [
    'walking',
    'cycling',
    'rowing-machine',
  ]),
  starter('starter-range', 'Mobility session', 'Mobility', [
    'shoulder-circles',
    'hip-circles',
    'ankle-mobility',
  ]),
  starter('starter-easy', 'Recovery log', 'Recovery', ['walking', 'mobility-flow']),
]
