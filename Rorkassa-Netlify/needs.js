/* Norwegian pump requirements: unit conversion, evidence checks and public specifications. */
(function(root){
'use strict';
const clean=v=>String(v??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const normalize=v=>clean(v).replace(/(\d)([¼½¾⅛⅜⅝⅞])/g,'$1 $2').normalize('NFKC').toLowerCase().replace(/,/g,'.').replace(/⁄/g,'/').replace(/[″”]/g,'"').replace(/×/g,'x');
const fmt=n=>Number(n).toLocaleString('nb-NO',{maximumFractionDigits:3});
const number='(-?\\d+(?:[.,]\\d+)?)';
function flowValues(value){
 const s=normalize(value),out=[];
 const re=new RegExp(number+'\\s*(m(?:3|³)\\s*(?:/|pr\\.?\\s*|per\\s*)\\s*(?:h|t|time(?:r)?)|(?:l|liter)\\s*(?:/|pr\\.?\\s*|per\\s*)\\s*(?:s|sek(?:und(?:er)?)?|min(?:utt(?:er)?)?|h|t|time(?:r)?))\\b','g');
 for(const m of s.matchAll(re)){
  const v=Number(m[1]),unit=m[2].replace(/\s/g,'');
  const factor=unit.startsWith('m')?1:/[\/]s$|sek/.test(unit)?3.6:/min/.test(unit)?.06:.001;
  out.push({value:v*factor,original:m[0],index:m.index});
 }return out;
}
function voltageInfo(value){
 const s=normalize(value),values=new Set();let phase=null;
 for(const m of s.matchAll(/\b(\d{2,3})(?:\s*[-/]\s*(\d{2,3}))?\s*v\b/g)){
  const a=+m[1],b=+m[2];if(b&&s.slice(m.index,m.index+m[0].length).includes('-')){for(const v of [110,115,120,208,220,230,240,380,400,415,440,460,480,575,600,690])if(v>=a&&v<=b)values.add(v);}else{values.add(a);if(b)values.add(b);}
 }
 for(const m of s.matchAll(/\b([13])\s*(?:x|~|fase(?:t)?|fas)\s*(\d{2,3})?\s*(?:v\b)?/g)){phase=+m[1];if(m[2])values.add(+m[2]);}
 return {values:[...values],phase};
}
function distinct(values){return values.filter((v,i,a)=>a.findIndex(x=>Math.abs(x-v)<.0001)===i);}
function parse(description){
 const raw=clean(description).slice(0,800),s=normalize(raw),issues=[],missing=[];
 const pump=/\b(?:sirkulasjons|trykkøknings|drenerings|lense|senke|spillvanns|vann|brønn|kvern)?pump(?:e|en|er|a)?\b/.test(s);
 let type=/kvernpump|sololift|saniflo|sanibroyeur/.test(s)?'kvernpumpe':/sirkulasjon|gulvvarme|radiator|varmeanlegg|vannbåren|varmekrets/.test(s)?'sirkulasjonspumpe':/drenering|lensing|lensepump/.test(s)?'lensepumpe':/spillvann|kloakk|avløpspump/.test(s)?'spillvannspumpe':/senkepump|brønnpump/.test(s)?'senkepumpe':/trykkøkn/.test(s)?'trykkøkningspumpe':'pumpe';
 const flows=distinct(flowValues(s).map(x=>x.value));let flow=flows[0]??null;
 if(flows.length>1)issues.push('Flere ulike vannmengder er angitt. Behold én ønsket mengde.');
 const heads=[];
 for(const re of [new RegExp('(?:løftehøyde|trykkhøyde|vannsøyle|\\bh\\s*=)\\s*(?:på|er|ca\\.?|minst|minimum|:|=)?\\s*'+number+'\\s*(?:m\\b|meter|mvs)','g'),new RegExp(number+'\\s*(?:m\\b|meter(?:s)?)\\s*(?:løftehøyde|trykkhøyde|vannsøyle|mvs)','g'),new RegExp(number+'\\s*mvs\\b','g')])for(const m of s.matchAll(re))heads.push(Number(m[1]));
 if(!heads.length&&flow!=null)for(const m of s.matchAll(new RegExp('(?:ved|mot)\\s*'+number+'\\s*(?:m\\b|meter(?:s)?\\b)(?!\\s*(?:rør|ledning|byggelengde))','g')))heads.push(Number(m[1]));
 const distinctHeads=distinct(heads);let head=distinctHeads[0]??null;
 if(distinctHeads.length>1)issues.push('Flere ulike løftehøyder er angitt. Behold ett ønsket driftspunkt.');
 const supply=voltageInfo(s);if(supply.values.length>1)issues.push('Velg én strømtilførsel, for eksempel 1 x 230 V eller 3 x 400 V.');
 const voltage=supply.values[0]??null;
 const temp=s.match(new RegExp(number+'\\s*°\\s*c\\b'));
 const length=s.match(new RegExp('(?:bygge(?:lengde|mål)|innbyggings(?:lengde|mål)|montasjelengde)\\s*(?:på|:|=)?\\s*'+number+'\\s*mm\\b'));
 const dn=s.match(/\bdn\s*(\d+)\b/);
 const connection=s.match(/((?:\d+\s+)?\d+\/\d+|\d+(?:\.\d+)?)\s*(?:"|tommer?\b)/);
 const brands=[...s.matchAll(/\b(wilo|grundfos|lowara|ebara|biral|dab)\b/g)].map(m=>m[1]);
 const brand=[...new Set(brands)][0]||'';
 const application=/drikkevann|tappevann|forbruksvann|bruksvann/.test(s)?'drikkevann':/glykol/.test(s)?'glykol':/spillvann|kloakk/.test(s)?'spillvann':/varme|radiator|varmekrets/.test(s)?'varme':'';
 if(flow!=null&&flow<=0)issues.push('Vannmengden må være større enn null.');if(head!=null&&head<=0)issues.push('Løftehøyden må være større enn null.');
 if(!pump)issues.push('Behovssøket støtter foreløpig pumpekrav. Bruk delsøk for andre deler.');
 if(flow==null)missing.push('Ønsket vannmengde, for eksempel 2 m³/t.');if(head==null)missing.push('Ønsket løftehøyde ved denne mengden, for eksempel 4 m.');
 const unhandled=[];
 if(/\bbar\b|\bkpa\b/.test(s))unhandled.push('Trykk oppgitt i bar/kPa er ikke tolket som løftehøyde. Oppgi ønsket løftehøyde i meter vannsøyle.');
 if(/\b(?:kw|watt)\b/.test(s))unhandled.push('Motoreffekt er ikke brukt som mål på pumpens kapasitet.');
 if(application==='glykol')unhandled.push('Glykoltype og blandingsforhold må kontrolleres mot pumpekurven.');
 const req={raw,pump,type,flowM3h:flow,headM:head,voltage,phase:supply.phase,temperatureC:temp?Number(temp[1]):null,lengthMm:length?Number(length[1]):null,dn:dn?Number(dn[1]):null,connectionInch:connection?connection[1].replace(/\s+/g,' ').trim():'',brand,application,issues,missing,unhandled};
 req.query=[type,brand].filter(Boolean).join(' ');req.valid=pump&&!issues.length;
 req.labels=[flow!=null&&fmt(flow)+' m³/t',head!=null&&fmt(head)+' m løftehøyde',voltage!=null&&(supply.phase?supply.phase+' × ':'')+voltage+' V',req.temperatureC!=null&&fmt(req.temperatureC)+' °C',req.lengthMm!=null&&fmt(req.lengthMm)+' mm byggelengde',req.dn&&'DN '+req.dn,req.connectionInch&&req.connectionInch+'″',brand&&brand[0].toUpperCase()+brand.slice(1),application&&({drikkevann:'Drikkevann',glykol:'Glykol',spillvann:'Spillvann',varme:'Varmeanlegg'}[application])].filter(Boolean);
 return req;
}
function isRequest(text){return /\b(jeg|trenger|ønsker|leverer|yte|ytelse|skal)\b/i.test(text)&&parse(text).pump;}
function isPump(item){
 const s=normalize(item.navn||item.name||'');if(/varmepumpe|heat pump/.test(s))return false;
 const m=s.match(/(?:^|\s|\()(?:(?:sirkulasjons|trykkøknings|drenerings|lense|senke|spillvanns|brønn|vann|kvern)?pumpe(?:r|n)?)(?=\s|[,;.(]|$)/);
 if(!m)return false;
 const before=s.slice(0,m.index);
 return !/(?:^|\s)(?:kontakt|union|kobling|sett|kabel|tilbehør|adapter|ventil|flens|pakning|reservedel|konsoll|styring|sensor|verktøy|pumpehus|impeller)[a-zæøå0-9_-]*\b|\b(?:til|for)\s/.test(before);
}
function inchNumber(v){let s=normalize(v).replace(/["']/g,'').trim();const m=s.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);return m?Number(m[1]||0)+Number(m[2])/Number(m[3]):Number(s);}
function specifications(item,detail){
 const attrs=[...(item.attributes||[]),...(detail?.attributes||[])].map(a=>({name:clean(a.name||a.label),value:clean(a.value),unit:clean(a.unit)}));
 const supply=voltageInfo([item.navn,...attrs.filter(a=>/spenning|voltage|strømtilfør|nettspenning/i.test(a.name)).map(a=>a.value+' '+a.unit)].join(' '));
 const name=normalize(item.navn||item.name||'');
 const pumpType=/sirkulasjonspump/.test(name)?'sirkulasjonspumpe':/lensepump|dreneringspump/.test(name)?'lensepumpe':/spillvannspump|avløpspump|kloakkpump/.test(name)?'spillvannspumpe':/senkepump|brønnpump/.test(name)?'senkepumpe':/trykkøkningspump/.test(name)?'trykkøkningspumpe':'';
 const spec={attributes:attrs,supply,pumpType,maxFlow:null,maxHead:null,ratedFlow:null,ratedHead:null,temperatureMin:null,temperatureMax:null,length:null,dn:null,connectionInch:'',application:[],url:detail?.url||item.url||'',detailChecked:!!detail};
 for(const a of attrs){
  const label=normalize(a.name),value=normalize(a.value+' '+a.unit),context=label+' '+value,flows=flowValues(value),num=value.match(/-?\d+(?:\.\d+)?/g)?.map(Number)||[];
  if(flows.length&&/(?:q\s*max|max[^a-z]|maks|maksimal)/.test(context))spec.maxFlow=flows[0].value;
  if(flows.length&&/nominell.*(?:mengde|volumstrøm|kapasitet)|rated.*flow/.test(label)&&!/(maks|max)/.test(context))spec.ratedFlow=flows[0].value;
  if(/løftehøyde|trykkhøyde|\bhead\b|\bhmax\b/.test(label)&&num.length&&/\bm\b|meter/.test(value)){
   if(/maks|max/.test(context))spec.maxHead=Math.max(...num);
   else if(/nominell|rated/.test(label))spec.ratedHead=num[0];
  }
  if(/driftspunkt|duty point/.test(label)){
   const point=parse('pumpe '+value);if(point.flowM3h!=null&&point.headM!=null){spec.ratedFlow=point.flowM3h;spec.ratedHead=point.headM;}
  }
  if(/(?:medie|væske|drifts).*temperatur|fluid.*temperature/i.test(label)&&num.length){
   if(/min/.test(label))spec.temperatureMin=num[0];else if(/maks|max/.test(label))spec.temperatureMax=Math.max(...num);else if(num.length===2){spec.temperatureMin=Math.min(...num);spec.temperatureMax=Math.max(...num);}
  }
  if(/^(byggelengde|innbyggingslengde|lengde|montasjelengde)$/.test(label)&&/\bmm\b/.test(value)&&num.length===1)spec.length=num[0];
  if(/dimensjon|tilkobling|diameter|^dn$/.test(label)){
   const dn=value.match(/\bdn\s*(\d+)\b/);if(dn)spec.dn=Number(dn[1]);
   if(/tommer|inch/.test(label)||/["″]/.test(value)){const inch=value.match(/((?:\d+\s+)?\d+\/\d+|\d+(?:\.\d+)?)\s*(?:"|inch|tommer)?/);if(inch)spec.connectionInch=inch[1];}
  }
  if(/bruksområde|medium|media|anvendelse/.test(label)){
   if(/drikkevann|tappevann|forbruksvann|bruksvann/.test(value))spec.application.push('drikkevann');
   if(/glykol/.test(value))spec.application.push('glykol');if(/spillvann|kloakk/.test(value))spec.application.push('spillvann');if(/varme|radiator/.test(value))spec.application.push('varme');
  }
 }
 return spec;
}
function assess(item,req,detail){
 const spec=specifications(item,detail),checks=[];
 const add=(key,label,state,evidence)=>checks.push({key,label,state,evidence});
 if(req.flowM3h!=null||req.headM!=null){
  const belowQ=spec.maxFlow!=null&&req.flowM3h!=null&&spec.maxFlow+1e-6<req.flowM3h;
  const belowH=spec.maxHead!=null&&req.headM!=null&&spec.maxHead+1e-6<req.headM;
  const atPoint=req.flowM3h!=null&&req.headM!=null&&spec.ratedFlow!=null&&spec.ratedHead!=null&&Math.abs(spec.ratedFlow-req.flowM3h)<=Math.max(.00001,req.flowM3h*.005)&&Math.abs(spec.ratedHead-req.headM)<=Math.max(.00001,req.headM*.005)&&(!req.application||spec.application.includes(req.application))&&req.application!=='glykol';
  const label=[req.flowM3h!=null?fmt(req.flowM3h)+' m³/t':'Mengde ikke oppgitt',req.headM!=null?fmt(req.headM)+' m løftehøyde':'Løftehøyde ikke oppgitt'].join(' ved ');
  const maximums=[spec.maxFlow!=null?'Qmax '+fmt(spec.maxFlow)+' m³/t':'',spec.maxHead!=null?'Hmax '+fmt(spec.maxHead)+' m':''].filter(Boolean).join(' · ');
  add('duty',label,belowQ||belowH?'conflict':atPoint?'match':'unknown',belowQ?'Oppgitt maksimal mengde er lavere enn behovet.':belowH?'Oppgitt maksimal løftehøyde er lavere enn behovet.':atPoint?'Nominelt driftspunkt i produktdata: '+fmt(spec.ratedFlow)+' m³/t ved '+fmt(spec.ratedHead)+' m.':(maximums?maximums+'. ':'')+'Pumpekurve ved ønsket driftspunkt må kontrolleres.');
 }
 if(req.type&&req.type!=='pumpe')add('type',req.type[0].toUpperCase()+req.type.slice(1),!spec.pumpType?'unknown':spec.pumpType===req.type?'match':'conflict',spec.pumpType?'Produktnavnet oppgir '+spec.pumpType+'.':'Pumpetypen må kontrolleres i produktinformasjonen.');
 if(req.voltage!=null){const values=spec.supply.values;add('voltage',(req.phase?req.phase+' × ':'')+req.voltage+' V',!values.length?'unknown':!values.includes(req.voltage)?'conflict':req.phase&&spec.supply.phase&&req.phase!==spec.supply.phase?'conflict':req.phase&&!spec.supply.phase?'unknown':'match',values.length?'Kilden oppgir '+(spec.supply.phase?spec.supply.phase+' × ':'')+values.join(' / ')+' V.':'Strømtilførselen er ikke oppgitt i de tilgjengelige dataene.');}
 if(req.lengthMm!=null)add('length',fmt(req.lengthMm)+' mm byggelengde',spec.length==null?'unknown':Math.abs(spec.length-req.lengthMm)<.01?'match':'conflict',spec.length==null?'Byggelengde må kontrolleres.':'Kilden oppgir '+fmt(spec.length)+' mm.');
 if(req.dn!=null)add('connection','DN '+req.dn,spec.dn==null?'unknown':spec.dn===req.dn?'match':'conflict',spec.dn==null?'DN er ikke oppgitt.':'Kilden oppgir DN '+spec.dn+'.');
 if(req.connectionInch)add('inch',req.connectionInch+'″ tilkobling',!spec.connectionInch?'unknown':Math.abs(inchNumber(spec.connectionInch)-inchNumber(req.connectionInch))<.0001?'match':'conflict',spec.connectionInch?'Kilden oppgir '+spec.connectionInch+'″.':'Gjengedimensjonen må kontrolleres.');
 if(req.temperatureC!=null){const missing=spec.temperatureMax==null||spec.temperatureMin==null;const out=(spec.temperatureMax!=null&&req.temperatureC>spec.temperatureMax)||(spec.temperatureMin!=null&&req.temperatureC<spec.temperatureMin);add('temperature',fmt(req.temperatureC)+' °C væsketemperatur',out?'conflict':missing?'unknown':'match',missing?'Tillatt temperaturområde må kontrolleres.':'Kilden oppgir '+fmt(spec.temperatureMin)+' til '+fmt(spec.temperatureMax)+' °C.');}
 if(req.application)add('application',({drikkevann:'Drikkevann',glykol:'Glykol',spillvann:'Spillvann',varme:'Varmeanlegg'}[req.application]),spec.application.includes(req.application)?'match':'unknown','Bruksområdet '+(spec.application.includes(req.application)?'er oppgitt i tekniske data.':'må kontrolleres i produktinformasjonen.'));
 const conflicts=checks.filter(c=>c.state==='conflict').length,matched=checks.filter(c=>c.state==='match').length,unknown=checks.filter(c=>c.state==='unknown').length;
 const status=conflicts?'conflict':checks.length&&!unknown?'documented':'candidate';
 const score=matched*20+(detail?2:0)-(conflicts*1000)-(unknown*2)+(spec.maxFlow!=null&&req.flowM3h!=null&&spec.maxFlow>=req.flowM3h?5/(1+spec.maxFlow-req.flowM3h):0);
 return {status,checks,matched,unknown,conflicts,score,spec,label:status==='conflict'?'Dokumentert avvik':status==='documented'?'Oppgitte krav dokumentert':'Aktuell pumpe · må kontrolleres'};
}
function abkTechnical(data,item){
 const p=data?.product||data;
 if(!p||String(p.variantCode)!==String(item.artnr))throw Error('Tekniske data gjelder en annen variant. Ingen krav er bekreftet.');
 const attributes=[];
 function collect(groups){for(const group of groups||[]){for(const f of group.fields||[])attributes.push({name:clean(f.label),value:clean(f.value),unit:clean(f.unit)});collect(group.subGroups);}}
 collect(p.specifications);
 const nrfField=attributes.find(a=>/^nrf[.\s_-]*(?:nr|nummer)?$/i.test(a.name));
 const nrf=nrfField?root.RorkassaCatalogue.nrf(nrfField.value.replace(/\s/g,'')):'';
 return {attributes,url:item.url,checkedAt:Date.now(),nrf,variantCode:String(p.variantCode),name:clean(p.name)};
}
function heidenreichTechnical(html,item){
 const doc=new DOMParser().parseFromString(html,'text/html');let flight='';
 for(const script of doc.querySelectorAll('script')){
  const value=script.textContent||'',start=value.indexOf('self.__next_f.push(');if(start<0)continue;
  try{const raw=value.slice(start+19).trim();const end=raw.lastIndexOf(')');const v=JSON.parse(raw.slice(0,end));if(Array.isArray(v)&&typeof v[1]==='string')flight+=v[1];}catch{}
 }
 let found=null;
 function visit(v,depth=0){if(!v||depth>25||found)return;if(Array.isArray(v)){for(const x of v)visit(x,depth+1);}else if(typeof v==='object'){if(String(v.partNo)===String(item.nrf)&&Array.isArray(v.technicalInformation)){found=v;return;}for(const x of Object.values(v))visit(x,depth+1);}}
 for(const line of flight.split('\n')){const m=line.match(/^[a-zA-Z0-9]+:/);if(!m)continue;try{visit(JSON.parse(line.slice(m[0].length)));}catch{}}
 if(!found)throw Error('Kunne ikke bekrefte riktig NRF-variant i produktinformasjonen.');
 const attributes=[];function collect(v){if(Array.isArray(v))for(const x of v)collect(x);else if(v&&typeof v==='object'){if(v.name&&v.value!=null)attributes.push({name:clean(v.name),value:clean(v.value),unit:clean(v.unit)});for(const [k,x] of Object.entries(v))if(k!=='value'&&typeof x==='object')collect(x);}}
 collect(found.technicalInformation);collect(found.productInformation);
 return {attributes,url:item.url,checkedAt:Date.now(),variantCode:item.nrf};
}
async function fetchTechnical(item,signal,fetcher){
 const C=root.RorkassaCatalogue;
 if(item.source==='abkqviller'&&item.familyCode&&item.artnr){
  if(!/^[A-Za-z0-9_-]+$/.test(item.familyCode)||!/^[A-Za-z0-9_-]+$/.test(item.artnr))throw Error('Ugyldig produktnummer.');
  const spec={path:'/_catalog/abk-technical/'+encodeURIComponent(item.familyCode)+'/variant/'+encodeURIComponent(item.artnr),init:{headers:{Accept:'application/json'}}};
  return abkTechnical(await C.fetchData(spec,signal,fetcher),item);
 }
 if(item.source==='heidenreich'&&item.nrf){
  const u=new URL(item.url);if(u.origin!==C.SOURCES.heidenreich.origin||!u.pathname.startsWith('/produkt/'))throw Error('Ugyldig produktlenke.');
  return heidenreichTechnical(await C.fetchData({path:'/_catalog/heiden-technical/'+u.pathname.slice(9),format:'text',init:{headers:{Accept:'text/html'}}},signal,fetcher),item);
 }
 throw Error('Denne kilden har ikke en tilkoblet teknisk detaljkatalog. Kontroller kravene via produktinformasjonen.');
}
root.RorkassaNeeds={parse,isRequest,isPump,flowValues,voltageInfo,specifications,assess,abkTechnical,heidenreichTechnical,fetchTechnical,fmt,normalize};
})(globalThis);
