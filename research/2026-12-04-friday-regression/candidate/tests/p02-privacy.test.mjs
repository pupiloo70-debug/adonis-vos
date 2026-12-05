import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeP02SyntheticInput as normalize} from '../src/p02-input-boundary.mjs';
const valid=()=>({schema:'ADONIS-0.3-CONTEXT/SYNTHETIC-1',synthetic:true,case_id:'SYNTHETIC',statements:[],records:[],remedies:[]});
test('record raw text field must not cross public synthetic boundary',()=>{const a=valid();a.records.push({id:'R',raw_text:'SYNTHETIC PLACEHOLDER'});assert.throws(()=>normalize(a),/RAW_PRIVATE_TEXT/);});
test('nested raw transcript field must not cross public synthetic boundary',()=>{const a=valid();a.remedies.push({id:'M',metadata:{raw_transcript:'SYNTHETIC PLACEHOLDER'}});assert.throws(()=>normalize(a),/RAW_PRIVATE_TEXT/);});
