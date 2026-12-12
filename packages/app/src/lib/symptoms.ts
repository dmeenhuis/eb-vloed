import { i18n } from '../i18n'
import type { Settings } from './types'

export interface SymptomDef {
  id: string
  label: string
  category: string
}

/** In display order. Labels: `symptomCategories.<id>` in the locale files. */
export const SYMPTOM_CATEGORIES = ['opvliegers', 'stemming', 'slaap', 'hoofd', 'zintuigen', 'spieren', 'maag', 'huid', 'urogenitaal', 'lichaam', 'aandoeningen', 'eigen'] as const

/**
 * Symptom ids per category, in display order. Labels: `symptoms.<id>` in the locale files.
 * Ids are stored in the user's data: never change or remove them (the Dutch-derived ids come from the first version).
 */
const CATALOG: Record<string, string[]> = {
  opvliegers: ['opvliegers', 'nachtzweten', 'hartkloppingen', 'onregelmatige-hartslag'],
  stemming: [
    'angst',
    'brainfog',
    'concentratieproblemen',
    'depressieve-gevoelens',
    'geheugenproblemen',
    'mentale-problemen-en-stemmingswisselingen',
    'neerslachtigheid',
    'prikkelbaarheid',
    'stemmingswisselingen',
  ],
  slaap: ['slaapstoornissen', 'vermoeidheid'],
  hoofd: [
    'hoofdpijn',
    'migraine',
    'duizeligheid',
    'vertigo',
    'benigne-positieduizeligheid',
    'gevoel-van-elektrische-schok',
    'tintelingen-in-vingers-en-tenen',
    'kriebels-onder-de-huid',
  ],
  zintuigen: ['droge-of-jeukende-ogen', 'jeukende-ogen', 'jeukende-oren', 'tinnitus', 'droge-mond', 'mondbranden', 'tandproblemen'],
  spieren: ['spierpijn', 'gewrichtspijn-artralgie', 'kaakgewrichtsklachten', 'frozen-shoulder', 'lage-rugpijn'],
  maag: ['darmklachten', 'opgeblazen-gevoel', 'oprispingen', 'brandend-maagzuur', 'gastro-oesofageale-reflux', 'misselijkheid'],
  huid: [
    'acne',
    'droge-huid',
    'jeukende-huid',
    'dunner-wordende-huid',
    'huidveranderingen',
    'eczeem',
    'rimpels',
    'broze-nagels',
    'dunner-wordend-hoofd-haar',
    'ongewenste-haargroei',
    'lichaamsgeur',
    'door-androgenen-veroorzaakte-klachten',
  ],
  urogenitaal: [
    'vaginale-droogte',
    'pijn-bij-het-vrijen',
    'verminderd-libido',
    'seksuele-problemen',
    'urineverlies',
    'incontinentie',
    'urineweginfecties',
    'urogenitale-klachten',
  ],
  lichaam: [
    'buikkrampen',
    'ovulatiepijn',
    'pijnlijke-borsten',
    'trek-in-eten',
    'veranderingen-in-de-menstruatiecyclus',
    'gewichtstoename',
    'veranderingen-in-je-figuur',
  ],
  aandoeningen: [
    'artritis',
    'astma',
    'auto-immuunziekten-nieuwe-of-een-verergering',
    'chronischevermoeidheidssyndroom',
    'darmkanker',
    'fibromyalgie',
    'insulineresistentie',
    'leververvetting-niet-alcoholisch',
    'nierstenen',
    'osteoporose',
    'prikkelbaredarmsyndroom',
    'sarcopenie-verminderde-spiermassa-en-kracht',
    'slaapapneu',
    'verhoogde-cholesterol-verhoogde-triglyceriden',
  ],
}

/** Lowercase, accents removed: for ids and for searching. */
export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

export const slugify = (s: string) =>
  normalize(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export interface CatalogSymptom {
  id: string
  category: string
}

export const SYMPTOM_CATALOG: CatalogSymptom[] = Object.entries(CATALOG).flatMap(([category, ids]) => ids.map((id) => ({ id, category })))

/** The columns of the original spreadsheet: the defaults of the first version. */
export const LEGACY_SYMPTOMS = ['hoofdpijn', 'duizeligheid', 'spierpijn', 'opvliegers', 'nachtzweten', 'darmklachten']

/** Offered during the introduction; the first ones are selected by default. */
export const SUGGESTED_SYMPTOMS = [
  'opvliegers',
  'nachtzweten',
  'slaapstoornissen',
  'stemmingswisselingen',
  'hoofdpijn',
  'vermoeidheid',
  'prikkelbaarheid',
  'angst',
  'brainfog',
  'spierpijn',
  'pijnlijke-borsten',
  'opgeblazen-gevoel',
  'buikkrampen',
  'verminderd-libido',
]
export const DEFAULT_SYMPTOMS = SUGGESTED_SYMPTOMS.slice(0, 5)

const catalogIds = new Set(SYMPTOM_CATALOG.map((s) => s.id))

/** Labels of the catalog in the current language, by id. */
const catalogLabels = () => i18n.t('symptoms', { returnObjects: true }) as Record<string, string>

export const categoryLabel = (id: string) => i18n.t('symptomCategories', { returnObjects: true })[id as (typeof SYMPTOM_CATEGORIES)[number]] ?? id
export const categoryHint = (id: string): string | undefined => (id === 'aandoeningen' ? i18n.t('symptomCategoryHints.aandoeningen') : undefined)

/** Catalog and custom symptoms, labelled in the current language. */
export function allSymptoms(settings: Pick<Settings, 'customSymptoms'>): SymptomDef[] {
  const labels = catalogLabels()
  return [...settings.customSymptoms.map((c) => ({ ...c, category: 'eigen' })), ...SYMPTOM_CATALOG.map((s) => ({ ...s, label: labels[s.id] ?? s.id }))]
}

export function symptomLabel(id: string, settings: Pick<Settings, 'customSymptoms'>): string {
  if (catalogIds.has(id)) return catalogLabels()[id] ?? id
  return settings.customSymptoms.find((c) => c.id === id)?.label ?? id.replace(/^eigen-/, '').replace(/-/g, ' ')
}
