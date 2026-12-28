export const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const
export const nutrients = ['kcal', 'protein', 'carbs', 'fat'] as const
export type Nutrient = (typeof nutrients)[number]
export type FoodEntry = {
  id: string
  name: string
  kind: 'Food' | 'Drink'
  meal: (typeof meals)[number]
  date: string
  time: string
  portion: string
  servings: number
  notes: string
} & Partial<Record<Nutrient, number>>

export type RecipeIngredient = {
  name: string
  servings: number
  portion?: string
} & Partial<Record<Nutrient, number>>

export type SavedFood = {
  id: string
  name: string
  kind: 'Food' | 'Drink'
  portion: string
  yieldServings?: number
  ingredients?: RecipeIngredient[]
  notes?: string
} & Partial<Record<Nutrient, number>>

export type NutritionTargets = {
  kcal?: number
  protein?: number
  carbs?: number
  fat?: number
  waterMl?: number
}

// Missing label values are unknown. A label reporting zero is a known value.
export function summary(entries: FoodEntry[]) {
  return nutrients.map((key) => {
    let count = 0,
      total = 0
    for (const item of entries) {
      const n = item[key]
      if (n !== undefined) {
        total += n * item.servings
        count++
      }
    }
    return { key, count, value: count ? Math.round(total * 100) / 100 : undefined }
  })
}

export function recipePerServing(
  ingredients: RecipeIngredient[],
  yieldServings = 1,
): Partial<Record<Nutrient, number>> {
  const divisor = Number.isFinite(yieldServings) && yieldServings > 0 ? yieldServings : 1
  const out: Partial<Record<Nutrient, number>> = {}
  for (const key of nutrients) {
    let count = 0
    let total = 0
    for (const item of ingredients) {
      const val = item[key]
      if (val !== undefined && Number.isFinite(val)) {
        total += val * item.servings
        count++
      }
    }
    if (count > 0) out[key] = Math.round((total / divisor) * 100) / 100
  }
  return out
}

export function foodDay(entries: FoodEntry[], date: string) {
  return entries.filter((e) => e.date === date).sort((a, b) => a.time.localeCompare(b.time))
}

export type BarcodeProduct = {
  barcode: string
  name: string
  portion: string
  kcal?: number
  protein?: number
  carbs?: number
  fat?: number
}

export async function lookupOpenFoodFacts(
  rawBarcode: string,
  fetchImpl: typeof fetch = fetch,
): Promise<BarcodeProduct> {
  const barcode = rawBarcode.replace(/\s+/g, '')
  if (!/^\d{8,14}$/.test(barcode)) {
    throw Error('Enter an 8 to 14 digit product barcode.')
  }
  const url = `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,serving_size,nutriments`
  const controller = typeof AbortController === 'function' ? new AbortController() : undefined
  const timer = controller ? setTimeout(() => controller.abort(), 10000) : undefined
  let res: Response
  try {
    res = await fetchImpl(url, {
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    })
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw Error('Open Food Facts request timed out. Try again.')
    }
    throw Error('Open Food Facts lookup failed. Check your connection.')
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
  if (!res.ok) throw Error('Open Food Facts lookup failed. Check your connection.')
  const data = (await res.json()) as {
    status?: number
    product?: {
      product_name?: string
      serving_size?: string
      nutriments?: Record<string, unknown>
    }
  }
  if (!data.product || data.status === 0) {
    throw Error('Product not found in Open Food Facts.')
  }
  const n = data.product.nutriments ?? {}
  const parseNum = (raw: unknown): number | undefined => {
    if (raw === undefined || raw === null || raw === '') return undefined
    const v = Number(raw)
    return Number.isFinite(v) && v >= 0 && v <= 1000000 ? Math.round(v * 100) / 100 : undefined
  }
  const pick = (servingKey: string, hundredKey: string) => {
    const sv = parseNum(n[servingKey])
    if (sv !== undefined) return { val: sv, perServing: true }
    const hv = parseNum(n[hundredKey])
    if (hv !== undefined) return { val: hv, perServing: false }
    return undefined
  }
  const kcal = pick('energy-kcal_serving', 'energy-kcal_100g')
  const protein = pick('proteins_serving', 'proteins_100g')
  const carbs = pick('carbohydrates_serving', 'carbohydrates_100g')
  const fat = pick('fat_serving', 'fat_100g')
  const usesServing = [kcal, protein, carbs, fat].some((x) => x?.perServing)
  return {
    barcode,
    name: (data.product.product_name || `Product ${barcode}`).trim().slice(0, 100),
    portion: (usesServing && data.product.serving_size ? data.product.serving_size : '100 g')
      .trim()
      .slice(0, 60),
    ...(kcal ? { kcal: kcal.val } : {}),
    ...(protein ? { protein: protein.val } : {}),
    ...(carbs ? { carbs: carbs.val } : {}),
    ...(fat ? { fat: fat.val } : {}),
  }
}
