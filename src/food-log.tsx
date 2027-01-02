import { MacroBars } from './warrior-page.tsx'
import { useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  GlassWater,
  Utensils,
  Copy,
  Plus,
  History,
  BookOpen,
} from 'lucide-react'
import { foodDay, meals, nutrients, summary, type FoodEntry } from './food.ts'
import { DailyNutrition } from './nutrition.tsx'
import { shift } from './engine.ts'
import { validDay } from './missions.ts'
import { Dialog, Intro, type UI } from './ui.tsx'
import './food.css'

const labels = { kcal: 'Calories', protein: 'Protein', carbs: 'Carbs', fat: 'Fat' }
const when = (date: string) =>
  new Date(date + 'T12:00:00').toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
function create(date: string, copy?: FoodEntry): FoodEntry {
  const now = new Date()
  const hour = now.getHours()
  return {
    name: '',
    kind: 'Food',
    meal: hour < 11 ? 'Breakfast' : hour < 15 ? 'Lunch' : hour < 17 ? 'Snack' : 'Dinner',
    servings: 1,
    portion: '',
    ...copy,
    notes: '',
    date,
    time: now.toTimeString().slice(0, 5),
    id: crypto.randomUUID(),
  }
}
function Totals({ items }: { items: FoodEntry[] }) {
  const data = summary(items)
  const partial = data.some((x) => x.count > 0 && x.count < items.length)
  return (
    <div>
      <div className="meal-stats">
        {data.map(({ key, count, value }) => (
          <div key={key}>
            <small>{labels[key]}</small>
            <b>
              {value ?? '—'}
              {count > 0 && count < items.length ? '*' : ''}
            </b>
            <small>{key === 'kcal' ? 'kcal' : 'g'}</small>
          </div>
        ))}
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
  const [kind, setKind] = useState(item.kind)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(item)
  function read(form: HTMLFormElement) {
    const data = new FormData(form)
    const str = (key: string) => String(data.get(key) ?? '').trim()
    const x: FoodEntry = {
      id: item.id,
      kind,
      name: str('name'),
      meal: str('meal') as FoodEntry['meal'],
      date: str('date'),
      time: str('time'),
      servings: Number(str('servings')),
      portion: str('portion'),
      notes: str('notes'),
    }
    for (const key of nutrients) if (str(key)) x[key] = Number(str(key))
    return x
  }
  async function save(value?: FoodEntry) {
    if (busy) return
    setBusy(true)
    if (
      await ui.run({
        type: 'realm',
        revision,
        action: value ? { op: 'food', value } : { op: 'removeFood', id: item.id },
      })
    )
      finish(value?.date)
    else setBusy(false)
  }
  return (
    <Dialog title={edit ? 'Edit entry' : 'Add entry'} close={() => finish()}>
      <form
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
        <details
          open={
            !!ui.save.realm.warrior ||
            nutrients.some((key) => item[key] !== undefined) ||
            !!item.notes
          }
        >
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
                <p>Daily totals after saving</p>
                <MacroBars
                  ui={ui}
                  entries={[
                    ...foodDay(ui.save.realm.foods ?? [], preview.date).filter(
                      (x) => x.id !== preview.id,
                    ),
                    preview,
                  ]}
                  compact
                />
              </div>
            )}
            <label>
              Notes
              <textarea name="notes" defaultValue={item.notes} maxLength={500} />
            </label>
          </div>
        </details>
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
export function FoodLog(ui: UI) {
  const {
    today,
    save: { realm },
  } = ui
  const items = realm.foods ?? []
  const [chosen, choose] = useState(ui.diaryDate ?? '')
  const date = chosen || today
  const [history, show] = useState(false)
  const [query, search] = useState('')
  const [limit, more] = useState(30)
  const [draft, set] = useState<Draft>()
  const entries = foodDay(items, date)
  const recent = new Map<string, FoodEntry>()
  for (const item of items) {
    const key = item.name.trim().toLowerCase()
    if (!recent.has(key)) recent.set(key, item)
    if (recent.size === 6) break
  }
  const matches = history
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
      ui.setDiaryDate?.(d === today ? '' : d)
      choose(d === today ? '' : d)
      show(false)
    }
  }
  function start(item: FoodEntry, edit = false) {
    ui.close()
    set({ item, edit, revision: realm.revision })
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
              {history ? when(x.date) + ' · ' + x.meal + ' · ' : ''}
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
          onClick={() => start(create(history ? today : date, x))}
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
          <button className="primary" onClick={() => start(create(history ? today : date))}>
            <Plus size={19} />
            Add entry
          </button>
        }
      />
      <section className="stack panel">
        <div className="between">
          <h2>{date === today ? 'Today’s goals' : when(date)}</h2>
          <button className="textbtn" onClick={() => ui.go('Warrior')}>
            Warrior tracker
          </button>
        </div>
        <MacroBars ui={ui} entries={entries} />
        {!realm.warrior && <small>Example goals · Open Warrior to import or set your own.</small>}
        {items.length > 0 && !history && (
          <details>
            <summary>Quick add · Recent foods</summary>
            <div className="stack">
              {Array.from(recent.values()).map((x) => (
                <button
                  className="secondary wide"
                  key={x.id}
                  onClick={() => start(create(date, x))}
                >
                  <Plus size={16} />
                  <span style={{ overflowWrap: 'anywhere' }}>{x.name}</span>
                </button>
              ))}
            </div>
          </details>
        )}
      </section>
      <DailyNutrition ui={ui} />
      <div className="split meal-log">
        <section className="stack panel">
          <div className="options">
            <button aria-pressed={!history} onClick={() => show(false)}>
              <BookOpen size={17} />
              Diary
            </button>
            <button aria-pressed={history} onClick={() => show(true)}>
              <History size={17} />
              History
            </button>
          </div>
          {history ? (
            <div>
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
                    Add a meal or drink{items.length ? ', or open History to repeat an item' : ''}.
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
            <span className="eyebrow">
              {date === today ? 'Today' : when(date)} · {entries.length}{' '}
              {entries.length === 1 ? 'entry' : 'entries'}
            </span>
            <h2>Daily totals</h2>
            <Totals items={entries} />
            <small>Totals use the label values you enter per serving. A dash means no data.</small>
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
    </>
  )
}
