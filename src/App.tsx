import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  CloudSun,
  Download,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BudgetBreakdown,
  CURRENCIES,
  GeneratedTrip,
  ItineraryDay,
  TripRequestInput,
  WeatherForecastDay,
} from './types/trip';
import { TripPlannerForm } from './components/TripPlannerForm';
import { ItineraryTimeline } from './components/ItineraryTimeline';
import { BudgetCalculator } from './components/BudgetCalculator';
import { BudgetChart } from './components/BudgetChart';
import { TravelMap } from './components/TravelMap';
import { SavedTripsDrawer } from './components/SavedTripsDrawer';
import { exportTripToPdf } from './utils/exportPdf';

const SAVED_TRIPS_STORAGE_KEY = 'tripgenie_saved_trips_v1';

interface ShowcaseImageProps {
  src: string;
  alt: string;
  title: string;
  subtitle: string;
  aspectClass?: string;
}

const ShowcaseImage: React.FC<ShowcaseImageProps> = ({
  src,
  alt,
  title,
  subtitle,
  aspectClass = 'aspect-[16/9]',
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`group relative overflow-hidden rounded-xl border border-[#DCE5F0] bg-slate-100 shadow-xs ${aspectClass}`}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-[#0B1D3A] via-[#0F3D5E] to-[#0D9488] flex items-center justify-center p-6">
          <span className="text-sm font-medium text-white/90">{title}</span>
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#07152B]/85 via-[#07152B]/30 to-transparent pointer-events-none" />
      <div className="absolute bottom-0 left-0 right-0 p-4 text-white">
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-xs text-amber-200/95">{subtitle}</div>
      </div>
    </div>
  );
};

function TripGenieWorkspace() {
  const [trip, setTrip] = useState<GeneratedTrip | null>(null);
  const [viewMode, setViewMode] = useState<'planner' | 'dashboard'>('planner');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStage, setGenerationStage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [activeDayNumber, setActiveDayNumber] = useState<number | 'all'>('all');
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [weatherDays, setWeatherDays] = useState<WeatherForecastDay[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pdfDownloaded, setPdfDownloaded] = useState(false);
  const [savedTrips, setSavedTrips] = useState<GeneratedTrip[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_TRIPS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as GeneratedTrip[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_TRIPS_STORAGE_KEY, JSON.stringify(savedTrips));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedTrips]);

  const fetchWeather = useCallback(
    async (lat: number, lng: number, days: number) => {
      try {
        const res = await fetch(
          `/api/weather?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(
            lng
          )}&days=${encodeURIComponent(days)}`
        );
        const data = (await res.json()) as {
          available?: boolean;
          days?: WeatherForecastDay[];
        };
        if (data.available && Array.isArray(data.days)) {
          setWeatherDays(data.days);
        } else {
          setWeatherDays([]);
        }
      } catch {
        setWeatherDays([]);
      }
    },
    []
  );

  const handleGenerateTrip = useCallback(
    async (
      rawInput: Omit<TripRequestInput, 'destinationLat' | 'destinationLng'> & {
        destinationLat?: number;
        destinationLng?: number;
      }
    ) => {
      setIsGenerating(true);
      setErrorMessage(null);
      setWeatherDays([]);

      try {
        setGenerationStage(
          `Discovering places in ${rawInput.destination} and crafting your itinerary...`
        );
        const response = await fetch('/api/itinerary/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...rawInput,
            verifiedPlaces: [],
          }),
        });

        const payload = (await response.json()) as GeneratedTrip & { error?: string };
        if (!response.ok) {
          throw new Error(payload.error || 'Failed to generate travel itinerary.');
        }

        setTrip(payload);
        setActiveDayNumber('all');
        setSelectedStopId(payload.days[0]?.stops[0]?.id ?? null);
        setViewMode('dashboard');

        void fetchWeather(
          payload.input.destinationLat,
          payload.input.destinationLng,
          Math.min(5, rawInput.days)
        );
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Something went wrong while planning your trip.';
        setErrorMessage(msg);
      } finally {
        setIsGenerating(false);
        setGenerationStage('');
      }
    },
    [fetchWeather]
  );

  const handleRegenerate = () => {
    if (!trip || isGenerating) return;
    void handleGenerateTrip(trip.input);
  };

  const isCurrentTripSaved = useMemo(
    () => (trip ? savedTrips.some((s) => s.id === trip.id) : false),
    [trip, savedTrips]
  );

  const handleToggleSaveTrip = () => {
    if (!trip) return;
    if (isCurrentTripSaved) {
      setSavedTrips((prev) => prev.filter((t) => t.id !== trip.id));
    } else {
      setSavedTrips((prev) => [trip, ...prev.slice(0, 14)]);
    }
  };

  const handleUpdateDays = (nextDays: ItineraryDay[]) => {
    setTrip((prev) => {
      if (!prev) return prev;
      const sumByCategory = (dayList: ItineraryDay[]): BudgetBreakdown => {
        const totals: BudgetBreakdown = {
          accommodation: 0,
          food: 0,
          transport: 0,
          activities: 0,
        };
        for (const day of dayList) {
          for (const stop of day.stops) {
            totals[stop.costCategory] += stop.estimatedCost;
          }
        }
        return totals;
      };

      const oldTotals = sumByCategory(prev.days);
      const newTotals = sumByCategory(nextDays);

      const updatedBreakdown: BudgetBreakdown = {
        accommodation: Math.max(
          0,
          prev.budgetBreakdown.accommodation + (newTotals.accommodation - oldTotals.accommodation)
        ),
        food: Math.max(0, prev.budgetBreakdown.food + (newTotals.food - oldTotals.food)),
        transport: Math.max(
          0,
          prev.budgetBreakdown.transport + (newTotals.transport - oldTotals.transport)
        ),
        activities: Math.max(
          0,
          prev.budgetBreakdown.activities + (newTotals.activities - oldTotals.activities)
        ),
      };

      return { ...prev, days: nextDays, budgetBreakdown: updatedBreakdown };
    });
  };

  const handleUpdateBreakdown = (nextBreakdown: BudgetBreakdown) => {
    setTrip((prev) => (prev ? { ...prev, budgetBreakdown: nextBreakdown } : prev));
  };

  const handleUpdateBudgetTarget = (nextTarget: number) => {
    setTrip((prev) =>
      prev
        ? {
            ...prev,
            input: {
              ...prev.input,
              budget: Math.max(1, Math.round(nextTarget)),
            },
          }
        : prev
    );
  };

  const mapStops = useMemo(() => {
    if (!trip) return [];
    const targetDays =
      activeDayNumber === 'all'
        ? trip.days
        : trip.days.filter((d) => d.dayNumber === activeDayNumber);

    return targetDays.flatMap((day) =>
      day.stops.map((stop, idx) => ({
        ...stop,
        dayNumber: day.dayNumber,
        orderInDay: idx + 1,
      }))
    );
  }, [trip, activeDayNumber]);

  const handleNavJump = (sectionId: string, targetMode: 'planner' | 'dashboard') => {
    if (targetMode === 'planner') {
      setViewMode('planner');
      return;
    }
    if (trip) {
      setViewMode('dashboard');
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      setViewMode('planner');
    }
  };

  return (
    <div className="min-h-screen flex flex-col text-[#0B1D3A]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-gradient-to-r from-[#0B1D3A] via-[#102A54] to-[#0F3D5E] border-b border-white/10 text-white shadow-sm">
        <div className="max-w-[1440px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#planner"
            onClick={(e) => {
              e.preventDefault();
              setViewMode('planner');
            }}
            className="text-xl font-bold font-display tracking-tight text-white whitespace-nowrap shrink-0"
          >
            TripGenie
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-sky-100/90">
            <a
              href="#planner"
              onClick={(e) => {
                e.preventDefault();
                handleNavJump('planner', 'planner');
              }}
              className="hover:text-amber-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Planner
            </a>
            <a
              href="#itinerary-section"
              onClick={(e) => {
                e.preventDefault();
                handleNavJump('itinerary-section', 'dashboard');
              }}
              className="hover:text-amber-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Itinerary
            </a>
            <a
              href="#map-section"
              onClick={(e) => {
                e.preventDefault();
                handleNavJump('map-section', 'dashboard');
              }}
              className="hover:text-amber-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Route Map
            </a>
            <a
              href="#budget-section"
              onClick={(e) => {
                e.preventDefault();
                handleNavJump('budget-section', 'dashboard');
              }}
              className="hover:text-amber-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Budget
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg transition-colors shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              Saved Trips ({savedTrips.length})
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-8">
        {errorMessage && (
          <div
            role="alert"
            className="mb-6 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl px-4 py-3 flex items-center justify-between gap-4 text-sm"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs font-semibold underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {isGenerating && (
          <div className="mb-6 bg-white border border-[#DCE5F0] rounded-xl p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-[#0B1D3A]">
                {generationStage || 'Generating your travel itinerary...'}
              </div>
              <span className="text-xs font-mono font-medium text-[#0D9488]">Working</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-pulse">
              <div className="h-24 bg-sky-50 rounded-lg" />
              <div className="h-24 bg-teal-50 rounded-lg" />
              <div className="h-24 bg-orange-50/70 rounded-lg" />
            </div>
          </div>
        )}

        {viewMode === 'planner' || !trip ? (
          <div id="planner" className="space-y-10">
            {/* Hero 2-column split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[#0D9488]">
                    AI Travel Planner · Verified Maps &amp; Budgets
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-bold font-display tracking-tight text-[#0B1D3A] [text-wrap:balance]">
                    Plan personalized day-by-day trips grounded in real places
                  </h1>
                  <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                    Enter your destination, travel duration, budget, and interests. TripGenie
                    grounds attractions, restaurants, and stays in OpenStreetMap &amp; Wikipedia,
                    maps your daily routes, and calculates itemized expenses.
                  </p>
                </div>

                <TripPlannerForm
                  initialInput={trip?.input ?? null}
                  isGenerating={isGenerating}
                  onSubmit={handleGenerateTrip}
                />
              </div>

              <div className="lg:col-span-7 flex flex-col gap-4">
                <ShowcaseImage
                  src="/src/assets/images/hero_coastal_goa_1796451155961.jpg"
                  alt="Coastal bay in Goa at golden hour"
                  title="Goa, India · 3-Day Coastal & Heritage Loop"
                  subtitle="Beaches, Fort Aguada, Fontainhas Latin Quarter & local seafood · ₹10,000 target"
                  aspectClass="aspect-[16/9] lg:flex-1"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <ShowcaseImage
                    src="/src/assets/images/dest_kyoto_heritage_1796451155500.jpg"
                    alt="Wooden machiya street in Kyoto Japan"
                    title="Kyoto, Japan · 4-Day Temple & Culinary Walk"
                    subtitle="Higashiyama lanes, bamboo groves & Nishiki Market · ¥120,000 target"
                    aspectClass="aspect-[4/3]"
                  />
                  <ShowcaseImage
                    src="/src/assets/images/dest_lisbon_hillside_1796451155270.jpg"
                    alt="Sunlit coastal hillside neighborhood in Lisbon Portugal"
                    title="Lisbon, Portugal · 3-Day Viewpoint & Café Route"
                    subtitle="Alfama miradouros, historic trams & riverfront dining · €950 target"
                    aspectClass="aspect-[4/3]"
                  />
                </div>
              </div>
            </div>

            {/* 4-column workflow strip below hero */}
            <section className="bg-white border border-[#DCE5F0] rounded-xl p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 shadow-xs">
              <div className="space-y-2">
                <div className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-sky-50 text-xs font-mono font-semibold text-[#0284C7]">
                  01
                </div>
                <h3 className="text-sm font-semibold text-[#0B1D3A]">Preference Engine</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Tailors schedules to your group size, trip duration, travel style, and activity
                  interests.
                </p>
              </div>
              <div className="space-y-2">
                <div className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-teal-50 text-xs font-mono font-semibold text-[#0D9488]">
                  02
                </div>
                <h3 className="text-sm font-semibold text-[#0B1D3A]">Verified Places</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Grounds attractions, restaurants, and stays in real OpenStreetMap &amp; Wikipedia
                  coordinates.
                </p>
              </div>
              <div className="space-y-2">
                <div className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-orange-50 text-xs font-mono font-semibold text-[#EA580C]">
                  03
                </div>
                <h3 className="text-sm font-semibold text-[#0B1D3A]">Interactive Routing</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Visualizes day-by-day polylines, drive or walk times via OSRM, and direct map
                  navigation links.
                </p>
              </div>
              <div className="space-y-2">
                <div className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-50 text-xs font-mono font-semibold text-[#4F46E5]">
                  04
                </div>
                <h3 className="text-sm font-semibold text-[#0B1D3A]">Live Budget Estimator</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Breaks down accommodation, food, transport, and activities with editable
                  what-if scenarios.
                </p>
              </div>
            </section>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Trip Overview Header & Controls */}
            <div className="bg-white border border-[#DCE5F0] rounded-xl p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                    <span className="font-sans font-semibold text-[#0284C7]">
                      {trip.input.destination}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {trip.input.days} {trip.input.days === 1 ? 'day' : 'days'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {trip.input.travelers}{' '}
                      {trip.input.travelers === 1 ? 'traveler' : 'travelers'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans text-[#0D9488] font-medium">{trip.input.travelStyle}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Target {CURRENCIES[trip.input.currency].symbol}
                      {trip.input.budget.toLocaleString()}
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold font-display tracking-tight text-[#0B1D3A]">
                    {trip.tripTitle}
                  </h1>
                  <p className="text-sm text-slate-600 leading-relaxed">{trip.overview}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 no-print">
                  <button
                    type="button"
                    onClick={() => setViewMode('planner')}
                    className="px-3 py-2 text-xs font-medium text-[#0B1D3A] bg-white border border-[#DCE5F0] hover:bg-sky-50/70 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#0284C7]" />
                    <span>Modify Inputs</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRegenerate}
                    disabled={isGenerating}
                    className="px-3 py-2 text-xs font-medium text-[#0B1D3A] bg-white border border-[#DCE5F0] hover:bg-sky-50/70 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#0D9488] ${isGenerating ? 'animate-spin' : ''}`} />
                    <span>Regenerate</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleSaveTrip}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      isCurrentTripSaved
                        ? 'bg-[#0F3D5E] text-white border-[#0F3D5E]'
                        : 'bg-white text-[#0B1D3A] border-[#DCE5F0] hover:bg-sky-50/70'
                    }`}
                  >
                    {isCurrentTripSaved ? (
                      <BookmarkCheck className="w-3.5 h-3.5" />
                    ) : (
                      <Bookmark className="w-3.5 h-3.5 text-[#F97316]" />
                    )}
                    <span>{isCurrentTripSaved ? 'Saved' : 'Save Trip'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        exportTripToPdf(trip);
                        setPdfDownloaded(true);
                        window.setTimeout(() => setPdfDownloaded(false), 2500);
                      } catch (err: unknown) {
                        const msg =
                          err instanceof Error ? err.message : 'Unable to generate PDF export.';
                        setErrorMessage(msg);
                      }
                    }}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#0284C7] to-[#0D9488] hover:from-[#0369A1] hover:to-[#0F766E] rounded-lg inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {pdfDownloaded ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>{pdfDownloaded ? 'PDF Downloaded' : 'Export PDF'}</span>
                  </button>
                </div>
              </div>

              {/* Optional Weather Outlook Strip */}
              {weatherDays.length > 0 && (
                <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B1D3A] shrink-0">
                    <CloudSun className="w-4 h-4 text-[#F97316]" />
                    <span>Destination Forecast:</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    {weatherDays.map((w) => (
                      <div key={w.date} className="flex items-center gap-1.5 font-mono tabular-nums">
                        <span className="font-sans font-medium text-slate-800">{w.date}:</span>
                        <span>{w.conditionText}</span>
                        {w.maxTempC != null && w.minTempC != null && (
                          <span className="text-slate-500">
                            ({Math.round(w.minTempC)}°–{Math.round(w.maxTempC)}°C)
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Dual-Pane Interactive Dashboard */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start print-full-width">
              <div className="lg:col-span-7 space-y-6">
                <ItineraryTimeline
                  days={trip.days}
                  activeDayNumber={activeDayNumber}
                  onSelectDay={(d) => {
                    setActiveDayNumber(d);
                    if (d === 'all') {
                      setSelectedStopId(trip.days[0]?.stops[0]?.id ?? null);
                    } else {
                      const found = trip.days.find((x) => x.dayNumber === d);
                      setSelectedStopId(found?.stops[0]?.id ?? null);
                    }
                  }}
                  selectedStopId={selectedStopId}
                  onSelectStop={(id) => setSelectedStopId(id)}
                  currency={trip.input.currency}
                  hotels={trip.hotels}
                  localTransportGuide={trip.localTransportGuide}
                  bestTimeTip={trip.bestTimeTip}
                  packingChecklist={trip.packingChecklist}
                  destinationCenter={{
                    lat: trip.input.destinationLat,
                    lng: trip.input.destinationLng,
                  }}
                  onUpdateDays={handleUpdateDays}
                />

                <BudgetCalculator
                  budgetTarget={trip.input.budget}
                  currency={trip.input.currency}
                  travelers={trip.input.travelers}
                  days={trip.input.days}
                  breakdown={trip.budgetBreakdown}
                  onUpdateBreakdown={handleUpdateBreakdown}
                  onUpdateBudgetTarget={handleUpdateBudgetTarget}
                />

                <BudgetChart
                  days={trip.days}
                  breakdown={trip.budgetBreakdown}
                  budgetTarget={trip.input.budget}
                  currency={trip.input.currency}
                  totalDays={trip.input.days}
                />
              </div>

              <div id="map-section" className="lg:col-span-5 lg:sticky lg:top-6 no-print">
                <TravelMap
                  center={{
                    lat: trip.input.destinationLat,
                    lng: trip.input.destinationLng,
                  }}
                  stops={mapStops}
                  selectedStopId={selectedStopId}
                  onSelectStop={setSelectedStopId}
                  activeDayNumber={activeDayNumber}
                />
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-[#DCE5F0] bg-white/90 mt-12 no-print">
        <div className="max-w-[1440px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span className="font-medium text-[#0F3D5E]">
            TripGenie · Personalized Travel Itinerary &amp; Budget Planner
          </span>
          <span>
            Maps, Places, Routing, and Weather powered by OpenStreetMap, OSRM &amp; Open-Meteo
          </span>
        </div>
      </footer>

      <SavedTripsDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        trips={savedTrips}
        onLoadTrip={(loaded) => {
          setTrip(loaded);
          setActiveDayNumber('all');
          setSelectedStopId(loaded.days[0]?.stops[0]?.id ?? null);
          setViewMode('dashboard');
          void fetchWeather(
            loaded.input.destinationLat,
            loaded.input.destinationLng,
            Math.min(5, loaded.input.days)
          );
        }}
        onDeleteTrip={(id) =>
          setSavedTrips((prev) => prev.filter((t) => t.id !== id))
        }
      />
    </div>
  );
}

export default function App() {
  return <TripGenieWorkspace />;
}
