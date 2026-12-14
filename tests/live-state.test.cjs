// Value: protects matching configurations across async UI results; seam=none.
// Full app/controller, fake DOM and controlled transport. Real browser/OpenMC
// evidence is separate; these checks do not validate transport physics.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function harness(archive=null) {
  const elements = new Map(), calls = [];
  class Element {
    constructor(){this.value='';this.checked=false;this.disabled=false;this.hidden=false;this.dataset={};this.handlers={};this.classList={toggle(){}};}
    addEventListener(type,fn){this.handlers[type]=fn;}
    setAttribute(key,value){(this.attrs??={})[key]=value;}
    focus(){context.document.activeElement=this;}
    getContext(){return null;}
    getBoundingClientRect(){return {width:400,height:200};}
  }
  const el=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
  let responder;
  const context=vm.createContext({
    document:{getElementById:el,querySelectorAll:()=>[],querySelector:()=>new Element()},
    window:{devicePixelRatio:1,addEventListener(){}},ResizeObserver:class{observe(){}},
    structuredClone,console,setTimeout,clearTimeout,TextEncoder,TextDecoder,Uint8Array,Map,Promise,URL,Blob,
    fetch:async(url,options)=>{
      if(url==='atlas.json')return new Promise(()=>{});
      calls.push({url,payload:JSON.parse(options.body)});
      return {ok:true,json:async()=>responder(url,JSON.parse(options.body))};
    },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/app.js'),'utf8'),context);
  if (archive) {
    context.archive=archive;
    vm.runInContext(`
      drawMap=()=>{};blankMap=()=>{};drawGeometry=()=>{};
      state.atlas=archive;
      archiveSummary(archive);
      loadCase(0);
    `,context);
  } else vm.runInContext(`
    // Rendering is outside these controller checks and is covered in the browser.
    renderFields=()=>{};updateActions=()=>{};drawGeometry=()=>{};
    state.api.prediction=true;state.api.solver=true;
    state.atlas={cases:[3,5].map(thickness=>({
      id:'archive-'+thickness,split:'test',family:'solid',
      config:{family:'solid',thickness,density_scale:1,source_y:0,fast_fraction:.8},
      prediction:[[thickness],[thickness]],uncertainty:[[.1],[.1]],
      reference:[[thickness],[thickness]],stderr:[[.01],[.01]],metrics:{}
    }))};
    loadCase(0);
  `,context);
  return {context,el,calls,run:code=>vm.runInContext(code,context),respond:fn=>{responder=fn;}};
}

function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};}
const model=config=>({prediction:[[config.thickness],[config.thickness]],uncertainty:[[.1],[.1]],seconds:.01,ood:false,config});
const tick=()=>new Promise(r=>setImmediate(r));
function change(h,value){h.el('thickness').value=value;h.el('thickness').handlers.input();}

test('changed draft remains dirty and a later reference obtains its matching prediction',async()=>{
  const h=harness(),pending=deferred();
  h.respond((url,body)=>url==='api/predict'?(body.thickness===3?pending.promise:model(body)):
    {reference:[[body.config.thickness],[body.config.thickness]],stderr:[[.01],[.01]],seconds:.1,seed:body.seed,histories:40000,config:body.config});
  const query=h.run('predict()');await tick();change(h,5);
  pending.resolve(model({family:'solid',thickness:3,density_scale:1,source_y:0,fast_fraction:.8}));
  await query;
  assert.equal(h.run('state.current.config.thickness'),3);
  assert.equal(h.run('state.dirty'),true);
  assert.equal(Number(h.el('thickness').value),5);
  await h.run('simulate()');
  assert.equal(h.calls.filter(call=>call.url==='api/predict').length,2);
  assert.equal(h.run('state.current.config.thickness'),5);
  assert.equal(h.run('state.current.prediction[0][0]'),5);
  assert.equal(h.run('state.current.reference[0][0]'),5);
  assert.equal(h.run('state.dirty'),false);
});

test('late prediction cannot replace a newer archive selection',async()=>{
  const h=harness(),pending=deferred();h.respond(()=>pending.promise);
  const query=h.run('predict()');await tick();h.run('loadCase(1)');
  pending.resolve(model({family:'solid',thickness:3,density_scale:1,source_y:0,fast_fraction:.8}));await query;
  assert.equal(h.run('state.current.id'),'archive-5');
  assert.equal(h.run('state.current.config.thickness'),5);
  assert.equal(h.run('state.busy'),false);
});

test('late reference preserves a newer draft and a newer case selection',async()=>{
  for(const select of [false,true]){
    const h=harness(),pending=deferred();h.respond(()=>pending.promise);
    const compute=h.run('simulate()');await tick();
    if(select)h.run('loadCase(1)');else change(h,5);
    pending.resolve({reference:[[3],[3]],stderr:[[.01],[.01]],seconds:.1,histories:40000});await compute;
    assert.equal(h.run('state.current.config.thickness'),select?5:3);
    assert.equal(h.run('state.dirty'),!select);
    assert.equal(h.run('state.current.prediction[0][0]'),select?5:3);
    assert.equal(h.run('state.current.reference[0][0]'),select?5:3);
    assert.equal(h.run('state.busy'),false);
  }
});

test('superseded prediction never starts the next stage of a reference request', async () => {
  const h = harness();
  const pending = deferred();
  h.respond((url, body) => url === 'api/predict'
    ? pending.promise
    : {reference:[[body.config.thickness],[body.config.thickness]], stderr:[[.01],[.01]], seconds:.1});
  change(h, 4);
  const abandoned = h.run('simulate()');
  await tick();
  h.run('loadCase(1)');
  pending.resolve(model(h.calls[0].payload));
  await abandoned;
  assert.deepEqual(h.calls.map(call => call.url), ['api/predict']);
  assert.equal(h.run('state.current.id'), 'archive-5');
  assert.equal(h.run('state.busy'), false);
  await h.run('simulate()');
  assert.equal(h.calls.at(-1).payload.config.thickness, 5);
  assert.equal(h.run('state.current.reference[0][0]'), 5);
});

const archive=()=>JSON.parse(fs.readFileSync(path.join(__dirname,'../web/atlas.json'),'utf8'));

test('all archived group metrics follow the selected denominator and case',()=>{
  const a=archive(),h=harness(a);
  const summary=h.run('archiveSummary(state.atlas)');
  assert.match(summary,/24\/24 held-out fields/);
  assert.match(summary,/96.67% of cells.*4\/12 whole fields/);
  for(const [index,c] of a.cases.entries()){
    h.run(`loadCase(${index})`);
    for (const [energy,group] of [['all',null],['0','slow'],['1','fast']]){
      h.run(`state.energy='${energy}';renderFields()`);
      const expected=group?c.metrics.group_relative_l2[group]:c.metrics.relative_l2;
      assert.equal(h.el('field-error').textContent,(100*expected).toFixed(2)+'%');
      const selected=k=>group?c[k][Number(energy)]:c[k].flat();
      const r=selected('reference'),p=selected('prediction'),u=selected('uncertainty');
      const inside=r.filter((v,i)=>Math.abs(p[i]-v)<=u[i]).length;
      assert.ok(h.el('coverage-detail').textContent.startsWith(`${inside} of ${r.length} inside`));
      assert.equal(h.el('next-miss').disabled,inside===r.length);
      if(c.split==='ood')assert.match(h.el('coverage-detail').textContent,/outside calibration/);
    }
  }
});

test('cell control revisits interval exceptions and follows keyboard rows',()=>{
  const h=harness(archive());
  assert.match(h.el('error-detail').textContent,/sum map 6.67%/);
  h.run('loadCase(33)');
  const slider=h.el('cell-position');
  h.el('next-miss').handlers.click();
  assert.equal(h.context.document.activeElement,slider);
  assert.match(slider.attrs['aria-valuetext'],/outside/);
  assert.equal(h.el('cell-readout').textContent,slider.attrs['aria-valuetext']);
  slider.value='7';
  slider.handlers.input();
  slider.handlers.keydown({key:'ArrowUp',preventDefault(){}});
  assert.equal(slider.value,'31');
  assert.match(h.el('cell-readout').textContent,/Column 8, row 2/);
  h.run('loadCase(0)');
  assert.equal(slider.value,'0');
  assert.equal(h.el('next-miss').disabled,true);
  assert.doesNotMatch(h.el('cell-readout').textContent,/outside/);
});

test('sum cancellation never supplies a joint success and zero reference stays undefined',()=>{
  const h=harness(archive());
  h.run(`
    const pair=v=>[Array(480).fill(v),Array(480).fill(v)];
    state.current.reference=pair(1); state.current.prediction=pair(1);
    state.current.prediction[0][0]=1.25;state.current.prediction[1][0]=.75;
    state.current.uncertainty=pair(.125);
    renderFields();
  `);
  assert.match(h.el('error-detail').textContent,/sum map 0.00%/);
  assert.match(h.el('coverage-detail').textContent,/958 of 960.*missed/);
  h.run('state.current.reference=pair(0);renderFields()');
  assert.equal(h.el('field-error').textContent,'—');
  h.run('state.current.reference=undefined;renderFields()');
  assert.equal(h.el('coverage').textContent,'—');
  assert.match(h.el('cell-readout').textContent,/Awaiting reference/);
});

test('malformed archive cells and reversed groups cannot produce a summary',()=>{
  const a=archive();a.cases[0].reference[0][8]=null;
  assert.throws(()=>harness(a),/Incomplete reference/);
  const b=archive();b.groups.reverse();
  assert.throws(()=>harness(b),/group order/);
});

test('only the complete held-out and shifted cohorts can produce a study summary',()=>{
  const valid=archive();
  const h=harness(valid);
  function summarize(a) {
    h.context.candidate=a;
    return h.run('archiveSummary(candidate)');
  }
  for (const change of [
    a=>{[a.cases[0].split,a.cases[33].split]=[a.cases[33].split,a.cases[0].split];},
    a=>{a.cases[33]=a.cases[24];},
    a=>{a.cases.length=24;},
    a=>{a.cases.splice(0,24);},
    a=>{a.cases[24].config.family='solid';},
    a=>{a.cases[27].family='solid';},
    a=>{a.cases[2].seed+=1;},
    a=>{a.cases[1].id='test-011';},
    a=>{[a.cases[3].id,a.cases[10].id]=[a.cases[10].id,a.cases[3].id];}
  ]) {
    const candidate=structuredClone(valid);
    change(candidate);
    assert.throws(()=>summarize(candidate),/archive identity|archived cases|archive case ID/i);
  }
  const reordered=structuredClone(valid);
  reordered.cases.reverse();
  assert.equal(summarize(reordered),summarize(valid));
});
