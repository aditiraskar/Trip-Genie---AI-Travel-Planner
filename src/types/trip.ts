export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  defaultBudget: number;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  INR: { code: 'INR', symbol: '₹', label: 'INR (₹)', defaultBudget: 10000 },
  USD: { code: 'USD', symbol: '$', label: 'USD ($)', defaultBudget: 1200 },
  EUR: { code: 'EUR', symbol: '€', label: 'EUR (€)', defaultBudget: 950 },
  GBP: { code: 'GBP', symbol: '£', label: 'GBP (£)', defaultBudget: 850 },
  JPY: { code: 'JPY', symbol: '¥', label: 'JPY (¥)', defaultBudget: 120000 },
};

export type TravelStyle =
  | 'Budget-friendly'
  | 'Mid-range'
  | 'Luxury'
  | 'Family'
  | 'Solo'
  | 'Couple';

export type CostCategory = 'accommodation' | 'food' | 'transport' | 'activities';

export interface VerifiedPlace {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number | null;
  userRatingCount?: number | null;
  category: string;
  googleMapsUri: string;
  priceLevel?: string | null;
  role: 'attraction' | 'restaurant' | 'hotel';
}

export interface TripRequestInput {
  destination: string;
  destinationLat: number;
  destinationLng: number;
  days: number;
  startDate?: string;
  budget: number;
  currency: CurrencyCode;
  travelers: number;
  travelStyle: TravelStyle;
  interests: string[];
}

export interface ItineraryStop {
  id: string;
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number | null;
  userRatingCount?: number | null;
  googleMapsUri: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  category: string;
  description: string;
  travelTip: string;
  estimatedCost: number;
  costCategory: CostCategory;
  transportToNext?: string;
}

export interface ItineraryDay {
  dayNumber: number;
  dateLabel?: string;
  theme: string;
  summary: string;
  stops: ItineraryStop[];
}

export interface HotelRecommendation {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number | null;
  userRatingCount?: number | null;
  googleMapsUri: string;
  estimatedNightlyRate: number;
  whyItFits: string;
}

export interface BudgetBreakdown {
  accommodation: number;
  food: number;
  transport: number;
  activities: number;
}

export interface GeneratedTrip {
  id: string;
  createdAt: string;
  input: TripRequestInput;
  tripTitle: string;
  overview: string;
  localTransportGuide: string;
  bestTimeTip: string;
  packingChecklist: string[];
  days: ItineraryDay[];
  hotels: HotelRecommendation[];
  budgetBreakdown: BudgetBreakdown;
}

export interface WeatherForecastDay {
  date: string;
  conditionText: string;
  iconUri?: string;
  maxTempC?: number;
  minTempC?: number;
  precipChance?: number;
}
