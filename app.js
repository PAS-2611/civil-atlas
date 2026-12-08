'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const viewLinks=$$('.masthead nav a[data-view]');
let initialLanguage='ru';try{initialLanguage=new URL(location.href).searchParams.get('lang')||localStorage.getItem('civilAtlas.language')||'ru';}catch{}
const comparisonDefaults=['FR','DE','IT'];
const comparisonKeys=['left','right','third'];
const state={comparison:[...comparisonDefaults],letter:'',language:Object.hasOwn(window.CIVIL_ATLAS_LOCALES,initialLanguage)?initialLanguage:'ru',countries:[],entries:[],map:[],mapLabels:[],worldMap:[],mapCountries:[],familyData:null,selected:'',region:'Все страны',query:'',limit:12,view:'map',focus:'',pacific:false,camera:[0,0,1000,460],zoom:1,sceneKey:'',openCountries:new Set()};
const escapeHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalize=s=>String(s||'').toLocaleLowerCase().replace(/ё/g,'е').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const searchTokens=query=>normalize(query).match(/[\p{L}\p{N}]+/gu)||[];
const t=(key,vars={})=>{let value=window.CIVIL_ATLAS_LOCALES[state.language][key]||key;for(const [k,v] of Object.entries(vars))value=value.replaceAll('{'+k+'}',String(v));return value;};
const label=e=>e?.labels?.[state.language]||e?.name||'';
const getEntry=id=>state.entries.find(c=>c.id===id);
const getCountry=e=>state.countries.find(c=>c.id===(e.parentId||e.sovereignId||e.id));
const flag=iso=>/^[A-Z]{2}$/.test(iso||'')?[...iso].map(c=>String.fromCodePoint(127397+c.charCodeAt(0))).join(''):'◎';
// Kosovo uses XK in the catalog but has no delegated country-code domain.
const countryDomain=iso=>iso==='GB'?'.uk':/^[A-Z]{2}$/.test(iso||'')&&iso!=='XK'?'.'+iso.toLowerCase():'';
const regionKeys={'Европа':'Europe','Азия':'Asia','Америка':'America','Африка':'Africa','Океания':'Oceania'};
// Geographic frames [west, south, east, north] keep overseas areas from setting the zoom.
const regionFrames={
 'Европа':[-26,34,60,74],
 'Азия':[26,-12,180,76],
 'Америка':[-172,-57,-27,83],
 'Африка':[-27,-36,58,39],
 'Океания':[110,-54,210,16]
};
const longitudeScale=2.78;
const worldPeriod=360*longitudeScale;
const pacificCut=120;
const nonUNGroup='non-un';
const regionLabel=r=>r==='Все страны'?t('allCountries'):r===nonUNGroup?t('nonUNShort'):t(regionKeys[r]);
const familyKeys={civil:'familyCivil',common:'familyCommon',mixed:'familyMixed',islamic:'familyIslamic',customary:'familyCustomary',canon:'familyCanon',uncertain:'familyUncertain'};
const palettes={civil:['#b8c5a5','#a5b88f','#51664e'],common:['#b3c6d1','#98b0bf','#486776'],mixed:['#b8afd0','#9b8db7','#6b5e85'],islamic:['#d6bf8a','#baa069','#82703c'],customary:['#cba48f','#b2866f','#855e49'],jewish:['#c5acd1','#a383b2','#79578a'],canon:['#c9a1ad','#ad7888','#824a60'],hindu:['#e1a271','#c78046','#ac571d'],buddhist:['#83beb9','#589991','#397c74'],uncertain:['#d1d5cd','#b3bcad','#7e8778']};
const familyId=e=>Object.hasOwn(palettes,e?.family?.family)?e.family.family:'uncertain';
const familyLabel=e=>t(familyKeys[familyId(e)]);
// Component order determines the base color and stripes.
const visualComponents=e=>{const f=e?.family||{};const parts=[...new Set((f.components||[]).filter(id=>palettes[id]&&id!=='mixed'))];return familyId(e)==='mixed'&&parts.length?parts:[familyId(e)];};
const familyDescription=e=>familyLabel(e)+(familyId(e)==='mixed'?' · '+visualComponents(e).map(componentLabel).join(' / '):'');
const patternId=(e,cluster=false)=>'law-'+visualComponents(e).join('-')+(cluster?'-group':'');
// Keep the stripes the same size on screen when the map changes scale.
const hatch={angle:-32,width:1.75,spacing:4.5,gap:10,opacity:.82};
function hatchLayout(parts){
 const stripes=parts.slice(1).map((part,index)=>({color:palettes[part][2],start:hatch.gap/2+index*hatch.spacing}));
 const height=stripes.at(-1).start+hatch.width+hatch.gap/2;
 return {stripes,height};
}
function hatchSwatch(parts,base){
 const {stripes,height}=hatchLayout(parts);
 const alpha=Math.round(hatch.opacity*255).toString(16);
 const stops=stripes.map(({color,start})=>{
  const end=start+hatch.width;
  return `transparent ${start}px, ${color}${alpha} ${start}px ${end}px, transparent ${end}px`;
 });
 return `repeating-linear-gradient(${180+hatch.angle}deg, transparent 0, ${stops.join(', ')}, transparent ${height}px) ${base}`;
}
function paletteStyle(e,cluster=false){
 const parts=visualComponents(e),[base,group,edge]=palettes[parts[0]],mixed=parts.length>1;
 const fill=cluster?group:base;
 return `--law-fill:${base};--law-group:${group};--law-edge:${edge};--law-swatch:${mixed?hatchSwatch(parts,fill):fill};--law-paint:${mixed?'url(#'+patternId(e,cluster)+')':fill}`;
}
function hatchTransform(){
 const {width,height}=$('#worldMap').getBoundingClientRect();
 const scale=Math.max(state.camera[2]/(width||1000),state.camera[3]/(height||460));
 return `scale(${scale}) rotate(${hatch.angle})`;
}
function updateHatchTransform(){
 const transform=hatchTransform();
 for(const pattern of $$('.law-pattern'))pattern.setAttribute('patternTransform',transform);
}
function renderPatterns(){
 const seen=new Set(),patterns=[];
 const width=48,transform=hatchTransform();
 for(const e of state.entries)for(const cluster of [false,true]){
  const parts=visualComponents(e),id=patternId(e,cluster);if(parts.length<2||seen.has(id))continue;seen.add(id);
  const {stripes,height}=hatchLayout(parts),fill=palettes[parts[0]][cluster?1:0];
  const bands=stripes.map(({color,start})=>`<rect y="${start}" width="${width}" height="${hatch.width}" fill="${color}" fill-opacity="${hatch.opacity}"/>`).join('');
  patterns.push(`<pattern id="${id}" class="law-pattern" width="${width}" height="${height}" patternUnits="userSpaceOnUse" patternTransform="${transform}"><rect width="${width}" height="${height}" fill="${fill}"/>${bands}</pattern>`);
 }
 let defs=$('#lawPatterns');if(!defs){defs=document.createElementNS('http://www.w3.org/2000/svg','defs');defs.id='lawPatterns';$('#worldMap').prepend(defs);}defs.innerHTML=patterns.join('');
}
const componentLabel=id=>t(({civil:'componentCivil',common:'componentCommon',customary:'componentCustomary',islamic:'componentIslamic',jewish:'componentJewish',canon:'componentCanon',hindu:'componentHindu',buddhist:'componentBuddhist'})[id]||id);
const sourceStatus=c=>c.isOverview?t('overviewStatus'):!c.hasSources?t('noSource'):c.hasCode?t('hasCode'):t('hasSources');
const areaKeys={civil:'areaCivil',family:'areaFamily',labour:'areaLabour',commercial:'areaCommercial',succession:'areaSuccession',property:'areaProperty',intellectual:'areaIntellectual',portals:'areaPortals'};
const sourceArea=source=>source.kind==='portal'?'portals':Object.hasOwn(areaKeys,source.legalArea)?source.legalArea:'civil';
function applyLocale(){
 document.documentElement.lang=state.language;document.title=t('appTitle');$('#languageSelect').innerHTML=Object.entries(window.CIVIL_ATLAS_LOCALES).map(([code,d])=>`<option value="${code}">${escapeHTML(d.languageName)}</option>`).join('');$('#languageSelect').value=state.language;
 for(const el of $$('[data-i18n]'))el.textContent=t(el.dataset.i18n);
 for(const el of $$('[data-i18n-placeholder]'))el.placeholder=t(el.dataset.i18nPlaceholder);
 for(const el of $$('[data-i18n-aria]'))el.setAttribute('aria-label',t(el.dataset.i18nAria));
 for(const link of $$('[data-family-evidence-link]'))link.href=`./family-evidence.html?lang=${state.language}`;
 $('#aboutHealthLegend').innerHTML=healthLegendHTML();
 renderCoverage();
}
function coverageName(c){const key={VA:'coverageHolySee',HK:'coverageHongKong',MO:'coverageMacao',PR:'coveragePuertoRico',GL:'coverageGreenland',SMOM:'coverageMaltaOrder'}[c.id];return key?t(key):label(c);}
function renderCoverage(){
 $('#coverageCount').textContent=state.countries.length||'—';
 if(!state.countries.length){$('#coverageBreakdown').innerHTML='';return;}
 const groups=[
  {key:'coverageMembers',entries:state.countries.filter(c=>c.unMembership==='member')},
  {key:'coverageObservers',ids:['VA','PS']},
  {key:'coverageAssociated',ids:['CK','NU']},
  {key:'coverageSpecial',ids:['TW','XK','CYP-N','ABK','SOS','PMR','SOL']},
  {key:'coverageTerritories',ids:['HK','MO','PR','GL']},
  {key:'coverageOrder',ids:['SMOM']}
 ];
 for(const group of groups)if(group.ids)group.entries=state.countries.filter(c=>group.ids.includes(c.id));
 const included=new Set(groups.flatMap(g=>g.entries.map(c=>c.id))),other=state.countries.filter(c=>!included.has(c.id));
 if(other.length)groups.push({key:'coverageOther',entries:other});
 $('#coverageBreakdown').innerHTML=`<dl aria-label="${escapeHTML(t('coverageHeading'))}">${groups.filter(g=>g.entries.length).map(g=>`<div class="coverage-item"><dt>${t(g.key)}</dt><dd>${g.entries.length}</dd>${g.key!=='coverageMembers'?`<dd class="coverage-names">(${g.entries.map(c=>`<a href="#${encodeURIComponent(c.id)}" data-coverage-entry="${c.id}" title="${escapeHTML(c.id==='VA'?t('coverageHolySeeHint'):label(c))}" aria-label="${escapeHTML(c.id==='VA'?t('coverageHolySeeHint'):label(c)+' — '+t('openCountry'))}">${escapeHTML(coverageName(c))}</a>`).join(', ')})</dd>`:''}</div>`).join('')}</dl>`;
}
function matches(c){
 const continent=state.region==='Все страны'||(state.region===nonUNGroup?c.catalogGroup===nonUNGroup:c.region===state.region);
 const text=normalize([c.name,c.english,c.aliases,c.id,...Object.values(c.labels||{}),...c.sources.flatMap(s=>[s.title,s.originalTitle,...Object.values(s.titleTranslations||{}),s.provider,s.language])].join(' '));
 return continent&&searchTokens(state.query).every(token=>text.includes(token));
}
function indexLetter(entry){
 const root=getCountry(entry)||entry;
 return label(root).trim().charAt(0).toLocaleUpperCase(state.language).replace('Ё','Е');
}
function renderAlphabet(rows){
 const letters=[...new Set(rows.map(indexLetter).filter(Boolean))]
   .sort((a,b)=>a.localeCompare(b,state.language));
 if(state.letter&&!letters.includes(state.letter))state.letter='';
 $('#alphabet').innerHTML=['',...letters].map(letter=>
   `<button type="button" data-letter="${escapeHTML(letter)}" aria-pressed="${letter===state.letter}">${letter?escapeHTML(letter):t('alphabetAll')}</button>`
 ).join('');
}
function renderRegions(){ $('#regions').innerHTML=['Все страны',...Object.keys(regionKeys),nonUNGroup].map(r=>`<button class="${r===state.region?'selected':''}" data-region="${r}" aria-pressed="${r===state.region}">${regionLabel(r)}</button>`).join('');}
function familyBadge(e){return `<span class="family-badge" style="${paletteStyle(e)}"><i aria-hidden="true"></i>${escapeHTML(familyId(e)==='uncertain'?t('familyUnconfirmedLabel'):familyLabel(e))}</span>`;}
function cardHTML(c){return `<button class="country-card ${c.id===state.selected?'active':''}" data-country="${c.id}" aria-label="${escapeHTML(label(c))} — ${escapeHTML(sourceStatus(c))}"><span class="card-info"><strong>${escapeHTML(label(c))}</strong><small>${escapeHTML(sourceStatus(c))}</small>${familyBadge(c)}</span><span class="card-arrow" aria-hidden="true">›</span></button>`;}
function countryBranch(c,rows){
 const children=rows.filter(r=>r.parentId===c.id||r.sovereignId===c.id);const regionCount=children.length;const expanded=state.openCountries.has(c.id)||!!state.query.trim();
 return `<section class="country-branch ${c.id===state.selected?'active':''}" data-country-group="${c.id}"><div class="country-branch-heading"><button data-country="${c.id}" class="country-root" aria-label="${escapeHTML(label(c))} — ${escapeHTML(t('openCountry'))}"><span class="flag" aria-hidden="true">${flag(c.iso2)}</span><span><strong>${escapeHTML(label(c))}</strong><small>${escapeHTML(regionCount?t('overview')+' · '+regionCount+' '+t('regionCount'+new Intl.PluralRules(state.language).select(regionCount)):sourceStatus(c))}</small>${c.statusLabels?`<small class="jurisdiction-status-label">${escapeHTML(c.statusLabels[state.language])}</small>`:''}</span><span class="root-arrow" aria-hidden="true">›</span></button>${regionCount&&!state.query.trim()?`<button class="branch-toggle" data-toggle="${c.id}" aria-expanded="${expanded}" aria-label="${escapeHTML((expanded?t('hideRegions'):t('showRegions'))+' — '+label(c))}">${expanded?'−':'+'}</button>`:''}</div>${children.length&&expanded?`<div class="regional-branch"><div class="branch-caption">${t('regions')}</div><div class="subjurisdiction-grid">${children.map(cardHTML).join('')}</div></div>`:''}</section>`;
}
function renderCards(){
 const available=state.entries.filter(matches);
 renderAlphabet(available);
 const rows=available.filter(entry=>!state.letter||indexLetter(entry)===state.letter)
  .sort((a,b)=>label(a).localeCompare(label(b),state.language));
 const regions=state.region===nonUNGroup?[nonUNGroup]:state.region==='Все страны'?[...Object.keys(regionKeys),nonUNGroup]:[state.region,nonUNGroup];
 $('#resultCount').textContent=`${t('found')} ${rows.length} ${t('of')} ${state.entries.length}`;
 $('#catalogTitle').textContent=state.query?t('searchResults'):state.region==='Все страны'?t('catalogTitle'):regionLabel(state.region);
 let hiddenCount=0;
 $('#countryGrid').innerHTML=rows.length?regions.map(r=>{
  const localRows=rows.filter(e=>r===nonUNGroup?e.catalogGroup===nonUNGroup:e.region===r&&e.catalogGroup!==nonUNGroup);
  const matchingRoots=new Set(localRows.map(e=>e.parentId||e.sovereignId||e.id));
  const countries=state.countries
   .filter(c=>!c.sovereignId&&matchingRoots.has(c.id))
   .sort((a,b)=>label(a).localeCompare(label(b),state.language));
  if(!countries.length)return '';
  const limit=state.query||state.letter||r===nonUNGroup?countries.length:state.limit;
  hiddenCount+=Math.max(0,countries.length-limit);
  return `<section class="continent-group ${r===nonUNGroup?'non-un-group':''}" data-continent="${regionKeys[r]||r}">${state.region==='Все страны'||r===nonUNGroup?`<h3 class="continent-heading">${r===nonUNGroup?t('nonUNHeading'):regionLabel(r)}<span>${countries.length}</span></h3>`:''}${r===nonUNGroup?`<p class="catalog-group-note">${t('nonUNIntro')}</p>`:''}<div class="country-branches">${countries.slice(0,limit).map(c=>countryBranch(c,localRows)).join('')}</div></section>`;
 }).join(''):`<div class="empty-state"><h3>${t('noResults')}</h3><p>${t('noResultsHelp')}</p><button id="resetSearch">${t('resetSearch')}</button></div>`;
 $('#showMore').hidden=!hiddenCount;
}
function safeLink(url,base){try{const u=new URL(url,base);return ['https:','http:'].includes(u.protocol)?escapeHTML(u.href):'#';}catch{return '#';}}
function documentTitle(s){
 const original=s.originalTitle||s.title;const translated=s.titleTranslations?.[state.language]||original;const sourceLanguage=s.localized?.language?.en;const sameLanguage=(state.language==='ru'&&sourceLanguage==='Russian')||(state.language==='en'&&sourceLanguage==='English');
 return `<bdi dir="auto">${escapeHTML(original)}</bdi>${!sameLanguage&&normalize(original)!==normalize(translated)?`<span class="translated-title"> (${escapeHTML(translated)})</span>`:''}`;
}
function healthLabel(s){return t(({green:'healthGreen',orange:'healthOrange',red:'healthRed'})[s.sourceHealth?.status]||'healthRed');}
function healthDotHTML(s){const status=s.sourceHealth?.status||'red';return `<span class="source-health-dot health-${status}" role="img" aria-label="${escapeHTML(healthLabel(s))}" title="${escapeHTML(healthLabel(s))}"></span>`;}
function healthLegendHTML(){return `<div class="source-health-key">${['green','orange','red'].map(status=>`<span><i class="source-health-dot health-${status}" aria-hidden="true"></i>${t('healthLegend'+status[0].toUpperCase()+status.slice(1))}</span>`).join('')}</div>`;}
const editionLabel=source=>source.editionType==='snapshot'?t('sourceSnapshot'):source.editionType==='earlier-translation'?t('sourceEarlierTranslation'):'';
const sourceFileType=source=>/\.pdf(?:$|[?#])/i.test(source.url)?'PDF':'';
function alternativeHTML(s){
 const items=s.alternatives||[];if(!items.length)return '';
 const kindKeys={portal:'altPortal',translation:'altTranslation',historical:'altHistorical','same-publisher':'altSamePublisher'};
 const links=items.map(a=>{
  const kindLabel=kindKeys[a.kind]?t(kindKeys[a.kind]):'';
  const type=[editionLabel(a)||kindLabel,sourceFileType(a)].filter(Boolean).join(' · ');
  return `<li><a href="${safeLink(a.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(a.provider)}</a>${type?` <small>${escapeHTML(type)}</small>`:''}${healthDotHTML(a)}</li>`;
 }).join('');
 return `<div class="source-alternatives"><p>${t('altHeading')}</p><ul class="source-list">${links}</ul></div>`;
}
function jurisdictionStatusHTML(c){
 if(!c.statusLabels)return '';
 return `<details class="jurisdiction-status"><summary>${escapeHTML(c.statusLabels[state.language])}</summary><p>${escapeHTML(c.statusNote?.[state.language]||'')}</p>${(c.statusReferences||[]).map(r=>`<a href="${safeLink(r.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(r.title)} ↗</a>`).join('')}</details>`;
}
function sourceHTML(s,{fullTitle=false}={}){
 const kind=t(({code:'kindCode',law:'kindLaw',portal:'kindPortal'})[s.kind]||'kindLaw');
 const href=safeLink(s.url);
 const provider=s.localized?.provider?.[state.language]||s.provider;
 const language=s.localized?.language?.[state.language]||s.language||'';
 const languageName=state.language==='ru'?language.toLocaleLowerCase('ru'):language;
 const edition=editionLabel(s);
 const sourceMeta=`${languageName?`<p class="source-meta">${escapeHTML(t('sourceLanguages',{language:languageName}))}</p>`:''}
 <ul class="source-list"><li><a href="${href}" target="_blank" rel="noopener noreferrer">${escapeHTML(provider)}</a>${edition?` · ${escapeHTML(edition)}`:''}</li></ul>`;
 const part=fullTitle?null:s.presentation;
 const title=part&&!part.overview?(part.partOriginal?`<bdi dir="auto">${escapeHTML(part.partOriginal)}</bdi><span class="translated-title"> (${escapeHTML(part.part[state.language])})</span>`:escapeHTML(part.part[state.language])):documentTitle(s);
 const accessibleTitle=part?escapeHTML((part.group.title[state.language]||part.group.originalTitle)+' · '+part.part[state.language]):'';
 return `<article class="source-item ${part?'code-part':''}">${part?'':`<div class="source-kind">${kind}</div>`}<div class="source-title-row"><a class="source-link" href="${href}" target="_blank" rel="noopener noreferrer" ${part?`aria-label="${accessibleTitle}"`:''}><span class="document-title">${title}</span><span aria-hidden="true">↗</span></a>${healthDotHTML(s)}</div>${part?`<p class="document-description">${escapeHTML(part.summary[state.language])}</p>`:''}<details class="source-details"><summary>${t('sourceDetails')}</summary>${sourceMeta}${alternativeHTML(s)}</details></article>`;
}
function inventoryHTML(c){
 const groups=new Map();
 for(const s of c.sources){
  const area=sourceArea(s);
  const key=s.presentation?.groupId||area;
  if(!groups.has(key))groups.set(key,{area,document:s.presentation?.group,items:[]});
  groups.get(key).items.push(s);
 }
 const ordered=[...groups.values()].sort((a,b)=>Object.keys(areaKeys).indexOf(a.document?.area||a.area)-Object.keys(areaKeys).indexOf(b.document?.area||b.area));
 const groupHTML=(g,i)=>{
  const title=g.document?`<bdi dir="auto">${escapeHTML(g.document.originalTitle)}</bdi>${state.language!==g.document.language?`<span class="translated-title"> (${escapeHTML(g.document.title[state.language])})</span>`:''}`:t(areaKeys[g.area]);
  const items=g.items.sort((a,b)=>(a.presentation?.order||0)-(b.presentation?.order||0));
  return `<details class="act-area ${g.document?'document-group':''}" ${i===0?'open':''}><summary><span>${title}${g.document?`<small>${t('codeParts',{count:g.document.partCount||items.length})}</small>`:''}</span>${g.document?'':`<span class="act-count">${items.length}</span>`}</summary><div class="act-items">${items.map(source=>sourceHTML(source)).join('')}</div></details>`;
 };
 return `<section class="act-inventory"><h3>${t('inventory')}</h3>${ordered.length?ordered.map(groupHTML).join(''):`<p class="inventory-empty">${t('noSource')}</p>`}</section>`;
}
function renderDetail(){
 const c=getEntry(state.selected);
 if(!c){
  $('#detail').innerHTML=`<p class="detail-empty-selection">${t(state.view==='list'?'indexEmptySelection':'mapEmptySelection')}</p>`;
  $('#detail').scrollTop=0;
  return;
 }
 const parent=getCountry(c);const choices=[...(parent?.subdivisions||[]),...state.countries.filter(x=>x.sovereignId===parent?.id)];
 const domain=countryDomain(c.iso2);
 $('#detail').innerHTML=`<div class="detail-profile"><div class="detail-top"><span class="detail-region">${escapeHTML(regionLabel(c.region))}</span></div><h2>${escapeHTML(label(c))}</h2><p class="detail-identity"><span class="flag" aria-hidden="true">${flag(c.iso2)}</span>${domain?`<span aria-hidden="true">/</span><span>${domain}</span>`:''}</p>${familyBadge(c)}${jurisdictionStatusHTML(c)}${choices.length?`<label class="jurisdiction" for="subdivision">${t('selectJurisdiction')} <span class="jurisdiction-total">(${choices.length+1})</span></label><select class="sub-select" id="subdivision"><option value="${parent.id}" ${parent.id===c.id?'selected':''}>${escapeHTML(label(parent))} — ${t('overview')}</option>${choices.map(s=>`<option value="${s.id}" ${s.id===c.id?'selected':''}>${escapeHTML(label(s))}</option>`).join('')}</select>`:''}${c.legalBasis?`<details class="legal-basis"><summary>${t('whySplit')}</summary><p>${escapeHTML(c.legalBasisLabels?.[state.language]||'')}</p><a href="${safeLink(c.legalBasis.url)}" target="_blank" rel="noopener noreferrer">${t('familySources')} ↗</a></details>`:''}</div><div class="detail-documents">${inventoryHTML(c)}${c.isOverview?`<div class="jurisdiction-links"><h3>${t('regions')}</h3>${choices.map(s=>`<button data-entry="${s.id}">${escapeHTML(label(s))}<span>↗</span></button>`).join('')}</div>`:''}${c.relatedIds?.length?`<div class="jurisdiction-links"><h3>${t('otherSystems')}</h3>${c.relatedIds.map(id=>`<button data-entry="${id}">${escapeHTML(label(getEntry(id)))}<span>↗</span></button>`).join('')}</div>`:''}</div>`;
 $('#detail').scrollTop=0;
}
const comparisonPickers=$$('.comparison-picker');
let comparisonGroups=[];
function buildComparisonGroups(){
 const groups=new Map();
 for(const entry of state.entries){
  // Some territories link to their country profile through relatedIds.
  const relatedCountry=entry.type==='territory'&&entry.catalogGroup!=='non-un'
   ?entry.relatedIds?.find(id=>getEntry(id)?.unMembership==='member'):null;
  const parentId=entry.parentId||entry.sovereignId||relatedCountry;
  const root=getEntry(parentId)||entry;
  if(!groups.has(root.id))groups.set(root.id,{root,children:[]});
  if(root!==entry)groups.get(root.id).children.push(entry);
 }
 comparisonGroups=[...groups.values()];
}
function renderComparisonChoices(picker,index){
 const tokens=searchTokens(picker.querySelector('input').value);
 const matchesQuery=entry=>{
  const names=normalize([entry.name,entry.english,entry.aliases,entry.id,...Object.values(entry.labels||{})].join(' '));
  return tokens.every(token=>names.includes(token));
 };
 const byName=(a,b)=>label(a).localeCompare(label(b),state.language);
 const choice=(entry,text=label(entry))=>{
  const current=state.comparison[index]===entry.id;
  const taken=!current&&state.comparison.includes(entry.id);
  return `<button type="button" class="comparison-choice" data-compare-entry="${escapeHTML(entry.id)}"${current?' aria-current="true"':''}${taken?' disabled':''}>${escapeHTML(text)}</button>`;
 };
 const sections=[...Object.keys(regionKeys),nonUNGroup].map(region=>{
  const rows=comparisonGroups
   .filter(({root})=>(root.catalogGroup===nonUNGroup?nonUNGroup:root.region)===region)
   .sort((a,b)=>byName(a.root,b.root))
   .map(({root,children})=>{
    const rootMatch=matchesQuery(root);
    if(!children.length)return rootMatch?choice(root):'';
    const visibleChildren=children.filter(entry=>rootMatch||matchesQuery(entry)).sort(byName);
    if(!rootMatch&&!visibleChildren.length)return '';
    const open=tokens.length||children.some(entry=>entry.id===state.comparison[index]);
    return `<details class="comparison-branch"${open?' open':''}><summary>${escapeHTML(label(root))}</summary><div class="comparison-branch-options">${rootMatch?choice(root,label(root)+' · '+t('overview')):''}${visibleChildren.map(entry=>choice(entry)).join('')}</div></details>`;
   }).join('');
  return rows?`<section class="comparison-option-group"><h2>${escapeHTML(regionLabel(region))}</h2>${rows}</section>`:'';
 }).join('');
 picker.querySelector('.comparison-choices').innerHTML=sections||`<p class="comparison-empty" role="status">${t('comparisonNoResults')}</p>`;
}
function renderComparison(){
 const entries=state.comparison.map(getEntry);
 if(!entries.every(Boolean))return;
 comparisonPickers.forEach((picker,index)=>{
  picker.querySelector('.comparison-selection').textContent=label(entries[index]);
  if(picker.open)renderComparisonChoices(picker,index);
 });
 const sections=Object.entries(areaKeys).map(([area,key])=>{
  const columns=entries.map(entry=>entry.sources.filter(source=>sourceArea(source)===area));
  if(!columns.some(column=>column.length))return '';
  const cells=columns.map((sources,index)=>`<div class="comparison-cell" role="group" aria-label="${escapeHTML(label(entries[index])+' · '+t(key))}">${sources.length?sources.map(source=>sourceHTML(source,{fullTitle:true})).join(''):`<p class="comparison-empty">${t('comparisonEmpty')}</p>`}</div>`);
  return `<section class="comparison-row"><h2>${t(key)}</h2>${cells.join('')}</section>`;
 }).join('');
 $('#comparisonRows').innerHTML=sections||`<p class="comparison-empty">${t('comparisonEmpty')}</p>`;
}
function comparisonFromURL(params){
 const used=new Set();
 const ids=comparisonKeys.map(key=>{
  const id=params.get(key);
  if(!getEntry(id)||used.has(id))return '';
  used.add(id);
  return id;
 });
 return ids.map((id,index)=>{
  if(id)return id;
  const preferred=comparisonDefaults[index];
  const fallback=used.has(preferred)?comparisonDefaults.find(candidate=>!used.has(candidate)):preferred;
  used.add(fallback);
  return fallback;
 });
}
function renderLegend(){
 const legendIds=[...Object.keys(familyKeys),'jewish','hindu','buddhist'];
 const legendLabel=id=>familyKeys[id]?t(familyKeys[id]):componentLabel(id);
 $('#familyLegend').innerHTML=legendIds.map(id=>`<div class="legend-item" style="${paletteStyle(id==='mixed'?{family:{family:'mixed',components:['civil','common']}}:{family:{family:id,components:[id]}})}"><i aria-hidden="true"></i><div><strong>${legendLabel(id)}</strong></div></div>`).join('');
 const {methodology,sources,definitions}=state.familyData;
 const sourceIndex=new Map(sources.map(source=>[source.id,source]));
 $('#familyDefinitions').innerHTML=Object.keys(definitions).map(id=>{
  const definition=definitions[id];
  const citations=definition.sourceIds.map(sourceId=>{
   const source=sourceIndex.get(sourceId);
   const title=source.shortTitle?.[state.language]||source.title;
   return `<a href="${safeLink(source.url,document.baseURI)}" target="_blank" rel="noopener noreferrer">${escapeHTML(title)}</a>`;
  }).join(' · ');
  return `<p><strong>${escapeHTML(legendLabel(id))}.</strong> ${escapeHTML(definition[state.language])}${citations?` <small class="family-definition-sources">${citations}</small>`:''}</p>`;
 }).join('');
 const references=methodology.references.map(id=>sources.find(source=>source.id===id));
 $('#classificationSources').innerHTML=references.map(source=>
  `<p><a href="${safeLink(source.url,document.baseURI)}" target="_blank" rel="noopener noreferrer">${escapeHTML(source.title)}</a>${source.copyright?` · ${escapeHTML(source.copyright)}`:''} · <a href="${safeLink(source.licenseUrl)}" target="_blank" rel="noopener noreferrer">${escapeHTML(source.license)}</a></p>`
 ).join('')+`<p>${t('familyAdaptation')} <a href="${safeLink(methodology.licenseUrl)}" target="_blank" rel="noopener noreferrer">${escapeHTML(methodology.license)}</a></p>`;
}
function scenePath(feature){
 if(!state.pacific||feature.bounds[0]>=pacificCut)return feature.path;
 // The map stores each polygon as its own M…Z subpath.
 return feature.path.replace(/M[^Z]+Z/g,polygon=>Number.parseFloat(polygon.slice(1))<pacificCut
  ?polygon.replace(/([ML])(-?[\d.]+),/g,(_match,command,x)=>command+(Number(x)+worldPeriod).toFixed(3)+',')
  :polygon);
}
function pathBounds(path){
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const [,x,y] of path.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)){
  left=Math.min(left,Number(x));right=Math.max(right,Number(x));
  top=Math.min(top,Number(y));bottom=Math.max(bottom,Number(y));
 }
 return [left,top,right-left,bottom-top];
}
function pathHTML(f,{cluster=false}={}){
 const c=getEntry(f.id);return `<path d="${scenePath(f)}" data-id="${f.id}" data-level="${f.level}" class="law-area ${cluster?'country-cluster':''} ${f.level==='subdivision'?'regional':''}" style="${paletteStyle(c,cluster)}" tabindex="0" role="button" aria-label="${escapeHTML(label(c)+' · '+familyDescription(c))}"><title>${escapeHTML(label(c)+' · '+familyDescription(c))}</title></path>`;
}
function drawScene(){
 const key=state.focus+'|'+state.language+'|'+state.pacific;if(key===state.sceneKey)return;
 const regional=state.focus&&getEntry(state.focus)?.subdivisions.length;
 const background=state.worldMap.filter(f=>!(regional&&f.id===state.focus));
 const shapes=regional?[...background,...state.map.filter(f=>f.parentId===state.focus)]:background;
 renderPatterns();$('#mapCountries').innerHTML=shapes.map(f=>pathHTML(f,{cluster:f.level==='country'&&f.hasRegions})).join('');
 const outline=regional?state.mapCountries.find(f=>f.id===state.focus):null;
 $('#mapOutlines').innerHTML=outline?`<path d="${scenePath(outline)}" class="country-union-outline"/>`:'';
 state.sceneKey=key;
}
const mapLabelNames={CN:{ru:'Китай',en:'China'},GL:{ru:'Гренландия',en:'Greenland'},ZA:{ru:'ЮАР',en:'South Africa'}};
function renderMapLabels(){
 const layer=$('#mapLabels');
 if(!state.focus&&state.zoom<=1){
  layer.replaceChildren();
  return;
 }
 const {width,height}=$('#worldMap').getBoundingClientRect();
 if(!width||!height)return;
 const [x,y,w,h]=state.camera;
 const unitsPerPixel=Math.max(w/width,h/height);
 const fontSize=unitsPerPixel*(width<540?12:14);
 const maxRank=state.focus||state.zoom>=2?6:width<550?1:2;
 const positions=[];
 const points=[...state.mapLabels].sort((a,b)=>
   Number(b.id===state.selected)-Number(a.id===state.selected)||a.rank-b.rank);
 layer.innerHTML=points.map(point=>{
  const entry=getEntry(point.id);
  const topLevelLabel=point.rank<=maxRank||point.id===state.selected;
  if(!entry||!topLevelLabel||!matches(entry))return '';
  const name=mapLabelNames[point.id]?.[state.language]||label(entry);
  const halfWidth=fontSize*(name.length*.27+.5);
  const labelX=state.pacific&&point.x<pacificCut?point.x+worldPeriod:point.x;
  const bounds=[labelX-halfWidth,point.y-fontSize*.7,labelX+halfWidth,point.y+fontSize*.7];
  if(bounds[0]<x||bounds[1]<y||bounds[2]>x+w||bounds[3]>y+h)return '';
  if(positions.some(([left,top,right,bottom])=>bounds[0]<right&&bounds[2]>left&&bounds[1]<bottom&&bounds[3]>top))return '';
  positions.push(bounds);
  return `<text x="${labelX}" y="${point.y}" font-size="${fontSize}"${point.id===state.selected?' class="map-label-selected"':''}>${escapeHTML(name)}</text>`;
 }).join('');
}
function renderMap(){
 drawScene();
 const selected=getEntry(state.selected);
 const parentSelected=selected?.parentId||selected?.id;
 let selectionPath='';
 for(const path of $$('#mapCountries [data-id]')){
  const entry=getEntry(path.dataset.id);
  const selectedPath=entry.id===state.selected||(!state.focus&&entry.id===parentSelected);
  const childMatch=entry.subdivisions.some(child=>matches(getEntry(child.id)));
  path.classList.toggle('selected',selectedPath);
  path.classList.toggle('dim',!selectedPath&&!matches(entry)&&!childMatch);
  path.setAttribute('aria-pressed',String(selectedPath));
  if(selectedPath)selectionPath=path.getAttribute('d');
 }
 const unionOutline=$('#mapOutlines path');
 const selectedParent=unionOutline&&state.focus===state.selected;
 if(selectedParent)selectionPath=unionOutline.getAttribute('d');
 if(unionOutline)unionOutline.classList.toggle('hidden-outline',!!selectedParent);
 const stroke=$('#mapSelection');
 const territorialSelection=selected?.id==='RU'||selected?.id==='UA';
 stroke.classList.toggle('territorial-selection',territorialSelection);
 $('#mapTerritorialBoundary').classList.toggle('is-selected',territorialSelection);
 if(selectionPath)stroke.setAttribute('d',selectionPath);
 else stroke.removeAttribute('d');
 $('#mapCatalogNotice').hidden=selected?.mapAvailable!==false;
 $('#mapCatalogNotice').textContent=t(selected?.nonTerritorial?'nonTerritorialMapNotice':'catalogOnlyMapNotice');
 $('#mapTitle').textContent=state.focus?label(getEntry(state.focus)):t('explore');
 $('#mapHint').textContent=state.focus&&getEntry(state.focus)?.subdivisions.length?t('mapLocalHint'):'';
 $('#mapHint').hidden=!$('#mapHint').textContent;
 $('#worldView').hidden=!state.focus&&state.zoom===1;
 $('#clearMapSelection').disabled=!selected;
 renderMapLabels();
}
function render(){renderRegions();renderCards();renderMap();}
function paddedBounds(b){let[x,y,w,h]=b;w=Math.max(w,.35)*1.17;h=Math.max(h,.35)*1.17;const ratio=1000/460;if(w/h<ratio)w=h*ratio;else h=w/ratio;return[x+b[2]/2-w/2,y+b[3]/2-h/2,w,h];}
function focusMap(id){
 const entry=getEntry(id);if(!entry)return;
 const focusId=entry.parentId||entry.id;
 const feature=state.mapCountries.find(f=>f.id===focusId)||state.worldMap.find(f=>f.id===focusId);
 if(!feature){worldView();return;}
 state.focus=focusId;
 state.pacific=focusId==='RU'||(entry.region==='Океания'&&(state.pacific||feature.bounds[2]>worldPeriod/2));
 const bounds=state.pacific&&feature.bounds[0]<pacificCut?pathBounds(scenePath(feature)):feature.bounds;
 state.camera=paddedBounds(bounds);
 state.zoom=1;updateCamera();renderMap();
}
function focusRegion(region){
 const frame=regionFrames[region];
 if(!frame){worldView();return;}
 const [west,south,east,north]=frame;
 const x=(west+180)*longitudeScale,y=(84-north)*longitudeScale;
 const w=(east-west)*longitudeScale,h=(north-south)*longitudeScale;
 state.focus='';
 state.pacific=region==='Океания';
 state.camera=[x-w*.05,y-h*.05,w*1.1,h*1.1];
 state.zoom=Math.min(1000/state.camera[2],460/state.camera[3]);
 updateCamera();
}
function worldView(){state.focus='';state.pacific=false;state.camera=[0,0,1000,460];state.zoom=1;updateCamera();renderMap();}
function clearMapSelection(){
 state.selected='';
 renderMap();renderDetail();renderCards();
}
function updateURL({push=false,country=false}={}){
 const url=new URL(location.href);
 url.searchParams.set('lang',state.language);
 for(const key of ['jurisdiction','letter',...comparisonKeys])url.searchParams.delete(key);
 if(state.view==='compare'){
  url.hash='compare';
  comparisonKeys.forEach((key,index)=>url.searchParams.set(key,state.comparison[index]));
 }else if(state.view==='list'){
  url.hash='catalog';
  if(state.selected)url.searchParams.set('jurisdiction',state.selected);
  if(state.letter)url.searchParams.set('letter',state.letter);
 }else{
  url.hash=(country&&state.selected)||'atlas';
 }
 if(url.href!==location.href)history[push?'pushState':'replaceState'](null,'',url);
}
function scrollToSection(element){
 element.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
}
function selectEntry(id,{scroll=true,focus=true,updateLocation=true}={}){
 const entry=getEntry(id);if(!entry)return;
 state.selected=id;
 const parent=entry.parentId||entry.sovereignId;
 if(parent)state.openCountries.add(parent);
 if(focus)focusMap(id);
 renderDetail();renderCards();renderMap();
 if(updateLocation)updateURL({country:true});
 if(scroll){
  const detail=$('#detail');
  if(state.view==='list')detail.focus({preventScroll:true});
  if(state.view==='map'||matchMedia('(max-width: 760px)').matches)scrollToSection(detail);
 }
}
function setView(view){
 state.view=view;
 const mapView=view==='map',listView=view==='list';
 document.body.dataset.view=view;
 $('#atlas').hidden=!mapView&&!listView;
 $('#mapLayout').hidden=!mapView;
 $('#mapExplainer').hidden=!mapView;
 $('#mapReading').hidden=!mapView;
 $('#catalog').hidden=!listView;
 $('#compare').hidden=view!=='compare';
 if(view==='compare')renderComparison();
 else {
  for(const picker of comparisonPickers)picker.open=false;
  $(mapView?'#mapReading':'#indexReading').append($('#detail'));
  if(!state.selected)renderDetail();
 }
 for(const link of viewLinks){
  if(link.dataset.view===view)link.setAttribute('aria-current','page');
  else link.removeAttribute('aria-current');
 }
}
function routeFromURL({initial=false}={}){
 const url=new URL(location.href);
 let hash=url.hash.slice(1);
 try{hash=decodeURIComponent(hash);}catch{}
 if(hash==='compare'){
  state.comparison=comparisonFromURL(url.searchParams);
  setView('compare');
 }else if(hash==='catalog'){
  state.letter=url.searchParams.get('letter')||'';
  setView('list');
  selectEntry(url.searchParams.get('jurisdiction')||state.selected,{scroll:false,updateLocation:false});
 }else{
  setView('map');
  if(getEntry(hash))selectEntry(hash,{scroll:false,updateLocation:false});
  else if(hash==='atlas')clearMapSelection();
  else if(!initial)renderMap();
 }
}
function updateCamera(){updateHatchTransform();$('#worldMap').setAttribute('viewBox',state.camera.join(' '));renderMapLabels();$('#worldMap').classList.toggle('focused',!!state.focus||state.zoom>1);$('#zoomIn').disabled=state.zoom>=16;$('#zoomOut').disabled=state.zoom<=.5;$('#worldView').hidden=!state.focus&&state.zoom===1;$('#tooltip').hidden=true;}
function zoom(factor){const next=Math.min(16,Math.max(.5,state.zoom*factor)),scale=state.zoom/next;const[x,y,w,h]=state.camera;state.camera=[x+w*(1-scale)/2,y+h*(1-scale)/2,w*scale,h*scale];state.zoom=next;updateCamera();}
function reset(){state.query='';state.letter='';state.region='Все страны';state.limit=12;$('#search').value='';render();updateURL();}
async function init(){applyLocale();try{
 const getJSON=(f,version='20261208-language-label')=>fetch(f+'?v='+version).then(r=>{if(!r.ok)throw Error(r.status);return r.json();});let mapData;
 [state.entries,mapData,state.familyData]=await Promise.all([getJSON('jurisdictions.json'),getJSON('map.json','20261209-map-notes'),getJSON('families.json')]);
 state.countries=state.entries.filter(entry=>!entry.parentId);
 state.map=mapData.features;state.worldMap=mapData.worldFeatures;state.mapLabels=mapData.labels||[];state.mapCountries=mapData.countries;$('#sourceCount').textContent=state.entries.length;
 $('#territorialBoundaryGeometry').setAttribute('d',mapData.territorialBoundary||'');
 $('#mapTerritorialBoundaryJoin').setAttribute('d',mapData.territorialBoundaryJoin||'');
 $('#crimeaGeometry').setAttribute('d',mapData.crimeaBoundary||'');
 $('#mapRussiaHoverTerritories').setAttribute('d',mapData.russiaHoverTerritories||'');
 buildComparisonGroups();applyLocale();routeFromURL({initial:true});render();renderDetail();renderLegend();updateCamera();
 }catch(err){$('#countryGrid').innerHTML=`<p class="error">${t('loadError')}</p>`;$('#detail').innerHTML=`<p class="error">${t('loadError')}</p>`;console.error(err);}}
$('#languageSelect').addEventListener('change',e=>{
 state.language=e.target.value;
 state.letter='';
 try{localStorage.setItem('civilAtlas.language',state.language);}catch{}
 applyLocale();renderComparison();render();renderDetail();
 if(state.familyData)renderLegend();
 updateURL({country:state.view==='map'});
});
for(const link of viewLinks)link.addEventListener('click',event=>{
 if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 event.preventDefault();
 setView(link.dataset.view);
 updateURL({push:true,country:state.view==='map'});
 window.scrollTo({top:0,behavior:'instant'});
});
comparisonPickers.forEach((picker,index)=>{
 const input=picker.querySelector('input'),summary=picker.querySelector('summary');
 picker.addEventListener('toggle',()=>{
  if(!picker.open)return;
  for(const other of comparisonPickers)if(other!==picker)other.open=false;
  input.value='';
  renderComparisonChoices(picker,index);
  picker.querySelector('.comparison-choices').scrollTop=0;
  input.focus({preventScroll:true});
 });
 input.addEventListener('input',()=>{
  renderComparisonChoices(picker,index);
  picker.querySelector('.comparison-choices').scrollTop=0;
 });
 picker.addEventListener('click',event=>{
  const choice=event.target.closest('[data-compare-entry]');
  if(!choice)return;
  state.comparison[index]=choice.dataset.compareEntry;
  picker.open=false;
  renderComparison();updateURL();
  summary.focus({preventScroll:true});
 });
 picker.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||!picker.open)return;
  event.preventDefault();
  picker.open=false;
  summary.focus({preventScroll:true});
 });
});
document.addEventListener('pointerdown',event=>{
 for(const picker of comparisonPickers)if(picker.open&&!picker.contains(event.target))picker.open=false;
});
function resetFocusIfNeeded(){if(state.focus&&!state.entries.some(c=>(c.id===state.focus||c.parentId===state.focus)&&matches(c)))worldView();}
function showSearchResults(){
 $('#coverageDetails').open=false;
 if(state.view!=='list'){setView('list');updateURL({push:true});}
}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#coverageDetails'))$('#coverageDetails').open=false;});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#coverageDetails').open=false;});
$('#coverageBreakdown').addEventListener('click',e=>{const a=e.target.closest('[data-coverage-entry]');if(!a||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();$('#coverageDetails').open=false;state.query='';state.region='Все страны';state.limit=12;$('#search').value='';renderRegions();selectEntry(a.dataset.coverageEntry);});

$('#search').addEventListener('input',e=>{state.query=e.target.value;state.letter='';state.limit=12;showSearchResults();resetFocusIfNeeded();render();updateURL();});
$('#search').addEventListener('keydown',e=>{if(e.key==='Enter'){showSearchResults();scrollToSection($('#catalog'));}});
$('#mapExplainer').addEventListener('click',e=>{const b=e.target.closest('[data-map-note]');if(!b)return;const open=b.getAttribute('aria-expanded')!=='true';for(const button of $$('[data-map-note]')){const active=button===b&&open;button.setAttribute('aria-expanded',String(active));$('#'+button.dataset.mapNote).hidden=!active;}});
$('#regions').addEventListener('click',event=>{
 const button=event.target.closest('[data-region]');if(!button)return;
 const keyboard=event.detail===0;
 state.region=button.dataset.region;
 state.letter='';state.limit=12;
 if(state.view==='map')focusRegion(state.region);
 else resetFocusIfNeeded();
 render();
 if(state.view==='list')updateURL();
 if(keyboard)$('#regions [aria-pressed="true"]')?.focus({preventScroll:true});
});
$('#alphabet').addEventListener('click',event=>{
 const button=event.target.closest('button[data-letter]');
 if(!button)return;
 state.letter=button.dataset.letter;
 renderCards();
 updateURL();
 $$('#alphabet button').find(choice=>choice.dataset.letter===state.letter)?.focus({preventScroll:true});
});
$('#countryGrid').addEventListener('click',e=>{const b=e.target.closest('[data-country]');if(b)selectEntry(b.dataset.country);const toggle=e.target.closest('[data-toggle]');if(toggle){const id=toggle.dataset.toggle;if(state.openCountries.has(id))state.openCountries.delete(id);else state.openCountries.add(id);renderCards();}if(e.target.closest('#resetSearch'))reset();});
$('#detail').addEventListener('change',e=>{if(e.target.id==='subdivision')selectEntry(e.target.value,{scroll:false});});$('#detail').addEventListener('click',e=>{const b=e.target.closest('[data-entry]');if(b)selectEntry(b.dataset.entry,{scroll:false});});
$('#showMore').addEventListener('click',()=>{state.limit+=12;renderCards();});$('#zoomIn').addEventListener('click',()=>zoom(1.5));$('#zoomOut').addEventListener('click',()=>zoom(1/1.5));$('#zoomReset').addEventListener('click',worldView);$('#worldView').addEventListener('click',worldView);
$('#clearMapSelection').addEventListener('click',()=>{
 clearMapSelection();updateURL({push:true});
 $('#detail').focus({preventScroll:true});
});
const map=$('#worldMap'),mapStage=$('#mapStage'),mapTooltip=$('#tooltip');
let mapDrag=null,suppressMapClick=false;
map.addEventListener('pointerdown',event=>{
 if(mapDrag||!event.isPrimary||event.button!==0)return;
 const {width,height}=map.getBoundingClientRect();
 const camera=[...state.camera];
 mapDrag={
  pointerId:event.pointerId,x:event.clientX,y:event.clientY,camera,
  units:Math.max(camera[2]/width,camera[3]/height),
  threshold:event.pointerType==='touch'?8:5,moved:false
 };
 suppressMapClick=false;
 mapTooltip.hidden=true;
});
window.addEventListener('pointermove',event=>{
 if(mapDrag?.pointerId!==event.pointerId)return;
 const dx=event.clientX-mapDrag.x,dy=event.clientY-mapDrag.y;
 if(!mapDrag.moved){
  if(Math.hypot(dx,dy)<mapDrag.threshold)return;
  // Keep the original country as the click target until a drag starts.
  map.setPointerCapture(event.pointerId);
  mapDrag.moved=true;
  suppressMapClick=true;
  mapStage.classList.add('dragging');
 }
 const [x,y,w,h]=mapDrag.camera;
 const {units}=mapDrag;
 state.camera=[x-dx*units,y-dy*units,w,h];
 updateCamera();
});
function endMapDrag(event){
 if(mapDrag?.pointerId!==event.pointerId)return;
 mapDrag=null;
 mapStage.classList.remove('dragging');
}
window.addEventListener('pointerup',endMapDrag);
window.addEventListener('pointercancel',endMapDrag);
map.addEventListener('lostpointercapture',event=>{if(event.target===map)endMapDrag(event);});
map.addEventListener('pointermove',event=>{
 if(mapDrag||event.pointerType==='touch')return;
 const path=event.target.closest('[data-id]');
 mapTooltip.hidden=!path;
 if(!path)return;
 const country=getEntry(path.dataset.id);
 mapTooltip.textContent=label(country)+' · '+familyDescription(country)+(country.isOverview?' · '+country.subdivisions.length+' '+t('regions'):'');
 const rect=mapStage.getBoundingClientRect(),width=Math.min(300,rect.width-16);
 mapTooltip.style.maxWidth=width+'px';
 mapTooltip.style.left=Math.max(8,Math.min(rect.width-width-8,event.clientX-rect.left+12))+'px';
 mapTooltip.style.top=Math.max(8,event.clientY-rect.top-60)+'px';
});
map.addEventListener('pointerleave',()=>{mapTooltip.hidden=true;});
function activateMapPath(p){const item=getEntry(p.dataset.id),parent=item.parentId||item.id;selectEntry(item.id,{scroll:false,focus:state.focus!==parent});$('#tooltip').hidden=true;}
map.addEventListener('click',event=>{
 const path=event.target.closest('#mapCountries [data-id]');
 if(path&&(!suppressMapClick||event.detail===0))activateMapPath(path);
});
map.addEventListener('keydown',e=>{const p=e.target.closest('#mapCountries [data-id]');if(p&&['Enter',' '].includes(e.key)){e.preventDefault();activateMapPath(p);}});
window.addEventListener('hashchange',()=>routeFromURL());
const dialog=$('#aboutDialog');for(const id of['aboutButton','methodButton'])$('#'+id).addEventListener('click',()=>dialog.showModal());$('#closeDialog').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});document.addEventListener('keydown',e=>{if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)&&!dialog.open){e.preventDefault();if(state.view==='compare'){setView('list');updateURL({push:true});}$('#search').focus();}});
const mapLayout=$('#mapLayout'),mapDivider=$('#mapSplit'),mapPane=$('#mapPane');
const mapWidthKey='civilAtlas.mapWidth';
let preferredMapShare=0;
try{
 const saved=Number(localStorage.getItem(mapWidthKey));
 if(saved>0&&saved<1)preferredMapShare=saved;
}catch{}

function resizeMapPane(requestedWidth,remember=false){
 const dividerWidth=mapDivider.offsetWidth;
 const available=mapLayout.clientWidth-dividerWidth;
 if(!dividerWidth||!available)return;

 // Keep enough room for both the map controls and the document titles.
 const minWidth=Math.max(330,Math.ceil(available*.44));
 const maxWidth=Math.min(available-264,Math.floor(available*.8));
 const initialWidth=preferredMapShare?available*preferredMapShare:available-Math.min(440,available*.34);
 const width=Math.min(maxWidth,Math.max(minWidth,requestedWidth??initialWidth));
 if(remember)preferredMapShare=width/available;

 mapLayout.style.setProperty('--map-pane-width',width+'px');
 const percent=value=>Math.round(100*value/available);
 mapDivider.setAttribute('aria-valuemin',percent(minWidth));
 mapDivider.setAttribute('aria-valuemax',percent(maxWidth));
 mapDivider.setAttribute('aria-valuenow',percent(width));
 mapDivider.setAttribute('aria-valuetext',percent(width)+'%');
}
function saveMapWidth(){
 try{
  if(preferredMapShare)localStorage.setItem(mapWidthKey,String(preferredMapShare));
  else localStorage.removeItem(mapWidthKey);
 }catch{}
}
let dividerDrag=null;
mapDivider.addEventListener('pointerdown',event=>{
 if(dividerDrag||event.button!==0||!event.isPrimary)return;
 event.preventDefault();
 const offset=event.clientX-mapDivider.getBoundingClientRect().left;
 dividerDrag={pointerId:event.pointerId,offset};
 mapDivider.focus({preventScroll:true});
 mapDivider.setPointerCapture(event.pointerId);
 mapLayout.classList.add('resizing-map');
});
mapDivider.addEventListener('pointermove',event=>{
 if(dividerDrag?.pointerId!==event.pointerId)return;
 resizeMapPane(event.clientX-mapLayout.getBoundingClientRect().left-dividerDrag.offset,true);
});
mapDivider.addEventListener('lostpointercapture',event=>{
 if(dividerDrag?.pointerId!==event.pointerId)return;
 dividerDrag=null;
 mapLayout.classList.remove('resizing-map');
 saveMapWidth();
});
mapDivider.addEventListener('keydown',event=>{
 const current=mapPane.getBoundingClientRect().width;
 const step=event.shiftKey?80:24;
 const widths={ArrowLeft:current-step,ArrowRight:current+step,Home:-Infinity,End:Infinity};
 if(!Object.hasOwn(widths,event.key))return;
 event.preventDefault();
 resizeMapPane(widths[event.key],true);
 saveMapWidth();
});
mapDivider.addEventListener('dblclick',()=>{
 preferredMapShare=0;
 resizeMapPane();
 saveMapWidth();
});
new ResizeObserver(()=>resizeMapPane()).observe(mapLayout);
init();

new ResizeObserver(()=>{updateHatchTransform();renderMapLabels();}).observe($('#worldMap'));
