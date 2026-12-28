import { useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  GlassWater,
  Utensils,
  Copy,
  Plus,
  History,
  BookOpen,
  ChefHat,
  Download,
  Droplets,
  ScanBarcode,
  Target,
  Trash2,
} from 'lucide-react'
import {
  foodDay,
  lookupOpenFoodFacts,
  meals,
  nutrients,
  recipePerServing,
  summary,
  type FoodEntry,
  type NutritionTargets,
  type RecipeIngredient,
  type SavedFood,
} from './food.ts'
import { DailyNutrition } from './nutrition.tsx'
import { shift } from './engine.ts'
import { validDay } from './missions.ts'
import { saveBackupFile } from './storage.ts'
import { foodToCsv } from './training/import-export.ts'
import { Dialog, Intro, type UI } from './ui.tsx'
import './food.css'

const labels = { kcal: 'Calories', protein: 'Protein', carbs: 'Carbs', fat: 'Fat' }
const when = (date: string) =>
  new Date(date + 'T12:00:00').toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

function create(date: string, copy?: Partial<FoodEntry>): FoodEntry {
  const now = new Date()
  const hour = now.getHours()
  return {
    name: '',
    kind: 'Food',
    meal: hour < 11 ? 'Breakfast' : hour < 15 ? 'Lunch' : hour < 17 ? 'Snack' : 'Dinner',
    servings: 1,
    portion: '',
    ...copy,
    notes: copy?.notes ?? '',
    date,
    time: now.toTimeString().slice(0, 5),
    id: crypto.randomUUID(),
  }
}

function Totals({ items, targets }: { items: FoodEntry[]; targets?: NutritionTargets }) {
  const data = summary(items)
  const partial = data.some((x) => x.count > 0 && x.count < items.length)
  return (
    <div>
      <div className="meal-stats">
        {data.map(({ key, count, value }) => {
          const goal = targets?.[key]
          const pct = goal && value !== undefined ? Math.min(100, (value / goal) * 100) : 0
          return (
            <div key={key}>
              <small>{labels[key]}</small>
              <b>
                {value ?? '-'}
                {count > 0 && count < items.length ? '*' : ''}
              </b>
              <small>
                {goal ? `/ ${goal} ` : ''}
                {key === 'kcal' ? 'kcal' : 'g'}
              </small>
              {goal ? (
                <div className="target-bar">
                  <span style={{ width: `${pct}%` }} />
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
      {partial && (
        <small className="meal-hint">
          * Partial total. Some entries have no value for this field.
        </small>
      )}
    </div>
  )
}

type Draft = { item: FoodEntry; edit: boolean; revision: number }

function Editor({ ui, draft, finish }: { ui: UI; draft: Draft; finish: (date?: string) => void }) {
  const { item, edit, revision } = draft
  const formRef = useRef<HTMLFormElement>(null)
  const [kind, setKind] = useState(item.kind)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(item)
  const [barcode, setBarcode] = useState('')
  const [lookupBusy, setLookupBusy] = useState(false)
  const [lookupMsg, setLookupMsg] = useState('')
  const [saveToLibrary, setSaveToLibrary] = useState(false)
  const [nutritionOpen, setNutritionOpen] = useState(
    nutrients.some((key) => item[key] !== undefined) || !!item.notes,
  )

  function read(form: HTMLFormElement) {
    const data = new FormData(form)
    const str = (key: string) => String(data.get(key) ?? '').trim()
    const rawServings = Number(str('servings'))
    const x: FoodEntry = {
      id: item.id,
      kind,
      name: str('name'),
      meal: str('meal') as FoodEntry['meal'],
      date: str('date'),
      time: str('time'),
      servings: Number.isFinite(rawServings) ? rawServings : 0,
      portion: str('portion'),
      notes: str('notes'),
    }
    for (const key of nutrients) {
      const raw = str(key)
      if (raw) {
        const n = Number(raw)
        if (Number.isFinite(n)) x[key] = n
      }
    }
    return x
  }

  function applyProduct(p: {
    name: string
    portion: string
    kcal?: number
    protein?: number
    carbs?: number
    fat?: number
  }) {
    const form = formRef.current
    if (!form) return
    const setInput = (name: string, val: string | number | undefined) => {
      const el = form.elements.namedItem(name) as HTMLInputElement | null
      if (el && val !== undefined) el.value = String(val)
    }
    setInput('name', p.name)
    setInput('portion', p.portion)
    for (const key of nutrients) setInput(key, p[key])
    setNutritionOpen(true)
    setPreview(read(form))
  }

  async function lookupBarcode() {
    if (lookupBusy) return
    setLookupBusy(true)
    setLookupMsg('')
    try {
      const product = await lookupOpenFoodFacts(barcode)
      applyProduct(product)
      setLookupMsg(`Loaded ${product.name} (${product.portion}).`)
    } catch (e) {
      setLookupMsg(e instanceof Error ? e.message : 'Barcode lookup failed.')
    } finally {
      setLookupBusy(false)
    }
  }

  async function save(value?: FoodEntry) {
    if (busy) return
    setBusy(true)
    const ok = await ui.run({
      type: 'realm',
      revision,
      action: value
        ? { op: 'food', value, saveToLibrary: !edit && saveToLibrary }
        : { op: 'removeFood', id: item.id },
    })
    if (ok) finish(value?.date)
    else setBusy(false)
  }

  return (
    <Dialog title={edit ? 'Edit entry' : 'Add entry'} close={() => finish()}>
      <form
        ref={formRef}
        className="stack meal-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!confirm) void save(read(e.currentTarget))
        }}
        onChange={(e) => setPreview(read(e.currentTarget))}
      >
        <div className="options">
          {(['Food', 'Drink'] as const).map((k) => (
            <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'Food' ? <Utensils size={17} /> : <GlassWater size={17} />}
              {k}
            </button>
          ))}
        </div>
        {!edit && (
          <details>
            <summary>
              <ScanBarcode size={16} /> Look up barcode (Open Food Facts · opt-in)
            </summary>
            <div className="stack">
              <small>
                Strictly opt-in online lookup against world.openfoodfacts.org. Nothing is sent
                unless you tap Look up.
              </small>
              <div className="barcode-row">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Enter barcode (e.g. 737628064502)"
                  aria-label="Product barcode"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                />
                <button
                  type="button"
                  className="secondary"
                  disabled={lookupBusy || barcode.trim().length < 8}
                  onClick={() => void lookupBarcode()}
                >
                  {lookupBusy ? 'Looking…' : 'Look up'}
                </button>
              </div>
              {lookupMsg && <small role="status">{lookupMsg}</small>}
            </div>
          </details>
        )}
        <label>
          Item name
          <input
            required
            name="name"
            pattern=".*\S.*"
            maxLength={100}
            placeholder={kind === 'Food' ? 'e.g. Chicken and rice' : 'e.g. Iced tea'}
            defaultValue={item.name}
          />
        </label>
        <div className="dates">
          <label>
            Meal
            <select name="meal" defaultValue={item.meal}>
              {meals.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label>
            Time
            <input type="time" required name="time" defaultValue={item.time} />
          </label>
          <label>
            Date
            <input
              type="date"
              name="date"
              required
              min="1900-01-01"
              max={ui.today}
              defaultValue={item.date}
            />
          </label>
          <label>
            Servings
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              name="servings"
              required
              min="0.01"
              max="10000"
              defaultValue={item.servings}
            />
          </label>
        </div>
        <label>
          Serving size (optional)
          <input
            name="portion"
            maxLength={60}
            defaultValue={item.portion}
            placeholder="e.g. 1 bowl, 8 fl oz or 100 g"
          />
        </label>
        <details open={nutritionOpen} onToggle={(e) => setNutritionOpen(e.currentTarget.open)}>
          <summary>Nutrition & notes (optional)</summary>
          <div className="stack">
            <p>Enter values for one serving. Leave unknown values blank.</p>
            <div className="dates">
              {nutrients.map((key) => (
                <label key={key}>
                  {labels[key]} ({key === 'kcal' ? 'kcal' : 'g'})
                  <input
                    type="number"
                    name={key}
                    min="0"
                    step="any"
                    inputMode="decimal"
                    max="1000000"
                    defaultValue={item[key]}
                    placeholder="—"
                  />
                </label>
              ))}
            </div>
            {nutrients.some((key) => preview[key] !== undefined) && preview.servings > 0 && (
              <div>
                <small>
                  For {preview.servings} {preview.servings === 1 ? 'serving' : 'servings'}
                </small>
                <Totals items={[preview]} />
              </div>
            )}
            <label>
              Notes
              <textarea name="notes" defaultValue={item.notes} maxLength={500} />
            </label>
          </div>
        </details>
        {!edit && (
          <label className="toggle">
            <input
              type="checkbox"
              checked={saveToLibrary}
              onChange={(e) => setSaveToLibrary(e.target.checked)}
            />
            Also save to My Foods for 1-tap logging later
          </label>
        )}
        {confirm ? (
          <div className="stack note">
            <strong>Delete {item.name} from your log?</strong>
            <button type="button" className="danger" disabled={busy} onClick={() => save()}>
              Confirm delete
            </button>
            <button type="button" className="secondary" onClick={() => setConfirm(false)}>
              Keep entry
            </button>
          </div>
        ) : (
          <>
            <button type="submit" className="primary" disabled={busy}>
              {edit ? 'Save changes' : 'Save entry'}
            </button>
            {edit && (
              <button type="button" className="danger" onClick={() => setConfirm(true)}>
                Delete entry
              </button>
            )}
          </>
        )}
      </form>
    </Dialog>
  )
}

function TargetsDialog({ ui, close }: { ui: UI; close: () => void }) {
  const existing = ui.save.realm.nutritionTargets ?? {}
  const metric = ui.p.units === 'Metric'
  const [kcal, setKcal] = useState(existing.kcal ? String(existing.kcal) : '')
  const [protein, setProtein] = useState(existing.protein ? String(existing.protein) : '')
  const [carbs, setCarbs] = useState(existing.carbs ? String(existing.carbs) : '')
  const [fat, setFat] = useState(existing.fat ? String(existing.fat) : '')
  const [water, setWater] = useState(
    existing.waterMl
      ? String(metric ? existing.waterMl : Math.round(existing.waterMl / 29.5735))
      : '',
  )
  const [error, warn] = useState('')
  const num = (v: string, max: number) => {
    if (!v.trim()) return undefined
    const n = Number(v)
    if (!Number.isFinite(n) || n < 0 || n > max) return NaN
    return n > 0 ? n : undefined
  }
  return (
    <Dialog title="Optional daily targets" close={close}>
      <div className="stack">
        <p>
          Personal visual reference bars only. Nutrition and hydration targets never award XP or
          trigger penalties.
        </p>
        <div className="dates">
          <label>
            Calories (kcal)
            <input type="number" min="0" value={kcal} onChange={(e) => setKcal(e.target.value)} />
          </label>
          <label>
            Protein (g)
            <input
              type="number"
              min="0"
              value={protein}
              onChange={(e) => setProtein(e.target.value)}
            />
          </label>
          <label>
            Carbs (g)
            <input type="number" min="0" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
          </label>
          <label>
            Fat (g)
            <input type="number" min="0" value={fat} onChange={(e) => setFat(e.target.value)} />
          </label>
        </div>
        <label>
          Daily water ({metric ? 'ml' : 'fl oz'})
          <input
            type="number"
            min="0"
            value={water}
            placeholder={metric ? 'e.g. 2500' : 'e.g. 80'}
            onChange={(e) => setWater(e.target.value)}
          />
        </label>
        {error && (
          <p className="loss" role="alert">
            {error}
          </p>
        )}
        <button
          className="primary"
          onClick={async () => {
            warn('')
            const k = num(kcal, 100000)
            const p = num(protein, 100000)
            const c = num(carbs, 100000)
            const f = num(fat, 100000)
            const wNum = num(water, metric ? 50000 : 1690)
            if ([k, p, c, f, wNum].some((x) => x !== undefined && Number.isNaN(x))) {
              warn('Enter valid non-negative numbers within realistic daily limits.')
              return
            }
            const value: NutritionTargets = {
              kcal: k,
              protein: p,
              carbs: c,
              fat: f,
              waterMl: wNum
                ? Math.min(50000, Math.round(metric ? wNum : wNum * 29.5735))
                : undefined,
            }
            if (
              await ui.run({
                type: 'realm',
                revision: ui.save.realm.revision,
                action: { op: 'nutritionTargets', value },
              })
            )
              close()
            else warn('Could not save daily targets. Try again.')
          }}
        >
          Save targets
        </button>
      </div>
    </Dialog>
  )
}

function RecipeDialog({ ui, initial, close }: { ui: UI; initial?: SavedFood; close: () => void }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [kind, setKind] = useState<'Food' | 'Drink'>(initial?.kind ?? 'Food')
  const [portion, setPortion] = useState(initial?.portion ?? '1 serving')
  const [yieldServings, setYield] = useState(String(initial?.yieldServings ?? 1))
  const [isRecipe, setIsRecipe] = useState(!!initial?.ingredients?.length)
  type DraftIngredient = RecipeIngredient & { servingsText: string }
  const [ingredients, setIngredients] = useState<DraftIngredient[]>(
    initial?.ingredients?.length
      ? initial.ingredients.map((x) => ({ ...x, servingsText: String(x.servings) }))
      : [{ name: '', servings: 1, servingsText: '1' }],
  )
  const [macros, setMacros] = useState<Record<string, string>>({
    kcal: initial?.kcal !== undefined ? String(initial.kcal) : '',
    protein: initial?.protein !== undefined ? String(initial.protein) : '',
    carbs: initial?.carbs !== undefined ? String(initial.carbs) : '',
    fat: initial?.fat !== undefined ? String(initial.fat) : '',
  })
  const [error, warn] = useState('')

  const parsedIngredients = (list: DraftIngredient[]): RecipeIngredient[] =>
    list
      .map(({ servingsText, ...rest }) => {
        const parsed = Number(servingsText)
        return {
          ...rest,
          name: rest.name.trim(),
          servings: Number.isFinite(parsed) && parsed >= 0.01 ? Math.min(1000, parsed) : 0,
        }
      })
      .filter((ing) => ing.name && ing.servings >= 0.01)

  const computed = isRecipe
    ? recipePerServing(parsedIngredients(ingredients), Number(yieldServings) || 1)
    : undefined

  async function save() {
    warn('')
    const cleanName = name.trim()
    if (!cleanName) {
      warn('Give your saved food or recipe a name.')
      return
    }
    const base: SavedFood = {
      id: initial?.id ?? crypto.randomUUID(),
      name: cleanName,
      kind,
      portion: portion.trim(),
    }
    if (isRecipe) {
      const validIngs = parsedIngredients(ingredients)
      if (!validIngs.length) {
        warn('Add at least one named ingredient with a valid serving count.')
        return
      }
      base.yieldServings = Math.max(0.01, Math.min(1000, Number(yieldServings) || 1))
      base.ingredients = validIngs
    } else {
      for (const k of nutrients) {
        const raw = macros[k]?.trim()
        if (raw) {
          const n = Number(raw)
          if (Number.isFinite(n) && n >= 0) base[k] = n
        }
      }
    }
    if (
      await ui.run({
        type: 'realm',
        revision: ui.save.realm.revision,
        action: { op: 'savedFood', value: base },
      })
    )
      close()
    else warn('Check your food or recipe values.')
  }

  return (
    <Dialog title={initial ? 'Edit saved food' : 'New saved food / recipe'} close={close}>
      <div className="stack">
        <div className="options">
          {(['Food', 'Drink'] as const).map((k) => (
            <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k}
            </button>
          ))}
        </div>
        <label>
          Name
          <input
            maxLength={100}
            value={name}
            placeholder="e.g. Protein oats bowl"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Serving size
          <input
            maxLength={60}
            value={portion}
            placeholder="e.g. 1 bowl"
            onChange={(e) => setPortion(e.target.value)}
          />
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={isRecipe}
            onChange={(e) => setIsRecipe(e.target.checked)}
          />
          Multi-ingredient recipe (auto-calculate macros per serving)
        </label>
        {isRecipe ? (
          <div className="stack">
            <label>
              Recipe yields how many servings?
              <input
                type="number"
                min="0.1"
                step="0.5"
                value={yieldServings}
                onChange={(e) => setYield(e.target.value)}
              />
            </label>
            {ingredients.map((ing, idx) => (
              <div key={idx} className="recipe-ing">
                <div className="between">
                  <small>Ingredient {idx + 1}</small>
                  {ingredients.length > 1 && (
                    <button
                      type="button"
                      className="icon"
                      aria-label={'Remove ingredient ' + (idx + 1)}
                      onClick={() => setIngredients(ingredients.filter((_, k) => k !== idx))}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
                <div className="dates">
                  <input
                    placeholder="Ingredient name"
                    value={ing.name}
                    onChange={(e) =>
                      setIngredients(
                        ingredients.map((x, k) => (k === idx ? { ...x, name: e.target.value } : x)),
                      )
                    }
                  />
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    inputMode="decimal"
                    placeholder="Servings"
                    aria-label={'Ingredient ' + (idx + 1) + ' servings'}
                    value={ing.servingsText}
                    onChange={(e) => {
                      const text = e.target.value
                      const parsed = Number(text)
                      setIngredients(
                        ingredients.map((x, k) =>
                          k === idx
                            ? {
                                ...x,
                                servingsText: text,
                                servings:
                                  Number.isFinite(parsed) && parsed > 0 ? parsed : x.servings,
                              }
                            : x,
                        ),
                      )
                    }}
                  />
                </div>
                <div className="dates">
                  {nutrients.map((key) => (
                    <input
                      key={key}
                      type="number"
                      min="0"
                      step="any"
                      placeholder={labels[key]}
                      aria-label={`Ingredient ${idx + 1} ${labels[key]}`}
                      value={ing[key] ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value.trim()
                        setIngredients(
                          ingredients.map((x, k) => {
                            if (k !== idx) return x
                            const copy = { ...x }
                            if (raw) copy[key] = Math.max(0, Number(raw) || 0)
                            else delete copy[key]
                            return copy
                          }),
                        )
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
            <button
              type="button"
              className="secondary"
              onClick={() =>
                setIngredients([...ingredients, { name: '', servings: 1, servingsText: '1' }])
              }
            >
              <Plus size={16} /> Add ingredient
            </button>
            {computed && Object.keys(computed).length > 0 && (
              <small className="gold">
                Per serving: {computed.kcal ?? '-'} kcal · P {computed.protein ?? '-'}g · C{' '}
                {computed.carbs ?? '-'}g · F {computed.fat ?? '-'}g
              </small>
            )}
          </div>
        ) : (
          <div className="dates">
            {nutrients.map((key) => (
              <label key={key}>
                {labels[key]} ({key === 'kcal' ? 'kcal' : 'g'})
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={macros[key]}
                  onChange={(e) => setMacros({ ...macros, [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
        )}
        {error && (
          <p className="loss" role="alert">
            {error}
          </p>
        )}
        <button className="primary" onClick={() => void save()}>
          Save to My Foods
        </button>
      </div>
    </Dialog>
  )
}

export function FoodLog(ui: UI) {
  const {
    today,
    save: { realm },
  } = ui
  const items = realm.foods ?? []
  const savedFoods = realm.savedFoods ?? []
  const targets = realm.nutritionTargets
  const metric = ui.p.units === 'Metric'
  const [chosen, choose] = useState('')
  const date = chosen && chosen <= today ? chosen : today
  const [view, setView] = useState<'Diary' | 'My Foods' | 'History'>('Diary')
  const [query, search] = useState('')
  const [limit, more] = useState(30)
  const [draft, set] = useState<Draft>()
  const [waterBusy, setWaterBusy] = useState(false)
  const [editingTargets, setEditingTargets] = useState(false)
  const [recipeModal, setRecipeModal] = useState<{ open: boolean; item?: SavedFood }>({
    open: false,
  })
  const entries = foodDay(items, date)
  const waterMl = realm.water?.[date] ?? 0
  const waterStep = metric ? 250 : Math.round(8 * 29.5735)
  const waterLabel = metric
    ? `${waterMl.toLocaleString()} ml`
    : `${Math.round(waterMl / 29.5735)} fl oz`
  const waterGoalLabel = targets?.waterMl
    ? metric
      ? `${targets.waterMl.toLocaleString()} ml`
      : `${Math.round(targets.waterMl / 29.5735)} fl oz`
    : ''

  const matches =
    view === 'History'
      ? items
          .filter((x) =>
            [x.name, x.kind, x.notes, x.meal, x.date, x.portion]
              .join(' ')
              .toLowerCase()
              .includes(query.toLowerCase().trim()),
          )
          .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
      : []

  function select(d: string) {
    if (validDay(d) && d <= today) {
      choose(d === today ? '' : d)
      setView('Diary')
    }
  }
  function start(item: FoodEntry, edit = false) {
    ui.close()
    set({ item, edit, revision: realm.revision })
  }
  async function bumpWater(deltaMl: number) {
    if (waterBusy) return
    setWaterBusy(true)
    try {
      const next = Math.max(0, Math.min(50000, waterMl + deltaMl))
      await ui.run({
        type: 'realm',
        revision: realm.revision,
        action: { op: 'water', date, totalMl: next },
      })
    } finally {
      setWaterBusy(false)
    }
  }
  async function exportFoodCsv() {
    const file = new File([foodToCsv(items)], `LIMITBREAK-food-${today}.csv`, {
      type: 'text/csv',
    })
    await saveBackupFile(file).catch(() => {})
    ui.notify('Exported food CSV')
  }

  function row(x: FoodEntry) {
    const Icon = x.kind === 'Food' ? Utensils : GlassWater
    const energy = summary([x])[0].value
    return (
      <div className="meal-row" key={x.id}>
        <button className="grow" aria-label={'Edit ' + x.name} onClick={() => start(x, true)}>
          <Icon size={18} />
          <span className="grow">
            <small>
              {view === 'History' ? when(x.date) + ' · ' + x.meal + ' · ' : ''}
              {x.time}
            </small>
            <strong>{x.name}</strong>
            <small>
              {x.servings}
              {x.portion ? ' × ' + x.portion : x.servings === 1 ? ' serving' : ' servings'}
              {energy === undefined ? '' : ' · ' + energy + ' kcal'}
            </small>
          </span>
        </button>
        <button
          className="icon"
          aria-label={'Repeat ' + x.name}
          onClick={() => start(create(view === 'History' ? today : date, x))}
        >
          <Copy size={18} />
        </button>
      </div>
    )
  }

  return (
    <>
      <Intro
        title="Food log"
        action={
          <button
            className="primary"
            onClick={() => start(create(view === 'History' ? today : date))}
          >
            <Plus size={19} />
            Add entry
          </button>
        }
      />
      <DailyNutrition ui={ui} />
      <div className="split meal-log">
        <section className="stack panel">
          <div className="options">
            <button aria-pressed={view === 'Diary'} onClick={() => setView('Diary')}>
              <BookOpen size={17} />
              Diary
            </button>
            <button aria-pressed={view === 'My Foods'} onClick={() => setView('My Foods')}>
              <ChefHat size={17} />
              My Foods
            </button>
            <button aria-pressed={view === 'History'} onClick={() => setView('History')}>
              <History size={17} />
              History
            </button>
          </div>
          {view === 'History' ? (
            <div className="stack">
              <div className="between">
                <input
                  type="search"
                  placeholder="Search meals, drinks or notes"
                  aria-label="Search food history"
                  value={query}
                  onChange={(e) => {
                    search(e.target.value)
                    more(30)
                  }}
                />
                <button
                  className="textbtn"
                  disabled={!items.length}
                  onClick={() => void exportFoodCsv()}
                >
                  <Download size={15} />
                  CSV
                </button>
              </div>
              <small className="meal-hint">
                {matches.length
                  ? 'Tap an entry to edit it or copy it to today.'
                  : items.length
                    ? 'No matching entries.'
                    : 'Your meals and drinks will appear here.'}
              </small>
              {matches.slice(0, limit).map(row)}
              {matches.length > limit && (
                <button className="secondary wide" onClick={() => more(limit + 30)}>
                  Show more
                </button>
              )}
            </div>
          ) : view === 'My Foods' ? (
            <div className="stack">
              <div className="between">
                <small>Reusable foods & multi-ingredient recipes ({savedFoods.length})</small>
                <button className="textbtn" onClick={() => setRecipeModal({ open: true })}>
                  <Plus size={16} /> New food / recipe
                </button>
              </div>
              {!savedFoods.length ? (
                <div className="meal-empty">
                  <ChefHat size={26} />
                  <h3>No saved foods yet</h3>
                  <p>Save frequent meals or build a multi-ingredient recipe for 1-tap logging.</p>
                </div>
              ) : (
                savedFoods.map((sf) => (
                  <div className="meal-row" key={sf.id}>
                    <button
                      className="grow"
                      onClick={() => setRecipeModal({ open: true, item: sf })}
                    >
                      <span className="grow">
                        <strong>{sf.name}</strong>
                        <small>
                          {sf.portion || '1 serving'}
                          {sf.ingredients?.length ? ` · ${sf.ingredients.length} ingredients` : ''}
                          {sf.kcal !== undefined ? ` · ${sf.kcal} kcal` : ''}
                          {sf.protein !== undefined ? ` · ${sf.protein}g P` : ''}
                        </small>
                      </span>
                    </button>
                    <button
                      className="secondary"
                      aria-label={'Log ' + sf.name}
                      onClick={() =>
                        start(
                          create(date, {
                            name: sf.name,
                            kind: sf.kind,
                            portion: sf.portion,
                            kcal: sf.kcal,
                            protein: sf.protein,
                            carbs: sf.carbs,
                            fat: sf.fat,
                            notes: sf.notes ?? '',
                          }),
                        )
                      }
                    >
                      Log
                    </button>
                    <button
                      className="icon"
                      aria-label={'Delete saved ' + sf.name}
                      onClick={() =>
                        void ui.run({
                          type: 'realm',
                          revision: realm.revision,
                          action: { op: 'removeSavedFood', id: sf.id },
                        })
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : (
            <>
              <div className="between meal-date">
                <button
                  className="icon"
                  aria-label="Previous day"
                  disabled={date === '1900-01-01'}
                  onClick={() => select(shift(date, -1))}
                >
                  <ChevronLeft />
                </button>
                <input
                  type="date"
                  aria-label="Diary date"
                  value={date}
                  min="1900-01-01"
                  max={today}
                  onChange={(e) => select(e.target.value)}
                />
                <button
                  className="icon"
                  aria-label="Next day"
                  disabled={date >= today}
                  onClick={() => select(shift(date, 1))}
                >
                  <ChevronRight />
                </button>
              </div>
              {date !== today && (
                <button className="textbtn" onClick={() => select(today)}>
                  Back to today
                </button>
              )}
              {!entries.length ? (
                <div className="meal-empty">
                  <Utensils size={26} />
                  <h3>No entries {date === today ? 'today' : 'for this day'}</h3>
                  <p>
                    Add a meal or drink
                    {savedFoods.length
                      ? ', tap My Foods for saved recipes'
                      : items.length
                        ? ', or open History to repeat an item'
                        : ''}
                    .
                  </p>
                </div>
              ) : (
                meals.map((meal) => {
                  const group = entries.filter((x) => x.meal === meal)
                  return group.length ? (
                    <div key={meal}>
                      <div className="between">
                        <h2>{meal}</h2>
                        <small>
                          {group.length} {group.length === 1 ? 'item' : 'items'}
                        </small>
                      </div>
                      {group.map(row)}
                    </div>
                  ) : null
                })
              )}
            </>
          )}
        </section>
        <aside className="stack">
          <section className="panel stack meal-summary">
            <div className="between">
              <span className="eyebrow">
                {date === today ? 'Today' : when(date)} · {entries.length}{' '}
                {entries.length === 1 ? 'entry' : 'entries'}
              </span>
              <button className="textbtn" onClick={() => setEditingTargets(true)}>
                <Target size={15} />
                Targets
              </button>
            </div>
            <h2>Daily totals</h2>
            <Totals items={entries} targets={targets} />
            <small>
              Totals use the label values you enter per serving. Targets are optional and never
              affect XP.
            </small>
          </section>
          <section className="panel stack water-card">
            <div className="between">
              <span className="eyebrow">
                <Droplets size={15} /> Hydration
              </span>
              {waterGoalLabel && <small>Goal {waterGoalLabel}</small>}
            </div>
            <div className="between">
              <b>{waterLabel}</b>
              <div className="choices">
                <button
                  className="secondary"
                  aria-label="Subtract water"
                  disabled={waterBusy || waterMl <= 0}
                  onClick={() => void bumpWater(-waterStep)}
                >
                  -{metric ? '250 ml' : '8 oz'}
                </button>
                <button
                  className="secondary"
                  aria-label="Add one cup of water"
                  disabled={waterBusy}
                  onClick={() => void bumpWater(waterStep)}
                >
                  +{metric ? '250 ml' : '8 oz'}
                </button>
                <button
                  className="secondary"
                  aria-label="Add bottle of water"
                  disabled={waterBusy}
                  onClick={() => void bumpWater(waterStep * 2)}
                >
                  +{metric ? '500 ml' : '16 oz'}
                </button>
              </div>
            </div>
            {targets?.waterMl ? (
              <div className="water-bar">
                <span style={{ width: `${Math.min(100, (waterMl / targets.waterMl) * 100)}%` }} />
              </div>
            ) : null}
          </section>
        </aside>
      </div>
      {draft && (
        <Editor
          ui={ui}
          draft={draft}
          finish={(d) => {
            set(undefined)
            ui.close()
            if (d) select(d)
          }}
        />
      )}
      {editingTargets && <TargetsDialog ui={ui} close={() => setEditingTargets(false)} />}
      {recipeModal.open && (
        <RecipeDialog
          ui={ui}
          initial={recipeModal.item}
          close={() => setRecipeModal({ open: false })}
        />
      )}
    </>
  )
}
