import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  ExternalLink,
  Hotel,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import {
  CURRENCIES,
  CurrencyCode,
  HotelRecommendation,
  ItineraryDay,
  ItineraryStop,
} from '../types/trip';
import {
  PlaceSuggestion,
  useAutocompleteSuggestions,
} from '../hooks/useAutocompleteSuggestions';

interface ItineraryTimelineProps {
  days: ItineraryDay[];
  activeDayNumber: number | 'all';
  onSelectDay: (day: number | 'all') => void;
  selectedStopId: string | null;
  onSelectStop: (stopId: string) => void;
  currency: CurrencyCode;
  hotels: HotelRecommendation[];
  localTransportGuide: string;
  bestTimeTip: string;
  packingChecklist: string[];
  destinationCenter: { lat: number; lng: number };
  onUpdateDays: (nextDays: ItineraryDay[]) => void;
}

export const ItineraryTimeline: React.FC<ItineraryTimelineProps> = ({
  days,
  activeDayNumber,
  onSelectDay,
  selectedStopId,
  onSelectStop,
  currency,
  hotels,
  localTransportGuide,
  bestTimeTip,
  packingChecklist,
  destinationCenter,
  onUpdateDays,
}) => {
  const [editMode, setEditMode] = useState(false);
  const [addingToDay, setAddingToDay] = useState<number | null>(null);
  const [placeQuery, setPlaceQuery] = useState('');

  const { suggestions, isLoading: searchingPlaces, resetSession } =
    useAutocompleteSuggestions(addingToDay !== null ? placeQuery : '', {
      lat: destinationCenter.lat,
      lng: destinationCenter.lng,
    });

  const symbol = CURRENCIES[currency].symbol;
  const visibleDays =
    activeDayNumber === 'all'
      ? days
      : days.filter((d) => d.dayNumber === activeDayNumber);

  const handleMoveStop = (dayNumber: number, stopIdx: number, direction: -1 | 1) => {
    const nextDays = days.map((day) => {
      if (day.dayNumber !== dayNumber) return day;
      const targetIdx = stopIdx + direction;
      if (targetIdx < 0 || targetIdx >= day.stops.length) return day;
      const copy = [...day.stops];
      const [moved] = copy.splice(stopIdx, 1);
      copy.splice(targetIdx, 0, moved);
      return { ...day, stops: copy };
    });
    onUpdateDays(nextDays);
  };

  const handleDeleteStop = (dayNumber: number, stopId: string) => {
    const nextDays = days.map((day) => {
      if (day.dayNumber !== dayNumber) return day;
      return { ...day, stops: day.stops.filter((s) => s.id !== stopId) };
    });
    onUpdateDays(nextDays);
  };

  const handleStopCostChange = (dayNumber: number, stopId: string, cost: number) => {
    const nextDays = days.map((day) => {
      if (day.dayNumber !== dayNumber) return day;
      return {
        ...day,
        stops: day.stops.map((s) =>
          s.id === stopId ? { ...s, estimatedCost: Math.max(0, Math.round(cost)) } : s
        ),
      };
    });
    onUpdateDays(nextDays);
  };

  const handleAddVerifiedPlace = (
    dayNumber: number,
    suggestion: PlaceSuggestion
  ) => {
    const newStop: ItineraryStop = {
      id: `day-${dayNumber}-custom-${Date.now()}`,
      placeId: suggestion.placeId,
      name: suggestion.name,
      address: suggestion.address,
      lat: suggestion.lat,
      lng: suggestion.lng,
      rating: null,
      userRatingCount: null,
      googleMapsUri: `https://www.openstreetmap.org/?mlat=${suggestion.lat.toFixed(
        6
      )}&mlon=${suggestion.lng.toFixed(6)}#map=16/${suggestion.lat.toFixed(
        6
      )}/${suggestion.lng.toFixed(6)}`,
      startTime: '04:00 PM',
      endTime: '05:30 PM',
      durationMinutes: 90,
      category: suggestion.category || 'Custom Stop',
      description: 'Added by you to this day.',
      travelTip: 'Check local opening hours before heading out.',
      estimatedCost: 0,
      costCategory: 'activities',
    };

    const nextDays = days.map((day) =>
      day.dayNumber === dayNumber
        ? { ...day, stops: [...day.stops, newStop] }
        : day
    );
    onUpdateDays(nextDays);
    setPlaceQuery('');
    setAddingToDay(null);
    resetSession();
  };

  return (
    <div id="itinerary-section" className="space-y-6">
      {/* Day Filter Bar & Edit Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DCE5F0] rounded-xl p-2 shadow-xs">
        <div className="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => onSelectDay('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeDayNumber === 'all'
                ? 'bg-[#0F3D5E] text-white'
                : 'text-slate-600 hover:bg-sky-50 hover:text-[#0B1D3A]'
            }`}
          >
            All Days
          </button>
          {days.map((day) => (
            <button
              key={day.dayNumber}
              type="button"
              onClick={() => onSelectDay(day.dayNumber)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeDayNumber === day.dayNumber
                  ? 'bg-[#0284C7] text-white'
                  : 'text-slate-600 hover:bg-sky-50 hover:text-[#0B1D3A]'
              }`}
            >
              Day {day.dayNumber}
              {day.dateLabel ? ` · ${day.dateLabel}` : ''}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            setEditMode((prev) => !prev);
            setAddingToDay(null);
          }}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer no-print ${
            editMode
              ? 'bg-[#0D9488] text-white border-[#0D9488]'
              : 'bg-white text-[#0B1D3A] border-[#DCE5F0] hover:bg-sky-50'
          }`}
        >
          {editMode ? <Check className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5 text-[#0284C7]" />}
          <span>{editMode ? 'Done Editing' : 'Edit Itinerary'}</span>
        </button>
      </div>

      {/* Day Cards */}
      {visibleDays.map((day) => {
        const dayTotal = day.stops.reduce((acc, s) => acc + s.estimatedCost, 0);
        return (
          <section
            key={day.dayNumber}
            className="bg-white border border-[#DCE5F0] rounded-xl overflow-hidden shadow-xs"
          >
            <div className="px-6 py-4 border-b border-[#DCE5F0] bg-gradient-to-r from-[#F0F7FF] to-[#F2FBF9] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#0284C7]">
                  Day {day.dayNumber}
                  {day.dateLabel ? ` · ${day.dateLabel}` : ''}
                </div>
                <h3 className="text-lg font-semibold text-[#0B1D3A] mt-0.5">
                  {day.theme}
                </h3>
                {day.summary && (
                  <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                    {day.summary}
                  </p>
                )}
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">Est. day activity &amp; meal spend</div>
                <div className="text-base font-semibold font-mono tabular-nums text-[#0B1D3A]">
                  {symbol}
                  {dayTotal.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Chronological Stops */}
            <div className="divide-y divide-slate-100">
              {day.stops.map((stop, idx) => {
                const isSelected = selectedStopId === stop.id;
                return (
                  <div
                    key={stop.id}
                    onClick={() => onSelectStop(stop.id)}
                    className={`p-5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-sky-50/70' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0 mt-0.5 ${
                            isSelected
                              ? 'bg-[#EA580C] text-white shadow-xs'
                              : 'bg-[#0F3D5E] text-white'
                          }`}
                        >
                          {idx + 1}
                        </span>

                        <div className="min-w-0 space-y-1.5">
                          {/* Unboxed inline metadata */}
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                            <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              {stop.startTime} – {stop.endTime}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans">{stop.category}</span>
                            {stop.rating != null && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 text-slate-700">
                                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                                  {stop.rating.toFixed(1)}
                                  {stop.userRatingCount != null
                                    ? ` (${stop.userRatingCount.toLocaleString()})`
                                    : ''}
                                </span>
                              </>
                            )}
                          </div>

                          <h4 className="text-base font-semibold text-slate-900 leading-snug">
                            {stop.name}
                          </h4>

                          {stop.address && (
                            <p className="text-xs text-slate-500 flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{stop.address}</span>
                            </p>
                          )}

                          <p className="text-sm text-slate-700 leading-relaxed pt-0.5">
                            {stop.description}
                          </p>

                          {stop.travelTip && (
                            <p className="text-xs text-slate-600 pt-0.5">
                              <span className="font-semibold text-slate-800">Tip:</span>{' '}
                              {stop.travelTip}
                            </p>
                          )}

                          {stop.transportToNext && idx < day.stops.length - 1 && (
                            <p className="text-xs text-[#0D9488] font-medium pt-1">
                              Next stop: {stop.transportToNext}
                            </p>
                          )}

                          {/* Action links */}
                          <div
                            className="flex flex-wrap items-center gap-4 pt-2 no-print"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <a
                              href={stop.googleMapsUri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-medium text-[#0284C7] hover:underline inline-flex items-center gap-1"
                            >
                              <span>View on Map</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <a
                              href={`https://www.openstreetmap.org/directions?to=${stop.lat},${stop.lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-medium text-slate-700 hover:underline inline-flex items-center gap-1"
                            >
                              <Navigation className="w-3 h-3" />
                              <span>Directions</span>
                            </a>
                          </div>
                        </div>
                      </div>

                      {/* Right column: Cost & Edit actions */}
                      <div
                        className="shrink-0 text-right space-y-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {editMode ? (
                          <div className="space-y-2">
                            <div className="flex items-center justify-end gap-1">
                              <span className="text-xs font-mono text-slate-500">
                                {symbol}
                              </span>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={stop.estimatedCost === 0 ? '' : String(stop.estimatedCost)}
                                placeholder="0"
                                aria-label={`Estimated cost for ${stop.name}`}
                                onChange={(e) => {
                                  const cleaned = e.target.value.replace(/[^0-9]/g, '');
                                  handleStopCostChange(
                                    day.dayNumber,
                                    stop.id,
                                    cleaned === '' ? 0 : Number(cleaned)
                                  );
                                }}
                                className="w-20 px-2 py-1 text-right text-xs font-mono tabular-nums border border-slate-300 rounded focus:outline-none focus:border-[#13315C]"
                              />
                            </div>
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveStop(day.dayNumber, idx, -1)}
                                title="Move up"
                                className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === day.stops.length - 1}
                                onClick={() => handleMoveStop(day.dayNumber, idx, 1)}
                                title="Move down"
                                className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteStop(day.dayNumber, stop.id)}
                                title="Remove stop"
                                className="p-1.5 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                            {stop.estimatedCost > 0
                              ? `${symbol}${stop.estimatedCost.toLocaleString()}`
                              : 'Free'}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add real place to day in Edit Mode */}
            {editMode && (
              <div className="p-4 border-t border-slate-200 bg-slate-50/70 no-print">
                {addingToDay === day.dayNumber ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={placeQuery}
                          onChange={(e) => setPlaceQuery(e.target.value)}
                          placeholder="Search OpenStreetMap places to add a stop..."
                          className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#13315C]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAddingToDay(null);
                          setPlaceQuery('');
                        }}
                        className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    {searchingPlaces && (
                      <p className="text-xs text-slate-500">Searching places...</p>
                    )}
                    {suggestions.length > 0 && (
                      <ul className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-48 overflow-y-auto">
                        {suggestions.map((s) => (
                          <li key={s.placeId}>
                            <button
                              type="button"
                              onClick={() => handleAddVerifiedPlace(day.dayNumber, s)}
                              className="w-full text-left px-3 py-2 text-xs text-slate-800 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                              <span className="truncate">{s.label}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingToDay(day.dayNumber);
                      setPlaceQuery('');
                    }}
                    className="text-xs font-medium text-[#0284C7] hover:text-[#0B1D3A] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add place to Day {day.dayNumber}</span>
                  </button>
                )}
              </div>
            )}
          </section>
        );
      })}

      {/* Hotel Recommendations */}
      {hotels.length > 0 && (
        <section className="bg-white border border-[#DCE5F0] rounded-xl p-6 space-y-4 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="text-lg font-semibold text-[#0B1D3A] flex items-center gap-2">
              <Hotel className="w-5 h-5 text-[#0284C7]" />
              <span>Recommended Stays</span>
            </h3>
            <span className="text-xs text-slate-500">Matched to your travel style</span>
          </div>

          <div className="divide-y divide-slate-100">
            {hotels.map((hotel) => (
              <div
                key={hotel.placeId}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-start justify-between gap-4"
              >
                <div className="space-y-1 max-w-xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                    {hotel.rating != null && (
                      <span className="inline-flex items-center gap-1 text-slate-700">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        {hotel.rating.toFixed(1)}
                        {hotel.userRatingCount != null
                          ? ` (${hotel.userRatingCount.toLocaleString()})`
                          : ''}
                      </span>
                    )}
                    {hotel.address && (
                      <>
                        {hotel.rating != null && <span aria-hidden="true">·</span>}
                        <span className="font-sans">{hotel.address}</span>
                      </>
                    )}
                  </div>
                  <h4 className="text-sm font-semibold text-[#0B1D3A]">{hotel.name}</h4>
                  <p className="text-xs text-slate-600">{hotel.whyItFits}</p>
                </div>

                <div className="text-right space-y-1 shrink-0">
                  <div className="text-sm font-semibold font-mono tabular-nums text-[#0B1D3A]">
                    {symbol}
                    {hotel.estimatedNightlyRate.toLocaleString()}{' '}
                    <span className="text-xs font-normal text-slate-500">/ night</span>
                  </div>
                  <a
                    href={hotel.googleMapsUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-[#0284C7] hover:underline inline-flex items-center gap-1 no-print"
                  >
                    <span>View on Map</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Practical Travel Suggestions & Packing Checklist */}
      <section className="bg-white border border-[#DCE5F0] rounded-xl p-6 grid grid-cols-1 md:grid-cols-2 gap-6 shadow-xs">
        <div className="space-y-3">
          <h3 className="text-base font-semibold text-[#0B1D3A]">Local Travel Guide</h3>
          <p className="text-sm text-slate-600 leading-relaxed">{localTransportGuide}</p>
          <p className="text-xs text-slate-500 leading-relaxed">
            <span className="font-semibold text-[#0F3D5E]">Timing advice:</span> {bestTimeTip}
          </p>
        </div>

        {packingChecklist.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-[#0B1D3A]">Packing Essentials</h3>
            <ul className="space-y-1.5 text-sm text-slate-700">
              {packingChecklist.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
};
