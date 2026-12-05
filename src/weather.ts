/**
 * Været i Bophut akkurat nå, fra MET Norge (api.met.no, fri bruk med kreditering).
 * Svikter det, er svaret null og siden ser ut som før.
 */
export type Weather = { temp: number; rain: boolean; icon: string };
const URL_ = 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=9.53&lon=100.03';

export async function loadWeather(): Promise<Weather | null> {
  const test = new URLSearchParams(location.search).get('weather'); // ?weather=rain til prøving
  try {
    const r = await fetch(URL_);
    if (!r.ok) return null;
    const now = (await r.json()).properties.timeseries[0].data;
    const code = String(test ?? now.next_1_hours?.summary?.symbol_code ?? '');
    const rain = /rain|sleet|thunder/.test(code);
    const icon = rain ? 'rain' : /fog/.test(code) ? 'fog' : /partly|fair/.test(code) ? 'some clouds' : /cloudy/.test(code) ? 'cloudy' : /night/.test(code) ? 'clear night' : 'sunny';
    return { temp: Math.round(now.instant.details.air_temperature), rain, icon };
  } catch { return null; }
}
