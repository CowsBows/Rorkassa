/* Rørkassa 9.9.18 – monteringshøyder, HC-regler og overganger.
   Tegninger fra siden og ovenfra, rørleggerforklaring og kilder på hvert oppslag.
   Brukes av Fagguiden (handbook.js) og av varesøket (knappen «Høyder og regler»). */
(function(root){
'use strict';
const doc=root.document;
const CHECKED='25. november 2026';
const S={
 tek129:['https://www.dibk.no/regelverk/byggteknisk-forskrift-tek17/12/ii/12-9','DiBK · TEK17 § 12-9 med veiledning'],
 tek155:['https://www.dibk.no/regelverk/byggteknisk-forskrift-tek17/15/ii/15-5','DiBK · TEK17 § 15-5 med veiledning'],
 nhf:['https://biblioteket.husbanken.no/arkiv/dok/Komp/Toalett_bad.pdf','Norges Handikapforbund · Toalett og bad – detaljer som teller (2012)'],
 hbPub:['https://biblioteket.husbanken.no/arkiv/dok/Komp/Uu_publikumsbygg_pro.pdf','Husbanken · universell utforming, publikumsbygg'],
 hbOms:['https://www.husbanken.no/kommune/lan-og-tilskudd/investeringstilskudd/veileder-omsorgsbygg/dimensjoneringsgrunnlag/sjekkliste-for-viktigste-dimensjoner-for-omsorgsplasser/','Husbanken · sjekkliste omsorgsplasser (viser til NS 11001-1:2018)'],
 baerum:['https://info.baerumkulturhus.no/globalassets/tjenester/plan-og-bygg/planpakken/lokalt-regelverk/barum-kommunes-veileder-for-universell-utforming-sept2012.pdf','Bærum kommune · veileder universell utforming (2012)'],
 geberit:['https://www.geberit.no/baderomsprodukter/inspirasjon/tips-og-triks/den-ideelle-installasjonshoyden/','Geberit · ideelle installasjonshøyder'],
 geberitUK:['https://www.geberit.co.uk/inspiration/stories/the-perfect-installation-height','Geberit UK · installation height'],
 mora:['https://bad.no/cdn/shop/files/Monteringsanvisning_mist_153340.pdf','Mora · monteringsanvisning dusjsett Mist'],
 fmmInxx:['https://www.rorkjop.no/globalassets/produktdokumenter/vvs-teknisk/ukategoriserte-varer/monteringsanvisning---fm-mattsson-norway-as---va_vvs-4290499-med-flere---inxx-ii.pdf','FM Mattsson · Inxx II monteringsanvisning'],
 fmm150:['https://fmmattsson.com/storage/1B9D1742EF5EDF5F498C1E251D3EAC00AAAA537D6D534AF73BB1D483DD07CCD1/28fa285dc9b347a68b5b8eb7df828151/pdf/media/ab83f40ee0df4456a3ccd1ec7ecbba4a/1007993_Blandarf%C3%A4ste_PEX_150cc.pdf','FM Mattsson · blandebatterifeste PEX 150 c/c'],
 gustavsberg:['https://www.gustavsberg.com/fileadmin/uploads/Brochures/Norwegian/NO_Prosjekt_23.pdf','Gustavsberg · prosjektbrosjyre 2023'],
 prosjekt:['https://htv12.no/wp-content/uploads/2019/02/NY-HT-vei-12-Beboermappe-Sansbygg_-Korrektur-1.pdf','Eksempel: våtromsprosjekt i borettslag (2019)'],
 boschWM:['https://media3.bosch-home.com/Documents/9000541003_E.pdf','Bosch · bruksanvisning vaskemaskin'],
 boschDW:['https://www.elkjop.no/document/dv_doc_D18000145011046/1132121/bosch-serie-2-oppvaskmaskin-smv2itx55e-helintegrert.PDF','Bosch · oppvaskmaskin SMV2ITX55E'],
 siemensDW:['https://www.siemens-home.bsh-group.com/no/inspirasjon/design/kjoekkenplanlegging/oppvaskmaskiner','Siemens · oppvaskmaskiner'],
 hoiax:['https://bad.no/cdn/shop/files/Monteringsanvisning-Hoiax_Veggboks_2024.pdf','Høiax · monteringsanvisning veggboks 2024'],
 praksis:[null,'Vanlig praksis – ingen standard. Sjekk produktets målskisse.']
};
const CATS=['Bad','Dusj og badekar','Kjøkken','Vaskerom','Veggbokser og rør-i-rør','HC og universell utforming','Barn','Næringsbygg'];
const RULE=new Set(['Krav i TEK17','Preakseptert ytelse','Norm']);

/* id, kategori, type, tittel, verdi, enhet, gjelder, tekst, rørleggeren forklarer, sjekkliste, kilder,
   side:[tegning, høyde i mm for plassering, etikett], top:[tegning, ...etiketter], hc, parts (deler i varesøket) */
const D=[
/* ---------- Bad ---------- */
{id:'servant',cat:'Bad',type:'Anbefaling',title:'Servant',value:'850–900',unit:'mm til overkant',scope:'Privat bad · voksne',
 text:'Mål fra ferdig gulv til servantens overkant. Geberit oppgir 85–90 cm som tommelfingerregel. Et våtromsprosjekt vi har sett, bruker 85 cm som standard.',
 why:'Høyden avgjør hvor du setter veggboksene og avløpet. Bestem servanten og møbelet før du kler veggen. En vannlås og en pop-up trenger plass under kummen, så avløpet må ikke stikke for høyt.',
 check:['Avklar høyden med kunden. Høye folk vil gjerne ha 900.','Har servanten et møbel? Mål innvendig høyde i skapet for vannlås og bokser.','Merk senter av kum på veggen før bokser og avløp settes.'],
 src:['geberit','prosjekt'],side:['servant',850,'850–900'],top:['servant','c/c bokser','avløp i senter'],parts:'servant|håndvask|vaskeservant|møbelservant',words:'vask servant høyde bad'},
{id:'wc',cat:'Bad',type:'Anbefaling',title:'Vegghengt toalett',value:'410–420',unit:'mm til topp skål (uten sete)',scope:'Voksne · vanlig toalett',
 text:'Fra ferdig gulv til porselenets overkant (Geberit). Setet kommer i tillegg. Et våtromsprosjekt vi har sett, bruker 43 cm ± 2 cm.',
 why:'Det er skålens overkant du måler til, ikke setet. Rammen for innbyggingssisternen har merke for høyden – sett merket etter ønsket skålhøyde og skålens egne mål fra bolt til topp. Boltavstanden er 180 eller 230 mm – Gustavsberg Nautic passer begge (180–230).',
 check:['Bestem skålhøyden med kunden før sisternen festes.','Sjekk skålens målskisse: avstand fra bolter til topp skål varierer.','Lekkasje fra innebygd sisterne skal synes (TEK17 § 15-5).'],
 src:['geberit','prosjekt','gustavsberg'],side:['wc',415,'410–420'],top:['wc','c/c 180/230','skål ca. 530–570'],parts:'toalett|klosett|\\bwc\\b|vegghengt|toalettskål',words:'wc do toalett høyde sisterne skål'},
{id:'plate',cat:'Bad',type:'Anbefaling',title:'Betjeningsplate (spyleknapp)',value:'ca. 1000',unit:'mm til senter',scope:'Over midten av toalettet',
 text:'Platen følger plasseringen på innbyggingssisternen. For HC-toalett anbefaler Norges Handikapforbund 900–1100 mm, se eget oppslag.',
 why:'Platen sitter der sisternen har servicehullet. Flytter du sisternen opp eller ned for å endre skålhøyden, flytter platen seg like mye.',
 check:['Sjekk at plate og sisterne er fra samme system.','Servicehullet må være tilgjengelig etter flislegging.'],
 src:['geberit'],side:['plate',1000,'ca. 1000'],parts:'betjeningsplate|spyleknapp|trykkplate|sigma|delta',words:'spyleknapp trykknapp plate'},
{id:'sisterne',cat:'Bad',type:'Krav i TEK17',title:'Innebygd sisterne – lekkasje',value:'Synlig',unit:'lekkasje skal kunne oppdages',scope:'TEK17 § 15-5 (4)',
 text:'Lekkasjer fra innebygde sisterner og lignende må synliggjøres. Utenfor våtrom må lekkasjen også stenge vannet automatisk.',
 why:'Lekker sisternen inne i veggen, skal vannet komme fram der noen ser det – typisk ut under betjeningsplaten eller ned mot sluket. Står toalettet utenfor våtrom, holder ikke det: da må det en lekkasjestopper til.',
 check:['Rommet har sluk? Ellers lekkasjestopper.','Ikke tett igjen utløpet for lekkasjevann bak platen.'],
 src:['tek155'],top:['sisterne','lekkasje ut her'],parts:'sisterne|innbygging|duofix|cistern',words:'sisterne lekkasje synlig innebygd tek'},
{id:'speil',cat:'Bad',type:'Anbefaling',title:'Speil og speilskap',value:'1000–1250',unit:'mm til underkant',scope:'Voksne · privat bad',
 text:'Underkant 150–200 mm over servanten. Speilskap: overkant 2000–2200 mm.',
 why:'Tenk på stikkontakt og lys i speilskapet – elektrikeren trenger målet før veggen lukkes.',
 check:['Avklar speilskap med lys før flis.'],
 src:['geberitUK'],side:['speil',1000,'1000–1250'],parts:'speil|speilskap',words:'speil speilskap'},

/* ---------- Dusj og badekar ---------- */
{id:'dusjbatteri',cat:'Dusj og badekar',type:'Produsentdata',title:'Dusjbatteri på vegg',value:'ca. 1100',unit:'mm til batteriet',scope:'c/c 150 mm (Mora: 160 mm) · følg dusjsettet',
 text:'Mora viser 1100 mm til batteriet i målskissen for dusjsettet Mist. Et våtromsprosjekt vi har sett, bruker ca. 110 cm. Det finnes ingen felles standardhøyde – dusjsettet og stanga bestemmer.',
 why:'Mål opp etter dusjsettets målskisse før veggboksene settes. Stanga må nå riktig høyde for den høyeste brukeren, og batteriet bør ikke sitte så høyt at barn og eldre ikke rekker det. Veggboksene må stå helt i vater med riktig c/c.',
 check:['Sjekk c/c: 150 mm er vanlig, Mora bruker 160 mm.','Varm til venstre, kald til høyre.','Bokser i vater og like dype – ellers står batteriet skjevt.'],
 src:['mora','prosjekt','fmmInxx'],side:['dusj',1100,'ca. 1100'],top:['batteri','c/c 150 / 160'],parts:'dusjbatteri|termostat|dusjsett|takdusj|dusjsystem|dusjarmatur',words:'dusj batteri termostat blandebatteri høyde veggboks'},
{id:'dusjhode',cat:'Dusj og badekar',type:'Følg produktet',title:'Dusjhode, takdusj og dusjstang',value:'ca. 2100',unit:'mm til toppen av garnityret',scope:'Følger dusjsettet',
 text:'Et våtromsprosjekt vi har sett, monterer dusjgarnityret ca. 210 cm over flisgulvet. Settet bestemmer avstanden mellom batteri og hode.',
 why:'Takdusj og stang leveres med faste lengder. Sjekk takhøyden: Med lav himling må batteriet ned, ellers treffer hodet taket.',
 check:['Sjekk takhøyden og lengden på stanga.','Hvem skal bruke dusjen? Høye brukere vil ha hodet høyere.'],
 src:['prosjekt','fmmInxx'],side:['dusjhode',2100,'ca. 2100'],parts:'dusjhode|takdusj|dusjstang|hånddusj|dusjgarnityr',words:'dusjhode takdusj dusjstang dusjsett'},
{id:'badekarbatteri',cat:'Dusj og badekar',type:'Følg produktet',title:'Badekarbatteri på vegg',value:'Målskisse',unit:'c/c 150 eller 160 mm',scope:'Over badekarets kant',
 text:'Høyden avhenger av badekaret og batteriets utløp. Sjekk både karets og batteriets målskisse.',
 why:'Utløpet må gå klar av karkanten, og omstilleren må kunne brukes uten å slå hånda i fliser. Mål karets høyde med føtter justert før boksene settes.',
 check:['Juster karføttene før du måler.','Sjekk utløpets lengde mot karkanten.'],
 src:['fmmInxx'],side:['kar',600,'Målskisse'],top:['batteri','c/c 150 / 160'],parts:'badekarbatteri|karbatteri|badekar',words:'badekar karbatteri'},

/* ---------- Kjøkken ---------- */
{id:'oppvask',cat:'Kjøkken',type:'Produsentdata',title:'Integrert oppvaskmaskin',value:'815',unit:'mm maskinhøyde (standard)',scope:'Høy modell: 865 mm · bredde 600 eller 450 mm',
 text:'Maskinen må passe nisjen under benken. Høy modell gir 5 cm mer plass inni. Siemens kaller 300–400 mm opphøyd plassering ergonomisk.',
 why:'Vann og avløp til oppvasken går som regel fra kjøkkenbatteriets oppvaskventil og vannlåsens sidestuss – sjekk at slangene rekker.',
 check:['Mål nisjen: høyde under benk og dybde.','Har kjøkkenet sluk? Ellers lekkasjestopper (se eget oppslag).'],
 src:['siemensDW'],side:['oppvask',815,'815'],parts:'oppvaskmaskin|oppvask',words:'oppvask oppvaskmaskin kjøkken nisje'},
{id:'oppvask-vann',cat:'Kjøkken',type:'Produsentdata',title:'Vann til oppvaskmaskin',value:'0,5–10',unit:'bar vanntrykk',scope:'Bosch Serie 2 SMV2ITX55E',
 text:'Kan kobles til varmtvann opp til 60 °C. Sjekk modellen du monterer.',
 why:'Mange kobler oppvasken til kaldt vann. Varmtvann sparer strøm, men bare hvis maskinen tåler det og varmtvannet kommer fort fram.',
 check:['Sjekk maks temperatur i bruksanvisningen.'],
 src:['boschDW'],parts:'oppvaskventil|oppvaskmaskin',words:'oppvask vann trykk varmtvann'},
{id:'kjokkenkum',cat:'Kjøkken',type:'Følg produktet',title:'Kjøkkenkum og benk',value:'Benkehøyden',unit:'avgjør høyden',scope:'Ingen felles standard funnet',
 text:'Kummen følger benkeplaten fra kjøkkenleverandøren. Avklar benkehøyden før vann og avløp settes.',
 why:'Veggboksene og avløpet i benkeskapet må sitte lavt nok til at skuffer og vannlås får plass, og høyt nok til at du kommer til for service.',
 check:['Få kjøkkentegningen før du setter bokser.','Sjekk skuffer og sokkel under kummen.'],
 src:['siemensDW'],parts:'kjøkkenbatteri|kjøkkenkum|oppvaskkum|kum',words:'kjøkken kum benk avløp'},
{id:'kjokken-lekk',cat:'Kjøkken',type:'Preakseptert ytelse',title:'Lekkasjestopper på kjøkken',value:'Påkrevd',unit:'der lekkasjevann ikke renner til sluk',scope:'TEK17 § 15-5 (4) · tappested og tilkobling for oppvaskmaskin',
 text:'Renner ikke lekkasjevann fra et innendørs tappested til sluk eller overløp, må det monteres automatisk lekkasjestopper. Det samme gjelder tilkoblingspunkt for vannbrukende produkter, som oppvaskmaskin.',
 why:'Kjøkkenet har sjelden sluk. Da er det lekkasjestopperen som redder gulvet: en føler i benkeskapet som stenger en ventil. I bygg med sprinkler settes den etter sprinkleruttaket.',
 check:['Føler i bunnen av benkeskapet og bak oppvasken.','I sprinklet bygg: stopperen etter sprinkleruttaket.'],
 src:['tek155'],top:['lekk','føler','ventil'],parts:'lekkasjestopper|vannstopper|kjøkkenbatteri|oppvaskmaskin',words:'lekkasjestopper kjøkken sluk tek'},

/* ---------- Vaskerom ---------- */
{id:'vaskemaskin',cat:'Vaskerom',type:'Produsentdata',title:'Avløp for vaskemaskin',value:'600–1000',unit:'mm over gulvet maskinen står på',scope:'Bosch vaskemaskin',
 text:'Avløpsslangen kan bøyes maks 90°. Nisjebredde 60 cm ved innbygging.',
 why:'Står avløpet for lavt, kan maskinen hevert-tømme seg. Står det for høyt, orker ikke pumpa. Hold deg innenfor produsentens område.',
 check:['Sjekk området i maskinens bruksanvisning.','Slangen skal ikke henge i bue under avløpet.'],
 src:['boschWM'],side:['vask',800,'600–1000'],parts:'vaskemaskin|vaskemaskinkran|vaskemaskinventil',words:'vaskemaskin avløp slange'},
{id:'vaskemaskin-vann',cat:'Vaskerom',type:'Produsentdata',title:'Vann til vaskemaskin',value:'¾″',unit:'tilkobling på kranen',scope:'Bosch vaskemaskin',
 text:'Vanntrykk 2–10 bar, og minst 10 l/min med kranen åpen. Over 10 bar trengs reduksjonsventil.',
 why:'Vaskemaskinslangen har ¾″ mutter. Har du ½″ uttak, trenger du en overgang – se Overganger og mål.',
 check:['Står maskinen utenfor våtrom? Da trengs lekkasjestopper.'],
 src:['boschWM','tek155'],parts:'vaskemaskin|vaskemaskinkran|vaskemaskinventil',words:'vaskemaskin kran tilkobling trykk'},
{id:'vaskemaskin-lekk',cat:'Vaskerom',type:'Preakseptert ytelse',title:'Vaskemaskin uten sluk',value:'Lekkasjestopper',unit:'automatisk',scope:'TEK17 § 15-5 (4)',
 text:'Gjelder tilkoblingspunkt for vannbrukende produkter når lekkasjevannet ikke renner til sluk eller overløp.',
 why:'Vaskemaskin i gang eller bod uten sluk er en klassiker for vannskader. Monter føler under maskinen og ventil på tilførselen.',
 check:['Føler under maskinen, ventil før kranen.'],
 src:['tek155'],top:['lekk','føler','ventil'],parts:'vaskemaskin|lekkasjestopper',words:'vaskemaskin lekkasjestopper sluk'},
{id:'utslagsvask',cat:'Vaskerom',type:'Følg produktet',title:'Utslagsvask',value:'Målskisse',unit:'følger produktet',scope:'Ingen felles standard funnet',
 text:'Monter etter produktets målskisse og brukerens arbeidshøyde.',why:'Spør hvem som skal bruke den – en utslagsvask for bøtter skal ofte lavere enn en servant.',check:['Avklar bruk og arbeidshøyde.'],
 src:['geberitUK'],parts:'utslagsvask|skyllekar|vaskekar',words:'utslagsvask skyllekar'},

/* ---------- Veggbokser og rør-i-rør ---------- */
{id:'vb-dusj',cat:'Veggbokser og rør-i-rør',type:'Produsentdata',title:'Veggbokser for dusj- og badekarbatteri',value:'c/c 150 ± 1',unit:'mm, rør vinkelrett mot veggen',scope:'FM Mattsson batterifeste for PEX · høyde: se dusjbatteri',
 text:'FM Mattsson: rørene skal være fiksert og montert vinkelrett mot veggen med c/c 150 ± 1 mm. Beskyttelsesrøret kappes 6–9 mm fra veggen. Medierøret trykkes inn og merkes 34 ± 1 mm fra veggen.',
 why:'Det meste av skjeve batterier skyldes bokser som ikke står i vater eller med feil c/c. Bruk festeskinne, mål c/c på ferdig vegg, og kapp varerøret riktig før du skrur.',
 check:['Bruk monteringsskinne – ikke frihånd.','Kontroller c/c og vater etter flis, før batteriet.','Mora-batterier kan ha 160 mm c/c – sjekk batteriet.'],
 src:['fmm150','mora'],side:['veggboks',1100,'ca. 1100'],top:['batteri','c/c 150 ± 1'],parts:'veggboks|koblingsboks|blandebatterifeste|dusjbatteri|badekarbatteri',words:'veggboks c/c dusj badekar rør-i-rør'},
{id:'vb-servant',cat:'Veggbokser og rør-i-rør',type:'Vanlig praksis',title:'Veggbokser for servant',value:'550–650',unit:'mm (vanlig, ikke standard)',scope:'Under servanten · skjult av møbel eller vannlås',
 text:'Det finnes ingen standardhøyde. Mange rørleggere setter boksene 550–650 mm over ferdig gulv når servanten står på ca. 850 mm. Juster etter servanten og møbelet.',
 why:'Boksene skal være skjult, men du skal komme til ventiler og koblinger. Står de for høyt, kolliderer de med kummen og vannlåsen. Står de for lavt, rekker ikke fleksislangene.',
 check:['Mål fleksislangenes lengde på batteriet.','Plass til vannlås mellom boksene?','Møbel med skuff: sjekk utsparingen bak.'],
 src:['praksis','hoiax'],side:['veggboks',600,'550–650'],top:['servant','c/c bokser','avløp i senter'],parts:'veggboks|koblingsboks|servant',words:'veggboks servant høyde rør-i-rør'},
{id:'vb-lekk',cat:'Veggbokser og rør-i-rør',type:'Krav i TEK17',title:'Lekkasje skal oppdages',value:'Synlig',unit:'og ikke gi skade',scope:'TEK17 § 15-5 (4)',
 text:'Lekkasje skal kunne oppdages enkelt og ikke føre til skade på installasjoner og bygningsdeler. Veiledningen nevner rør-i-rør når rør legges skjult i vegg eller tak.',
 why:'Rør-i-rør gjør at lekkasjevann renner i varerøret fram til et sted der det synes – i våtrom ned mot sluket. Derfor skal varerøret ha fall mot boksen, og boksens drenering må ikke tettes.',
 check:['Varerør med fall mot boksen.','Dreneringen fra boksen skal ende synlig.','Utenfor våtrom: lekkasjestopper.'],
 src:['tek155'],top:['lekk','synlig utløp','varerør'],parts:'veggboks|rør-i-rør|varerør|fordelerskap|koblingsboks',words:'lekkasje veggboks rør i rør synlig tek'},
{id:'vb-skift',cat:'Veggbokser og rør-i-rør',type:'Krav i TEK17',title:'Rør som kan skiftes',value:'Utskiftbare',unit:'skjulte vannledninger',scope:'TEK17 § 15-5 (3) a',
 text:'Vanninstallasjoner skal tilrettelegges for framtidig vedlikehold og være lett utskiftbare. Det er spesielt viktig for ledninger som ligger skjult.',
 why:'Rør-i-rør er den vanlige løsningen: Du skal kunne trekke ut et medierør og trekke inn et nytt uten å rive veggen. Unngå skarpe bend og lange strekk.',
 check:['Store bøyeradier på varerøret.','Ingen skjøter inne i varerøret.'],
 src:['tek155'],parts:'pex|rør-i-rør|varerør|fordeler',words:'skiftbar rør i rør pex varerør'},
{id:'vb-plugg',cat:'Veggbokser og rør-i-rør',type:'Preakseptert ytelse',title:'Plugget rørstuss',value:'Tett',unit:'fagmessig plugget = lekkasjesikker',scope:'TEK17 § 15-5 (3) d',
 text:'Kravet til tetthet omfatter rørstuss som er tilrettelagt for tilkobling av vannbrukende produkter. En fagmessig plugget rørstuss regnes som lekkasjesikker.',
 why:'Setter du opp uttak for oppvask eller vaskemaskin som ikke skal brukes ennå, skal de plugges skikkelig – ikke bare stenges med en ventil.',
 check:['Plugg med riktig plugg for koblingen.','Merk uttaket.'],
 src:['tek155'],parts:'plugg|propp|endepropp|endelokk',words:'plugg rørstuss tett'},
{id:'trykk',cat:'Veggbokser og rør-i-rør',type:'Preakseptert ytelse',title:'Reduksjonsventil',value:'over 6 bar',unit:'(0,6 MPa) i hovedledningen',scope:'TEK17 § 15-5 (2)',
 text:'Dersom normalt vanntrykk i hovedledninger overstiger 0,6 MPa (60 m VS), må det monteres reduksjonsventil.',
 why:'Høyt trykk sliter på batterier og maskiner og gir slag i rørene. Mål trykket før du bestemmer.',
 check:['Mål statisk trykk ved inntaket.'],
 src:['tek155'],parts:'reduksjonsventil|trykkreduksjon',words:'trykk reduksjonsventil bar'},

/* ---------- HC og universell utforming ---------- */
{id:'hc-wc-h',cat:'HC og universell utforming',type:'Norm',hc:true,title:'HC-toalett: høyde',value:'460–500',unit:'mm til topp skål',scope:'Byggverk med krav om universell utforming',
 text:'Bærum kommunes veileder gjengir NS 11001: 0,46–0,50 m fra gulv til topp klosettskål. Husbanken skriver 0,46 m + toalettring. Norges Handikapforbund anbefaler sittehøyde 0,48–0,50 m.',
 why:'HC-toalettet står høyere enn et vanlig toalett, så det er lettere å flytte seg fra rullestol og reise seg. Sett sisternerammen etter HC-målet – ikke standardmerket. Velg en skål som tåler belastning, og gjerne med kontrastfarge.',
 check:['Avklar om bygget har krav om universell utforming.','Sett rammen etter HC-høyden.','Skål med kontrast mot gulv og vegg.'],
 src:['baerum','hbPub','nhf'],side:['wc',480,'460–500'],top:['wc-uu'],hc:true,parts:'toalett|klosett|\\bwc\\b',words:'hc handicap uu universell toalett høyde rullestol'},
{id:'hc-sideplass',cat:'HC og universell utforming',type:'Krav i TEK17',hc:true,title:'Fri plass ved toalettet',value:'0,9 m',unit:'fri gulvplass ved siden av toalettet',scope:'Bolig: 0,9 m på én side og 0,2 m på den andre · UU-bygg: 0,9 m på begge sider',
 text:'Bolig (§ 12-9 første ledd): snuareal foran toalettet, minst 0,9 m fri gulvplass på den ene siden og 0,2 m på den andre, og 0,9 m fri passasje fram til plassen. Byggverk med krav om universell utforming (andre ledd): 0,9 m på begge sider og håndstøtte på begge sider.',
 why:'Plassen ved siden av toalettet er der rullestolen står ved sideveis forflytning. Fast innredning – også servanten – kan ikke stå i det arealet. Plasser avløp og sisterne så toalettet havner riktig i rommet.',
 check:['Mål fri plass fra senter toalett ut til nærmeste vegg/innredning.','Ingen fast innredning i passasjen.'],
 src:['tek129'],top:['wc-uu'],hc:true,parts:'toalett|klosett|\\bwc\\b',words:'sideplass fri plass toalett 0,9 hc uu'},
{id:'hc-snu',cat:'HC og universell utforming',type:'Preakseptert ytelse',hc:true,title:'Snusirkel foran toalettet',value:'Ø 1,5 m',unit:'(bolig også 1,3 × 1,8 m rektangel)',scope:'TEK17 § 12-9',
 text:'Snuarealet må være en snusirkel med diameter 1,5 m. I bolig kan det i stedet være et snurektangel på 1,3 × 1,8 m. Norges Handikapforbund anbefaler 1,6 m.',
 why:'Rullestolen må kunne snu foran toalettet. Servanten kan henge over sirkelen hvis det er fri høyde under – derfor er kneplassen under servanten viktig.',
 check:['Tegn sirkelen på planen før du låser avløpet.','Dører skal ikke slå inn i snuarealet (UU-bygg).'],
 src:['tek129','nhf'],top:['snu'],hc:true,parts:'toalett|klosett|\\bwc\\b',words:'snusirkel snuareal 1,5 rullestol hc'},
{id:'hc-forkant',cat:'HC og universell utforming',type:'Anbefaling',hc:true,title:'Fra vegg til forkant toalett',value:'700–850',unit:'mm',scope:'Anbefaling, ikke krav i TEK17',
 text:'Husbanken: toalettet bør monteres med forkant minimum 0,7 m fra vegg. Norges Handikapforbund anbefaler 0,85 m, så rullestolen kommer helt inntil.',
 why:'Et vanlig vegghengt toalett stikker bare 530–570 mm ut. For å nå 700–850 mm brukes en lang HC-skål eller sisternen bygges ut. Bygg ut innkassingen i samme bredde som skålen.',
 check:['Velg skål og ramme sammen: målet avgjøres av begge.','Innkassing like bred som skålen.'],
 src:['hbPub','nhf'],top:['wc-uu'],hc:true,parts:'toalett|klosett|\\bwc\\b',words:'forkant vegg toalett 0,7 0,85 hc lang skål'},
{id:'hc-armst',cat:'HC og universell utforming',type:'Anbefaling',hc:true,title:'Armstøtter ved toalettet',value:'ca. 600',unit:'mm mellom støttene · høyde 700–800',scope:'Påbudt på begge sider i UU-bygg (TEK17) · målene er anbefalinger',
 text:'TEK17: toalettet skal ha håndstøtte på begge sider (UU-bygg). Husbanken: høyde 0,7 m fra gulv til overkant og 0,6 m fri bredde mellom. Husbanken viser også til NS 11001-1:2018 med ca. 600 mm avstand og 300 mm over klosettet. Handikapforbundet anbefaler 0,8 m høyde, montert i bakveggen.',
 why:'Armstøttene tar hele kroppsvekten. Veggen må forsterkes før den lukkes. I bolig er det krav om at veggen gir festemulighet for ettermontering (§ 12-9 første ledd c).',
 check:['Forsterk bakvegg/sidevegg før plate og flis.','Oppfellbare støtter som er stabile i oppreist stilling.','Papirholder på støtten.'],
 src:['tek129','hbPub','hbOms','nhf'],side:['armst',750,'700–800'],top:['armst'],hc:true,parts:'armstøtte|toalettstøtte|støttehåndtak|toalett|klosett',words:'armstøtte håndstøtte toalettstøtte hc'},
{id:'hc-spyle',cat:'HC og universell utforming',type:'Anbefaling',hc:true,title:'Spyleknapp på HC-toalett',value:'900–1100',unit:'mm',scope:'Norges Handikapforbund',
 text:'Spyleknapp i 0,9–1,1 m høyde. Samme område anbefales for brytere, såpe, håndtørker og knagger.',
 why:'Må kunne nås fra rullestol. Vurder trykknapp på siden eller berøringsfri spyling hvis bakveggen er langt unna.',
 check:['Kan knappen nås sittende på toalettet og fra rullestol?'],
 src:['nhf'],side:['plate',1000,'900–1100'],hc:true,parts:'betjeningsplate|spyleknapp|trykkplate',words:'spyleknapp hc betjeningshøyde'},
{id:'hc-servant',cat:'HC og universell utforming',type:'Norm',hc:true,title:'HC-servant: høyde',value:'800–850',unit:'mm til overkant',scope:'Bærum kommune gjengir NS 11001',
 text:'0,80–0,85 m. HC-servant med forlenget armatur. Én servant kan i stedet være høyderegulerbar.',
 why:'Lavere enn vanlig servant så den kan brukes sittende. Avløpet må trekkes inn i veggen så det ikke tar kneplassen.',
 check:['Avløp inn i vegg, ikke loddrett ned.','Ettgrepsbatteri med lang spak.'],
 src:['baerum','tek129'],side:['servant',820,'800–850'],top:['servant-uu'],hc:true,parts:'servant|håndvask',words:'hc servant høyde rullestol'},
{id:'hc-kne',cat:'HC og universell utforming',type:'Preakseptert ytelse',hc:true,title:'Kneplass under servant',value:'670',unit:'mm fri høyde · 500 mm dyp',scope:'TEK17 § 12-9 andre ledd c',
 text:'Én servant må være høyderegulerbar eller ha fri høyde på minimum 0,67 m til en dybde på minimum 0,5 m fra forkanten.',
 why:'Her er det rørleggeren som avgjør: vannlås og rør må ligge bakerst og høyt, gjerne flat vannlås og avløp rett inn i veggen.',
 check:['Mål fri høyde under vannlåsen, ikke under kummen.','Flat vannlås eller plassbesparende vannlås.'],
 src:['tek129'],side:['knee',670,'670'],top:['servant-uu'],hc:true,parts:'servant|vannlås|håndvask',words:'kneplass 670 servant hc vannlås'},
{id:'hc-handtak',cat:'HC og universell utforming',type:'Norm',hc:true,title:'Støttehåndtak ved servant',value:'950',unit:'mm over gulv',scope:'Bærum kommune gjengir NS 11001',
 text:'Støttehåndtak ved servant 0,95 m over gulv.',why:'Forsterk veggen. Håndtaket må ikke stjele kneplass eller hindre speilet.',check:['Forsterkning bak håndtaket.'],
 src:['baerum'],side:['bar',950,'950'],hc:true,parts:'støttehåndtak|håndtak|servant',words:'håndtak servant hc'},
{id:'hc-speil',cat:'HC og universell utforming',type:'Norm',hc:true,title:'Speil og utstyr ved HC-servant',value:'maks 900',unit:'mm til underkant speil',scope:'Bærum kommune gjengir NS 11001',
 text:'Speil: underkant maks 0,9 m. Papirhåndkleholder eller tørker: underkant ca. 1,0 m. Avfallsbeholder: underkant minst 0,25 m.',
 why:'Speilet skal brukes sittende. Avfallsbeholderen skal kunne vaskes under.',check:['Mål fra ferdig gulv.'],
 src:['baerum'],side:['speil',900,'maks 900'],hc:true,parts:'speil',words:'speil hc papirhåndkle avfall'},
{id:'hc-dusj',cat:'HC og universell utforming',type:'Krav i TEK17',hc:true,title:'Dusjsone i UU-bygg',value:'1,6 × 1,3',unit:'m, trinnfri',scope:'TEK17 § 12-9 andre ledd d',
 text:'Dusjsonen skal være trinnfri og minimum 1,6 × 1,3 m. Dusjhodet skal være høyderegulerbart. Vegg må tåle utstyr montert opp til minst 1,8 m. Handikapforbundet anbefaler 1,5 × 1,8 m.',
 why:'Trinnfri dusj betyr fall mot sluk uten kant – planlegg sluket og fallet før gulvet støpes. Batteriet bør kunne nås sittende på dusjsetet.',
 check:['Trinnfri overgang til resten av gulvet.','Forsterk vegg til 1,8 m for sete og håndtak.'],
 src:['tek129','nhf'],top:['dusj'],hc:true,parts:'dusj|sluk|dusjbatteri|dusjsett',words:'dusjsone trinnfri hc uu 1,6 1,3'},
{id:'hc-dusjhode',cat:'HC og universell utforming',type:'Anbefaling',hc:true,title:'Dusjhode og dusjsete',value:'900–2100',unit:'mm justerbart hode · sete ca. 500',scope:'Norges Handikapforbund',
 text:'Dusjhode justerbart fra 0,9 til 2,1 m. Veggmontert dusjsete i ca. 0,5 m høyde.',
 why:'Lang dusjstang eller stang med glider, og batteri i rekkevidde fra setet. Termostat gir trygg temperatur.',
 check:['Stang som går ned til 0,9 m.','Sete og håndtak i forsterket vegg.'],
 src:['nhf'],side:['dusjhode',1500,'900–2100'],hc:true,parts:'dusjstang|dusjsett|dusjsete|hånddusj',words:'dusjhode dusjsete hc'},
{id:'hc-kontrast',cat:'HC og universell utforming',type:'Preakseptert ytelse',hc:true,title:'Kontrast',value:'0,4',unit:'luminanskontrast minst',scope:'TEK17 § 12-9 andre ledd a',
 text:'Gulv og vegger skal ha synlig kontrast, og fast utstyr skal ha synlig kontrast mot gulv og vegg. Synlig kontrast er luminanskontrast på minst 0,4.',
 why:'Hvit skål på hvit flis er dårlig for svaksynte. Ta det opp med kunden når utstyret velges.',check:['Velg utstyr/sete i kontrastfarge.'],
 src:['tek129'],hc:true,parts:'toalett|servant|toalettsete',words:'kontrast hc svaksynt'},
{id:'hc-temp',cat:'HC og universell utforming',type:'Preakseptert ytelse',hc:true,title:'Varmtvann ved tappestedet',value:'38 / 55',unit:'°C maks',scope:'TEK17 § 15-5 (1) c',
 text:'Maks 38 °C ved tappestedet der brukerne ikke kan forventes å regulere selv, som barnehager og omsorgsboliger. Maks 55 °C i andre bygg.',
 why:'Grensen gjelder ved tappestedet, ikke i berederen. Bruk blandeventil ved berederen eller batteri med temperaturbegrensning.',
 check:['Blandeventil eller sperre i batteriet.','Mål temperaturen ved tappestedet etter montering.'],
 src:['tek155'],hc:true,parts:'blandeventil|termostat|bereder|varmtvannsbereder',words:'temperatur 38 55 skolding barnehage'},
{id:'hc-rom',cat:'HC og universell utforming',type:'Norm',hc:true,title:'Størrelse på HC-toalettrom',value:'2,5 × 2,2',unit:'m innvendig, minst',scope:'Bærum kommunes veileder (2012), viser til TEK og NS 11001',
 text:'Bærum kommune oppgir minimum 2,5 × 2,2 m innvendig for HC-toalett i publikumsbygg.',
 why:'Rommet må romme snusirkel, sideplass og passasje samtidig. Sjekk prosjektets tegninger – det er arkitekten som eier målene, men du som ser feilene først.',check:['Kontroller planen mot snusirkel og sideplass.'],
 src:['baerum'],top:['snu'],hc:true,parts:'toalett|klosett',words:'hc rom størrelse toalettrom'},

/* ---------- Barn og næringsbygg ---------- */
{id:'barn-wc',cat:'Barn',type:'Anbefaling',title:'Toalett for barn',value:'ca. 300',unit:'mm',scope:'Barnehage og småskole',
 text:'Geberit oppgir ca. 30 cm for barnetoaletter. Velg høyde etter aldersgruppen og produktet.',why:'Barn skal nå gulvet med føttene. Husk 38 °C-grensen på varmtvannet i barnehager.',check:['Avklar aldersgruppe.'],
 src:['geberitUK','tek155'],side:['wc',300,'ca. 300'],parts:'barnetoalett|barne',words:'barn barnehage toalett'},
{id:'barn-urinal',cat:'Barn',type:'Anbefaling',title:'Urinal for barn',value:'450–550',unit:'mm til forkant',scope:'Barnehage og skole',text:'Måles til urinalens forkant.',why:'Sett avløp og tilkobling etter urinalens målskisse.',check:['Mål til forkant, ikke topp.'],
 src:['geberitUK'],side:['urinal',500,'450–550'],parts:'urinal',words:'barn urinal'},
{id:'urinal',cat:'Næringsbygg',type:'Anbefaling',title:'Urinal for voksne',value:'650–700',unit:'mm til forkant',scope:'Arbeids- og publikumsbygg',text:'Måles til urinalens forkant. Høyden kan tilpasses bygget og brukerne.',why:'Avløp og spyling følger urinalens målskisse. Sett ett urinal lavere hvis bygget brukes av barn.',check:['Mål til forkant.'],
 src:['geberitUK'],side:['urinal',680,'650–700'],parts:'urinal',words:'urinal voksen næring'}
];

/* ---------- Overganger og mål ---------- */
const OV=[
 {g:'Gjenger (rørgjenger, G)',rows:[['G ⅜″','16,7 mm','Fleksislanger til servant- og kjøkkenbatteri, tilkobling til sisterne'],['G ½″','21,0 mm','Veggbokser, kraner, stoppekraner (DN 15)'],['G ¾″','26,4 mm','Vegghengte batterier (c/c 150/160), vaskemaskinkran (DN 20)'],['G 1″','33,2 mm','Fordelere, inntak (DN 25)'],['G 1¼″','41,9 mm','Vannlås servant, til 32 mm avløp'],['G 1½″','47,8 mm','Vannlås kjøkken, til 40 mm avløp'],['G 2″','59,6 mm','DN 50']],
  note:'Utvendig diameter på gjengen (ISO 228). Rørgjengen er oppkalt etter gamle rørs innvendige mål – derfor er ½″-gjengen ca. 21 mm. Kontroller om delen har parallell gjenge (G) eller konisk gjenge (R).'},
 {g:'Stålrør (DN og ytre diameter)',rows:[['DN 15','21,3 mm','½″'],['DN 20','26,9 mm','¾″'],['DN 25','33,7 mm','1″'],['DN 32','42,4 mm','1¼″'],['DN 40','48,3 mm','1½″'],['DN 50','60,3 mm','2″']],
  note:'Ytre diameter for gjengerør (EN 10255). DN er bare et navn på størrelsen, ikke et mål.'},
 {g:'Kobberrør (ytre diameter)',rows:[['12 mm','',''],['15 mm','','Vanlig til tappesteder'],['18 mm','',''],['22 mm','','Vanlig stamme i bolig'],['28 mm','',''],['35 mm','',''],['42 mm','',''],['54 mm','','']],
  note:'Ytre diameter (EN 1057). Pressdeler og klemringskoblinger bestilles på rørets ytre diameter.'},
 {g:'PEX i rør-i-rør',rows:[['12 mm','','Tappesteder med kort strekk'],['15 mm','','Vanlig til tappesteder'],['18 mm','','Lengre strekk, dusj'],['22 mm','','Stikkledning, fordeler']],
  note:'Ytre diameter. Varerørets størrelse avhenger av systemet – sjekk produsentens tabell før du bestiller.'},
 {g:'Avløp (plastrør, ytre diameter)',rows:[['32 mm','','Servant (vannlås 1¼″)'],['40 mm','','Kjøkken, oppvask (vannlås 1½″)'],['50 mm','','Dusj, badekar, vaskemaskin, sluk'],['75 mm','','Samleledning, sluk'],['110 mm','','WC og hovedledning (WC minst DN 90)']],
  note:'Vanlige størrelser for innvendig avløp. Sjekk kommunens tekniske bestemmelser for minste dimensjoner.'},
 {g:'Vanlige overganger',rows:[['½″ → ¾″','Vaskemaskin på ½″ uttak','Overgangsnippel ½″ × ¾″'],['M10 → G⅜″','Fleksislange fra batteri','Følger batteriet'],['Kobber → PEX','Overgang press/klemring','Samme ytre diameter på begge sider'],['Gjenge → avløp','Vannlås 1¼″ til 32 mm rør','Vannlåsen har mutter og pakning']],
  note:'Velg alltid overganger godkjent for drikkevann, og sjekk om koblingen skal tette på gjenge eller pakning.'}
];

/* ---------- Hjelpere ---------- */
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/ø/g,'o').replace(/æ/g,'ae');
const STOP=new Set('jeg en ei et og eller det den de til fra for om at pa i er har kan skal vil som med hvor hva hvordan bor man ha sette montere hoyde mm'.split(' '));
const terms=q=>[...new Set(norm(q).split(/[^a-z0-9,]+/).filter(s=>s.length>1&&!STOP.has(s)))].slice(0,12);
const hay=e=>norm([e.title,e.value,e.unit,e.scope,e.text,e.why,(e.check||[]).join(' '),e.words,e.cat,e.type,e.hc?'hc handicap uu universell rullestol':''].join(' '));
function search(q,cat){
 const t=terms(q||'');
 return D.filter(e=>(!cat||cat==='Alle'||e.cat===cat)&&t.every(w=>hay(e).includes(w)));
}

/* ---------- Tegninger ----------
   Fra siden: gulv nederst (y 136), vegg til venstre (x 34). Høyden plasseres i målestokk.
   Ovenfra: vegg øverst (y 16). */
const Y=h=>Math.max(14,136-h*0.058);
const dim=(y,l)=>`<path class="hy-x" d="M150 ${y}H206"/><path class="hy-d" d="M200 136V${y}M194 136H206M194 ${y}H206"/><text class="hy-t" x="212" y="${Math.min(130,(136+y)/2+4)}">${l}</text>`;
const base='<path class="hy-w" d="M34 8V136M12 136H290"/>';
const SIDE={
 servant:(h,l)=>{const y=Y(h);return base+`<path class="hy-o" d="M34 ${y}H150Q150 ${y+22} 122 ${y+28}H62Q42 ${y+26} 34 ${y+16}Z"/><path class="hy-o" d="M66 ${y}V${y-10}H84V${y}"/><path class="hy-p" d="M96 ${y+28}V${y+42}H34"/>`+dim(y,l);},
 wc:(h,l)=>{const y=Y(h);return base+`<path class="hy-o" d="M34 ${y-58}H58V${y-6}H34"/><path class="hy-o" d="M34 ${y}H146Q156 ${y} 154 ${y+10}Q150 ${y+30} 112 ${y+32}H64Q42 ${y+30} 34 ${y+22}Z"/>`+dim(y,l);},
 plate:(h,l)=>{const y=Y(h);return '<path class="hy-w" d="M12 136H290"/>'+`<rect class="hy-o" x="98" y="${y-16}" width="44" height="32" rx="3"/><path class="hy-o" d="M120 ${y-14}V${y+14}"/><path class="hy-o" d="M84 104H156Q156 128 136 132H104Q84 128 84 104Z"/><path class="hy-x" d="M142 ${y}H206"/><path class="hy-d" d="M200 136V${y}M194 136H206M194 ${y}H206"/><text class="hy-t" x="212" y="${(136+y)/2+4}">${l}</text>`;},
 speil:(h,l)=>{const y=Y(h);return '<path class="hy-w" d="M12 136H290"/>'+`<rect class="hy-o" x="74" y="${y-46}" width="92" height="44" rx="2"/><path class="hy-o" d="M70 ${y+22}H170Q170 ${y+38} 150 ${y+42}H90Q70 ${y+38} 70 ${y+22}Z"/><path class="hy-x" d="M166 ${y-2}H206"/><path class="hy-d" d="M200 136V${y-2}M194 136H206M194 ${y-2}H206"/><text class="hy-t" x="212" y="${(136+y)/2+4}">${l}</text>`;},
 dusj:(h,l)=>{const y=Y(h);return base+`<rect class="hy-o" x="34" y="${y-6}" width="40" height="12" rx="6"/><path class="hy-p" d="M70 ${y}V${Y(2050)}H102"/><path class="hy-o" d="M96 ${Y(2050)+2}H124"/><path class="hy-z" d="M110 ${Y(2050)+6}L96 120M110 ${Y(2050)+6}L124 120"/>`+dim(y,l);},
 dusjhode:(h,l)=>{const y=Y(h);return base+`<rect class="hy-o" x="34" y="${Y(1100)-6}" width="40" height="12" rx="6"/><path class="hy-p" d="M70 ${Y(1100)}V${y}H102"/><path class="hy-o" d="M96 ${y+2}H124"/>`+dim(y,l);},
 kar:(h,l)=>{const y=Y(h);return base+`<path class="hy-o" d="M34 ${Y(520)}H180V132H44Z"/><rect class="hy-o" x="34" y="${y-6}" width="40" height="12" rx="6"/><path class="hy-p" d="M74 ${y}H96V${y+8}"/>`+dim(y,l);},
 oppvask:(h,l)=>{const y=Y(h);return '<path class="hy-w" d="M12 136H290"/>'+`<path class="hy-o" d="M14 ${y-10}H190V${y-2}H14Z"/><rect class="hy-o" x="60" y="${y}" width="84" height="${136-y-6}" rx="3"/><path class="hy-o" d="M66 ${y+8}H138"/><path class="hy-x" d="M144 ${y}H206"/><path class="hy-d" d="M200 136V${y}M194 136H206M194 ${y}H206"/><text class="hy-t" x="212" y="${(136+y)/2+4}">${l}</text>`;},
 vask:(h,l)=>{const y=Y(h);return '<path class="hy-w" d="M12 136H290"/>'+`<rect class="hy-o" x="36" y="62" width="82" height="74" rx="4"/><circle class="hy-o" cx="77" cy="100" r="20"/><path class="hy-p" d="M118 72Q150 72 150 ${y+10}V${y}H166"/><path class="hy-o" d="M166 ${y-6}H178V136H166Z"/><path class="hy-x" d="M178 ${y}H206"/><path class="hy-d" d="M200 136V${y}M194 136H206M194 ${y}H206"/><text class="hy-t" x="212" y="${(136+y)/2+4}">${l}</text>`;},
 knee:(h,l)=>{const y=Y(h);return base+`<path class="hy-o" d="M34 ${y-16}H170V${y-2}H34Z"/><path class="hy-p" d="M60 ${y-2}V${y+4}Q60 ${y+10} 40 ${y+10}H34"/><path class="hy-z" d="M34 ${y}H128V136"/>`+dim(y,l)+`<path class="hy-d" d="M34 122H128M34 116V128M128 116V128"/><text class="hy-t" x="62" y="117">500</text>`;},
 urinal:(h,l)=>{const y=Y(h);return base+`<path class="hy-o" d="M34 ${y-30}H64Q84 ${y-28} 88 ${y}Q90 ${y+28} 70 ${y+38}Q56 ${y+44} 34 ${y+42}Z"/><path class="hy-x" d="M88 ${y}H206"/><path class="hy-d" d="M200 136V${y}M194 136H206M194 ${y}H206"/><text class="hy-t" x="212" y="${(136+y)/2+4}">${l}</text>`;},
 bar:(h,l)=>{const y=Y(h);return '<path class="hy-w" d="M12 136H290"/>'+`<path class="hy-o" d="M40 ${y+18}H130Q130 ${y+34} 112 ${y+38}H58Q40 ${y+34} 40 ${y+18}Z"/><rect class="hy-o" x="140" y="${y-3}" width="40" height="7" rx="3.5"/><path class="hy-x" d="M180 ${y}H206"/><path class="hy-d" d="M200 136V${y}M194 136H206M194 ${y}H206"/><text class="hy-t" x="212" y="${(136+y)/2+4}">${l}</text>`;},
 armst:(h,l)=>{const y=Y(h),w=Y(480);return base+`<path class="hy-o" d="M34 ${w-58}H58V${w-6}H34"/><path class="hy-o" d="M34 ${w}H146Q156 ${w} 154 ${w+10}Q150 ${w+30} 112 ${w+32}H64Q42 ${w+30} 34 ${w+22}Z"/><rect class="hy-o hy-acc" x="34" y="${y-4}" width="130" height="8" rx="4"/>`+dim(y,l);},
 veggboks:(h,l)=>{const y=Y(h);return base+`<rect class="hy-o hy-acc" x="34" y="${y-9}" width="22" height="18" rx="3"/><path class="hy-p" d="M45 ${y+9}V136"/><path class="hy-z" d="M60 ${y-6}H120"/>`+dim(y,l);}
};
const TOP={
 wc:(a,b)=>`<path class="hy-w" d="M20 16H280"/><rect class="hy-o" x="120" y="16" width="60" height="22" rx="3"/><path class="hy-o" d="M126 38H174V58Q174 98 150 104Q126 98 126 58Z"/><circle class="hy-p" cx="138" cy="27" r="3"/><circle class="hy-p" cx="162" cy="27" r="3"/><path class="hy-d" d="M138 6H162M138 2V10M162 2V10"/><text class="hy-t" x="168" y="10">${a}</text><path class="hy-d" d="M196 16V104M190 16H202M190 104H202"/><text class="hy-t" x="204" y="66">${b}</text>`,
 'wc-uu':()=>`<path class="hy-w" d="M20 16H280"/><rect class="hy-o" x="128" y="16" width="44" height="18" rx="3"/><path class="hy-o" d="M132 34H168V64Q168 104 150 110Q132 104 132 64Z"/><rect class="hy-z" x="62" y="20" width="60" height="96"/><rect class="hy-z" x="178" y="20" width="60" height="96"/><text class="hy-t hy-sm" x="70" y="70">0,9 m</text><text class="hy-t hy-sm" x="186" y="70">0,9 m</text><circle class="hy-z" cx="150" cy="152" r="34"/><text class="hy-t hy-sm" x="132" y="156">Ø 1,5 m</text><path class="hy-d" d="M248 16V110M242 16H254M242 110H254"/><text class="hy-t hy-sm" x="252" y="126">0,7–0,85</text>`,
 snu:()=>`<path class="hy-w" d="M20 16H280"/><rect class="hy-o" x="128" y="16" width="44" height="18" rx="3"/><path class="hy-o" d="M132 34H168V62Q168 92 150 98Q132 92 132 62Z"/><circle class="hy-z" cx="150" cy="138" r="38"/><path class="hy-d" d="M112 138H188"/><text class="hy-t" x="128" y="132">Ø 1,5 m</text>`,
 armst:()=>`<path class="hy-w" d="M20 16H280"/><rect class="hy-o" x="128" y="16" width="44" height="18" rx="3"/><path class="hy-o" d="M132 34H168V64Q168 104 150 110Q132 104 132 64Z"/><rect class="hy-o hy-acc" x="110" y="18" width="7" height="96" rx="3.5"/><rect class="hy-o hy-acc" x="183" y="18" width="7" height="96" rx="3.5"/><path class="hy-d" d="M113 132H186M113 126V138M186 126V138"/><text class="hy-t" x="128" y="152">ca. 600</text>`,
 servant:(a,b)=>`<path class="hy-w" d="M20 16H280"/><path class="hy-o" d="M90 16H210V54Q210 82 150 84Q90 82 90 54Z"/><ellipse class="hy-o" cx="150" cy="46" rx="38" ry="22"/><rect class="hy-o hy-acc" x="118" y="18" width="14" height="10" rx="2"/><rect class="hy-o hy-acc" x="168" y="18" width="14" height="10" rx="2"/><circle class="hy-p" cx="150" cy="24" r="5"/><path class="hy-d" d="M125 104H175M125 98V110M175 98V110"/><text class="hy-t" x="128" y="124">${a}</text><text class="hy-t hy-sm" x="156" y="148">${b}</text>`,
 'servant-uu':()=>`<path class="hy-w" d="M20 16H280"/><path class="hy-o" d="M90 16H210V54Q210 82 150 84Q90 82 90 54Z"/><rect class="hy-z" x="96" y="18" width="108" height="70"/><path class="hy-d" d="M224 16V88M218 16H230M218 88H230"/><text class="hy-t" x="232" y="56">500</text><text class="hy-t hy-sm" x="100" y="110">kneplass ≥ 670 høy</text>`,
 dusj:()=>`<path class="hy-w" d="M20 16H280"/><rect class="hy-z" x="70" y="18" width="160" height="130"/><circle class="hy-p" cx="150" cy="84" r="6"/><rect class="hy-o hy-acc" x="134" y="18" width="32" height="8" rx="4"/><path class="hy-d" d="M70 160H230"/><text class="hy-t" x="128" y="157">1,6 m</text><path class="hy-d" d="M246 18V148"/><text class="hy-t" x="250" y="88">1,3 m</text>`,
 batteri:a=>`<path class="hy-w" d="M20 16H280"/><rect class="hy-o hy-acc" x="102" y="18" width="20" height="14" rx="3"/><rect class="hy-o hy-acc" x="178" y="18" width="20" height="14" rx="3"/><rect class="hy-o" x="96" y="40" width="108" height="20" rx="10"/><path class="hy-d" d="M112 80H188M112 74V86M188 74V86"/><text class="hy-t" x="118" y="102">${a}</text><text class="hy-t hy-sm" x="100" y="128">VV venstre · KV høyre</text>`,
 sisterne:a=>`<path class="hy-w" d="M20 16H280"/><rect class="hy-o" x="110" y="16" width="80" height="26" rx="3"/><path class="hy-o" d="M128 42H172V64Q172 98 150 104Q128 98 128 64Z"/><path class="hy-z" d="M200 30Q240 40 240 120"/><text class="hy-t hy-sm" x="206" y="138">${a}</text>`,
 lekk:(a,b)=>`<path class="hy-w" d="M20 16H280"/><rect class="hy-o" x="40" y="40" width="70" height="70" rx="4"/><circle class="hy-p hy-acc" cx="75" cy="122" r="6"/><text class="hy-t hy-sm" x="88" y="126">${a}</text><path class="hy-p" d="M180 16V70"/><rect class="hy-o hy-acc" x="170" y="70" width="20" height="16" rx="3"/><text class="hy-t hy-sm" x="196" y="82">${b}</text><path class="hy-z" d="M81 122Q140 140 172 86"/>`
};
function figs(e){
 const s=e.side&&SIDE[e.side[0]],t=e.top&&TOP[e.top[0]];if(!s&&!t)return '';
 const id='hy-'+e.id,label=`${e.title}, ${e.value} ${e.unit}`;
 const sideSvg=s?`<svg viewBox="0 0 300 146" role="img" aria-label="Tegning fra siden: ${esc(label)}, målt fra ferdig gulv">${s(e.side[1],esc(e.side[2]))}</svg>`:'';
 const topSvg=t?`<svg viewBox="0 0 300 192" role="img" aria-label="Tegning ovenfra: ${esc(e.title)}">${t(...(e.top.slice(1).map(esc)))}</svg>`:'';
 if(s&&t)return `<figure class="hy-fig" data-view="side"><div class="hy-views" role="group" aria-label="Velg tegning"><button type="button" class="hy-view" data-hy-view="side" aria-pressed="true">Fra siden</button><button type="button" class="hy-view" data-hy-view="top" aria-pressed="false">Ovenfra</button></div><div class="hy-pane hy-pane-side">${sideSvg}</div><div class="hy-pane hy-pane-top">${topSvg}</div><figcaption>Ikke i målestokk · mål fra ferdig gulv</figcaption></figure>`;
 return `<figure class="hy-fig" data-view="${s?'side':'top'}"><div class="hy-pane hy-pane-${s?'side':'top'}">${s?sideSvg:topSvg}</div><figcaption>${s?'Fra siden · mål fra ferdig gulv':'Ovenfra'} · ikke i målestokk</figcaption></figure>`;
}
function srcHTML(keys){return (keys||[]).map(k=>{const s=S[k];if(!s)return '';return s[0]?`<a href="${esc(s[0])}" target="_blank" rel="noopener noreferrer">${esc(s[1])} ↗</a>`:`<span>${esc(s[1])}</span>`;}).join('');}
function card(e){
 const kind=RULE.has(e.type)?'is-rule':e.type==='Anbefaling'?'is-advice':e.type==='Vanlig praksis'?'is-practice':'is-product';
 return `<article class="hy-card${e.hc?' is-hc':''}" id="hy-card-${esc(e.id)}"><div class="hy-tags"><span class="hy-cat">${esc(e.cat)}</span><span class="hy-type ${kind}">${esc(e.type)}</span>${e.hc?'<span class="hy-hc">HC</span>':''}</div>
 <h3>${esc(e.title)}</h3>${figs(e)}
 <p class="hy-value${/\d/.test(e.value)?'':' is-text'}">${esc(e.value)}<small>${esc(e.unit)}</small></p><p class="hy-scope">${esc(e.scope)}</p><p>${esc(e.text)}</p>
 ${e.why?`<details class="hy-why"><summary>Rørleggeren forklarer</summary><p>${esc(e.why)}</p>${(e.check||[]).length?`<ul class="hy-check">${e.check.map(c=>`<li>${esc(c)}</li>`).join('')}</ul>`:''}</details>`:''}
 <div class="hy-src">${srcHTML(e.src)}<small>Kontrollert ${CHECKED}</small></div></article>`;
}
function paint(box,q,cat){
 if(!box)return;const list=search(q,cat);
 if(!list.length){box.innerHTML='<p class="empty">Ingen oppslag passer. Prøv et annet ord eller en annen kategori.</p>';return;}
 box.innerHTML=CATS.map(c=>{const l=list.filter(e=>e.cat===c);return l.length?`<section class="hy-group"><h2 class="hy-group-title">${esc(c)} <span>${l.length}</span></h2><div class="hy-cards">${l.map(card).join('')}</div></section>`:'';}).join('');
}
function overgangerHTML(q){
 const t=terms(q||'');
 const groups=OV.map(g=>({...g,rows:g.rows.filter(r=>t.every(w=>norm(g.g+' '+r.join(' ')+' '+g.note).includes(w)))})).filter(g=>g.rows.length);
 if(!groups.length)return '<p class="empty">Ingen mål passer. Prøv for eksempel ½, 32 eller kobber.</p>';
 return groups.map(g=>{const two=g.rows.every(r=>!r[1]);return `<section class="hy-ov"><h3>${esc(g.g)}</h3><div class="hy-ov-scroll"><table class="hy-ov-table${two?' is-two':''}"><tbody>${g.rows.map(r=>`<tr><th scope="row">${esc(r[0])}</th>${two?'':`<td>${esc(r[1])}</td>`}<td>${esc(r[2])}</td></tr>`).join('')}</tbody></table></div><p class="hint">${esc(g.note)}</p></section>`;}).join('');
}

/* ---------- Knappen ved delene i varesøket ---------- */
const HC_RE=/\b(hc|handicap|funksjon|universell|tilgjengelig|forhøy|care|omsorg|nautic)/i;
function forPart(name){
 const n=String(name||'');if(!n)return [];
 const hits=D.filter(e=>e.parts&&new RegExp(e.parts,'i').test(n));
 if(!hits.length)return [];
 const hc=HC_RE.test(n);
 return hits.sort((a,b)=>hc?((b.hc?1:0)-(a.hc?1:0)):((a.hc?1:0)-(b.hc?1:0)));
}
let sheet=null;
function openSheet(name){
 const list=forPart(name);if(!list.length)return;
 if(!sheet){sheet=doc.createElement('dialog');sheet.className='hy-sheet';sheet.setAttribute('aria-labelledby','hy-sheet-title');doc.body.appendChild(sheet);
  sheet.addEventListener('click',e=>{if(e.target===sheet)sheet.close();});}
 const hc=HC_RE.test(name),nHc=list.filter(e=>e.hc).length;
 sheet.innerHTML=`<div class="hy-sheet-head"><div><p class="eyebrow">HØYDER OG REGLER</p><h2 id="hy-sheet-title">${esc(name)}</h2><p class="hint">${list.length} oppslag${nHc?` · ${nHc} for HC og universell utforming${hc?' vises først':''}`:''}</p></div><button class="btn sm" type="button" data-hy-close>Lukk</button></div><div class="hy-cards hy-sheet-cards">${list.map(card).join('')}</div><p class="guide-footnote">Kontroller prosjektkrav og produktets monteringsanvisning før utførelse.</p>`;
 try{sheet.showModal();}catch(e){sheet.setAttribute('open','');}
 const first=sheet.querySelector('[data-hy-close]');if(first)first.focus();
}
const ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V4M4 20h16"/><path d="M8 16V9M12 16V6M16 16v-4"/></svg>';
function decorate(){
 doc.querySelectorAll('.product-name:not([data-hy])').forEach(el=>{
  el.dataset.hy='1';
  const name=el.textContent.trim();const list=forPart(name);if(!list.length)return;
  const host=el.parentElement&&el.parentElement.querySelector('.remote-meta');
  const b=doc.createElement('button');b.type='button';b.className='hy-chip'+(HC_RE.test(name)&&list.some(e=>e.hc)?' is-hc':'');b.dataset.hyPart=name;
  b.innerHTML=`${ICON}<span>Høyder og regler</span>`;b.setAttribute('aria-label','Høyder og regler for '+name);
  (host||el).insertAdjacentElement(host?'beforeend':'afterend',b);
 });
}
let raf=0;
function queue(){if(raf)return;raf=requestAnimationFrame(()=>{raf=0;decorate();});}
function start(){decorate();const v=doc.getElementById('view')||doc.body;new MutationObserver(queue).observe(v,{childList:true,subtree:true});}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start,{once:true});else start();

doc.addEventListener('click',e=>{
 const t=e.target;if(!t.closest)return;
 const chip=t.closest('[data-hy-part]');if(chip){e.preventDefault();openSheet(chip.dataset.hyPart);return;}
 if(t.closest('[data-hy-close]')&&sheet){sheet.close();return;}
 const v=t.closest('[data-hy-view]');if(v){const f=v.closest('.hy-fig');if(!f)return;f.dataset.view=v.dataset.hyView;f.querySelectorAll('[data-hy-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===v)));}
});

root.RorkassaHoyder={CATS,data:D,search,paint,card,forPart,openSheet,overgangerHTML,count:()=>D.length,checked:CHECKED};
})(globalThis);
