import assert from 'node:assert/strict';
import test from 'node:test';
import {filterComponentLibraryEntries} from '../ui/component-library.js';
test('component library list search is accent-insensitive, does not mutate order and returns every match',()=>{
 const entries=Object.freeze([{name:'Közösségi CTA'},{name:'Támogató blokk'},{name:'KÖZÖSSÉGI cím'}]);
 assert.deepEqual(filterComponentLibraryEntries(entries,'  KOZOSSEGI  '),[entries[0],entries[2]]);
 assert.deepEqual(filterComponentLibraryEntries(entries,'támogató'),[entries[1]]);
 assert.deepEqual(filterComponentLibraryEntries(entries,'nem létezik'),[]);
 assert.deepEqual(filterComponentLibraryEntries(entries,''),entries);
});
