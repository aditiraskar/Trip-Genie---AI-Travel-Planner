import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Calendar, Compass, MapPin, Minus, Plus, Search, Users } from 'lucide-react';
import {
  CURRENCIES,
  CurrencyCode,
  TravelStyle,
  TripRequestInput,
} from '../types/trip';
import {
  PlaceSuggestion,
  useAutocompleteSuggestions,
} from '../hooks/useAutocompleteSuggestions';

interface TripPlannerFormProps {
  initialInput?: TripRequestInput | null;
  isGenerating: boolean;
  onSubmit: (input: Omit<TripRequestInput, 'destinationLat' | 'destinationLng'> & {
    destinationLat?: number;
    destinationLng?: number;
  }) => void;
}

const TRAVEL_STYLES: TravelStyle[] = [
  'Budget-friendly',
  'Mid-range',
  'Luxury',
  'Family',
  'Solo',
  'Couple',
];

const INTEREST_OPTIONS = [
  'Beaches',
  'Food & Dining',
  'Sightseeing',
  'Adventure',
  'Culture & Heritage',
  'Nature',
  'Nightlife',
  'Shopping',
];

const QUICK_PRESETS: Array<{
  label: string;
  destination: string;
  lat: number;
  lng: number;
  days: number;
  budget: number;
  currency: CurrencyCode;
  travelers: number;
  travelStyle: TravelStyle;
  interests: string[];
}> = [
  {
    label: 'Goa · 3 Days · ₹10,000',
    destination: 'Goa, India',
    lat: 15.2993,
    lng: 74.124,
    days: 3,
    budget: 10000,
    currency: 'INR',
    travelers: 2,
    travelStyle: 'Budget-friendly',
    interests: ['Beaches', 'Food & Dining', 'Sightseeing'],
  },
  {
    label: 'Kyoto · 4 Days · ¥120,000',
    destination: 'Kyoto, Japan',
    lat: 35.0116,
    lng: 135.7681,
    days: 4,
    budget: 120000,
    currency: 'JPY',
    travelers: 2,
    travelStyle: 'Mid-range',
    interests: ['Culture & Heritage', 'Food & Dining', 'Nature'],
  },
  {
    label: 'Lisbon · 3 Days · €950',
    destination: 'Lisbon, Portugal',
    lat: 38.7223,
    lng: -9.1393,
    days: 3,
    budget: 950,
    currency: 'EUR',
    travelers: 2,
    travelStyle: 'Couple',
    interests: ['Sightseeing', 'Food & Dining', 'Culture & Heritage'],
  },
];

export const TripPlannerForm: React.FC<TripPlannerFormProps> = ({
  initialInput,
  isGenerating,
  onSubmit,
}) => {

  const [destination, setDestination] = useState(initialInput?.destination ?? 'Goa, India');
  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lng: number } | null>(
    initialInput
      ? { lat: initialInput.destinationLat, lng: initialInput.destinationLng }
      : { lat: 15.2993, lng: 74.124 }
  );
  const [days, setDays] = useState<number>(initialInput?.days ?? 3);
  const [startDate, setStartDate] = useState<string>(initialInput?.startDate ?? '');
  const [currency, setCurrency] = useState<CurrencyCode>(initialInput?.currency ?? 'INR');
  const [budgetText, setBudgetText] = useState<string>(
    String(initialInput?.budget ?? 10000)
  );
  const [travelers, setTravelers] = useState<number>(initialInput?.travelers ?? 2);
  const [travelStyle, setTravelStyle] = useState<TravelStyle>(
    initialInput?.travelStyle ?? 'Budget-friendly'
  );
  const [interests, setInterests] = useState<string[]>(
    initialInput?.interests ?? ['Beaches', 'Food & Dining', 'Sightseeing']
  );

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialInput) {
      setDestination(initialInput.destination);
      setSelectedCoords({
        lat: initialInput.destinationLat,
        lng: initialInput.destinationLng,
      });
      setDays(initialInput.days);
      setStartDate(initialInput.startDate ?? '');
      setCurrency(initialInput.currency);
      setBudgetText(String(initialInput.budget));
      setTravelers(initialInput.travelers);
      setTravelStyle(initialInput.travelStyle);
      setInterests(initialInput.interests);
    }
  }, [initialInput]);

  const { suggestions, isLoading: suggestionsLoading, resetSession } =
    useAutocompleteSuggestions(dropdownOpen ? destination : '', {
      regionsOnly: true,
    });

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSelectSuggestion = useCallback(
    (suggestion: PlaceSuggestion) => {
      setDestination(suggestion.label || suggestion.name);
      setSelectedCoords({
        lat: suggestion.lat,
        lng: suggestion.lng,
      });
      setDropdownOpen(false);
      setFormError(null);
      resetSession();
    },
    [resetSession]
  );

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item)
        ? prev.length > 1
          ? prev.filter((x) => x !== item)
          : prev
        : [...prev, item]
    );
  };

  const applyPreset = (preset: (typeof QUICK_PRESETS)[number]) => {
    setDestination(preset.destination);
    setSelectedCoords({ lat: preset.lat, lng: preset.lng });
    setDays(preset.days);
    setCurrency(preset.currency);
    setBudgetText(String(preset.budget));
    setTravelers(preset.travelers);
    setTravelStyle(preset.travelStyle);
    setInterests(preset.interests);
    setDropdownOpen(false);
    setFormError(null);
  };

  const parsedBudget = Number(budgetText.replace(/,/g, '').trim());
  const isBudgetValid = Number.isFinite(parsedBudget) && parsedBudget > 0;
  const currencySymbol = CURRENCIES[currency].symbol;

  const handleBudgetChange = (raw: string) => {
    // Allow digits, commas, and a single decimal point while typing freely
    const cleaned = raw.replace(/[^0-9.,]/g, '');
    setBudgetText(cleaned);
    if (formError) setFormError(null);
  };

  const adjustBudgetBy = (delta: number) => {
    const base = isBudgetValid ? parsedBudget : CURRENCIES[currency].defaultBudget;
    const minStep = currency === 'INR' || currency === 'JPY' ? 500 : 50;
    const next = Math.max(minStep, Math.round(base + delta));
    setBudgetText(String(next));
    if (formError) setFormError(null);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = destination.trim();
    if (!trimmed) {
      setFormError('Enter a destination city or region.');
      return;
    }
    if (!isBudgetValid) {
      setFormError('Enter a valid positive total trip budget.');
      return;
    }
    setFormError(null);
    onSubmit({
      destination: trimmed,
      destinationLat: selectedCoords?.lat,
      destinationLng: selectedCoords?.lng,
      days,
      startDate: startDate || undefined,
      budget: Math.round(parsedBudget),
      currency,
      travelers,
      travelStyle,
      interests,
    });
  };

  const budgetStep = currency === 'INR' || currency === 'JPY' ? 1000 : 100;

  return (
    <form
      onSubmit={handleFormSubmit}
      className="bg-white border border-[#DCE5F0] rounded-xl p-6 lg:p-7 space-y-6 shadow-sm"
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold tracking-tight text-[#0B1D3A]">
            Configure your trip
          </h2>
          <span className="text-xs text-[#0D9488] font-medium">
            OpenStreetMap Places &amp; Free Routing
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-slate-500">Quick presets:</span>
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyPreset(preset)}
              className="px-2.5 py-1 text-xs font-medium text-[#0F3D5E] bg-sky-50 border border-sky-200/70 hover:bg-[#0284C7] hover:text-white hover:border-[#0284C7] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Destination */}
      <div ref={wrapperRef} className="relative">
        <label
          htmlFor="trip-destination"
          className="block text-sm font-medium text-slate-800 mb-1.5"
        >
          Destination
        </label>
        <div className="relative">
          <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="trip-destination"
            type="text"
            value={destination}
            onChange={(e) => {
              setDestination(e.target.value);
              setSelectedCoords(null);
              setDropdownOpen(true);
            }}
            onFocus={() => setDropdownOpen(true)}
            placeholder="e.g. Goa, Kyoto, Lisbon, Paris"
            className="w-full pl-10 pr-10 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] transition-colors"
            autoComplete="off"
          />
          {suggestionsLoading && (
            <Search className="w-4 h-4 text-[#0284C7] absolute right-3.5 top-1/2 -translate-y-1/2 animate-pulse" />
          )}
        </div>

        {dropdownOpen && suggestions.length > 0 && (
          <ul
            role="listbox"
            className="absolute z-30 mt-1.5 w-full bg-white border border-[#DCE5F0] rounded-lg shadow-lg divide-y divide-slate-100 max-h-60 overflow-y-auto"
          >
            {suggestions.map((suggestion) => (
              <li key={suggestion.placeId}>
                <button
                  type="button"
                  onClick={() => handleSelectSuggestion(suggestion)}
                  className="w-full text-left px-3.5 py-2.5 text-sm text-slate-800 hover:bg-sky-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-[#0284C7] shrink-0" />
                  <span className="truncate">{suggestion.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Days, Start Date, Travelers */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-800 mb-1.5">
            Duration (days)
          </label>
          <div className="flex items-center justify-between border border-slate-300 rounded-lg px-2 py-1.5 bg-white">
            <button
              type="button"
              onClick={() => setDays((d) => Math.max(1, d - 1))}
              aria-label="Decrease days"
              className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="text-sm font-semibold font-mono tabular-nums text-slate-900">
              {days} {days === 1 ? 'day' : 'days'}
            </span>
            <button
              type="button"
              onClick={() => setDays((d) => Math.min(10, d + 1))}
              aria-label="Increase days"
              className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="trip-start-date"
            className="block text-sm font-medium text-slate-800 mb-1.5"
          >
            Start date (optional)
          </label>
          <div className="relative">
            <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="trip-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13315C]/20 focus:border-[#13315C]"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-800 mb-1.5">
            Travelers
          </label>
          <div className="flex items-center justify-between border border-slate-300 rounded-lg px-2 py-1.5 bg-white">
            <button
              type="button"
              onClick={() => setTravelers((t) => Math.max(1, t - 1))}
              aria-label="Decrease travelers"
              className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-500" />
              {travelers}
            </span>
            <button
              type="button"
              onClick={() => setTravelers((t) => Math.min(16, t + 1))}
              aria-label="Increase travelers"
              className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Budget & Currency */}
      <div className="space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="trip-currency"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Currency
            </label>
            <select
              id="trip-currency"
              value={currency}
              onChange={(e) => {
                const next = e.target.value as CurrencyCode;
                setCurrency(next);
                setBudgetText(String(CURRENCIES[next].defaultBudget));
              }}
              className="w-full px-3 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13315C]/20 focus:border-[#13315C]"
            >
              {Object.values(CURRENCIES).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="trip-budget"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Total trip budget ({currencySymbol})
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-slate-500 pointer-events-none">
                  {currencySymbol}
                </span>
                <input
                  id="trip-budget"
                  type="text"
                  inputMode="numeric"
                  value={budgetText}
                  onChange={(e) => handleBudgetChange(e.target.value)}
                  placeholder="Enter total budget"
                  className="w-full pl-9 pr-4 py-2.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13315C]/20 focus:border-[#13315C]"
                />
              </div>
              <div className="flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden shrink-0">
                <button
                  type="button"
                  onClick={() => adjustBudgetBy(-budgetStep)}
                  aria-label="Decrease total budget"
                  className="px-2.5 py-2.5 text-slate-600 hover:bg-slate-100 border-r border-slate-200 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => adjustBudgetBy(budgetStep)}
                  aria-label="Increase total budget"
                  className="px-2.5 py-2.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {isBudgetValid && (
          <div className="text-xs text-slate-500 font-mono tabular-nums flex flex-wrap items-center gap-2">
            <span>
              {currencySymbol}
              {Math.round(parsedBudget / Math.max(1, travelers)).toLocaleString()} / traveler
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {currencySymbol}
              {Math.round(parsedBudget / Math.max(1, days)).toLocaleString()} / day
            </span>
          </div>
        )}
      </div>

      {/* Travel Style */}
      <div>
        <span className="block text-sm font-medium text-slate-800 mb-2">
          Travel style
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {TRAVEL_STYLES.map((style) => {
            const active = travelStyle === style;
            return (
              <button
                key={style}
                type="button"
                onClick={() => setTravelStyle(style)}
                className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0F3D5E] text-white border-[#0F3D5E] shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-sky-300 hover:bg-sky-50/50'
                }`}
              >
                {style}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interests */}
      <div>
        <span className="block text-sm font-medium text-slate-800 mb-2">
          Interests
        </span>
        <div className="flex flex-wrap gap-2">
          {INTEREST_OPTIONS.map((interest) => {
            const active = interests.includes(interest);
            return (
              <button
                key={interest}
                type="button"
                onClick={() => toggleInterest(interest)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0D9488] text-white border-[#0D9488] shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-300 hover:bg-teal-50/50'
                }`}
              >
                {interest}
              </button>
            );
          })}
        </div>
      </div>

      {formError && (
        <div
          role="alert"
          className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5"
        >
          {formError}
        </div>
      )}

      <button
        type="submit"
        disabled={isGenerating}
        className="w-full py-3 px-5 text-sm font-semibold text-white bg-gradient-to-r from-[#0284C7] to-[#0D9488] hover:from-[#0369A1] hover:to-[#0F766E] disabled:opacity-60 rounded-lg shadow-md shadow-sky-900/15 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
      >
        <Compass className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
        <span>{isGenerating ? 'Building Itinerary...' : 'Generate Itinerary'}</span>
      </button>
    </form>
  );
};
