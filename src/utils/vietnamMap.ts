// Viewport extent including Vietnam's mainland and offshore map area.
// Address country membership is validated by the backend using provider countrycode.
export const VIETNAM_MAP_BOUNDS: [[number, number], [number, number]] = [[6, 101], [24, 118]]
export const VIETNAM_MAP_CENTER: [number, number] = [16.0544, 108.2022]
export function withinVietnamMap(latitude: number, longitude: number) {
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    && latitude >= 6 && latitude <= 24 && longitude >= 101 && longitude <= 118
}
