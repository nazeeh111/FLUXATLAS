'use strict';
const $ = (id) => document.getElementById(id);
const params = ['thickness', 'density_scale', 'source_y', 'fast_fraction'];
const state = { atlas: null, current: null, energy: 'all', logarithmic: true, diagnostic: 'absolute', api: { prediction: false, solver: false }, dirty: false, busy: false, draftRevision: 0, geometry: { yaw: -.65, pitch: .52 }, maps: new Map() };
const palette = ['#102b43','#245c76','#5c9b9b','#c1d9b1','#f0cf79','#d66339'];
const diagnosticPalette = ['#f0e7cf','#e4c69d','#dba678','#bc7150','#8a3a2a'];
const number = (n, digits=2) => n!=null && Number.isFinite(Number(n)) ? Number(n).toFixed(digits) : '—';
const percent = (n, digits=1) => n!=null && Number.isFinite(Number(n)) ? `${(Number(n)*100).toFixed(digits)}%` : '—';
const scientific = (n) => n!=null && Number.isFinite(Number(n)) ? Number(n) === 0 ? '0' : Number(n).toExponential(2) : '—';
const timeLabel = (n) => n!=null && Number.isFinite(Number(n)) ? Number(n) < 1 ? `${(Number(n)*1000).toFixed(2)} ms` : `${Number(n).toFixed(2)} s` : '—';
function flatten(a) { return Array.isArray(a) ? a.flat(Infinity).map(Number) : []; }
function field(a) { const all=flatten(a), count=state.atlas.grid.nx*state.atlas.grid.ny; if(!all.length)return []; return state.energy === 'all' ? Array.from({length:count},(_,i)=>(all[i]||0)+(all[i+count]||0)) : all.slice(Number(state.energy)*count,(Number(state.energy)+1)*count); }
function lerpColor(colors,t) {t=Math.min(1,Math.max(0,t));const a=t*(colors.length-1), i=Math.min(colors.length-2,Math.floor(a)), f=a-i; const c=colors[i].match(/\w\w/g).map(x=>parseInt(x,16)),d=colors[i+1].match(/\w\w/g).map(x=>parseInt(x,16));return `rgb(${c.map((v,j)=>Math.round(v+(d[j]-v)*f)).join(',')})`;}
function resize(canvas) { const r=canvas.getBoundingClientRect(), dpr=Math.min(window.devicePixelRatio||1,2);if(!r.width||!r.height)return null; const w=Math.round(r.width*dpr),h=Math.round(r.height*dpr);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);return {ctx,w:r.width,h:r.height}; }
function getScale(values) { const positive=values.filter(v=>Number.isFinite(v)&&v>0);const max=positive.length?Math.max(...positive):1,rawMin=positive.length?Math.min(...positive):0;return {max,min:state.logarithmic?Math.max(rawMin,max*1e-5):0}; }
function drawMap(id,values,scale,colors=palette) { const canvas=$(id),s=resize(canvas);if(!s)return; const {ctx,w,h}=s,g=state.atlas.grid,p={l:w<220?26:32,r:11,t:8,b:27},pw=w-p.l-p.r,ph=h-p.t-p.b;const x0=g.x_edges[0],x1=g.x_edges.at(-1),y0=g.y_edges[0],y1=g.y_edges.at(-1), log=state.logarithmic;ctx.fillStyle='#faf9f4';ctx.fillRect(0,0,w,h);const v=values.length?values:Array(g.nx*g.ny).fill(0);for(let y=0;y<g.ny;y++)for(let x=0;x<g.nx;x++){const a=v[y*g.nx+x];if(!Number.isFinite(a)){ctx.fillStyle=(x+y)%2?'#c9d0cb':'#e1e4de';ctx.fillRect(p.l+x*pw/g.nx,p.t+(g.ny-y-1)*ph/g.ny,Math.ceil(pw/g.nx+.2),Math.ceil(ph/g.ny+.2));continue;}let t=log? a>0?(Math.log(Math.max(scale.min,a))-Math.log(scale.min))/(Math.log(scale.max)-Math.log(scale.min)||1):0:a/(scale.max||1);ctx.fillStyle=lerpColor(colors,t);const rx=p.l+x*pw/g.nx,ry=p.t+(g.ny-y-1)*ph/g.ny;ctx.fillRect(rx,ry,Math.ceil(pw/g.nx+.2),Math.ceil(ph/g.ny+.2));}ctx.save();ctx.beginPath();ctx.rect(p.l,p.t,pw,ph);ctx.clip();const X=(x)=>p.l+(x-x0)/(x1-x0)*pw,Y=(y)=>p.t+(y1-y)/(y1-y0)*ph,c=state.current.config;ctx.strokeStyle='rgba(255,255,255,.65)';ctx.lineWidth=.8;ctx.setLineDash([3,3]);if(c.family==='window'||state.current.family==='window'){for(const [a,b]of[[-6,-1],[1,6]])ctx.strokeRect(X(6),Y(b),X(6+c.thickness)-X(6),Y(a)-Y(b));}else ctx.strokeRect(X(6),Y(6),X(6+c.thickness)-X(6),Y(-6)-Y(6));ctx.setLineDash([]);ctx.strokeStyle='#ffe0a6';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(X(.5),Y(c.source_y-.4));ctx.lineTo(X(.5),Y(c.source_y+.4));ctx.stroke();ctx.restore();ctx.strokeStyle='#c9d4cc';ctx.lineWidth=.7;ctx.strokeRect(p.l,p.t,pw,ph);ctx.font='11px ui-monospace,monospace';ctx.fillStyle='#485b56';ctx.textAlign='center';for(const x of [0,5,10,15,20]){const px=p.l+(x-x0)/(x1-x0)*pw;ctx.fillText(String(x),px,p.t+ph+12);}ctx.textAlign='right';for(const y of [-8,0,8])ctx.fillText(String(y),p.l-5,p.t+(y1-y)/(y1-y0)*ph+3);ctx.textAlign='center';ctx.fillText('x / cm',p.l+pw/2,h-2);ctx.save();ctx.translate(8,p.t+ph/2);ctx.rotate(-Math.PI/2);ctx.fillText('y / cm',0,0);ctx.restore();state.maps.set(id,{p,pw,ph,w,h,values:v,scale,colors});
  const i=state.cell;
  if (Number.isInteger(i)) {
    const left=p.l+(i%g.nx)*pw/g.nx, top=p.t+(g.ny-1-Math.floor(i/g.nx))*ph/g.ny;
    ctx.strokeStyle='#142e35';ctx.lineWidth=3;ctx.strokeRect(left,top,pw/g.nx,ph/g.ny);
    ctx.strokeStyle='white';ctx.lineWidth=1;ctx.strokeRect(left,top,pw/g.nx,ph/g.ny);
  } }
function blankMap(id,message){const canvas=$(id),s=resize(canvas);if(!s)return;const{ctx,w,h}=s;ctx.fillStyle='#edf0e8';ctx.fillRect(0,0,w,h);ctx.fillStyle='#71837b';ctx.font='9px ui-monospace,monospace';ctx.textAlign='center';ctx.fillText(message,w/2,h/2);state.maps.delete(id);}
function readConfig(){const c={family:state.current?.config?.family||'solid'};params.forEach(k=>c[k]=Number($(k).value));return c;}
function syncOutputs(){params.forEach(k=>{$(`${k}-value`).value=k==='fast_fraction'?percent(Number($(k).value),0):`${number($(k).value,k==='density_scale'?2:1)}${k==='thickness'||k==='source_y'?' cm':k==='density_scale'?' ×':''}`;});}
function setConfig(c){params.forEach(k=>{$(k).value=Number(c[k]);});syncOutputs();}
// Distinguish the norm on the two-channel vector from the norm on its sum.
function relativeError(r,p) {
  const divisor = Math.hypot(...r);
  return divisor > 0 ? Math.hypot(...p.map((v,i)=>v-r[i])) / divisor : NaN;
}

function computeMetrics(c) {
  const count = state.atlas.grid.nx * state.atlas.grid.ny;
  const both = state.energy === 'all';
  const selected = a => both ? flatten(a) : field(a);
  const r = selected(c.reference), p = selected(c.prediction);
  const widths = selected(c.uncertainty), se = selected(c.stderr);
  if (!r.length || r.length !== p.length) return null;
  const ratios = r.flatMap((v,i)=>v>0 && Number.isFinite(se[i]) ? [se[i]/v] : []).sort((a,b)=>a-b);
  const mid = Math.floor(ratios.length/2);
  const noise = ratios.length ? (ratios[mid]+ratios[Math.floor((ratios.length-1)/2)])/2 : NaN;
  const misses = new Set();
  const intervals = widths.length === r.length;
  let inside = 0;
  if (intervals) {
    for (let i=0; i<r.length; ++i) {
      if (Math.abs(p[i]-r[i]) <= widths[i]) inside++;
      else misses.add(i % count);
    }
  }
  const sum = values => values.reduce((a,b)=>a+b,0);
  const total = sum(r);
  return {
    error: relativeError(r,p), noise, inside, intervals,
    sumError: both ? relativeError(field(c.reference),field(c.prediction)) : NaN,
    cells: r.length, misses: [...misses].sort((a,b)=>a-b),
    width: intervals && total > 0 ? sum(widths)/total : NaN,
  };
}

function showMetrics(c) {
  const m = computeMetrics(c);
  const both = state.energy === 'all';
  const scope = both ? 'TWO-GROUP' : state.atlas.groups[Number(state.energy)].label.toUpperCase();
  $('error-label').textContent = scope + ' FIELD ERROR';
  $('field-error').textContent = percent(m?.error,2);
  $('error-detail').textContent = !m ? 'Awaiting reference' :
    both ? `Relative L₂ on both groups · sum map ${percent(m.sumError,2)}` :
    'Relative L₂ on the selected group';
  $('coverage').textContent = m?.intervals ? percent(m.inside/m.cells,2) : '—';
  const ood = c.split==='ood' || c.ood || c.family==='window' || c.config.family==='window';
  $('coverage-detail').textContent = m?.intervals
    ? `${m.inside} of ${m.cells} inside · ${both?'two-group field':'selected group'} ${m.inside===m.cells?'inside':'missed'}` +
      (ood ? ' · outside calibration' : '')
    : 'A paired field and interval are required.';
  $('reference-noise').textContent = percent(m?.noise,2);
  $('width-ratio').textContent = Number.isFinite(m?.width)
    ? `Mean half-width is ${number(m.width,2)} × mean reference.` : 'Width ratio unavailable.';
  state.misses = m?.misses || [];
  $('next-miss').disabled = !state.misses.length;
  if (state.probeCase !== c) {
    state.probeCase = c;
    state.cell = 0;
  }
  const g = state.atlas.grid;
  $('cell-position').max = String(g.nx*g.ny-1);
  $('cell-position').disabled = false;
  showCell(state.cell, false);
}

function showCell(i, redraw=true) {
  const c = state.current;
  if (!c) return;
  const g=state.atlas.grid, size=g.nx*g.ny;
  if (!Number.isInteger(i) || i < 0 || i >= size) return;
  const x=i%g.nx, y=Math.floor(i/g.nx), both=state.energy==='all';
  const ref=field(c.reference)[i], pred=field(c.prediction)[i];
  const se=field(c.stderr)[i], half=field(c.uncertainty)[i];
  const col=(g.x_edges[x]+g.x_edges[x+1])/2, row=(g.y_edges[y]+g.y_edges[y+1])/2;
  const slider=$('cell-position');
  state.cell=i;
  slider.value=String(i);
  const label=`Column ${x+1}, row ${y+1} · x ${number(col,2)}, y ${number(row,2)} cm`;
  const lines=[label, `prediction ${scientific(pred)}`, `half-width ${scientific(half)}`];
  if (Number.isFinite(ref)) {
    lines.push(`reference ${scientific(ref)}`, `${both?'sum of group SEs':'SE'} ${scientific(se)}`);
    if (state.diagnostic==='relative') lines.push(se>0 ? `|error| / SE ${number(Math.abs(pred-ref)/se,2)}` : 'Zero SE · ratio unavailable');
    const r=flatten(c.reference), p=flatten(c.prediction), u=flatten(c.uncertainty);
    for(const k of both ? [0,1] : [Number(state.energy)]) {
      const j=k*size+i;
      if (Number.isFinite(u[j])) lines.push(`${state.atlas.groups[k].label} ${Math.abs(p[j]-r[j])<=u[j]?'inside':'outside'}`);
    }
  } else lines.push('Awaiting reference');
  const text=lines.join(' · ');
  slider.setAttribute('aria-valuetext',text);
  $('cell-readout').textContent=text;
  if (redraw) {
    for (const [id,map] of state.maps) drawMap(id,map.values,map.scale,map.colors);
  }
}

function wireInspection() {
  const control=$('cell-position');
  control.addEventListener('input',()=>showCell(Number(control.value)));
  control.addEventListener('keydown',event=>{
    if (!state.current || !['ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    showCell(state.cell + (event.key==='ArrowUp'?1:-1)*state.atlas.grid.nx);
  });
  $('next-miss').addEventListener('click',()=>{
    if (!state.misses?.length) return;
    showCell(state.misses.find(i=>i>state.cell) ?? state.misses[0]);
    control.focus();
  });
  for (const id of ['reference-map','prediction-map','diagnostic-map']) {
    $(id).addEventListener('pointermove',event=>{
      const m=state.maps.get(id);
      if(!m || document.activeElement===control) return;
      const r=$(id).getBoundingClientRect(),g=state.atlas.grid;
      const x=Math.floor((event.clientX-r.left-m.p.l)/m.pw*g.nx);
      const y=g.ny-1-Math.floor((event.clientY-r.top-m.p.t)/m.ph*g.ny);
      if (x>=0 && x<g.nx && y>=0 && y<g.ny && y*g.nx+x!==state.cell) showCell(y*g.nx+x);
    });
  }
}

function archiveSummary(atlas) {
  const {grid,cases,groups} = atlas;
  if (grid.nx!==24 || grid.ny!==20 || groups?.length!==2 ||
      groups[0].label!=='Slow' || groups[1].label!=='Fast') throw new Error('Unexpected grid or group order.');
  // The retained study contains 24 held-out cases and 12 shifted cases.
  // Bind each ID to the split, family and seed from the recorded sampler.
  if (!Array.isArray(cases) || cases.length !== 36) throw new Error('Expected all 36 archived cases.');
  const sets = {test:[],ood:[]};
  const remaining = new Map();
  for (let index=120; index<156; index++) {
    const split = index < 144 ? 'test' : 'ood';
    remaining.set(`${split}-${index}`, {split, family:split==='test'?'solid':'window', seed:3000001+107*index});
  }
  for (const c of cases) {
    const expected = remaining.get(c?.id);
    if (!expected) throw new Error('Unknown or repeated archive case ID.');
    if (c.split!==expected.split || c.family!==expected.family ||
        c.config?.family!==expected.family || c.seed!==expected.seed) {
      throw new Error(`Archive identity mismatch for ${c.id}. Restore the original atlas.json.`);
    }
    remaining.delete(c.id);
    for (const key of ['reference','prediction','uncertainty','stderr']) {
      const rows=c[key];
      if (!Array.isArray(rows) || rows.length!==2 ||
          rows.some(row=>!Array.isArray(row) || row.length!==grid.nx*grid.ny ||
                         row.some(v=>!Number.isFinite(v)||v<0))) {
        throw new Error(`Incomplete ${key} array for ${c.id}.`);
      }
    }
    sets[c.split].push(c);
  }
  function count(rows) {
    let complete=0, cells=0, inside=0, width=0, total=0;
    for (const c of rows) {
      const r=flatten(c.reference), p=flatten(c.prediction), u=flatten(c.uncertainty);
      let matches=0;
      for (let i=0;i<r.length;i++) {
        if (Math.abs(p[i]-r[i])<=u[i]) matches++;
        width+=u[i]; total+=r[i];
      }
      if (matches===r.length) complete++;
      cells+=r.length;
      inside+=matches;
    }
    return {complete,fields:rows.length,cellFraction:inside/cells,width:total>0?width/total:NaN};
  }
  const test=count(sets.test), shifted=count(sets.ood);
  return `90% simultaneous target · ${test.complete}/${test.fields} held-out fields inside. `+
    `Mean half-width ${number(test.width,2)} × mean reference. `+
    `Outside calibration, ${percent(shifted.cellFraction,2)} of cells are inside but only `+
    `${shifted.complete}/${shifted.fields} whole fields are inside.`;
}

function renderFields(){if(!state.current)return;showMetrics(state.current);const c=state.current,reference=field(c.reference),prediction=field(c.prediction),stderr=field(c.stderr),uncertainty=field(c.uncertainty),scale=getScale([...reference,...prediction]);if(flatten(c.reference).length)drawMap('reference-map',reference,scale);else blankMap('reference-map','No reference executed');drawMap('prediction-map',prediction,scale);$('legend-low').textContent=scientific(scale.min);$('legend-high').textContent=scientific(scale.max);$('scale-note').textContent=`Shared ${state.logarithmic?'logarithmic':'linear'} color scale`;
 const delta=prediction.map((v,i)=>Math.abs(v-(reference[i]||0)));let values=delta;let label='ABSOLUTE FIELD DIFFERENCE',title='Where the model<br>misses the field.',description='Absolute prediction error in cm⁻² per source particle. A small absolute error may still matter in a deeply shielded region.';if(state.diagnostic==='relative'){values=delta.map((v,i)=>stderr[i]>0?v/stderr[i]:NaN);label='ERROR / REFERENCE STANDARD ERROR';title='Beyond the noise<br>of Monte Carlo.';description=state.energy==='all'?'Absolute total-field error divided by the conservative sum of group standard errors. Select a single group for error / original group standard error. Zero-SE cells are marked unavailable.':'Absolute prediction error divided by reference standard error. Cells with zero reference standard error are marked unavailable rather than assigned a numerical ratio.';}else if(state.diagnostic==='uncertainty'){values=uncertainty;label='MODEL INTERVAL HALF-WIDTH';title='A map of what<br>remains uncertain.';description='90% simultaneous field interval half-width, calibrated against held-out Monte Carlo estimates. Coverage applies within the supported family; out-of-domain intervals are not calibrated.';}else if(state.diagnostic==='stderr'){values=stderr;label='OPENMC STANDARD ERROR';title='The reference<br>has uncertainty.';description=state.energy==='all'?'Conservative sum of the two group standard errors; group covariance is unavailable. Select Fast or Slow for the original group standard error. Zero tallies do not prove zero physical flux.':'One-standard-error uncertainty from independent Monte Carlo batches. Low particle counts can leave zero tallies; zero does not prove zero physical flux.';}
 if(!flatten(c.reference).length&&state.diagnostic!=='uncertainty'){blankMap('diagnostic-map','Run an independent reference to compare');description='A trained-model query is available. Run a new independent OpenMC reference to inspect numerical error, or select model interval half-width.';}else drawMap('diagnostic-map',values,getScale(values),diagnosticPalette);$('diagnostic-label').textContent=label;$('diagnostic-title').innerHTML=title;$('diagnostic-description').textContent=description;const available=values.filter(Number.isFinite),masked=values.length-available.length;$('diagnostic-range').textContent=!flatten(c.reference).length&&state.diagnostic!=='uncertainty'?'Awaiting reference':available.length?`0 → ${scientific(Math.max(0,...available))}${state.diagnostic==='relative'?' σ':' cm⁻²'}`:'No available values';$('diagnostic-mask-note').hidden=!masked;$('diagnostic-mask-note').textContent=masked?`▧ ${masked} cells unavailable · zero reference SE`:'';
 $('ref-time').textContent=timeLabel(c.metrics?.reference_seconds??c.seconds);$('pred-time').textContent=timeLabel(c.metrics?.prediction_seconds??c.prediction_seconds);$('ref-history').textContent=c.histories?`${Number(c.histories).toLocaleString()} HISTORIES`:'NO REFERENCE YET';$('case-split').textContent=(c.split==='ood'?'OUT OF DOMAIN':c.split==='live'?'LOCAL EXPERIMENT':`${(c.split||'ARCHIVE').toUpperCase()} / HELD OUT`);$('ood-banner').hidden=!(c.split==='ood'||c.ood||c.family==='window'||c.config.family==='window');updateEvidence();drawGeometry();}
function updateEvidence(){const c=state.current;if(!c)return;const live=c.split==='live';$('evidence-mode').textContent=live?(c.reference?.length?'New local OpenMC execution + trained prediction':'New trained-model query · awaiting reference'):'Saved comparison · OpenMC + trained model';$('evidence-detail').textContent=live?'Computed by the local Python service. No facility measurements.':`Case ${c.id} · Independent seed ${c.seed??'preserved'} · Educational synthetic data`;$('prediction-label').textContent=live?'New hybrid-model evaluation':'Saved hybrid model prediction';}
function loadCase(index){invalidatePendingResult();state.current=structuredClone(state.atlas.cases[index]);state.current.config.family??=state.current.family||'solid';state.dirty=false;setConfig(state.current.config);$('parameter-status').textContent='Controls display this archived configuration. Changes preview geometry until a new query.';if(!state.busy)$('action-status').textContent='';$('case-description').textContent=state.current.split==='ood'?'Windowed-shield failure probe. This geometry family was excluded from training.':'A geometry-level held-out case, evaluated against an independent OpenMC reference.';renderFields();}
function drawGeometry(){const s=resize($('geometry'));if(!s)return;const{ctx,w,h}=s,c=state.dirty?readConfig():state.current?.config;if(!c)return;const yaw=state.geometry.yaw,pitch=state.geometry.pitch,scale=Math.min(w/28,h/18),cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);const project=([x,y,z])=>{const a=(x-10)*cy+y*sy,b=-(x-10)*sy+y*cy;return[w*.5+a*scale,h*.48+(b*sp-z*cp)*scale];};const line=(a,b,color,width=1,dash=[])=>{const A=project(a),B=project(b);ctx.beginPath();ctx.moveTo(...A);ctx.lineTo(...B);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);};for(let x=0;x<=20;x+=2)line([x,-8,-.6],[x,8,-.6],'#ccd7cc',.55);for(let y=-8;y<=8;y+=2)line([0,y,-.6],[20,y,-.6],'#ccd7cc',.55);const box=(x0,x1,y0,y1,z0,z1,fill,stroke)=>{const v=[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];for(const f of[[0,1,5,4],[1,2,6,5],[4,5,6,7]]){ctx.beginPath();f.forEach((i,k)=>{const p=project(v[i]);k?ctx.lineTo(...p):ctx.moveTo(...p);});ctx.closePath();ctx.fillStyle=fill;ctx.fill();}for(const[a,b]of[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]])line(v[a],v[b],stroke,.8);};box(0,20,-8,8,-.5,.5,'rgba(160,188,173,.035)','#90a7a0');const family=c.family;if(family==='window'){box(6,6+c.thickness,-6,-1,-.5,.5,'rgba(63,113,124,.4)','#376b78');box(6,6+c.thickness,1,6,-.5,.5,'rgba(63,113,124,.4)','#376b78');}else box(6,6+c.thickness,-6,6,-.5,.5,'rgba(63,113,124,.4)','#376b78');for(const dy of[-.35,0,.35])line([.5,c.source_y+dy,0],[5.5,c.source_y+dy,0],'#d97742',1.1,[3,2]);box(.4,.6,c.source_y-.4,c.source_y+.4,-.4,.4,'rgba(217,119,66,.8)','#b85d31');ctx.font='7px ui-monospace,monospace';ctx.fillStyle='#5b7576';ctx.textAlign='left';const a=project([20,-8,-.5]);ctx.fillText('x',a[0]+5,a[1]);const b=project([0,8,-.5]);ctx.fillText('y',b[0]-4,b[1]+5);const d=project([6+c.thickness,6,.5]);ctx.fillText(`${number(c.thickness,1)} cm`,d[0]+3,d[1]-7);}
function renderBaselines(){const models=state.atlas.benchmark?.models||[];const container=$('baseline-chart');container.replaceChildren();if(!models.length){container.textContent='Baseline results are not included in this archive.';return;}const max=Math.max(...models.map(m=>Number(m.relative_l2)||0),.001),min=Math.min(...models.map(m=>Number(m.relative_l2)||Infinity));for(const m of models){const row=document.createElement('div');row.className=`baseline-row${m.relative_l2===min?' best':''}`;const name=document.createElement('span');name.textContent=m.name;const track=document.createElement('div');track.className='bar-track';const bar=document.createElement('div');bar.className='bar';bar.style.width=`${(Number(m.relative_l2)||0)/max*100}%`;track.append(bar);const value=document.createElement('span');value.className='baseline-value';value.textContent=percent(m.relative_l2);row.append(name,track,value);container.append(row);}}
function svgEl(tag,attributes={},text){const el=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attributes).forEach(([k,v])=>el.setAttribute(k,v));if(text!==undefined)el.textContent=text;return el;}
function renderActive(){const data=state.atlas.benchmark?.active_learning||[],svg=$('active-chart');svg.replaceChildren();const rows=data.filter(d=>Number.isFinite(Number(d.relative_l2))&&Number.isFinite(Number(d.budget_histories)));if(!rows.length){svg.append(svgEl('text',{x:25,y:110,fill:'#69747a','font-size':12},'No acquisition result in this archive.'));return;}const x0=52,y0=20,pw=463,ph=171,xMin=Math.min(...rows.map(d=>Number(d.budget_histories))),xMax=Math.max(...rows.map(d=>Number(d.budget_histories))),yMax=Math.max(...rows.map(d=>Number(d.relative_l2)))*1.15;const X=v=>x0+(v-xMin)/(xMax-xMin||1)*pw,Y=v=>y0+ph-v/(yMax||1)*ph;for(let i=0;i<=4;i++){const y=yMax*i/4;svg.append(svgEl('line',{x1:x0,x2:x0+pw,y1:Y(y),y2:Y(y),stroke:'#dde3db','stroke-width':.8}),svgEl('text',{x:x0-10,y:Y(y)+3,'text-anchor':'end',fill:'#7a8984','font-size':8,'font-family':'monospace'},percent(y,0)));}const budgets=[...new Set(rows.map(d=>Number(d.budget_histories)))].sort((a,b)=>a-b);for(const x of budgets.filter((_,i)=>budgets.length<=5||i%Math.ceil(budgets.length/5)===0))svg.append(svgEl('text',{x:X(x),y:y0+ph+43,'text-anchor':'middle',fill:'#7a8984','font-size':8,'font-family':'monospace'},x>=1e6?`${number(x/1e6,1)}M`:`${number(x/1e3,0)}k`));svg.append(svgEl('text',{x:x0+pw/2,y:273,'text-anchor':'middle',fill:'#69747a','font-size':8,'font-family':'monospace'},'CUMULATIVE PARTICLE-HISTORY BUDGET'));for(const strategy of[...new Set(rows.map(d=>d.strategy))]){const byBudget=new Map();rows.filter(d=>d.strategy===strategy).forEach(d=>{const b=Number(d.budget_histories);if(!byBudget.has(b))byBudget.set(b,[]);byBudget.get(b).push(Number(d.relative_l2));});const points=[...byBudget].sort((a,b)=>a[0]-b[0]).map(([b,errors])=>[b,errors.reduce((a,v)=>a+v,0)/errors.length]);const color=strategy==='active'?'#d86435':'#3a7383';svg.append(svgEl('polyline',{points:points.map(([x,y])=>`${X(x)},${Y(y)}`).join(' '),fill:'none',stroke:color,'stroke-width':2,'stroke-dasharray':strategy==='active'?'':'5 4'}));points.forEach(([x,y])=>svg.append(svgEl('circle',{cx:X(x),cy:Y(y),r:3,fill:color,stroke:'#faf9f4','stroke-width':1.5})));}const selector=$('acquisition-selector');selector.replaceChildren();data.forEach((d,i)=>{const opt=document.createElement('option');opt.value=i;opt.textContent=`${d.strategy} · trial ${Number(d.repeat??0)+1} · ${Number(d.selected??d.selection?.length??0)} high-fidelity cases`;selector.append(opt);});selector.onchange=()=>renderAcquisition(Number(selector.value));const preferred=data.findLastIndex(d=>d.strategy==='active');const initial=preferred<0?data.length-1:preferred;renderAcquisition(initial);selector.value=String(initial);}
function renderAcquisition(i){const d=state.atlas.benchmark?.active_learning?.[i],target=$('acquisition-sequence');target.replaceChildren();if(!d)return;const ids=d.selection||d.selected_ids||[];for(const[id,index]of ids.map((v,i)=>[v,i])){const token=document.createElement('div');token.className='acquisition-token';const step=document.createElement('span');step.textContent=String(index+1).padStart(2,'0');token.append(step,document.createTextNode(String(id)));target.append(token);}$('acquisition-description').textContent=`${d.strategy==='active'?'Uncertainty-driven':'Random'} selection · ${Number(d.budget_histories).toLocaleString()} total histories · held-out field error ${percent(d.relative_l2)}. ${ids.length?'Sequence includes the initial training design.':'Selection identifiers were not included.'}`;}
function download(name,data,type){const blob=new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function exportFields(){if(!state.current)return;const c=state.current,g=state.atlas.grid,r=flatten(c.reference),e=flatten(c.stderr),p=flatten(c.prediction),u=flatten(c.uncertainty),rows=['case_id,group,energy_lower_eV,energy_upper_eV,x_center_cm,y_center_cm,reference_cm-2_per_source,reference_standard_error,prediction_cm-2_per_source,model_interval_halfwidth'];for(let k=0;k<2;k++)for(let y=0;y<g.ny;y++)for(let x=0;x<g.nx;x++){const i=k*g.nx*g.ny+y*g.nx+x,group=state.atlas.groups[k];rows.push([c.id,group.label,group.lower_eV,group.upper_eV,(g.x_edges[x]+g.x_edges[x+1])/2,(g.y_edges[y]+g.y_edges[y+1])/2,r[i]??'',e[i]??'',p[i]??'',u[i]??''].join(','));}download(`${c.id}-fields.csv`,rows.join('\n'),'text/csv');}
function updateActions(){ $('predict-button').disabled=!state.api.prediction||state.busy;$('simulate-button').disabled=!state.api.solver||state.busy;}
async function detectApi(){try{const res=await fetch('api/status',{headers:{Accept:'application/json'}});if(!res.ok)throw new Error('Static archive');const j=await res.json();state.api.prediction=Boolean(j.prediction??j.model_loaded??j.predict??j.available);state.api.solver=Boolean(j.solver??j.openmc_available??j.openmc);$('api-note').textContent=state.api.prediction?`Local model service connected.${state.api.solver?' OpenMC execution available.':' OpenMC execution unavailable.'}`:'Static archive mode. Run fluxatlas serve locally to compute new fields.';}catch{$('api-note').textContent='Static archive replay. Run fluxatlas serve locally to enable trained-model queries and new OpenMC calculations.';}updateActions();}
async function apiRequest(endpoint,payload){const res=await fetch(`api/${endpoint}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});let data;try{data=await res.json();}catch{throw new Error(`Computation service returned HTTP ${res.status}.`);}if(!res.ok||data.error)throw new Error(data.error||`Computation failed (${res.status}).`);return data;}
function invalidatePendingResult() {
  state.draftRevision++;
  if (state.busy) $('action-status').textContent = 'Inputs changed. Waiting for the previous computation to finish.';
}

function finishComputation(revision) {
  state.busy = false;
  if (revision !== state.draftRevision) {
    $('action-status').textContent = 'Previous result discarded. Run a new computation for these inputs.';
  }
  updateActions();
}

async function predict() {
  if (!state.api.prediction || state.busy) return;
  const config = readConfig();
  const revision = state.draftRevision;
  state.busy = true;
  updateActions();
  $('action-status').textContent = 'Evaluating the trained field model…';
  try {
    const result = await apiRequest('predict', config);
    if (revision !== state.draftRevision) return;
    state.current = {
      id: `local-${Date.now()}`, split: 'live', family: config.family, config,
      prediction: result.prediction, uncertainty: result.uncertainty, reference: [],
      stderr: [], ood: result.ood, metrics: {prediction_seconds: result.seconds},
    };
    state.dirty = false;
    $('case-description').textContent = 'A new local model query. Run an independent reference to measure its error.';
    $('parameter-status').textContent = 'Fields show the new trained-model query at these settings.';
    $('action-status').textContent = `Trained prediction computed in ${timeLabel(result.seconds)}. A new OpenMC reference has not been run.`;
    renderFields();
  } catch (error) {
    if (revision === state.draftRevision) $('action-status').textContent = `Query failed: ${error.message}`;
  } finally {
    finishComputation(revision);
  }
}

async function simulate() {
  if (!state.api.solver || state.busy) return;
  const config = readConfig();
  const revision = state.draftRevision;
  state.busy = true;
  updateActions();
  $('action-status').textContent = 'Running a new educational OpenMC reference with 2,000 particles per batch…';
  try {
    const prediction = state.current && !state.dirty
      ? {prediction: state.current.prediction, uncertainty: state.current.uncertainty}
      : await apiRequest('predict', config);
    if (revision !== state.draftRevision) return;
    const seed = 17001 + Math.floor(Math.random() * 1000000);
    const result = await apiRequest('simulate', {config, particles: 2000, seed});
    if (revision !== state.draftRevision) return;
    state.current = {
      id: `local-${seed}`, split: 'live', family: config.family, config,
      reference: result.reference, stderr: result.stderr, prediction: prediction.prediction,
      uncertainty: prediction.uncertainty, seed, histories: result.histories ?? result.particles ?? undefined,
      metrics: {reference_seconds: result.seconds},
    };
    state.dirty = false;
    $('parameter-status').textContent = 'Fields show a newly executed reference and trained prediction.';
    $('case-description').textContent = 'New local OpenMC result. This small demonstration run has its own statistical uncertainty.';
    $('action-status').textContent = `New OpenMC execution finished in ${timeLabel(result.seconds)}. Independent seed ${seed}.`;
    renderFields();
  } catch (error) {
    if (revision === state.draftRevision) $('action-status').textContent = `Reference execution failed: ${error.message}`;
  } finally {
    finishComputation(revision);
  }
}
function wire(){document.querySelectorAll('[data-energy]').forEach(b=>b.addEventListener('click',()=>{state.energy=b.dataset.energy;document.querySelectorAll('[data-energy]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderFields();}));$('log-scale').addEventListener('change',e=>{state.logarithmic=e.target.checked;renderFields();});$('diagnostic-view').addEventListener('change',e=>{state.diagnostic=e.target.value;renderFields();});$('case-selector').addEventListener('change',e=>loadCase(Number(e.target.value)));params.forEach(k=>$(k).addEventListener('input',()=>{invalidatePendingResult();syncOutputs();state.dirty=true;$('parameter-status').textContent='Geometry preview changed. Field maps still show the previous computation until you query the model.';drawGeometry();}));$('experiment-form').addEventListener('submit',e=>{e.preventDefault();predict();});$('simulate-button').addEventListener('click',simulate);$('export-fields').addEventListener('click',exportFields);$('export-config').addEventListener('click',()=>state.current&&download(`${state.current.id}-configuration.json`,JSON.stringify({schema_version:1,config:state.current.config,seed:state.current.seed,histories:state.current.histories,units:state.atlas.units,source:'FLUXATLAS educational synthetic multigroup benchmark'},null,2),'application/json'));$('export-archive').addEventListener('click',()=>state.atlas&&download('fluxatlas-research-archive.json',JSON.stringify(state.atlas),'application/json'));wireInspection();let drag=null;$('geometry').addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY};$('geometry').setPointerCapture(e.pointerId);});$('geometry').addEventListener('pointermove',e=>{if(!drag)return;state.geometry.yaw+=(e.clientX-drag.x)*.012;state.geometry.pitch=Math.max(-1.1,Math.min(1.1,state.geometry.pitch+(e.clientY-drag.y)*.01));drag={x:e.clientX,y:e.clientY};drawGeometry();});$('geometry').addEventListener('pointerup',()=>drag=null);$('geometry').addEventListener('pointercancel',()=>drag=null);$('geometry').addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();state.geometry.yaw+=(e.key==='ArrowRight'?.1:e.key==='ArrowLeft'?-.1:0);state.geometry.pitch=Math.max(-1.1,Math.min(1.1,state.geometry.pitch+(e.key==='ArrowDown'?.1:e.key==='ArrowUp'?-.1:0)));drawGeometry();}});new ResizeObserver(()=>{if(state.atlas)renderFields();}).observe(document.querySelector('.field-workspace'));}
async function initialize(){wire();try{const r=await fetch('atlas.json');if(!r.ok)throw new Error(`Experiment archive returned HTTP ${r.status}.`);const a=await r.json();if(!a.grid||!a.cases?.length)throw new Error('The archive contains no valid transport experiments.');$('calibration-summary').textContent=archiveSummary(a);state.atlas=a;const s=$('case-selector');s.replaceChildren();a.cases.forEach((c,i)=>{const o=document.createElement('option');o.value=i;o.textContent=`${c.id} · ${c.split==='ood'?'OOD window':'held-out solid'}`;s.append(o);});s.disabled=false;$('solver-version').textContent=`${a.provenance?.solver||'OpenMC'} ${a.provenance?.version||''} · SYNTHETIC MULTIGROUP DATA`;$('archive-date').textContent=a.generated_utc?`ARCHIVE / ${a.generated_utc.slice(0,10)}`:'REPRODUCIBLE BY DESIGN';if(a.provenance?.description)$('provenance-description').textContent=a.provenance.description;loadCase(0);renderBaselines();renderActive();await detectApi();}catch(e){$('load-error').hidden=false;$('load-error').textContent=`The experiment archive could not be loaded. ${e.message} Serve this directory over HTTP or run fluxatlas serve from the installed package.`;$('evidence-mode').textContent='Experiment archive unavailable';$('evidence-detail').textContent='No numerical result is displayed.';$('api-note').textContent='Computation controls are unavailable until a valid archive is loaded.';}}
initialize();
