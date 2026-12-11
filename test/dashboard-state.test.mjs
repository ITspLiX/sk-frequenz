import test from 'node:test';
import assert from 'node:assert/strict';
import {controlState,queueSummary} from '../public/dashboard-state.js';

test('queued tracks can be stopped before voice playback while unavailable playback controls stay disabled',()=>{
 const room={provider:'discord',current:null,connected:false,tracks:[{duration:120},{duration:60}]};
 assert.deepEqual(controlState({online:true},room),{add:true,pause:false,skip:false,stop:true,shuffle:true,leave:false,move:true});
 assert.equal(controlState({online:true},room,{busy:true}).stop,false);
 assert.equal(controlState({online:true},room,{stale:true}).add,false);
 assert.equal(controlState({online:false},room).move,false);
});
test('TeamSpeak controls require a linked online identity and do not expose unsupported move actions',()=>{
 const room={provider:'teamspeak',online:true,linked:false,current:{},connected:true,tracks:[]};
 assert.equal(controlState({online:true},room).skip,false);room.linked=true;
 assert.equal(controlState({online:false},room).skip,true);assert.equal(controlState({online:true},room).move,false);
 assert.equal(controlState({online:true},null).add,false);
});
test('queue duration counts pending songs only and marks missing duration without inventing time',()=>{
 assert.deepEqual(queueSummary({current:{duration:999},tracks:[{duration:123},{duration:null},{duration:60},{duration:-1}]}),{count:4,seconds:183,unknown:true});
 assert.deepEqual(queueSummary(null),{count:0,seconds:0,unknown:false});
});
