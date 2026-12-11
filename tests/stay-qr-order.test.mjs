import test from 'node:test';
import assert from 'node:assert/strict';
import { starts, roundTrip, toggle, directions } from '../public/web/stay/engine.mjs';

const origin={...starts.gwangalli,title:'Gwangalli'};
const stops=['Café','Shop','Walk','Event'].map((title,i)=>({title,lat:origin.lat+[.012,.001,.003,.006][i],lon:origin.lon}));
const titles=points=>points.map(p=>p.title);

test('lodging manual route preserves four picks and the departure/return coordinates',()=>{
  const trip=roundTrip(stops,origin,{preserveOrder:true});
  assert.deepEqual(titles(trip),['Gwangalli','Café','Shop','Walk','Event','Gwangalli']);
  assert.deepEqual(trip[0],trip.at(-1));
  const segments=new URL(directions(trip)).pathname.split('/').slice(4).map(decodeURIComponent);
  assert.deepEqual(segments.map(x=>x.split(',')[0]),titles(trip));
  assert.equal(segments[0],segments.at(-1));
});

test('removing a lodging stop preserves the order of the others; fifth pick is rejected',()=>{
  const extra={title:'Extra',lat:origin.lat+.008,lon:origin.lon};
  assert.equal(toggle(stops,extra),stops);
  assert.deepEqual(titles(roundTrip(toggle(stops,stops[1]),origin,{preserveOrder:true})),['Gwangalli','Café','Walk','Event','Gwangalli']);
});

test('non-lodging route retains nearest-next default',()=>{
  assert.equal(roundTrip(stops,origin)[1].title,'Shop');
});
