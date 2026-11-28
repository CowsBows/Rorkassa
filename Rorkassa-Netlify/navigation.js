/* Search shortcuts keep the assortment in one place. */
(function(){
'use strict';
const groups=[
 ['Rør og rørdeler',[['Kobber','kobber'],['PEX og rør-i-rør','PEX'],['Pressdeler','presskobling'],['Kompositt','komposittrør'],['Rustfrie rør','rustfrie rør'],['Stål og galvanisert','galvanisert'],['Nipler og muffer','muffe'],['Bend og T-rør','bend']]],
 ['Ventiler og armatur',[['Kuleventiler','kuleventil'],['Ballofix','ballofix'],['Tilbakeslagsventiler','tilbakeslagsventil'],['Reduksjonsventiler','reduksjonsventil'],['Sikkerhetsventiler','sikkerhetsventil'],['Blandeventiler','blandeventil']]],
 ['Varme og pumper',[['Sirkulasjonspumper','sirkulasjonspumpe'],['Avløpspumper','avløpspumpe'],['Gulvvarme','gulvvarme'],['Radiatorer','radiator'],['Ekspansjonskar','ekspansjonskar'],['Varmepumper','varmepumpe'],['Varmtvannsberedere','varmtvannsbereder']]],
 ['Bad og sanitær',[['Toaletter','toalett'],['Servanter','servant'],['Blandebatterier','blandebatteri'],['Dusj','dusj'],['Sisterner','sisterne'],['HC og tilgjengelighet','toalettstøtte']]],
 ['Avløp og sluk',[['Kvernpumper','kvernpumpe'],['Avløpsrør','avløpsrør'],['Sluk','sluk'],['Vannlåser','vannlås'],['Lufteventiler','lufteventil'],['Mansjetter','mansjett']]],
 ['Sprinkler',[['Sprinklerhoder','sprinkler'],['Sprinklerslanger','sprinklerslange'],['Alarmventiler','alarmventil'],['Rillekoblinger','rillekobling'],['Rilledeler','rilledeler']]],
 ['Vannbehandling og sikring',[['Lekkasjestoppere','lekkasjestopper'],['Vannfiltre','vannfilter'],['Vannmålere','vannmåler'],['Trykkmålere','manometer']]],
 ['Feste, tetting og verktøy',[['Klammer','rørklammer'],['Oppheng','røroppheng'],['Pakninger','pakning'],['Gjengetetting','gjengetetting'],['Pressverktøy','pressverktøy']]]
];
const dialog=document.querySelector('#assortment-menu'),content=document.querySelector('#assortment-groups');
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function show(query=''){
 const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const found=groups.map(([title,entries])=>[title,entries.filter(([label,value])=>words.every(w=>(title+' '+label+' '+value).toLowerCase().includes(w)))]).filter(([,entries])=>entries.length);
 content.innerHTML=found.length?found.map(([title,entries],index)=>`<details class="assortment-group"${words.length||index===0?' open':''}><summary>${title}<span>${entries.length}</span></summary><div>${entries.map(([label,value])=>`<button data-menu-action="search" data-query="${esc(value)}">${esc(label)}<span aria-hidden="true">↗</span></button>`).join('')}</div></details>`).join(''):'<p class="hint">Ingen kategorier passer. Prøv et annet søkeord.</p>';
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-menu-action]');if(!button)return;
 const action=button.dataset.menuAction;
 if(action==='open'){show();document.querySelector('#assortment-query').value='';dialog.showModal();document.querySelectorAll('[data-menu-action="open"]').forEach(b=>b.setAttribute('aria-expanded','true'));}
 if(action==='close')dialog.close();
 if(action==='search'){dialog.close();document.dispatchEvent(new CustomEvent('rorkassa:navigate-search',{detail:{query:button.dataset.query||''}}));}
 if(action==='link')dialog.close();
});
dialog.addEventListener('close',()=>{document.querySelectorAll('[data-menu-action="open"]').forEach(b=>b.setAttribute('aria-expanded','false'));});
dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
document.querySelector('#assortment-query').addEventListener('input',event=>show(event.target.value.slice(0,120)));
})();
