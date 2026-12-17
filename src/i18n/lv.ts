/**
 * All user-facing text lives in this file (Latvian).
 * Tone: calm and friendly. No "good" or "bad" food wording, no alarm language.
 * This app never mentions insulin, doses or glucose.
 */

import type { ParseFailure } from '../core/parse'

/**
 * Latvian plural forms.
 *  - zero: numbers ending in 0, and 11–19   (0 grami, 10 grami, 11 grami)
 *  - one:  numbers ending in 1, except 11   (1 grams, 21 grams)
 *  - other: everything else                 (2 grami, 5 grami)
 * The words differ per noun, so each call passes its own three forms.
 */
export function plural(n: number, forms: { zero: string; one: string; other: string }): string {
  const int = Math.abs(Math.trunc(n))
  const last = int % 10
  const lastTwo = int % 100
  if (last === 0 || (lastTwo >= 11 && lastTwo <= 19)) return forms.zero
  if (last === 1) return forms.one
  return forms.other
}

/** Number as Latvian people write it: decimal comma, no trailing zeros. */
export function formatNumber(value: number, maxDecimals = 1): string {
  return new Intl.NumberFormat('lv-LV', {
    maximumFractionDigits: maxDecimals,
    useGrouping: false,
  }).format(value)
}

export const lv = {
  appName: 'Hidrats',

  tabs: {
    scan: 'Skenēt',
    pantry: 'Pieliekamais',
    meal: 'Maltīte',
    saved: 'Saglabātās',
    settings: 'Iestatījumi',
  },

  titles: {
    scan: 'Skenēt',
    pantry: 'Pieliekamais',
    meal: 'Maltīte',
    saved: 'Saglabātās maltītes',
    settings: 'Iestatījumi',
  },

  /** Shown on screens that are not built yet (development only). */
  comingSoon: 'Šī sadaļa vēl tiek gatavota.',

  common: {
    cancel: 'Atcelt',
    save: 'Saglabāt',
    done: 'Gatavs',
    confirm: 'Apstiprināt',
    delete: 'Dzēst',
    close: 'Aizvērt',
  },

  units: {
    gram: { zero: 'gramu', one: 'grams', other: 'grami' },
    millilitre: { zero: 'mililitru', one: 'mililitrs', other: 'mililitri' },
    g: 'g',
    ml: 'ml',
  },

  foodStates: {
    'as-sold': 'Kā pārdod',
    dry: 'Sauss',
    cooked: 'Gatavots',
  },

  mealTypes: {
    breakfast: 'Brokastis',
    lunch: 'Pusdienas',
    dinner: 'Vakariņas',
    snack: 'Uzkoda',
  },

  pantry: {
    searchPlaceholder: 'Meklēt',
    sectionProducts: 'Produkti',
    sectionMeals: 'Maltītes',
    filterLabel: 'Filtrs',
    filterAll: 'Visi',
    filterFavourites: 'Favorīti',
    filterAtHome: 'Mājās',
    empty: 'Pieliekamais ir tukšs.',
    emptyHint: 'Pievienojiet pirmo produktu ar pogu +.',
    noResults: 'Nekas netika atrasts.',
    needsCheck: 'Jāpārbauda',
    addProduct: 'Pievienot produktu',
    markFavourite: 'Atzīmēt kā favorītu',
    unmarkFavourite: 'Noņemt no favorītiem',
    markAtHome: 'Atzīmēt, ka ir mājās',
    unmarkAtHome: 'Atzīmēt, ka nav mājās',
    carbsPer: (carbs: string, unit: 'g' | 'ml') => `${carbs} g ogļh. / 100 ${unit}`,
    carbsMissing: 'Ogļhidrātu vērtība nav ievadīta',
  },

  productForm: {
    newTitle: 'Jauns produkts',
    editTitle: 'Produkts',
    name: 'Nosaukums',
    namePlaceholder: 'piemēram, kartupeļi',
    unit: 'Mērvienība',
    state: 'Stāvoklis',
    carbs: 'Ogļhidrāti',
    carbsUnitSuffix: (unit: 'g' | 'ml') => `g uz 100 ${unit}`,
    carbsPlaceholder: 'piemēram, 12,5',
    carbsHint:
      'Ievadiet vērtību uz 100 g vai 100 ml no iepakojuma vai uzziņas avota. Vērtību uz porciju neizmantojiet.',
    kcal: 'Enerģija (nav obligāta)',
    kcalSuffix: (unit: 'g' | 'ml') => `kcal uz 100 ${unit}`,
    confirm: 'Pieaugušais ir pārbaudījis šo vērtību',
    confirmHint: 'Produktu var izmantot maltītē tikai pēc šīs pārbaudes.',
    confirmNeedsCarbs: 'Lai apstiprinātu, vispirms ievadiet ogļhidrātu daudzumu.',
    favourite: 'Favorīts',
    atHome: 'Pašlaik ir mājās',
    delete: 'Dzēst produktu',
    deleteTitle: 'Dzēst produktu?',
    deleteBody: (name: string) => `„${name}” tiks izdzēsts no pieliekamā.`,
    checkTitle: 'Produkta pārbaude',
    offValue: (n: string, unit: 'g' | 'ml') => `Open Food Facts: ${n} g ogļhidrātu uz 100 ${unit}`,
    offNoCarbs: 'Open Food Facts šim produktam nav ogļhidrātu vērtības. Ievadiet to no iepakojuma.',
    labelCheck:
      'Šis produkts var būt ar ārpus ES marķējumu. Tur ogļhidrāti var ietvert arī šķiedrvielas, bet ES tās nav iekļautas. Salīdziniet ar iepakojumu.',
    offUnitHint: 'Pārbaudiet arī mērvienību (g vai ml) un to, vai vērtība ir uz 100 g vai 100 ml, nevis uz porciju.',
    nameRequired: 'Ievadiet nosaukumu.',
    kcalInvalid: 'Ievadiet skaitli no 0 līdz 900 vai atstājiet tukšu.',
  },

  meal: {
    target: 'Mērķis',
    carbsUnit: 'g ogļhidrātu',
    noTarget: 'Šai maltītei vēl nav mērķa.',
    noTargetHint: 'Ievadiet to iestatījumos pēc diabēta komandas plāna.',
    openSettings: 'Atvērt iestatījumus',
    foods: 'Produkti',
    addFood: 'Pievienot produktu',
    amount: 'Daudzums',
    fillRest: 'Aizpildīt atlikumu',
    fillRestActive: 'Šis produkts aizpilda atlikušos ogļhidrātus.',
    cannotFill: 'Nevar aizpildīt atlikumu: šajā produktā nav ogļhidrātu.',
    remove: 'Noņemt',
    empty: 'Pievienojiet produktus, lai aprēķinātu daudzumus.',
    needAmounts: 'Ievadiet daudzumus, lai redzētu rezultātu.',
    needsCheck: 'Šim produktam jāpārbauda ogļhidrātu vērtība pieliekamajā.',
    weigh: 'Jāsver',
    total: 'Kopā',
    totalCarbs: (n: string) => `${n} g ogļhidrātu`,
    carbsOfFood: (n: string) => `${n} g ogļh.`,
    onTarget: 'Atbilst mērķim.',
    above: (n: string) => `Par ${n} g virs mērķa.`,
    below: (n: string) => `Līdz mērķim vēl ${n} g.`,
    overTarget: (n: string) =>
      `Izvēlētie produkti jau satur par ${n} g ogļhidrātu vairāk nekā mērķis. Samaziniet daudzumus vai noņemiet kādu produktu.`,
    clear: 'Sākt no jauna',
    save: 'Saglabāt maltīti',
    saveTitle: 'Saglabāt maltīti',
    saveName: 'Nosaukums',
    saveNamePlaceholder: 'piemēram, rīsi ar vistu',
    saveHint: 'Saglabā produktus un to daudzumus. Atlikuma daudzumu pārrēķinām katru reizi no mērķa.',
    saved: (name: string) => `Saglabāts: ${name}`,
    picker: {
      title: 'Izvēlēties produktu',
      scan: 'Skenēt svītrkodu',
      needsCheckSection: 'Jāpārbauda pirms lietošanas',
      alreadyAdded: 'Jau pievienots',
      noneAtHome: 'Nav neviena produkta, kas atzīmēts kā „mājās”. To var izdarīt pieliekamajā ar mājas ikonu.',
      noneUsable: 'Nav neviena apstiprināta produkta. Pievienojiet tos pieliekamajā.',
    },
  },

  settings: {
    targetsTitle: 'Ogļhidrātu mērķi',
    targetsFooter:
      'Mērķus ievada ģimene pēc diabēta komandas plāna. Lietotne tos nekad neierosina un nemaina.',
    notSet: 'Nav iestatīts',
    targetValue: (n: string) => `${n} g`,
    editTargetTitle: (meal: string) => `${meal}: mērķis`,
    targetField: 'Ogļhidrāti maltītē',
    targetSuffix: 'g',
    confirmTitle: 'Mainīt mērķi?',
    confirmFirst: (meal: string, next: string) =>
      `${meal}: mērķis būs ${next} g ogļhidrātu. Vai tas atbilst diabēta komandas plānam?`,
    confirmChange: (meal: string, prev: string, next: string) =>
      `${meal}: mērķis mainīsies no ${prev} g uz ${next} g ogļhidrātu. Vai tas atbilst diabēta komandas plānam?`,
    remove: 'Noņemt mērķi',
    removeTitle: 'Noņemt mērķi?',
    removeBody: (meal: string) => `${meal}: mērķis tiks noņemts.`,
  },

  dish: {
    add: 'Pašgatavots ēdiens',
    newTitle: 'Pašgatavots ēdiens',
    editTitle: 'Ēdiens',
    tag: 'pašgatavots',
    intro:
      'Pievienojiet sastāvdaļas ar daudzumiem un nosveriet gatavo ēdienu. Ogļhidrātus uz 100 g aprēķinām no tiem.',
    name: 'Nosaukums',
    namePlaceholder: 'piemēram, plovs',
    ingredients: 'Sastāvdaļas',
    addIngredient: 'Pievienot sastāvdaļu',
    amount: 'Daudzums',
    remove: 'Noņemt',
    cookedWeight: 'Gatavā ēdiena svars',
    cookedHint: 'Nosveriet visu gatavo ēdienu kopā, bez trauka svara.',
    result: (n: string) => `${n} g ogļhidrātu uz 100 g gatavā ēdiena`,
    resultTotal: (n: string) => `Visā ēdienā kopā: ${n} g ogļhidrātu`,
    confirm: 'Pieaugušais ir pārbaudījis šo vērtību',
    confirmHint:
      'Pēc apstiprināšanas ēdienu var izmantot maltītē. Ja kāda sastāvdaļa mainīsies, ēdiens atkal būs jāpārbauda.',
    confirmNeeds: 'Lai apstiprinātu, vispirms jābūt aprēķinātai vērtībai.',
    staleNote:
      'Kāda sastāvdaļa ir mainīta vai izdzēsta. Pārbaudiet sastāvdaļas un atkārtoti apstipriniet ēdienu.',
    missingIngredient: 'Šī sastāvdaļa vairs nav pieejama vai nav pārbaudīta.',
    favourite: 'Favorīts',
    atHome: 'Pašlaik ir mājās',
    delete: 'Dzēst ēdienu',
    deleteTitle: 'Dzēst ēdienu?',
    deleteBody: (name: string) => `„${name}” tiks dzēsts no pieliekamā.`,
    nameRequired: 'Ievadiet nosaukumu.',
    problems: {
      'no-ingredients': 'Pievienojiet vismaz vienu sastāvdaļu.',
      'bad-cooked-weight': 'Ievadiet gatavā ēdiena svaru gramos.',
      'unusable-ingredient': 'Visām sastāvdaļām jābūt pārbaudītām pieliekamajā.',
      'bad-amount': 'Ievadiet katras sastāvdaļas daudzumu.',
      'above-100': 'Uz 100 g nevar būt vairāk par 100 g ogļhidrātu. Pārbaudiet gatavā ēdiena svaru.',
    } as Record<string, string>,
  },

  saved: {
    empty: 'Vēl nav saglabātu maltīšu.',
    emptyHint: 'Izveidojiet maltīti cilnē „Maltīte” un nospiediet „Saglabāt maltīti”.',
    filterAll: 'Visas',
    filterHome: 'Viss mājās',
    allAtHome: 'Viss mājās',
    noneAtHome: 'Nav maltīšu, kurām visi produkti ir mājās.',
    foodCount: (n: number) => (n === 1 ? '1 produkts' : `${n} produkti`),
    fillsRest: 'aizpilda atlikumu',
    open: 'Atvērt maltītē',
    unavailable: (names: string) =>
      `Nevar atvērt: nav pieejami vai nav pārbaudīti šie produkti: ${names}.`,
    replaceTitle: 'Aizstāt pašreizējo maltīti?',
    replaceBody: 'Cilnē „Maltīte” jau ir sākta maltīte. Tā tiks aizstāta.',
    replace: 'Aizstāt',
    delete: 'Dzēst maltīti',
    deleteTitle: 'Dzēst saglabāto maltīti?',
    deleteBody: (name: string) => `„${name}” tiks dzēsta.`,
    recalcNote: 'Daudzumus pārrēķinām pēc maltītes pašreizējā mērķa.',
  },

  data: {
    shareTitle: 'Koplietošana ar ģimeni',
    shareRow: 'Kopīgot produktus un maltītes',
    importRow: 'Importēt no faila',
    shareFooter:
      'Kopīgojiet pārbaudītus produktus un maltītes ar citu ģimenes tālruni. Tur tie parādīsies jau pārbaudīti. Mērķi netiek kopīgoti.',
    shareSheetTitle: 'Ko kopīgot?',
    shareProducts: 'Produkti',
    shareMeals: 'Maltītes',
    shareNone: 'Nav nekā, ko kopīgot. Kopīgot var tikai pārbaudītus produktus.',
    shareNeeds: 'Maltītes komplektā tiek pievienoti arī tajā izmantotie produkti.',
    shareAll: 'Atlasīt visu',
    shareClear: 'Noņemt atlasi',
    shareButton: 'Kopīgot',
    sharedDone: 'Fails nosūtīts.',
    downloadedDone: 'Fails ir lejupielādēts. Atrodiet to lejupielāžu mapē.',
    backupTitle: 'Rezerves kopija',
    backupRow: 'Saglabāt rezerves kopiju',
    restoreRow: 'Atjaunot no rezerves kopijas',
    backupFooter:
      'Rezerves kopijā ir viss: produkti, maltītes un mērķi. Saglabājiet to savā e-pastā vai iCloud, lai nepazustu, ja tālrunis tiek nomainīts.',
    lastBackup: (date: string) => `Pēdējā rezerves kopija: ${date}.`,
    noBackup: 'Rezerves kopija vēl nav izveidota.',
    persisted: 'Dati ir aizsargāti pret automātisku dzēšanu.',
    notPersisted:
      'Pārlūks var izdzēst šīs lietotnes datus, ja tālrunī trūkst vietas. Pievienojiet lietotni sākuma ekrānam un izveidojiet rezerves kopiju.',
    importTitle: 'Importēt?',
    importSummary: (added: number, updated: number, meals: number, unchanged: number) =>
      [
        added > 0 ? `Jauni produkti: ${added}.` : '',
        updated > 0 ? `Atjaunināti produkti: ${updated}.` : '',
        meals > 0 ? `Maltītes: ${meals}.` : '',
        unchanged > 0 ? `Jau ir šajā tālrunī: ${unchanged}.` : '',
        'Produkti tiks pievienoti kā pārbaudīti.',
      ]
        .filter(Boolean)
        .join(' '),
    importButton: 'Importēt',
    importDone: (n: number) => `Importēts: ${n}.`,
    nothingNew: 'Nekā jauna: viss jau ir šajā tālrunī.',
    skipped: (n: number) => `Izlaisti bojāti ieraksti: ${n}.`,
    restoreTitle: 'Atjaunot rezerves kopiju?',
    restoreBody: (products: number, meals: number, targets: number) =>
      `Viss, kas šobrīd ir šajā tālrunī, tiks aizstāts ar rezerves kopiju: ${products} produkti, ${meals} maltītes, ${targets} mērķi. Mērķus pārbaudiet iestatījumos.`,
    restoreButton: 'Atjaunot',
    restoreDone: 'Rezerves kopija atjaunota.',
    errors: {
      'not-json': 'Šis fails nav derīgs.',
      'not-hidrats': 'Šis fails nav no Hidrats lietotnes.',
      'too-new': 'Fails ir no jaunākas lietotnes versijas. Atjauniniet lietotni.',
      'too-big': 'Fails ir pārāk liels.',
      'wrong-kind-backup': 'Šī ir rezerves kopija. Izmantojiet „Atjaunot no rezerves kopijas”.',
      'wrong-kind-share': 'Šis ir kopīgošanas fails. Izmantojiet „Importēt no faila”.',
      unreadable: 'Failu neizdevās nolasīt.',
    } as Record<string, string>,
  },

  install: {
    row: 'Pievienot sākuma ekrānam',
    title: 'Pievienot sākuma ekrānam',
    why: 'Tā lietotne atveras kā parasta lietotne, darbojas bez interneta un dati netiek automātiski dzēsti.',
    ios: 'iPhone / iPad (Safari)',
    iosSteps: [
      'Atveriet šo lapu pārlūkā Safari.',
      'Nospiediet kopīgošanas pogu (kvadrāts ar bultiņu uz augšu).',
      'Izvēlieties „Pievienot sākuma ekrānam”.',
      'Nospiediet „Pievienot”.',
    ],
    android: 'Android (Chrome)',
    androidSteps: [
      'Atveriet šo lapu pārlūkā Chrome.',
      'Nospiediet trīs punktus augšējā stūrī.',
      'Izvēlieties „Instalēt lietotni” vai „Pievienot sākuma ekrānam”.',
    ],
    firstTime: 'Pirmo reizi atveriet lietotni ar internetu, lai viss tiktu saglabāts tālrunī.',
  },

  label: {
    title: 'Tabula no fotoattēla',
    intro:
      'Nofotografējiet uzturvērtības tabulu. Fotoattēls tiek apstrādāts tikai šajā tālrunī, netiek nekur sūtīts un netiek saglabāts. Lietotne tikai iepriekš aizpilda laukus, bet pieaugušā pārbaude ir obligāta.',
    takePhoto: 'Uzņemt fotoattēlu',
    choosePhoto: 'Izvēlēties no galerijas',
    cropHint: 'Pavelciet rāmi, lai tas aptver tikai uzturvērtības tabulu.',
    rotateLeft: 'Pagriezt pa kreisi',
    rotateRight: 'Pagriezt pa labi',
    read: 'Nolasīt',
    reading: 'Lasām tabulu…',
    readingHint: 'Pirmajā reizē tas var aizņemt dažas sekundes.',
    loadError: 'Fotoattēlu neizdevās atvērt. Mēģiniet citu.',
    engineError: 'Nolasīšana neizdevās. Ievadiet vērtības pats.',
    button: 'Nolasīt no fotoattēla',
    photoCaption: 'Tabula no fotoattēla. Salīdziniet ar lauku vērtībām.',
    chooseCarbs: 'Skaitli nevarējām nolasīt droši. Pārbaudiet pēc fotoattēla un izvēlieties pareizo vērtību:',
    choiceLabel: (value: string) => `${value} g`,
    unitUnknown: 'Mērvienību nevarējām nolasīt. Pārbaudiet to.',
    problems: {
      'no-carb-row': 'Ogļhidrātu rindu neatradām. Ievadiet vērtību pats vai mēģiniet vēlreiz ar skaidrāku attēlu.',
      'no-100-column': 'Kolonnu „uz 100 g” neatradām. Ievadiet vērtību pats vai mēģiniet vēlreiz.',
      'carbs-unclear': 'Skaitli nevarējām droši nolasīt. Ievadiet to pats.',
      'carbs-inconsistent': 'Nolasītās vērtības nesakrita, tāpēc tās neizmantojām. Ievadiet vērtību pats.',
    } as Record<string, string>,
    filled: 'Lauki aizpildīti pēc fotoattēla. Pārbaudiet tos pret iepakojumu.',
  },

  scan: {
    intro: 'Uzskenējiet svītrkodu. Ja produkts jau ir pieliekamajā, tas atvērsies uzreiz. Ja nē, meklēsim to Open Food Facts datubāzē.',
    start: 'Skenēt svītrkodu',
    sheetTitle: 'Skenēt svītrkodu',
    startingCamera: 'Ieslēdz kameru…',
    cameraHint: 'Turiet svītrkodu rāmī.',
    orType: 'Vai ievadiet numuru',
    numberLabel: 'Svītrkods',
    numberPlaceholder: 'piemēram, 4750123456789',
    search: 'Meklēt',
    lookingUp: 'Meklē produktu…',
    errors: {
      empty: 'Ievadiet svītrkoda numuru.',
      invalid: 'Svītrkodam jābūt 8, 12 vai 13 cipariem.',
      badCheck: 'Šis svītrkods nav derīgs. Pārbaudiet ciparus.',
    },
    camera: {
      denied: 'Kamera nav atļauta. Atļaujiet to pārlūka iestatījumos vai ievadiet numuru ar roku.',
      none: 'Kamera nav pieejama. Ievadiet numuru ar roku.',
      failed: 'Kameru neizdevās ieslēgt. Ievadiet numuru ar roku.',
    },
    notFound: {
      title: 'Produkts netika atrasts',
      body: 'Šī svītrkoda nav Open Food Facts datubāzē. Varat ievadīt datus pats.',
    },
    lookupError: {
      title: 'Neizdevās atrast produktu',
      body: 'Nav savienojuma ar Open Food Facts. Pārbaudiet internetu vai ievadiet datus pats.',
    },
    busy: {
      title: 'Pārāk daudz pieprasījumu',
      body: 'Pagaidiet minūti un mēģiniet vēlreiz vai ievadiet datus pats.',
    },
    enterManually: 'Ievadīt pats',
    scanAgain: 'Skenēt vēlreiz',
    resultTitle: 'Produkts gatavs lietošanai',
    addToMeal: 'Pievienot maltītei',
    scanNext: 'Skenēt citu',
  },

  credits: {
    short: 'Produkta dati: Open Food Facts (ODbL licence). Attēli: CC BY-SA.',
    title: 'Avoti',
    body: 'Produktu dati nāk no Open Food Facts, ko veido brīvprātīgie. Dati ir pieejami ar ODbL licenci, attēli ar CC BY-SA licenci. Tie vienmēr jāsalīdzina ar iepakojumu.',
    link: 'openfoodfacts.org',
  },

  /** Messages next to an input field. Neutral wording, no alarm colours. */
  fieldErrors: {
    carbsPer100: {
      empty: 'Ievadiet ogļhidrātu daudzumu uz 100 g vai 100 ml.',
      'not-a-number': 'Ievadiet skaitli, piemēram, 12,5.',
      negative: 'Skaitlis nevar būt mazāks par 0.',
      zero: 'Skaitlim jābūt lielākam par 0.',
      'above-max': 'Uz 100 g nevar būt vairāk par 100 g ogļhidrātu.',
    },
    amount: {
      empty: 'Ievadiet daudzumu.',
      'not-a-number': 'Ievadiet skaitli, piemēram, 150.',
      negative: 'Daudzums nevar būt mazāks par 0.',
      zero: 'Daudzumam jābūt lielākam par 0.',
      'above-max': 'Šis daudzums šķiet pārāk liels. Pārbaudiet skaitli.',
    },
    target: {
      empty: 'Ievadiet ogļhidrātu daudzumu maltītei.',
      'not-a-number': 'Ievadiet skaitli, piemēram, 45.',
      negative: 'Skaitlis nevar būt mazāks par 0.',
      zero: 'Skaitlim jābūt lielākam par 0.',
      'above-max': 'Šis skaitlis šķiet pārāk liels. Pārbaudiet to.',
    },
  } satisfies Record<'carbsPer100' | 'amount' | 'target', Record<ParseFailure, string>>,
} as const

export type FieldKind = keyof typeof lv.fieldErrors

export function fieldError(kind: FieldKind, reason: ParseFailure): string {
  return lv.fieldErrors[kind][reason]
}
