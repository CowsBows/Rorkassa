/* Source-based field guide and private, on-device PDF lookup. */
(function(root){
'use strict';
const checked='9. november 2026';
const sources={
 heights:'https://www.geberit.no/baderomsprodukter/inspirasjon/tips-og-triks/den-ideelle-installasjonshoyden/',
 access:'https://www.dibk.no/regelverk/byggteknisk-forskrift-tek17/12/ii/12-9',
 wet:'https://www.dibk.no/regelverk/byggteknisk-forskrift-tek17/13/vi/13-15',
 water:'https://www.dibk.no/regelverk/byggteknisk-forskrift-tek17/15/ii/15-5',
 handbook:'https://nye.kompetansebiblioteket.no/publikasjoner/roerhaandboka-pluss-2026/',
 changes:'https://www.rornorge.no/siteassets/dokumenter/brosjyrer/rorhandboka_2026_endringer.pdf',
 publisher:'https://www.rornorge.no/artikler/2025/rorhandboka-2026-er-her/',
 geberitUK:'https://www.geberit.co.uk/inspiration/stories/the-perfect-installation-height',
 baerum:'https://info.baerumkulturhus.no/globalassets/tjenester/plan-og-bygg/planpakken/lokalt-regelverk/barum-kommunes-veileder-for-universell-utforming-sept2012.pdf',
 siemensDW:'https://www.siemens-home.bsh-group.com/no/inspirasjon/design/kjoekkenplanlegging/oppvaskmaskiner',
 boschDW:'https://www.elkjop.no/document/dv_doc_D18000145011046/1132121/bosch-serie-2-oppvaskmaskin-smv2itx55e-helintegrert.PDF',
 boschWM:'https://media3.bosch-home.com/Documents/9000541003_E.pdf',
 fmm:'https://www.rorkjop.no/globalassets/produktdokumenter/vvs-teknisk/ukategoriserte-varer/monteringsanvisning---fm-mattsson-norway-as---va_vvs-4290499-med-flere---inxx-ii.pdf',
 gustavsberg:'https://www.gustavsberg.com/fileadmin/uploads/Brochures/Norwegian/5548_GB_Prosjektbrosjyre_2021_trykk_LR.pdf',
 en12050:'https://iteh.es/catalog/standards/sist/b57f848e-2578-4f57-a370-26413ab0f9c3/sist-en-12050-3-2015',
 sololift:'https://www.rabat-vvs.dk/images/Sololift%20doc..pdf',
 tb:'https://www.kragero.kommune.no/_f/p1/i9448afff-9987-4305-83a8-a5d7e91e44e4/standard_abonementsvilkar_vann_og_avlop_tekniske_bestemmelser.pdf'
};
const guide=[
 {id:'kvern-krav',category:'Kvernpumpe',type:'Standard',title:'Når kvernpumpe kan brukes',value:'Ekstra WC',unit:'over oversvømmelsesnivå må finnes',scope:'NS-EN 12050-3 · løfteanlegg for begrenset bruk',text:'Gjelder anlegg under oversvømmelsesnivå med få brukere, i samme rom som utstyret det betjener. Standarden gjelder ikke WC med trykkspyler.',source:'NS-EN 12050-3 · omfang',url:sources.en12050,words:'kvernpumpe kvern sololift saniflo løfteanlegg kjeller toalett'},
 {id:'kvern-tilkobling',category:'Kvernpumpe',type:'Standard',title:'Hva kvernpumpen kan ta imot',value:'1 WC',unit:'+ 1 servant, 1 dusj og 1 bidet',scope:'NS-EN 12050-3 · avløp med fekalier',text:'Ikke noe annet sanitærutstyr direkte eller indirekte. Uten fekalier (gråvann) er grensen én servant eller kjøkkenkum pluss ett annet utstyr.',source:'NS-EN 12050-3 · omfang',url:sources.en12050,words:'kvernpumpe tilkobling servant dusj bidet gråvann'},
 {id:'kvern-sololift',category:'Kvernpumpe',type:'Produsentdata',title:'Grundfos Sololift2',value:'8,5 m',unit:'maks løftehøyde for WC-modellene',scope:'WC-1 · WC-3 · CWC-3 (NS-EN 12050-3)',text:'WC-1: WC og én servant. WC-3 og CWC-3: WC, servant, dusj, bidet eller urinal. C-3 for gråvann, også vaskemaskin, oppvaskmaskin og badekar: 8,8 m og opptil 75 °C (NS-EN 12050-2). D-2: servant, dusj eller bidet, 5,5 m. Utløp Ø22–40 mm. Se rørlengdediagrammet i databladet.',source:'Grundfos · Sololift2 datablad',url:sources.sololift,words:'sololift grundfos kvernpumpe løftehøyde gråvann'},
 {id:'kvern-tilbakeslag',category:'Kvernpumpe',type:'Tekniske bestemmelser',title:'Pumpeledning',value:'Sikres',unit:'mot tilbakeslag',scope:'Tekniske bestemmelser pkt. 3.2.8 og 3.5',text:'Pumpeledningen skal sikres mot tilbakeslag. Laveste vannlås og innvendige kummer skal ellers ligge minst 900 mm over innvendig topp hovedledning.',source:'Tekniske bestemmelser · pkt. 3.5',url:sources.tb,words:'pumpeledning tilbakeslag kvernpumpe kjeller'},
 {id:'uu-wc',category:'Tilgjengelighet',type:'Forskriftskrav',title:'Fri plass ved UU-toalett',value:'900 + 900',unit:'mm på sidene',scope:'TEK17 § 12-9 (2) b · arbeid og publikum',text:'Toalettet skal ha håndstøtter og plass på begge sider. Passasjen fram må være minst 900 mm. Snuareal må også ivaretas. Bestemmelsen åpner for to speilvendte rom.',source:'DiBK · § 12-9 (2) b',url:sources.access,words:'hc handicap toalett wc sideplass rullestol'},
 {id:'bolig-wc',category:'Tilgjengelighet',type:'Forskriftskrav',title:'Sideplass ved toalett i bolig',value:'900 + 200',unit:'mm på sidene',scope:'Badet som omfattes av TEK17 § 12-9 (1)',text:'Minst ett bad skal ha denne sideplassen, snuareal foran og minst 900 mm passasje til den frie siden. Forskriften har enkelte unntak; ekstra bad omfattes ikke av dette leddet.',source:'DiBK · § 12-9 (1) a',url:sources.access,words:'bolig wc toalett sideplass'},
 {id:'dusjfall',category:'Våtrom',type:'Preakseptert ytelse',title:'Fall i dusjsonen',value:'1:50',unit:'20 mm per meter',scope:'Ett av alternativene i veiledningen',text:'Ved dusj over sluk: minst 800 mm ut fra sluket. Ved forskjøvet dusj gjelder også området fra nedslagsfeltet til sluket. Se kilden for de andre alternativene.',source:'DiBK · § 13-15 (2) b, veiledning',url:sources.wet,words:'dusj fall gulv sluk våtrom 1:50 20'},
 {id:'gulvfall',category:'Våtrom',type:'Preakseptert ytelse',title:'Fall på hele våtromsgulvet',value:'1:100',unit:'10 mm per meter',scope:'Alternativ løsning i veiledningen',text:'Minst dette fallet over hele gulvet er ett av de preaksepterte alternativene. Avklar hvilken gulvløsning som er prosjektert.',source:'DiBK · § 13-15 (2) b–c, veiledning',url:sources.wet,words:'fall bad vaskerom gulv sluk våtrom 1:100'},
 {id:'lekkasje',category:'Vann',type:'Preakseptert ytelse',title:'Automatisk lekkasjestopper',value:'Tappested',unit:'uten avrenning til sluk eller overløp',scope:'Bygningens faste vanninstallasjon · innendørs',text:'Veiledningen angir automatisk stenging der lekkasjevann ikke når sluk eller overløp. Dette omfatter også tilkoblingspunkter for vannbrukende utstyr.',source:'DiBK · § 15-5 (4), veiledning',url:sources.water,words:'lekkasje lekkasjestopper waterguard kjøkken oppvaskmaskin vannstopp'},
 {id:'reduksjon',category:'Vann',type:'Preakseptert ytelse',title:'Høyt vanntrykk',value:'over 6',unit:'bar normalt trykk i hovedledningen',scope:'TEK17 § 15-5 (2), veiledning',text:'Veiledningen angir reduksjonsventil over 0,6 MPa. Kontroller normalt trykk og produktets tillatte driftstrykk.',source:'DiBK · § 15-5 (2), veiledning',url:sources.water,words:'trykk reduksjonsventil hovedledning 6 bar'},
 {id:'skolding',category:'Vann',type:'Preakseptert ytelse',title:'Varmtvann til personlig hygiene',value:'38 / 55',unit:'°C ved tappestedet',scope:'Temperatursikring ved normal bruk',text:'38 °C der brukerne ikke forventes å regulere selv, som i barnehager og omsorgsboliger. 55 °C i andre bygg. Dette er grenser på tappestedet, ikke temperatur i berederen.',source:'DiBK · § 15-5 (1) c, veiledning',url:sources.water,words:'skolding varmtvann barn barnehage temperatur termostat blandebatteri'}
];
const HCATS=['Bad','Dusj og badekar','Kjøkken','Vaskerom','Barn','Næringsbygg','Tilgjengelighet'];
const heights=[
 {id:'servant',cat:'Bad',type:'Anbefaling',title:'Servant',value:'850–900',unit:'mm til overkant',scope:'Privat bad · voksne',text:'Mål fra ferdig gulv til servantens overkant. Tilpass til bruker og innredning, og kontroller produktets monteringsanvisning. Geberit oppgir 850–950 mm i sin engelske tabell.',source:'Geberit · monteringshøyder',url:sources.heights,fig:['servant','850–900'],words:'vask håndvask servant høyde baderom'},
 {id:'wc',cat:'Bad',type:'Anbefaling',title:'Vegghengt toalett',value:'410–420',unit:'mm uten sete',scope:'Voksne · vanlig toalett',text:'Fra ferdig gulv til porselenets overkant. WC-setet kommer i tillegg. Avklar ønsket sittehøyde før sisternen festes.',source:'Geberit · monteringshøyder',url:sources.heights,fig:['wc','410–420'],words:'wc do toalett høyde sisterne'},
 {id:'plate',cat:'Bad',type:'Anbefaling',title:'Betjeningsplate',value:'ca. 1000',unit:'mm til senter',scope:'Over midten av toalettet',text:'Platen følger plasseringen på innbyggingssisternen. Sjekk at sisternen og platen passer sammen.',source:'Geberit · monteringshøyder',url:sources.heights,fig:['plate','ca. 1000'],words:'spyleknapp trykknapp wc høyde'},
 {id:'speil',cat:'Bad',type:'Anbefaling',title:'Speil og speilskap',value:'1000–1250',unit:'mm til underkant',scope:'Voksne · privat bad',text:'Underkanten 150–200 mm over servanten. Speilskap: overkant 2000–2200 mm. Tilpass til servant og armatur.',source:'Geberit UK · installation height',url:sources.geberitUK,fig:['speil','1000–1250'],words:'speil speilskap høyde'},
 {id:'dusjbatteri',cat:'Dusj og badekar',type:'Følg produktet',title:'Dusjbatteri på vegg',value:'Målskisse',unit:'c/c 150 eller 160 mm',scope:'Ingen felles standardhøyde',text:'Høyden følger dusjsettet og dusjstanga. Anvisningene vi har kontrollert fra FM Mattsson og Mora oppgir c/c, men ingen fast høyde. Mål opp etter produktets målskisse før veggboksene settes.',source:'FM Mattsson · Inxx II monteringsanvisning',url:sources.fmm,words:'dusj batteri termostat blandebatteri høyde veggboks'},
 {id:'dusjhode',cat:'Dusj og badekar',type:'Følg produktet',title:'Dusjhode, takdusj og dusjstang',value:'Målskisse',unit:'følger dusjsettet',scope:'Ingen felles standardhøyde',text:'Settet bestemmer avstanden mellom batteri og hode. Sjekk takhøyden og hvem som skal bruke dusjen.',source:'FM Mattsson · Inxx II monteringsanvisning',url:sources.fmm,words:'dusjhode takdusj dusjstang dusjsett'},
 {id:'badekarbatteri',cat:'Dusj og badekar',type:'Følg produktet',title:'Badekarbatteri på vegg',value:'Målskisse',unit:'c/c 150 eller 160 mm',scope:'Over badekarets kant',text:'Høyden avhenger av badekaret og batteriets utløp. Sjekk både karets og batteriets målskisse.',source:'FM Mattsson · Inxx II monteringsanvisning',url:sources.fmm,words:'badekar karbatteri høyde'},
 {id:'oppvask',cat:'Kjøkken',type:'Produsentdata',title:'Integrert oppvaskmaskin',value:'815',unit:'mm maskinhøyde (standard)',scope:'Høy modell: 865 mm · bredde 600 eller 450 mm',text:'Maskinen må passe nisjen under benken. Høy modell gir 5 cm mer plass inni. Siemens kaller 300–400 mm opphøyd plassering ergonomisk.',source:'Siemens · oppvaskmaskiner',url:sources.siemensDW,fig:['oppvask','815'],words:'oppvask oppvaskmaskin kjøkken benk nisje'},
 {id:'oppvask-vann',cat:'Kjøkken',type:'Produsentdata',title:'Vann til oppvaskmaskin',value:'0,5–10',unit:'bar vanntrykk',scope:'Bosch Serie 2 SMV2ITX55E',text:'Kan kobles til varmtvann opp til 60 °C. Sjekk modellen du monterer.',source:'Bosch · bruksanvisning',url:sources.boschDW,words:'oppvask vann trykk varmtvann tilkobling'},
 {id:'kjokkenkum',cat:'Kjøkken',type:'Følg produktet',title:'Kjøkkenkum og benk',value:'Benkehøyden',unit:'avgjør høyden',scope:'Ingen felles standard funnet',text:'Kummen følger benkeplaten fra kjøkkenleverandøren. Avklar benkehøyden før vann og avløp settes.',source:'Siemens · oppvaskmaskiner',url:sources.siemensDW,words:'kjøkken kum benk avløp'},
 {id:'vaskemaskin',cat:'Vaskerom',type:'Produsentdata',title:'Avløp for vaskemaskin',value:'600–1000',unit:'mm over gulvet maskinen står på',scope:'Bosch vaskemaskin',text:'Avløpsslangen kan bøyes maks 90°. Nisjebredde 60 cm ved innbygging.',source:'Bosch · bruksanvisning vaskemaskin',url:sources.boschWM,fig:['vask','600–1000'],words:'vaskemaskin avløp slange høyde vaskerom'},
 {id:'vaskemaskin-vann',cat:'Vaskerom',type:'Produsentdata',title:'Vann til vaskemaskin',value:'¾″',unit:'tilkobling på kranen',scope:'Bosch vaskemaskin',text:'Vanntrykk 2–10 bar, og minst 10 l/min med kranen åpen. Over 10 bar trengs reduksjonsventil.',source:'Bosch · bruksanvisning vaskemaskin',url:sources.boschWM,words:'vaskemaskin kran tilkobling trykk'},
 {id:'utslagsvask',cat:'Vaskerom',type:'Følg produktet',title:'Utslagsvask',value:'Målskisse',unit:'følger produktet',scope:'Ingen felles standard funnet',text:'Monter etter produktets målskisse og brukerens arbeidshøyde.',source:'Geberit UK · installation height',url:sources.geberitUK,words:'utslagsvask skyllekar vaskerom'},
 {id:'barn-wc',cat:'Barn',type:'Anbefaling',title:'Toalett for barn',value:'ca. 300',unit:'mm',scope:'Barnehage og småskole',text:'Geberit oppgir ca. 30 cm for barnetoaletter. Velg høyde etter aldersgruppen og produktet.',source:'Geberit UK · installation height',url:sources.geberitUK,fig:['wc','ca. 300'],words:'barn barnehage toalett wc høyde'},
 {id:'barn-urinal',cat:'Barn',type:'Anbefaling',title:'Urinal for barn',value:'450–550',unit:'mm til forkant',scope:'Barnehage og skole',text:'Måles til urinalens forkant.',source:'Geberit UK · installation height',url:sources.geberitUK,fig:['urinal','450–550'],words:'barn urinal høyde skole'},
 {id:'barn-servant',cat:'Barn',type:'Følg produktet',title:'Servant for barn',value:'Etter alder',unit:'tilpass brukerne',scope:'Ingen fast høyde i kildene',text:'Geberit sier at høyden tilpasses barna. Barneservanter som O.novo Kids finnes i tre høydenivåer.',source:'Gustavsberg · prosjektbrosjyre',url:sources.gustavsberg,words:'barn servant barnehage høyde'},
 {id:'urinal',cat:'Næringsbygg',type:'Anbefaling',title:'Urinal for voksne',value:'650–700',unit:'mm til forkant',scope:'Arbeids- og publikumsbygg',text:'Måles til urinalens forkant. Høyden kan tilpasses bygget og brukerne.',source:'Geberit UK · installation height',url:sources.geberitUK,fig:['urinal','650–700'],words:'urinal høyde voksen næring'},
 {id:'uu-wc-h',cat:'Tilgjengelighet',type:'Norm',title:'Toalett, universell utforming',value:'460–500',unit:'mm til topp skål',scope:'Publikumsbygg · NS 11001-2 slik Bærum kommune gjengir den',text:'Geberit oppgir 450–490 mm for tilgjengelige toaletter. Skålen bør ha kontrastfarge. Se også fri plass ved toalettet under Regler og krav.',source:'Bærum kommune · veileder universell utforming',url:sources.baerum,fig:['wc','460–500'],words:'hc uu universell toalett høyde rullestol'},
 {id:'uu-servant-h',cat:'Tilgjengelighet',type:'Norm',title:'Servant, universell utforming',value:'800–850',unit:'mm til overkant',scope:'Publikumsbygg · NS 11001-2 slik Bærum kommune gjengir den',text:'Kneplass under servanten trengs i tillegg.',source:'Bærum kommune · veileder universell utforming',url:sources.baerum,fig:['servant','800–850'],words:'hc uu servant høyde rullestol'},
 {id:'uu-servant',cat:'Tilgjengelighet',type:'Preakseptert ytelse',title:'Kneplass under servant',value:'670',unit:'mm fri høyde',scope:'TEK17 § 12-9 (2) c · universell utforming',text:'Én servant kan være høyderegulerbar. Alternativet i veiledningen er minst 670 mm kneplass med 500 mm dybde fra forkanten.',source:'DiBK · § 12-9, veiledning',url:sources.access,fig:['knee','670'],words:'hc handicap universell vask rulles kneplass'},
 {id:'uu-handtak',cat:'Tilgjengelighet',type:'Norm',title:'Støttehåndtak ved servant',value:'950',unit:'mm over gulv',scope:'Publikumsbygg · TEK17 og NS 11001-2',text:'Toalettet skal ha armstøtter på begge sider.',source:'Bærum kommune · veileder universell utforming',url:sources.baerum,fig:['bar','950'],words:'håndtak støttehåndtak armstøtte uu'},
 {id:'uu-speil',cat:'Tilgjengelighet',type:'Norm',title:'Speil, underkant',value:'maks 900',unit:'mm over gulv',scope:'Publikumsbygg · NS 11001-2',text:'Papirhåndkleholder eller tørker: underkant ca. 1000 mm. Avfallsbeholder: underkant minst 250 mm.',source:'Bærum kommune · veileder universell utforming',url:sources.baerum,fig:['speil','maks 900'],words:'speil uu papirhåndkle avfall'}
];
const FIGS={
 servant:l=>`<path class="w" d="M34 12V136M12 136H290"/><path class="o" d="M34 58H156Q156 80 126 86H62Q42 84 34 74Z"/><path class="o" d="M66 58V48H84V58"/><path class="p" d="M96 86V102H34"/><path class="x" d="M156 58H206"/><path class="d" d="M200 136V58M194 136H206M194 58H206"/><text x="212" y="100">${l}</text>`,
 wc:l=>`<path class="w" d="M34 12V136M12 136H290"/><path class="o" d="M34 30H58V82H34"/><path class="o" d="M34 88H146Q156 88 154 98Q150 118 112 120H64Q42 118 34 110Z"/><path class="x" d="M150 88H206"/><path class="d" d="M200 136V88M194 136H206M194 88H206"/><text x="212" y="116">${l}</text>`,
 plate:l=>`<path class="w" d="M12 136H290"/><rect class="o" x="98" y="44" width="44" height="32" rx="3"/><path class="o" d="M120 46V74"/><path class="o" d="M84 104H156Q156 128 136 132H104Q84 128 84 104Z"/><path class="x" d="M142 60H206"/><path class="d" d="M200 136V60M194 136H206M194 60H206"/><text x="212" y="102">${l}</text>`,
 knee:l=>`<path class="w" d="M34 12V136M12 136H290"/><path class="o" d="M34 50H170V64H34Z"/><path class="x" d="M150 64H206"/><path class="d" d="M200 136V64M194 136H206M194 64H206"/><text x="212" y="104">${l}</text><path class="d" d="M34 120H170M34 114V126M170 114V126"/><text x="78" y="114">500</text>`,
 urinal:l=>`<path class="w" d="M34 12V136M12 136H290"/><path class="o" d="M34 40H64Q84 42 88 70Q90 98 70 108Q56 114 34 112Z"/><path class="x" d="M88 70H206"/><path class="d" d="M200 136V70M194 136H206M194 70H206"/><text x="212" y="108">${l}</text>`,
 speil:l=>`<path class="w" d="M12 136H290"/><rect class="o" x="74" y="12" width="92" height="42" rx="2"/><path class="o" d="M70 76H170Q170 94 150 98H90Q70 94 70 76Z"/><path class="x" d="M166 54H206"/><path class="d" d="M200 136V54M194 136H206M194 54H206"/><text x="212" y="100">${l}</text>`,
 bar:l=>`<path class="w" d="M12 136H290"/><path class="o" d="M40 78H130Q130 96 112 100H58Q40 96 40 78Z"/><rect class="o" x="140" y="56" width="40" height="7" rx="3.5"/><path class="x" d="M180 59H206"/><path class="d" d="M200 136V59M194 136H206M194 59H206"/><text x="212" y="102">${l}</text>`,
 vask:l=>`<path class="w" d="M12 136H290"/><rect class="o" x="36" y="62" width="82" height="74" rx="4"/><circle class="o" cx="77" cy="100" r="20"/><path class="p" d="M118 72Q150 72 150 52V42H166"/><path class="o" d="M166 36H178V136H166Z"/><path class="x" d="M178 42H206"/><path class="d" d="M200 136V42M194 136H206M194 42H206"/><text x="212" y="96">${l}</text>`,
 oppvask:l=>`<path class="w" d="M12 136H290"/><path class="o" d="M14 36H190V44H14Z"/><rect class="o" x="60" y="46" width="84" height="84" rx="3"/><path class="o" d="M66 54H138"/><path class="x" d="M144 46H206"/><path class="d" d="M200 136V46M194 136H206M194 46H206"/><text x="212" y="96">${l}</text>`
};
function figFor(item){const f=item&&item.fig&&FIGS[item.fig[0]];return f?`<figure class="guide-fig"><svg viewBox="0 0 300 146" role="img" aria-label="Tegning: ${esc(item.title)}, ${esc(item.value)} ${esc(item.unit)} fra ferdig gulv">${f(esc(item.fig[1]))}</svg><figcaption>Fra ferdig gulv · ikke i målestokk</figcaption></figure>`:'';}
const TB_URL='https://www.kragero.kommune.no/_f/p1/i9448afff-9987-4305-83a8-a5d7e91e44e4/standard_abonementsvilkar_vann_og_avlop_tekniske_bestemmelser.pdf';
const tbItems=[
 {g:'Vann',pt:'2.1.3',title:'Reduksjonsventil',value:'over 6 bar',unit:'normalt trykk inne i bygningen',text:'Reduksjonsventil monteres rett etter innvendig hovedstengeventil og før første avstikker.',words:'trykk reduksjonsventil 600 kpa'},
 {g:'Vann',pt:'2.2',title:'Trykkprøving av vannledning',value:'1,3 ×',unit:'dimensjonerende trykk i 2 timer',text:'Prøvetrykket skal holde seg konstant i to timer etter temperaturutjevning. Utvendige ledninger prøves etter NS-EN 805, innvendige etter NS-EN 806.',words:'tetthet trykkprøve prøvetrykk lekkasje'},
 {g:'Vann',pt:'2.3.2',title:'Fundament og overdekning',value:'150 / 300',unit:'mm fundament / mm overdekning',text:'Rørfundament av minst 150 mm sand, grus eller friksjonsmasser, og minst 300 mm friksjonsmasser over røret. Frostfri dybde oppgis av kommunen.',words:'grøft frost dybde sand stikkledning'},
 {g:'Vann',pt:'2.3.3',title:'Anboring på hovedledning',value:'300',unit:'mm fra spiss, muffe eller kumvegg',text:'På hovedledning DN 125–300 tillates 38 mm hull for stikkledning opp til DN 54. På DN 100 brukes 32 mm hull opp til DN 35.',words:'anboring påkobling hovedledning stikkledning'},
 {g:'Vann',pt:'2.4',title:'Tilbakestrømningssikring',value:'NS-EN 1717',unit:'på alle tappesteder',text:'Sikring også rett etter innvendig hovedstoppekran og før første avstikker.',words:'tilbakeslag tilbakestrømning sikring'},
 {g:'Vann',pt:'2.6',title:'Vannmåler',value:'Ø 1000',unit:'mm minst for utvendig målerkum',text:'Hovedvannmåler plasseres frostfritt og lett tilgjengelig for avlesing, foran første avstikker og ved innvendig hovedstengeventil.',words:'vannmåler kum måler'},
 {g:'Vann',pt:'2.7.3',title:'Sikkerhetsventil på vannvarmer',value:'maks 9',unit:'bar (900 kPa)',text:'Sikkerhetsventilen settes nærmest vannvarmeren. Avløpet skal gå til sluk eller annet åpent utløp. Anbefalt maks 55 °C ved tappestedet, 38 °C i barnehager og lignende (2.7).',words:'bereder varmtvann sikkerhetsventil temperatur'},
 {g:'Avløp',pt:'3.1.1.3',title:'Utvendig stikkledning',value:'DN 110',unit:'minste dimensjon (utvendig mål)',text:'Minste dimensjon for WC-avløp er DN 90.',words:'dimensjon stikkledning avløp wc'},
 {g:'Avløp',pt:'3.1.1.4',title:'Ikke-ventilert bunnledning',value:'1:60',unit:'minste fall, minst DN 75',text:'Samlet lengde på liggende strekk høyst 10 m, og loddrett fall høyst 4 m. Ventilerte ledninger følger figurene for selvrensing i bestemmelsene.',words:'fall bunnledning lufting'},
 {g:'Avløp',pt:'3.2.1',title:'Overdekning til ferdig gulv',value:'100',unit:'mm over topp rør',text:'Gjelder liggende bunnledning. Plastrør får 100 mm grusomfylling.',words:'overdekning gulv bunnledning'},
 {g:'Avløp',pt:'3.3',title:'Vannlås',value:'50',unit:'mm lukkehøyde minst',text:'Hver sanitærinstallasjon skal ha vannlås så nær installasjonen som mulig.',words:'vannlås lukkehøyde'},
 {g:'Avløp',pt:'3.5',title:'Sikring mot tilbakeslag',value:'900',unit:'mm over innvendig topp hovedledning',text:'Gjelder vannstand i laveste vannlås og innvendige kummer og tanker. Utvendige kummer: minst 100 mm. Pumpeledning sikres mot tilbakeslag.',words:'tilbakeslag oversvømmelse kjeller sluk høyde'},
 {g:'Avløp',pt:'3.1.3',title:'Separatsystem',value:'Separat',unit:'spillvann og overvann',text:'Overvann og spillvann føres ikke i samme stikkledning. Overvann skal passere sandfang før hovedledningen.',words:'overvann taknedløp sandfang'},
 {g:'Avløp',pt:'3.2.4',title:'Kum',value:'2000',unit:'mm dybde gir krav om nedstigning',text:'Kum dypere enn 2000 mm skal ha godkjent nedstigningsanordning.',words:'kum nedstigning'},
 {g:'Avløp',pt:'3.7.2',title:'Fettutskiller',value:'NS-EN 1825',unit:'dimensjonering og drift',text:'Tilførselsrør for lufting høyst 10 m. Utskilleren skal ha luft- og vanntett lokk.',words:'fett utskiller restaurant kjøkken'},
 {g:'Avløp',pt:'3.1.6',title:'Tetthetsprøving av avløp',value:'NS-EN 1610',unit:'utvendig · NS-EN 12056-5 innvendig',text:'Avløpsledninger prøves etter standardene for utvendige og innvendige ledninger.',words:'tetthet trykkprøve avløp'}
];
const topics=[['Lekkasjestopp','314.07 · 314.08',1],['Avløp og lufting','312.03',1],['Vanninntak','314.06',1],['Kjøkken','315.08 · 940.03',2],['Næringsbygg','940.01',2],['Rør i sjakt','940.12',3],['Rør i innkassing','940.13',3],['Rør over himling','940.14',3],['Rør i vegg og dekke','940.15',3]];
const state={hQ:'',hCat:'Alle',tbQ:'',tbCat:'Alle',tab:'hoyder',category:'Alle',guideQ:'',brandQ:'',query:'',limit:20,book:null,busy:false,progress:'',error:'',notice:'',generation:0,task:null,restore:null,db:null,blobURL:''};
const $=selector=>document.querySelector(selector);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function norm(value){return String(value).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ø/g,'o').replace(/æ/g,'ae');}
const stop=new Set('jeg en ei et og eller det den de til fra for om at pa i er har kan skal vil som med hvor hva hvordan bor man ha sette montere'.split(' '));
function terms(query){return [...new Set(norm(query).split(/[^a-z0-9:]+/).filter(s=>s.length>1&&!stop.has(s)))].slice(0,16);}
function matches(value,query){const hay=norm(value);return terms(query).every(t=>hay.includes(t));}
function findInPages(pages,query){
 const words=terms(query);if(!words.length)return [];
 return pages.flatMap(page=>{
  const hay=page.normalized||norm(page.text),hits=words.filter(w=>hay.includes(w));
  if(!hits.length)return [];
  const first=Math.min(...hits.map(w=>hay.indexOf(w))),start=Math.max(0,first-90);
  return [{page:page.page,hits:hits.length,total:words.length,score:hits.length*100/words.length+(hay.includes(norm(query).trim())?15:0),excerpt:(start?'… ':'')+page.text.slice(start,start+430)+(start+430<page.text.length?' …':'')}];
 }).sort((a,b)=>b.score-a.score||a.page-b.page);
}
function link(url,label,cls=''){return `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;}
function html(){return `<div class="page-head"><div><p class="eyebrow">OPPSLAG PÅ ARBEIDSPLASSEN</p><h1>Fagguide</h1><p class="subtitle">Høyder, nyttige regler og veien til riktig produkt.</p></div><span class="guide-checked">Kilder kontrollert ${checked}</span></div><div class="guide-tabs" role="tablist" aria-label="Velg fagoppslag">${[['hoyder','Monteringshøyder'],['overganger','Overganger og mål'],['guide','Regler og krav'],['tb','Tekniske bestemmelser'],['book','Rørhåndboka 2026'],['brands','Merker']].map(([key,label])=>`<button class="chip" id="guide-tab-${key}" data-handbook-action="tab" data-value="${key}" role="tab" aria-selected="${state.tab===key}" aria-controls="handbook-panel">${label}</button>`).join('')}</div><section id="handbook-panel" role="tabpanel" aria-labelledby="guide-tab-${state.tab}"></section>`;}
function panelHTML(){
 if(state.tab==='guide')return `<div class="guide-banner"><b>Regler og krav.</b><p>Krav og preaksepterte ytelser fra TEK17 med veiledning, og regler for kvernpumper. Monteringshøydene finner du under Monteringshøyder.</p></div><div class="guide-toolbar"><div class="field"><label for="guide-query">Hva lurer du på?</label><input id="guide-query" type="search" value="${esc(state.guideQ)}" placeholder="For eksempel servant, HC, dusj eller trykk"></div><div class="guide-categories" aria-label="Filtrer fagoppslag">${['Alle','Tilgjengelighet','Våtrom','Vann','Kvernpumpe'].map(cat=>`<button class="chip sm" data-handbook-action="category" data-value="${cat}" aria-pressed="${cat===state.category}">${cat}</button>`).join('')}</div></div><div id="guide-results" class="guide-cards"></div><p class="guide-footnote">Kontroller gjeldende kilde, prosjektkrav og monteringsanvisning før utførelse. Preakseptert ytelse er en løsning beskrevet i forskriftens veiledning.</p>`;
 if(state.tab==='hoyder')return `<div class="guide-banner"><b>Mål fra ferdig gulv – fra siden og ovenfra.</b><p>${hyCount()} oppslag i ${hyCats().length} kategorier, med egne regler for HC og universell utforming. Krav i TEK17, normer, anbefalinger, produsentdata og vanlig praksis er merket hver for seg. Trykk «Rørleggeren forklarer» for hvorfor og hva du skal sjekke. Der kildene ikke gir én fast høyde, står det «Følg produktet».</p></div><div class="guide-toolbar"><div class="field"><label for="h-query">Finn utstyr</label><input id="h-query" type="search" value="${esc(state.hQ)}" placeholder="For eksempel HC toalett, veggboks, dusj eller lekkasje"></div><div class="guide-categories" aria-label="Velg kategori">${['Alle',...hyCats()].map(cat=>`<button class="chip sm" data-handbook-action="hcat" data-value="${cat}" aria-pressed="${cat===state.hCat}">${cat}</button>`).join('')}</div></div><div id="h-results"></div><p class="guide-footnote">Høydene er veiledende der ikke annet står. Kontroller prosjektkrav og produktets monteringsanvisning før utførelse.</p>`;
 if(state.tab==='overganger')return `<div class="guide-banner"><b>Overganger og mål.</b><p>Gjenger, rørdimensjoner og vanlige overganger – hva som passer sammen. Mål i millimeter. Sjekk alltid produktet du har i hånda.</p></div><div class="guide-toolbar"><div class="field"><label for="ov-query">Søk i mål og overganger</label><input id="ov-query" type="search" value="${esc(state.ovQ||'')}" placeholder="For eksempel ½, vannlås, kobber eller vaskemaskin"></div></div><div id="ov-results"></div>`;
 if(state.tab==='tb')return `<div class="guide-banner"><b>Tekniske bestemmelser for vann og avløp.</b><p>Hovedpunkter fra Standard abonnementsvilkår for vann og avløp – Tekniske bestemmelser (KS/Kommuneforlaget). Kommunen kan ha egen utgave og egne tillegg, for eksempel frostfri dybde. Sjekk alltid kommunens gjeldende versjon.</p></div><div class="guide-toolbar"><div class="field"><label for="tb-query">Søk i bestemmelsene</label><input id="tb-query" type="search" value="${esc(state.tbQ||'')}" placeholder="For eksempel fall, trykk eller vannmåler"></div><div class="guide-categories">${['Alle','Vann','Avløp'].map(cat=>`<button class="chip sm" data-handbook-action="tbcat" data-value="${cat}" aria-pressed="${cat===(state.tbCat||'Alle')}">${cat}</button>`).join('')}</div></div><div id="tb-results" class="guide-cards"></div><p class="guide-footnote">Punktnumrene viser til utgaven publisert av ${link(TB_URL,'Kragerø kommune')}. Utgaven oppgir ikke årstall. Teksten er kortet ned. Les hele punktet før du bruker det.</p>`;
 if(state.tab==='brands')return `<div class="guide-banner"><b>${root.RorkassaBrands.length} merker samlet.</b><p>Velg et merke for å søke i leverandørenes kataloger. Utvalget varierer mellom leverandørene.</p></div><div class="field guide-search"><label for="brand-query">Finn et merke</label><input id="brand-query" type="search" value="${esc(state.brandQ)}" placeholder="Søk for eksempel Grohe, Wilo eller Viega"></div><div id="brand-results" class="brand-grid"></div>`;
 return `<div class="book-intro card"><div><p class="eyebrow">FAGBOKA VED SIDEN AV VERKTØYET</p><h2>Rørhåndboka 2026</h2><p>Fullversjonen åpnes i Kompetansebiblioteket med ditt abonnement. Har du en PDF du kan bruke, kan du søke i den her med sidereferanser.</p></div><div class="actions">${link(sources.handbook,'Åpne Rørhåndboka Pluss','btn primary')}${link(sources.publisher,'Om 2026-utgaven','btn')}</div></div><section class="card book-local"><div class="row"><h2>Din PDF på denne enheten</h2><span class="guide-type">Privat oppslag</span></div><p class="hint">Velg en tekstbasert PDF. Filen behandles og lagres i denne nettleseren. Den lastes ikke opp til nettsiden eller deles med andre.</p><div class="actions"><label class="btn" for="handbook-file">Velg PDF fra enheten</label><input class="book-file" id="handbook-file" type="file" accept="application/pdf,.pdf"><button class="btn ghost" data-handbook-action="remove">Fjern lagret PDF</button></div><div id="book-status" role="status" aria-live="polite"></div><div class="field"><label for="book-query">Søk i PDF-en</label><input id="book-query" type="search" value="${esc(state.query)}" placeholder="Søkeord eller et spørsmål"></div><p class="hint">Søket viser relevante tekstutdrag og PDF-sidetall. Les siden i dokumentet for hele forklaringen, tabeller og figurer.</p><div id="book-results"></div></section><section class="book-topics"><div class="row"><h2>Finn riktig blad i 2026-utgaven</h2>${link(sources.changes,'Endringsoversikt fra RørNorge')}</div><p class="hint">Bladhenvisninger fra den offentlige endringsoversikten. Lenken på hvert kort åpner riktig side i oversikten.</p><div class="topic-grid">${topics.map(([name,number,page])=>`<article><b>${esc(name)}</b><span>Blad ${number}</span>${link(sources.changes+'#page='+page,'Se henvisningen')}</article>`).join('')}</div></section>`;
}
function paintGuide(){
 const box=$('#guide-results');if(!box)return;
 const cards=guide.filter(g=>(state.category==='Alle'||g.category===state.category)&&matches([g.title,g.value,g.unit,g.scope,g.text,g.words].join(' '),state.guideQ));
 box.innerHTML=cards.length?cards.map(g=>`<article class="guide-card"><div class="row"><span class="eyebrow">${g.category}</span><span class="guide-type ${g.type==='Forskriftskrav'?'is-rule':g.type==='Anbefaling'?'is-advice':''}">${g.type}</span></div><h2>${esc(g.title)}</h2><p class="guide-value">${esc(g.value)}<small>${esc(g.unit)}</small></p><p class="guide-scope">${esc(g.scope)}</p><p>${esc(g.text)}</p><div class="guide-source">${link(g.url,g.source)}<small>Kontrollert ${checked}</small></div></article>`).join(''):'<p class="empty">Ingen oppslag passer. Prøv færre ord eller en annen kategori.</p>';
}
function hyCount(){return root.RorkassaHoyder?root.RorkassaHoyder.count():heights.length;}
function hyCats(){return root.RorkassaHoyder?root.RorkassaHoyder.CATS:HCATS;}
function paintOv(){const box=$('#ov-results');if(box&&root.RorkassaHoyder)box.innerHTML=root.RorkassaHoyder.overgangerHTML(state.ovQ||'');}
function paintHeights(){const box=$('#h-results');if(!box)return;if(root.RorkassaHoyder){root.RorkassaHoyder.paint(box,state.hQ,state.hCat);return;}const items=heights.filter(h=>(state.hCat==='Alle'||h.cat===state.hCat)&&matches([h.title,h.value,h.unit,h.scope,h.text,h.words,h.cat].join(' '),state.hQ));if(!items.length){box.innerHTML='<p class="empty">Ingen utstyr passer. Prøv et annet ord eller en annen kategori.</p>';return;}const card=h=>`<article class="guide-card"><div class="row"><span class="eyebrow">${esc(h.cat)}</span><span class="guide-type ${h.type==='Norm'||h.type==='Preakseptert ytelse'?'is-rule':h.type==='Anbefaling'?'is-advice':'is-product'}">${esc(h.type)}</span></div><h2>${esc(h.title)}</h2>${figFor(h)}<p class="guide-value${/\d/.test(h.value)?'':' is-text'}">${esc(h.value)}<small>${esc(h.unit)}</small></p><p class="guide-scope">${esc(h.scope)}</p><p>${esc(h.text)}</p><div class="guide-source">${link(h.url,h.source)}<small>Kontrollert ${checked}</small></div></article>`;box.innerHTML=HCATS.map(c=>{const list=items.filter(h=>h.cat===c);return list.length?`<section class="hgroup"><h2 class="hgroup-title">${esc(c)} <span>${list.length}</span></h2><div class="guide-cards">${list.map(card).join('')}</div></section>`:'';}).join('');}
function paintTB(){const box=$('#tb-results');if(!box)return;const items=tbItems.filter(t=>((state.tbCat||'Alle')==='Alle'||t.g===state.tbCat)&&matches([t.title,t.value,t.unit,t.text,t.words,t.pt].join(' '),state.tbQ||''));box.innerHTML=items.length?items.map(t=>`<article class="guide-card"><div class="row"><span class="eyebrow">${t.g}</span><span class="guide-type is-rule">Pkt. ${t.pt}</span></div><h2>${esc(t.title)}</h2><p class="guide-value">${esc(t.value)}<small>${esc(t.unit)}</small></p><p>${esc(t.text)}</p><div class="guide-source">${link(TB_URL,'Tekniske bestemmelser · pkt. '+t.pt)}<small>Kontrollert ${checked}</small></div></article>`).join(''):'<p class="empty">Ingen punkter passer. Prøv et annet ord.</p>';}
function paintBrands(){const box=$('#brand-results');if(!box)return;const brands=root.RorkassaBrands.filter(b=>matches(b,state.brandQ));box.innerHTML=brands.length?brands.map(b=>`<button class="brand-tile" data-act="brand-browse" data-brand="${esc(b)}">${root.RorkassaLogos?.get(b)?`<img class="catalog-logo brand-logo" src="${esc(root.RorkassaLogos.get(b))}" alt="" width="88" height="26" loading="lazy">`:''}<b>${esc(b)}</b><span>Søk etter produkter ↗</span></button>`).join(''):'<p>Ingen merker passer søket.</p>';}
function paintBook(){
 const status=$('#book-status'),box=$('#book-results');if(!status||!box)return;
 status.innerHTML=(state.busy?`<p>${esc(state.progress)}</p><button class="btn sm" data-handbook-action="cancel">Avbryt innlesing</button>`:state.book?`<p class="book-ready">${esc(state.book.name)} · ${state.book.pages.length} PDF-sider klare for søk</p>`:'<p>Ingen PDF er lagt til ennå.</p>')+(state.error?`<p class="inline-error">${esc(state.error)}</p>`:'')+(state.notice?`<p class="hint">${esc(state.notice)}</p>`:'');
 const remove=document.querySelector('[data-handbook-action="remove"]');if(remove)remove.disabled=!state.book||state.busy;
 const file=$('#handbook-file');if(file)file.disabled=state.busy;
 if(!state.book){box.innerHTML='<div class="book-empty"><b>Klart for din bok.</b><p>Velg PDF-en din for å finne tekst og sidenummer, eller åpne abonnementet over.</p></div>';return;}
 if(!terms(state.query).length){box.innerHTML='<p class="hint">Skriv søkeord for å finne relevante sider.</p>';return;}
 const results=findInPages(state.book.pages,state.query),shown=results.slice(0,state.limit);
 box.innerHTML=`<p class="book-count">${results.length} sider med treff</p>`+(shown.length?shown.map(result=>`<article class="book-hit"><div class="row"><b>PDF-side ${result.page}</b><span>${result.hits} av ${result.total} søkeord</span></div><p>${esc(result.excerpt)}</p><button class="btn sm" data-handbook-action="open-page" data-page="${result.page}">Åpne PDF-side ${result.page} ↗</button></article>`).join(''):'<div class="empty">Fant ingen av søkeordene i denne PDF-en. Prøv kortere eller andre søkeord.</div>')+(shown.length<results.length?'<button class="btn" data-handbook-action="more">Vis flere sider med treff</button>':'');
}
function database(){
 if(state.db)return state.db;
 state.db=new Promise(resolve=>{
  if(!root.indexedDB){resolve(null);return;}
  let done=false;const finish=value=>{if(!done){done=true;clearTimeout(timer);resolve(value);}},timer=setTimeout(()=>finish(null),1500);
  try{const request=root.indexedDB.open('rorkassa.private-handbook.v1',1);request.onupgradeneeded=()=>request.result.createObjectStore('books',{keyPath:'id'});request.onsuccess=()=>{if(done){request.result.close();return;}request.result.onversionchange=()=>request.result.close();finish(request.result);};request.onerror=()=>finish(null);request.onblocked=()=>finish(null);}catch{finish(null);}
 });return state.db;
}
async function storeBook(book){
 const db=await database();if(!db)return false;
 return new Promise(resolve=>{try{const tx=db.transaction('books','readwrite'),store=tx.objectStore('books');if(book)store.put(book);else store.clear();tx.oncomplete=()=>resolve(true);tx.onerror=()=>resolve(false);tx.onabort=()=>resolve(false);}catch{resolve(false);}});
}
function prepared(book){return {...book,pages:book.pages.map(p=>({...p,normalized:norm(p.text)}))};}
async function restore(){
 const generation=state.generation,db=await database();if(!db)return;
 const book=await new Promise(resolve=>{try{const req=db.transaction('books').objectStore('books').get('current');req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null);}catch{resolve(null);}});
 if(generation!==state.generation||state.busy||state.book)return;
 if(book?.schema===1&&Array.isArray(book.pages)&&book.blob instanceof Blob){state.book=prepared(book);paintBook();}
}
let pdfModule;
async function readPDF(file){
 if(state.busy)return;
 state.error='';state.notice='';
 if(file.size>60*1024*1024){state.error='PDF-en er større enn 60 MB. Velg en mindre fil eller et utdrag.';paintBook();return;}
 if(!/\.pdf$/i.test(file.name)&&file.type!=='application/pdf'){state.error='Velg en PDF-fil.';paintBook();return;}
 const generation=++state.generation;state.busy=true;state.progress='Gjør PDF-en klar …';paintBook();
 let task;
 try{
  const signature=new TextDecoder().decode(await file.slice(0,1024).arrayBuffer());if(!signature.includes('%PDF-'))throw Error('Filen kunne ikke gjenkjennes som PDF.');
  pdfModule=pdfModule||import('./vendor/pdfjs/pdf.min.mjs');const pdf=await pdfModule;
  if(generation!==state.generation)return;
  pdf.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdfjs/pdf.worker.min.mjs',document.baseURI).href;
  task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useWasm:false,useSystemFonts:true,disableFontFace:true});state.task=task;
  const doc=await task.promise;if(doc.numPages>1500)throw Error('PDF-en har mer enn 1500 sider. Velg et kortere utdrag.');
  const pages=[];let characters=0;
  for(let number=1;number<=doc.numPages;number++){
   if(generation!==state.generation)return;
   const page=await doc.getPage(number),content=await page.getTextContent();
   const text=content.items.map(item=>item.str+(item.hasEOL?'\n':' ')).join('').replace(/[ \t]+/g,' ').trim();pages.push({page:number,text});characters+=text.length;page.cleanup();
   if(characters>14000000)throw Error('PDF-en inneholder for mye tekst til et raskt mobiloppslag. Velg et utdrag.');
   if(number===1||number%5===0||number===doc.numPages){state.progress='Leser PDF-side '+number+' av '+doc.numPages+' …';paintBook();await new Promise(resolve=>setTimeout(resolve,0));}
  }
  if(generation!==state.generation)return;
  if(characters<30)throw Error('Fant ikke søkbar tekst. PDF-en kan være skannet. Bruk en PDF med tekstlag.');
  const book={id:'current',schema:1,name:file.name,size:file.size,loadedAt:Date.now(),pages,blob:file};
  if(state.blobURL)URL.revokeObjectURL(state.blobURL);state.blobURL='';state.book=prepared(book);state.limit=20;
  const stored=await storeBook(book);if(generation!==state.generation)return;
  state.notice=stored?'PDF-en er klar og lagret på denne enheten.':'PDF-en kan brukes nå. Nettleseren kunne ikke lagre den til neste besøk.';
 }catch(error){if(generation===state.generation)state.error=error.name==='PasswordException'?'PDF-en krever passord. Bruk en tilgjengelig tekstbasert PDF som du har tilgang til.':error.message||'PDF-en kunne ikke leses.';}
 finally{try{await task?.destroy();}catch{}if(generation===state.generation){state.busy=false;state.task=null;paintBook();}}
}
function mount(){const panel=$('#handbook-panel');if(!panel)return;panel.innerHTML=panelHTML();paintHeights();paintOv();paintGuide();paintTB();paintBrands();paintBook();if(state.tab==='book'&&!state.restore)state.restore=restore();}
document.addEventListener('input',event=>{
 const target=event.target;
 if(target.id==='guide-query'){state.guideQ=target.value.slice(0,300);paintGuide();}
 if(target.id==='brand-query'){state.brandQ=target.value.slice(0,100);paintBrands();}
 if(target.id==='h-query'){state.hQ=target.value.slice(0,100);paintHeights();}
 if(target.id==='ov-query'){state.ovQ=target.value.slice(0,100);paintOv();}
 if(target.id==='tb-query'){state.tbQ=target.value.slice(0,100);paintTB();}
 if(target.id==='book-query'){state.query=target.value.slice(0,500);state.limit=20;clearTimeout(state.timer);state.timer=setTimeout(paintBook,180);}
});
document.addEventListener('change',event=>{if(event.target.id==='handbook-file'&&event.target.files[0])readPDF(event.target.files[0]);});
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-handbook-action]');if(!button)return;
 const action=button.dataset.handbookAction;
 if(action==='tab'){
  if(!['hoyder','overganger','guide','tb','book','brands'].includes(button.dataset.value))return;state.tab=button.dataset.value;
  document.querySelectorAll('[data-handbook-action="tab"]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.value===state.tab)));$('#handbook-panel').setAttribute('aria-labelledby','guide-tab-'+state.tab);mount();
 }
 if(action==='category'){state.category=button.dataset.value;document.querySelectorAll('[data-handbook-action="category"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===state.category)));paintGuide();}
 if(action==='hcat'){state.hCat=button.dataset.value;document.querySelectorAll('[data-handbook-action="hcat"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===state.hCat)));paintHeights();}
 if(action==='tbcat'){state.tbCat=button.dataset.value;document.querySelectorAll('[data-handbook-action="tbcat"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===state.tbCat)));paintTB();}
 if(action==='more'){state.limit+=20;paintBook();}
 if(action==='cancel'){state.generation++;try{state.task?.destroy();}catch{}state.task=null;state.busy=false;state.notice='Innlesingen ble avbrutt.';paintBook();}
 if(action==='remove'&&!state.busy){state.generation++;const removed=await storeBook(null);state.book=null;if(state.blobURL)URL.revokeObjectURL(state.blobURL);state.blobURL='';state.error='';state.notice=removed?'PDF-en er fjernet fra denne enheten.':'Kunne ikke tømme lagringen. Prøv å laste inn siden på nytt og fjerne PDF-en igjen.';paintBook();}
 if(action==='open-page'&&state.book){const page=Number(button.dataset.page);if(!Number.isInteger(page)||page<1||page>state.book.pages.length)return;if(!state.blobURL)state.blobURL=URL.createObjectURL(state.book.blob);root.open(state.blobURL+'#page='+page,'_blank','noopener,noreferrer');}
});
document.addEventListener('keydown',event=>{if(!event.target.closest('.guide-tabs')||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const tabs=[...document.querySelectorAll('[data-handbook-action="tab"]')],index=tabs.indexOf(event.target),next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next].click();tabs[next].focus();});
/* Versjon 9.9.15: utdrag fra brukerens egen PDF til «Spør Rørkassa». Leses bare på denne enheten. */
async function loadBookQuiet(){
 if(state.book||state.busy)return state.book;
 const db=await database();if(!db)return null;
 const book=await new Promise(resolve=>{try{const req=db.transaction('books').objectStore('books').get('current');req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null);}catch{resolve(null);}});
 if(!state.book&&!state.busy&&book?.schema===1&&Array.isArray(book.pages)&&book.blob instanceof Blob)state.book=prepared(book);
 return state.book;
}
async function bookExcerpts(query,count=4){
 const book=await loadBookQuiet();if(!book)return {name:'',list:[]};
 const words=terms(query);if(!words.length)return {name:book.name||'',list:[]};
 const hits=findInPages(book.pages,query).filter(r=>r.hits>=Math.min(2,words.length)&&r.score>=34).slice(0,count);
 const list=hits.map(r=>{
  const page=book.pages.find(p=>p.page===r.page);if(!page)return null;
  const hay=page.normalized||norm(page.text),at=Math.min(...words.map(w=>hay.indexOf(w)).filter(i=>i>=0)),start=Math.max(0,at-400);
  return {page:r.page,text:(start?'… ':'')+page.text.slice(start,start+1800).replace(/\s+/g,' ').trim()};
 }).filter(Boolean);
 return {name:book.name||'',list};
}
root.RorkassaHandbook={html,mount,readPDF,terms,findInPages,guide,heights,sources,bookExcerpts,hasBook:async()=>!!(await loadBookQuiet())};
})(globalThis);
