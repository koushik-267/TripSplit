export type TravelMode = 'train' | 'cab' | 'bus' | 'flight' | 'bike' | 'walk'

export type Category = 'Stay' | 'Food' | 'Transport' | 'Activities' | 'Shopping' | 'Other'

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AUD' | 'SGD' | 'AED' | 'JPY'

export type UserProfile = {
  id: string
  email?: string
  name: string
  initials: string
  avatarUrl?: string
  color: string
  preferredCurrency: string
  travelStyle?: string
  provider?: 'google' | 'github' | 'email' | 'demo'
}

export type Member = {
  id: string
  authUserId?: string
  email?: string
  avatarUrl?: string
  name: string
  initials: string
  role: 'admin' | 'member'
  color: string
  joinedAt: string
  leftAt?: string
}

export type Stop = {
  id: string
  name: string
  state: string
  coordinates: [number, number]
  date: string
  arrivalAt?: string
  departureAt?: string
  mode: TravelMode
  duration: string
  notes: string
}

export type Expense = {
  id: string
  title: string
  amount: number // integer minor units (e.g. paise / cents)
  category: Category
  date: string
  paidBy: string
  splitAmong: string[]
  splitType: 'equal' | 'exact'
  exactAmounts?: Record<string, number>
  isFixed?: boolean
  adminOverrideIds?: string[]
  notes?: string
  createdBy?: string
}

export type Trip = {
  id: string
  code: string
  version: number
  name: string
  origin?: string
  destination?: string
  startDate?: string
  endDate?: string
  dates: string
  currency: string
  status: 'active' | 'closed'
  closedAt?: string
  route: Stop[]
  members: Member[]
  expenses: Expense[]
  updatedAt: string
}

export type StopSuggestionResult = {
  places: string[]
  food: string[]
  travelTip: string
  suggestions: string[]
  source: 'gemini' | 'fallback'
}
