export type TabCategory =
  | 'food'
  | 'chai'
  | 'grocery'
  | 'ride'
  | 'trip'
  | 'bills'
  | 'shopping'
  | 'other';

export interface CategoryMeta {
  id: TabCategory;
  label: string;
  emoji: string;
  keywords: string[];
  badges: {title: string; emoji: string; line: string}[];
}

export const TAB_CATEGORIES: CategoryMeta[] = [
  {
    id: 'food',
    label: 'Food',
    emoji: '🍽️',
    keywords: [
      'dinner',
      'lunch',
      'breakfast',
      'brunch',
      'biryani',
      'pizza',
      'burger',
      'cheezious',
      'kfc',
      'mcdonald',
      'shawarma',
      'karahi',
      'bbq',
      'tikka',
      'kebab',
      'kabab',
      'nihari',
      'haleem',
      'pulao',
      'food',
      'meal',
      'restaurant',
      'bistro',
      'steak',
      'sushi',
      'pasta',
      'noodle',
      'taco',
      'wings',
      'fries',
      'snack',
      'iftar',
      'sehri',
      'dawat',
      'buffet',
      'dessert',
      'ice cream',
      'cake',
      'donut',
      'bakery',
    ],
    badges: [
      {title: 'Food Crew', emoji: '🍽️', line: 'Meal sorted. Zero drama.'},
      {title: 'Table Locked In', emoji: '🍽️', line: 'Your exact bite is saved.'},
      {title: 'Feast Shared', emoji: '🍕', line: 'Split cleanly after the meal.'},
    ],
  },
  {
    id: 'chai',
    label: 'Chai',
    emoji: '☕',
    keywords: [
      'chai',
      'chae',
      'tea',
      'coffee',
      'cafe',
      'cafeteria',
      'latte',
      'espresso',
      'cappuccino',
      'mocha',
      'matcha',
      'quetta',
      'dhaba',
      'starbucks',
      'tim hortons',
      'gloria',
      'brew',
      'drink',
      'juice',
      'shake',
      'smoothie',
      'lassi',
    ],
    badges: [
      {title: 'Chai Run', emoji: '☕', line: 'Steaming hot and split fair.'},
      {title: 'Cup Sorted', emoji: '🫖', line: 'Locked in before the last sip.'},
      {title: 'Brew Crew', emoji: '☕', line: 'Your round is on the record.'},
    ],
  },
  {
    id: 'grocery',
    label: 'Grocery',
    emoji: '🛒',
    keywords: [
      'grocery',
      'groceries',
      'egg',
      'eggs',
      'dozen',
      'milk',
      'bread',
      'butter',
      'cheese',
      'yogurt',
      'dahi',
      'atta',
      'flour',
      'rice',
      'sugar',
      'oil',
      'ghee',
      'dal',
      'daal',
      'sabzi',
      'veg',
      'vegetable',
      'fruit',
      'apple',
      'banana',
      'mango',
      'onion',
      'tomato',
      'potato',
      'meat',
      'chicken',
      'beef',
      'mutton',
      'fish',
      'mart',
      'supermarket',
      'imtiaz',
      'carrefour',
      'metro',
      'alfatah',
      'al-fatah',
      'naheed',
      'krave',
      'pandamart',
      'kirana',
      'kiryana',
      'rashan',
      'ration',
      'pantry',
      'kitchen',
      'household',
      'produce',
      'whole foods',
      'costco',
      'walmart',
    ],
    badges: [
      {title: 'Grocery Run', emoji: '🛒', line: 'Stocked up and split cleanly.'},
      {title: 'Pantry Sorted', emoji: '🧺', line: 'Essentials shared, zero guesswork.'},
      {title: 'Cart Shared', emoji: '🛒', line: 'Your grocery cut is saved.'},
    ],
  },
  {
    id: 'ride',
    label: 'Ride',
    emoji: '🚗',
    keywords: [
      'uber',
      'careem',
      'indrive',
      'indriver',
      'yango',
      'bykea',
      'lyft',
      'grab',
      'taxi',
      'cab',
      'rickshaw',
      'auto',
      'ride',
      'fuel',
      'petrol',
      'diesel',
      'gas station',
      'cng',
      'parking',
      'toll',
      'bus',
      'train',
      'commute',
      'drop',
      'pickup',
      'airport',
      'carpool',
      'van',
    ],
    badges: [
      {title: 'Ride Share', emoji: '🚗', line: 'Smooth ride, fair fare.'},
      {title: 'Fare Split', emoji: '🛣️', line: 'Wheels locked in offline.'},
      {title: 'Co-Pilot Locked', emoji: '🚕', line: 'Your travel share is saved.'},
    ],
  },
  {
    id: 'trip',
    label: 'Trip',
    emoji: '✈️',
    keywords: [
      'trip',
      'tour',
      'travel',
      'vacation',
      'holiday',
      'hotel',
      'resort',
      'hostel',
      'airbnb',
      'booking',
      'flight',
      'ticket',
      'murree',
      'hunza',
      'skardu',
      'swat',
      'naran',
      'kaghan',
      'nathia',
      'gwadar',
      'dubai',
      'london',
      'roadtrip',
      'road trip',
      'camp',
      'camping',
      'trek',
      'hike',
      'stay',
      'beach',
    ],
    badges: [
      {title: 'Trip Crew', emoji: '✈️', line: 'Adventure split, zero stress.'},
      {title: 'Travel Tab', emoji: '🗺️', line: 'Memories shared, costs sorted.'},
      {title: 'Journey Sorted', emoji: '🧳', line: 'Your trip share is locked in.'},
    ],
  },
  {
    id: 'bills',
    label: 'Bills',
    emoji: '⚡',
    keywords: [
      'bill',
      'rent',
      'wifi',
      'internet',
      'broadband',
      'nayatel',
      'stormfiber',
      'ptcl',
      'electric',
      'electricity',
      'wapda',
      'lesco',
      'kelectric',
      'k-electric',
      'sui gas',
      'ssgc',
      'sngpl',
      'water',
      'utility',
      'utilities',
      'netflix',
      'spotify',
      'youtube',
      'icloud',
      'subscription',
      'sub',
      'gym',
      'maid',
      'guard',
      'maintenance',
      'society',
    ],
    badges: [
      {title: 'Bills Sorted', emoji: '⚡', line: 'Shared bill locked in.'},
      {title: 'Utilities Fair', emoji: '💡', line: 'No late reminders needed.'},
      {title: 'Due Covered', emoji: '🏠', line: 'Monthly split saved offline.'},
    ],
  },
  {
    id: 'shopping',
    label: 'Shop',
    emoji: '🛍️',
    keywords: [
      'shop',
      'shopping',
      'mall',
      'daraz',
      'amazon',
      'noon',
      'clothes',
      'shirt',
      'shoes',
      'jacket',
      'watch',
      'gift',
      'birthday',
      'present',
      'pharmacy',
      'medicine',
      'meds',
      'makeup',
      'skincare',
      'electronics',
      'gadget',
      'charger',
      'cable',
      'book',
      'stationery',
      'haul',
    ],
    badges: [
      {title: 'Shop Haul', emoji: '🛍️', line: 'Bagged and split evenly.'},
      {title: 'Checkout Fair', emoji: '🧾', line: 'Your haul share is saved.'},
      {title: 'Gift Sorted', emoji: '🎁', line: 'Everyone pitched in cleanly.'},
    ],
  },
  {
    id: 'other',
    label: 'Other',
    emoji: '✨',
    keywords: [],
    badges: [
      {title: 'Split Locked', emoji: '✨', line: 'Saved offline in your tabs.'},
      {title: 'Square & Fair', emoji: '🤝', line: 'Your exact share is saved.'},
      {title: 'On The Record', emoji: '✅', line: 'Ready to settle anytime.'},
    ],
  },
];

const CATEGORY_MAP = new Map<TabCategory, CategoryMeta>(
  TAB_CATEGORIES.map((c) => [c.id, c])
);

export function isValidCategory(value: unknown): value is TabCategory {
  return typeof value === 'string' && CATEGORY_MAP.has(value as TabCategory);
}

export function getCategoryMeta(category: TabCategory | undefined): CategoryMeta {
  return CATEGORY_MAP.get(category ?? 'other') ?? CATEGORY_MAP.get('other')!;
}

/**
 * Offline keyword classifier for bill titles and optional venue names.
 * Matches multi-word phrases and whole words so "tea" won't match "steak".
 */
export function detectCategory(title: string, placeName?: string): TabCategory {
  const haystack = `${title} ${placeName ?? ''}`.toLowerCase().trim();
  if (!haystack) return 'other';

  // Priority order ensures specific categories (chai/grocery/ride) beat generic ones (food/bills)
  const priority: TabCategory[] = [
    'grocery',
    'ride',
    'chai',
    'trip',
    'bills',
    'shopping',
    'food',
  ];

  for (const catId of priority) {
    const meta = CATEGORY_MAP.get(catId);
    if (!meta) continue;
    for (const kw of meta.keywords) {
      if (kw.includes(' ')) {
        if (haystack.includes(kw)) return catId;
      } else {
        const regex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'i');
        if (regex.test(haystack)) return catId;
      }
    }
  }

  return 'other';
}

export function resolveTabCategory(
  explicit: unknown,
  title: string,
  placeName?: string
): TabCategory {
  if (isValidCategory(explicit)) return explicit;
  return detectCategory(title, placeName);
}

export function pickCategoryClaimBadge(category: TabCategory | undefined) {
  const meta = getCategoryMeta(category);
  return meta.badges[Math.floor(Math.random() * meta.badges.length)];
}
