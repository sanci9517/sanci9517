// One shared list drives both layout preset eligibility and container-level
// Flex/Grid Inspector fields, so their type contracts cannot drift apart.
export const LAYOUT_TYPES = Object.freeze([
  'section','container','row','columns','flex','grid','stack','group','slot',
  'card','panel','navbar','menu','footer','sidebar','absolute','sticky','overlay','component','custom'
]);

// Native CSS Grid values shared by the Inspector and responsive recipes. The
// bounded 12-track/auto-span pattern adapts Bootstrap 5.3's MIT-licensed CSS
// Grid approach (scss/_grid.scss and scss/mixins/_grid.scss) to the Page Model;
// it does not load Bootstrap, generated classes, or any dependency at runtime.
export const GRID_TRACK_LIMIT = 12;
export const gridTrackList = count => `repeat(${count}, minmax(0, 1fr))`;
export const GRID_FLOW_TRACKS = Object.freeze({
  compact:'repeat(auto-fit, minmax(min(100%, 160px), 1fr))',
  spacious:'repeat(auto-fit, minmax(min(100%, 240px), 1fr))'
});
export const GRID_SIDEBAR_TRACKS = Object.freeze({
  right:'minmax(0, 2fr) minmax(0, 1fr)',
  left:'minmax(0, 1fr) minmax(0, 2fr)'
});
