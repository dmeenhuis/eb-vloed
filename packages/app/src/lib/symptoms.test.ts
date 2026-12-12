import { describe, expect, it } from 'vitest'
import { setLanguage } from '../i18n'
import en from '../locales/en.json'
import nl from '../locales/nl.json'
import { DEFAULT_SETTINGS } from './fields'
import { getMetrics, reportedSymptoms } from './metrics'
import { allSymptoms, DEFAULT_SYMPTOMS, LEGACY_SYMPTOMS, normalize, SUGGESTED_SYMPTOMS, SYMPTOM_CATALOG, SYMPTOM_CATEGORIES, symptomLabel } from './symptoms'
import type { DayEntry } from './types'

// The list of peri-/menopause symptoms this catalog is based on.
const SOURCE_LIST = `Acne
Angst
Artralgie (gewrichtspijn)
Artritis
Astma
Auto-immuunziekten (nieuwe of een verergering)
Benigne positieduizeligheid
Brainfog
Brandend maagzuur
Broze nagels
Chronischevermoeidheids-syndroom
Concentratieproblemen
Darmkanker
Depressieve gevoelens
Door androgenen veroorzaakte klachten
Droge huid
Droge mond
Droge of jeukende ogen
Duizeligheid
Dunner wordend (hoofd)haar
Dunner wordende huid
Eczeem
Fibromyalgie
Frozen shoulder
Gastro-oesofageale reflux
Geheugenproblemen
Gevoel van elektrische schok
Gewichtstoename
Gewrichtspijn
Hartkloppingen
Hoofdpijn
Huidveranderingen
Incontinentie
Insulineresistentie
Jeukende huid
Jeukende ogen
Jeukende oren
Kaakgewrichtsklachten
Kriebels onder de huid
Leververvetting
Lichaamsgeur
Maag-darmklachten
Mentale problemen en stemmingswisselingen
Migraine
Mondbranden
Nachtelijk zweten
Neerslachtigheid
Nierstenen
Niet-alcoholische leververvetting
Ongewenste haargroei
Onregelmatige hartslag
Opgeblazen gevoel
Oprispingen
Opvliegers
Osteoporose
Pijn bij het vrijen
Pijnlijke borsten
Prikkelbaarheid
Prikkelbaredarmsyndroom
Reflux, gastro-oesofageale
Rimpels
Sarcopenie (verminderde spiermassa en -kracht)
Seksuele problemen
Slaapapneu
Slaapstoornissen
Spier- en gewrichtsklachten
Spiermassa, verlies aan
Stemmingswisselingen
Tandproblemen
Tinnitus
Tintelingen in vingers en tenen
Urineverlies
Urineweginfecties
Urogenitale klachten
Vaginale droogte
Veranderingen in de menstruatiecyclus
Veranderingen in je figuur
Verhoogde cholesterol/verhoogde triglyceriden
Verminderd libido
Vermoeidheid
Vertigo`.split('\n')

// Synonyms in the source list that were merged into a single catalog item.
const MERGED: Record<string, string> = {
  'Artralgie (gewrichtspijn)': 'Gewrichtspijn (artralgie)',
  Gewrichtspijn: 'Gewrichtspijn (artralgie)',
  'Chronischevermoeidheids-syndroom': 'Chronischevermoeidheidssyndroom',
  Leververvetting: 'Leververvetting (niet-alcoholisch)',
  'Niet-alcoholische leververvetting': 'Leververvetting (niet-alcoholisch)',
  'Reflux, gastro-oesofageale': 'Gastro-oesofageale reflux',
  'Spiermassa, verlies aan': 'Sarcopenie (verminderde spiermassa en -kracht)',
}

// Ids of the first version (stored in the user's data). They must stay in the catalog, unchanged.
const FIRST_VERSION_IDS = [
  'opvliegers', 'nachtzweten', 'hartkloppingen', 'onregelmatige-hartslag', 'angst',
  'brainfog', 'concentratieproblemen', 'depressieve-gevoelens', 'geheugenproblemen', 'mentale-problemen-en-stemmingswisselingen',
  'neerslachtigheid', 'prikkelbaarheid', 'stemmingswisselingen', 'slaapstoornissen', 'vermoeidheid',
  'hoofdpijn', 'migraine', 'duizeligheid', 'vertigo', 'benigne-positieduizeligheid',
  'gevoel-van-elektrische-schok', 'tintelingen-in-vingers-en-tenen', 'kriebels-onder-de-huid', 'droge-of-jeukende-ogen', 'jeukende-ogen',
  'jeukende-oren', 'tinnitus', 'droge-mond', 'mondbranden', 'tandproblemen',
  'spierpijn', 'gewrichtspijn-artralgie', 'kaakgewrichtsklachten', 'frozen-shoulder', 'darmklachten',
  'opgeblazen-gevoel', 'oprispingen', 'brandend-maagzuur', 'gastro-oesofageale-reflux', 'acne',
  'droge-huid', 'jeukende-huid', 'dunner-wordende-huid', 'huidveranderingen', 'eczeem',
  'rimpels', 'broze-nagels', 'dunner-wordend-hoofd-haar', 'ongewenste-haargroei', 'lichaamsgeur',
  'door-androgenen-veroorzaakte-klachten', 'vaginale-droogte', 'pijn-bij-het-vrijen', 'verminderd-libido', 'seksuele-problemen',
  'urineverlies', 'incontinentie', 'urineweginfecties', 'urogenitale-klachten', 'pijnlijke-borsten',
  'veranderingen-in-de-menstruatiecyclus', 'gewichtstoename', 'veranderingen-in-je-figuur', 'artritis', 'astma',
  'auto-immuunziekten-nieuwe-of-een-verergering', 'chronischevermoeidheidssyndroom', 'darmkanker', 'fibromyalgie', 'insulineresistentie',
  'leververvetting-niet-alcoholisch', 'nierstenen', 'osteoporose', 'prikkelbaredarmsyndroom', 'sarcopenie-verminderde-spiermassa-en-kracht',
  'slaapapneu', 'verhoogde-cholesterol-verhoogde-triglyceriden',
]

const labels = (file: { symptoms: Record<string, string> }) => SYMPTOM_CATALOG.map((s) => file.symptoms[s.id])

describe('symptom catalog', () => {
  it('covers every symptom of the source list', () => {
    const dutch = new Set(labels(nl))
    const missing = SOURCE_LIST.filter((item) => !dutch.has(MERGED[item] ?? item))
    expect(missing).toEqual([])
  })

  it('has a label for every symptom and category in every language, and nothing more', () => {
    for (const file of [nl, en]) {
      expect(Object.keys(file.symptoms).sort()).toEqual(SYMPTOM_CATALOG.map((s) => s.id).sort())
      expect(Object.keys(file.symptomCategories)).toEqual([...SYMPTOM_CATEGORIES])
    }
  })

  it('keeps every id of the first version', () => {
    const ids = new Set(SYMPTOM_CATALOG.map((s) => s.id))
    expect(FIRST_VERSION_IDS.filter((id) => !ids.has(id))).toEqual([])
  })

  it('has unique ids and labels (in both languages) and only known categories', () => {
    const ids = SYMPTOM_CATALOG.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(labels(nl).map(normalize)).size).toBe(ids.length)
    expect(new Set(labels(en).map(normalize)).size).toBe(ids.length)
    const categories = new Set<string>(SYMPTOM_CATEGORIES)
    expect(SYMPTOM_CATALOG.every((s) => categories.has(s.category))).toBe(true)
  })

  it('keeps the ids of the original spreadsheet columns, so existing data stays linked', () => {
    for (const id of LEGACY_SYMPTOMS) expect(SYMPTOM_CATALOG.some((s) => s.id === id)).toBe(true)
  })

  it('only suggests symptoms from the catalog', () => {
    for (const id of [...SUGGESTED_SYMPTOMS, ...DEFAULT_SYMPTOMS]) expect(SYMPTOM_CATALOG.some((s) => s.id === id), id).toBe(true)
  })

  it('labels symptoms in the current language; custom symptoms as entered', () => {
    const settings = { ...DEFAULT_SETTINGS, customSymptoms: [{ id: 'eigen-rugpijn', label: 'Rugpijn' }] }
    setLanguage('en')
    try {
      expect(symptomLabel('opvliegers', settings)).toBe('Hot flushes')
      expect(symptomLabel('eigen-rugpijn', settings)).toBe('Rugpijn')
      expect(allSymptoms(settings).find((s) => s.id === 'nachtzweten')?.label).toBe('Night sweats')
    } finally {
      setLanguage('nl')
    }
    expect(symptomLabel('opvliegers', settings)).toBe('Opvliegers')
  })

  it('labels custom and unknown symptoms', () => {
    const settings = { ...DEFAULT_SETTINGS, customSymptoms: [{ id: 'eigen-rugpijn', label: 'Rugpijn' }] }
    expect(symptomLabel('eigen-rugpijn', settings)).toBe('Rugpijn')
    expect(symptomLabel('hoofdpijn', settings)).toBe('Hoofdpijn')
    expect(symptomLabel('eigen-verdwenen-klacht', settings)).toBe('verdwenen klacht')
  })
})

describe('reported symptoms', () => {
  it('lists tracked symptoms first, then untracked ones that have data', () => {
    const settings = { ...DEFAULT_SETTINGS, symptoms: ['migraine', 'hoofdpijn'], trackWeight: true }
    const entries = new Map<string, DayEntry>([
      ['2026-11-20', { date: '2026-11-20', updatedAt: 0, symptoms: { opvliegers: 2, hoofdpijn: 1 } }],
    ])
    expect(reportedSymptoms(settings, entries)).toEqual(['migraine', 'hoofdpijn', 'opvliegers'])
    expect(getMetrics(settings, entries).map((m) => m.id)).toEqual(['energie', 'stemming', 'slaap', 'migraine', 'hoofdpijn', 'opvliegers', 'gewicht'])
  })
})
