# TripGenie – AI Travel Planner

An AI-powered personalized travel itinerary planner built with React, TypeScript, Express, Google Gemini (free tier), Leaflet + OpenStreetMap, OSRM routing, and Open-Meteo weather. Enter a destination, trip duration, budget, traveler count, style, and interests to generate a day-by-day schedule grounded in real places with interactive route mapping, live budget estimation, analytics charts, and one-click PDF export.

**100% Free API Stack (No Credit Card Required):**
- **AI Itinerary Generation**: Google Gemini API (`GEMINI_API_KEY` free tier from Google AI Studio)
- **Interactive Maps & Tiles**: Leaflet + OpenStreetMap (no API key)
- **Place Search & Discovery**: OpenStreetMap Photon, Nominatim & Wikipedia GeoSearch (no API key)
- **Route Polylines & Travel Time**: OSRM Public Routing API (no API key)
- **Destination Weather Forecast**: Open-Meteo API (no API key)

## Features

- **Smart Trip Configuration**: Destination autocomplete, duration/date picker, traveler count, multi-currency budget input, travel styles, and activity interests.
- **Real Places & AI Itinerary**: Grounds attractions, restaurants, and stays in real OpenStreetMap and Wikipedia coordinates, then builds a structured day-by-day plan with Gemini.
- **Interactive Route Map**: Color-coded daily Leaflet markers, Drive/Walk/Transit route polylines via OSRM, stop previews, and direct OpenStreetMap navigation links.
- **Live Budget Estimator & Analytics Charts**: Editable category breakdown (Accommodation, Food, Transport, Activities), editable target budget, proportional rebalancing, interactive daily stacked spend bar chart, and category share donut chart.
- **Stage 2 Enhancements**: Destination weather forecast, recommended stays, inline itinerary editing/reordering/adding stops, saved trip history, and one-click PDF file export.

## Running Locally in VS Code

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and add your free Gemini API key:
   ```bash
   cp .env.example .env
   ```
   *(In Windows PowerShell, use `Copy-Item .env.example .env`.)*
   - `GEMINI_API_KEY`: Get a free key (no credit card needed) at [Google AI Studio](https://aistudio.google.com/apikey).

3. **Start the development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

4. **Build for production**:
   ```bash
   npm run build
   npm start
   ```

## Pushing to GitHub

1. Initialize Git (if not already initialized):
   ```bash
   git init
   git add .
   git commit -m "Initial commit: TripGenie AI Travel Planner"
   ```
2. Create a new repository on GitHub, then link and push:
   ```bash
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo-name>.git
   git push -u origin main
   ```
   *(Note: `.env` files are automatically excluded by `.gitignore` so your API key stays private.)*
