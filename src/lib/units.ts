export type Kind = 'Length' | 'Weight' | 'Temperature' | 'Area' | 'Volume' | 'Speed' | 'File size';
const SQFT = 0.09290304;
export const UNITS: Record<Kind, { first: [string, string]; units: Record<string, number> }> = {
  Length: { first: ['feet', 'metres'], units: { millimetres: 0.001, centimetres: 0.01, metres: 1, kilometres: 1000, inches: 0.0254, feet: 0.3048, yards: 0.9144, miles: 1609.344, 'nautical miles': 1852 } },
  Weight: { first: ['kilograms', 'pounds'], units: { milligrams: 1e-6, grams: 0.001, kilograms: 1, tonnes: 1000, ounces: 0.028349523125, pounds: 0.45359237, stone: 6.35029318, tola: 0.0116638038 } },
  Temperature: { first: ['Celsius', 'Fahrenheit'], units: { Celsius: 1, Fahrenheit: 1, Kelvin: 1 } },
  Area: { first: ['marla (272.25 sq ft)', 'square feet'], units: { 'square centimetres': 1e-4, 'square metres': 1, 'square kilometres': 1e6, 'square inches': SQFT / 144, 'square feet': SQFT, 'square yards': SQFT * 9, 'marla (272.25 sq ft)': SQFT * 272.25, 'marla (225 sq ft)': SQFT * 225, 'kanal (20 marla of 272.25)': SQFT * 5445, acres: SQFT * 43560, hectares: 1e4 } },
  Volume: { first: ['litres', 'US gallons'], units: { millilitres: 0.001, litres: 1, 'cubic metres': 1000, 'metric teaspoons': 0.005, 'metric tablespoons': 0.015, 'metric cups': 0.25, 'US cups': 0.2365882365, 'US pints': 0.473176473, 'US gallons': 3.785411784, 'UK pints': 0.56826125, 'UK gallons': 4.54609, 'cubic feet': 28.316846592 } },
  Speed: { first: ['kilometres an hour', 'miles an hour'], units: { 'metres a second': 1, 'kilometres an hour': 1 / 3.6, 'miles an hour': 0.44704, knots: 1852 / 3600 } },
  'File size': { first: ['MB', 'KB'], units: { bytes: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, 'KiB (1,024 bytes)': 1024, 'MiB (1,024 KiB)': 1048576, 'GiB (1,024 MiB)': 1073741824 } },
};

export function convert(kind: Kind, n: number, from: string, to: string): number {
  if (kind !== 'Temperature') return (n * UNITS[kind].units[from]) / UNITS[kind].units[to];
  const c = from === 'Celsius' ? n : from === 'Kelvin' ? n - 273.15 : ((n - 32) * 5) / 9;
  if (c < -273.15 - 1e-9) return NaN;
  return to === 'Celsius' ? c : to === 'Kelvin' ? c + 273.15 : (c * 9) / 5 + 32;
}
