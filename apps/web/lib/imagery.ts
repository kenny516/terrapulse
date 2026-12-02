/**
 * Satellite imagery from NASA GIBS (Global Imagery Browse Services):
 * free, no API key, standard web map tiles.
 * https://www.earthdata.nasa.gov/gibs
 */
const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best';

/** Cloud-free composite with relief and ocean depth. */
export const BLUE_MARBLE = {
  tiles: [
    `${GIBS}/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg`,
  ],
  tileSize: 256,
  maxzoom: 8,
  attribution: 'Imagerie NASA GIBS — Blue Marble',
};

/** True-color image of a given day (VIIRS on Suomi NPP), available a few hours after capture. */
export function dailyImagery(date: string) {
  return {
    tiles: [
      `${GIBS}/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${date}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
    ],
    tileSize: 256,
    maxzoom: 9,
    attribution: `Imagerie NASA GIBS — VIIRS ${date}`,
  };
}

/** Most recent day with a complete global image: yesterday, in UTC. */
export function latestCompleteDay(now = new Date()): string {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  return day.toISOString().slice(0, 10);
}
