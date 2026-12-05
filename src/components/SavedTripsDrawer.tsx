import React from 'react';
import { Trash2, X } from 'lucide-react';
import { CURRENCIES, GeneratedTrip } from '../types/trip';

interface SavedTripsDrawerProps {
  open: boolean;
  onClose: () => void;
  trips: GeneratedTrip[];
  onLoadTrip: (trip: GeneratedTrip) => void;
  onDeleteTrip: (id: string) => void;
}

export const SavedTripsDrawer: React.FC<SavedTripsDrawerProps> = ({
  open,
  onClose,
  trips,
  onLoadTrip,
  onDeleteTrip,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#07152B]/40 backdrop-blur-[2px]">
      <div className="w-full max-w-md bg-white h-full border-l border-[#DCE5F0] flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-[#DCE5F0] bg-gradient-to-r from-[#0B1D3A] to-[#0F3D5E] text-white flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Saved Itineraries</h2>
            <p className="text-xs text-sky-200/90">
              Stored locally in your browser for quick recall.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved trips"
            className="p-2 rounded-lg text-sky-100 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {trips.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-[#0B1D3A]">No saved trips yet</p>
              <p className="text-xs text-slate-500">
                Generate an itinerary and click Save Trip to keep it in your history.
              </p>
            </div>
          ) : (
            trips.map((trip) => {
              const symbol = CURRENCIES[trip.input.currency].symbol;
              return (
                <div key={trip.id} className="p-5 flex items-start justify-between gap-4 hover:bg-sky-50/40 transition-colors">
                  <button
                    type="button"
                    onClick={() => {
                      onLoadTrip(trip);
                      onClose();
                    }}
                    className="text-left min-w-0 flex-1 space-y-1 cursor-pointer group"
                  >
                    <div className="text-xs text-[#0284C7] font-mono tabular-nums font-medium">
                      {trip.input.days} days · {symbol}
                      {trip.input.budget.toLocaleString()} · {trip.input.travelStyle}
                    </div>
                    <div className="text-sm font-semibold text-[#0B1D3A] group-hover:text-[#0284C7] truncate">
                      {trip.tripTitle}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {trip.input.destination}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteTrip(trip.id)}
                    aria-label={`Delete ${trip.tripTitle}`}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
