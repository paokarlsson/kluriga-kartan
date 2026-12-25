// Det handskrivna innehållet i USA-versionen av Kluriga kartan: orden,
// regionerna, gåtor, ordmatte, gömda namn och faktakort. Kartan, floderna,
// sjöarna och städerna ligger i data/usa.json (byggd med scripts/usa-karta.mjs).
// Spelet är på svenska även här, men handlar om USA.
import { GATOR_ALLA, MONSTER } from './klur-data.js';

export const ORD_USA = {
  landskap: { one: 'delstat', a: 'en delstat', the: 'delstaten', many: 'delstater', manyThe: 'delstaterna', which: 'Vilken delstat', it: 'Vilken', marked: 'den markerade delstaten', neighbors: 'grannstater' },
  river: { one: 'flod', a: 'en flod', the: 'floden', many: 'floder', manyThe: 'floderna', which: 'Vilken flod', it: 'Vilken' },
  lake: { one: 'sjö', a: 'en sjö', the: 'sjön', many: 'sjöar', manyThe: 'sjöarna', which: 'Vilken sjö', it: 'Vilken' },
  part: { one: 'region', a: 'en region', the: 'regionen', many: 'regioner', manyThe: 'regionerna', which: 'Vilken region', it: 'Vilken' },
  city: { one: 'stad', many: 'städer', manyThe: 'städerna', which: 'Vilken stad', it: 'Vilken' },
};

// USA:s fyra regioner, som folkräkningen delar in landet.
export const REGIONER = { NE: 'Nordöstra USA', MW: 'Mellanvästern', S: 'Södra USA', W: 'Västra USA' };

// Delstater utan kust mot havet. De Stora sjöarna räknas inte som hav.
export const INLAND_USA = [
  'Arizona', 'Arkansas', 'Colorado', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Michigan', 'Minnesota', 'Missouri', 'Montana', 'Nebraska',
  'Nevada', 'New Mexico', 'North Dakota', 'Ohio', 'Oklahoma', 'Pennsylvania', 'South Dakota', 'Tennessee', 'Utah', 'Vermont', 'West Virginia', 'Wisconsin', 'Wyoming',
];

// Gåtor om USA. Gåtorna som inte handlar om något land kommer med också.
export const GATOR_USA = [
  { l: 1, q: 'Vilken delstat glömmer aldrig något?', a: 'Minnesota', w: ['Montana', 'Michigan', 'Missouri'], e: 'MINNEsota. Ett minne!' },
  { l: 1, q: 'Vilken delstat säger alltid OK?', a: 'Oklahoma', w: ['Ohio', 'Oregon', 'Alabama'], e: 'OKlahoma.' },
  { l: 1, q: 'Vilken delstat är BRA mitt i namnet?', a: 'Nebraska', w: ['Nevada', 'Alaska', 'Kansas'], e: 'NeBRAska.' },
  { l: 1, q: 'I vilken delstat kan man RIDA, om man får tro namnet?', a: 'Florida', w: ['Georgia', 'Texas', 'Arizona'], e: 'FloRIDA.' },
  { l: 1, q: 'Vilken delstat har Emils lillasyster i början av namnet?', a: 'Idaho', w: ['Iowa', 'Indiana', 'Utah'], e: 'IDAho. Ida i Lönneberga.' },
  { l: 1, q: 'Vilken delstat är en grupp öar mitt i Stilla havet?', a: 'Hawaii', w: ['Alaska', 'Florida', 'Maine'], e: 'Hawaii består av flera öar långt ute i Stilla havet.' },
  { l: 1, q: 'Vilken delstat vill alltid gå UT?', a: 'Utah', w: ['Ohio', 'Iowa', 'Texas'], e: 'UTah.' },
  { l: 2, q: 'En tupp står precis på gränsen mellan Kansas och Missouri och värper ett ägg. Var hamnar ägget?', a: 'Ingenstans', w: ['I Kansas', 'I Missouri', 'Mitt på gränsen'], e: 'Tuppar värper inga ägg. Det gör hönor.' },
  { l: 2, q: 'Vilken bokstav står precis i mitten av TEXAS?', a: 'X', w: ['E', 'A', 'T'], e: 'T-E-X-A-S. Två bokstäver på var sida om X.' },
  { l: 2, q: 'Vilken delstat slutar på -land, precis som Småland och Gotland?', a: 'Maryland', w: ['Montana', 'Indiana', 'Kansas'], e: 'MaryLAND.' },
  { l: 2, q: 'Vilken delstat har ett flygbolag i slutet av namnet?', a: 'Kansas', w: ['Texas', 'Iowa', 'Alaska'], e: 'KanSAS. SAS är ett flygbolag.' },
  { l: 2, q: 'Vilken delstat börjar med något man kan skriva på?', a: 'Arkansas', w: ['Alabama', 'Arizona', 'Alaska'], e: 'ARKansas. Ett ark papper.' },
  { l: 2, q: 'Vilken delstat är gjord av metall, om man får tro namnet?', a: 'Tennessee', w: ['Texas', 'Vermont', 'Kentucky'], e: 'TENNessee. Tenn är en metall.' },
  { l: 2, q: 'Vad har Michigan, Minnesota och Michigansjön först, men Texas inte alls?', a: 'Bokstaven M', w: ['Vatten', 'Snö', 'Bokstaven N'], e: 'Alla tre börjar på M. I Texas finns inget M.' },
  { l: 2, q: 'Vilken delstat väger mest, om man tittar på slutet av namnet?', a: 'Washington', w: ['Wyoming', 'Wisconsin', 'Virginia'], e: 'WashingTON. Ett ton.' },
  { l: 3, q: 'Ett eltåg kör från Texas norrut mot Kanada. Det blåser från väster. Åt vilket håll blåser röken?', a: 'Det finns ingen rök', w: ['Österut', 'Västerut', 'Söderut'], e: 'Eltåg ryker inte.' },
  { l: 3, q: 'Jag börjar i bergen och slutar i havet. Jag har en mynning men kan inte äta, och en bädd men sover aldrig. Vad är jag?', a: 'En flod', w: ['En väg', 'En orm', 'En vandrare'], e: 'Floden har både mynning och bädd.' },
  { l: 3, q: 'Vad finns i OHIO men aldrig i IOWA?', a: 'Bokstaven H', w: ['Bokstaven O', 'Bokstaven I', 'Bokstaven W'], e: 'O-H-I-O. I IOWA finns inget H.' },
  { l: 3, q: 'Vilken delstat har flest I i namnet?', a: 'Mississippi', w: ['Illinois', 'Virginia', 'Indiana'], e: 'MISSISSIPPI har fyra I. Illinois och Virginia har tre.' },
  { l: 3, q: 'Vilken delstat börjar med DEL, fast alla är delstater?', a: 'Delaware', w: ['Maryland', 'Kentucky', 'Georgia'], e: 'DELaware.' },
  { l: 4, q: 'Fem delstater sprang ett lopp. Texas kom före Ohio. Ohio kom före Maine. Utah kom mellan Texas och Ohio. Iowa kom sist. Vem kom trea?', a: 'Ohio', w: ['Utah', 'Maine', 'Texas'], e: 'Texas, Utah, Ohio, Maine, Iowa.' },
  { l: 4, q: 'Vad är rätt: "USA:s näst största delstat HETER Alaska" eller "… ÄR Alaska"?', a: 'Inget av dem', w: ['Heter Alaska', 'Är Alaska', 'Båda går bra'], e: 'Alaska är störst. Näst störst är Texas.' },
  { l: 4, q: 'Hur många delstater har bara fyra bokstäver i namnet?', a: '3', w: ['1', '2', '5'], e: 'Ohio, Iowa och Utah.' },
  ...GATOR_ALLA,
];

// Ordmatte: varje del är antingen en ledtråd [ledtråd, ord] eller färdiga bokstäver.
export const ORDMATTE_USA = [
  { l: 1, a: 'Minnesota', p: [['Det man kommer ihåg', 'MINNE'], 'SOTA'] },
  { l: 1, a: 'Nebraska', p: ['NE', ['Motsatsen till dålig', 'BRA'], 'SKA'] },
  { l: 1, a: 'Oklahoma', p: [['Det säger man när något går bra', 'OK'], 'LAHOMA'] },
  { l: 1, a: 'Florida', p: ['FLO', ['Sitta på en häst och åka', 'RIDA']] },
  { l: 1, a: 'Idaho', p: [['Emils lillasyster i Lönneberga', 'IDA'], 'HO'] },
  { l: 1, a: 'Utah', p: [['Motsatsen till in', 'UT'], 'AH'] },
  { l: 1, a: 'Övre sjön', p: [['Motsatsen till nedre', 'ÖVRE'], ['Vatten med land runt om', 'SJÖN']] },
  { l: 2, a: 'Stora Saltsjön', p: [['Motsatsen till lilla', 'STORA'], ['Det strör man på maten', 'SALT'], 'SJÖN'] },
  { l: 2, a: 'Kansas', p: [['Klarar av', 'KAN'], ['Skandinaviskt flygbolag', 'SAS']] },
  { l: 2, a: 'Arkansas', p: [['Ett papper', 'ARK'], 'ANSAS'] },
  { l: 2, a: 'Tennessee', p: [['Metallen i tennsoldater', 'TENN'], 'ESSEE'] },
  { l: 2, a: 'Washington', p: ['WASHING', ['Tusen kilo', 'TON']] },
  { l: 2, a: 'Maryland', p: [['Maria på engelska', 'MARY'], 'LAND'] },
  { l: 2, a: 'Delaware', p: [['En bit av något', 'DEL'], 'AWARE'] },
  { l: 2, a: 'Ohio', p: ['O', ['Hej på engelska', 'HI'], 'O'] },
  { l: 2, a: 'New York', p: [['Ny på engelska', 'NEW'], 'YORK'] },
  { l: 2, a: 'Nevada', p: ['NE', ['Frågeord: ___ heter du?', 'VAD'], 'A'] },
  { l: 3, a: 'Georgia', p: [['Pojknamn, prins ___ i Storbritannien', 'GEORG'], 'IA'] },
  { l: 3, a: 'Indiana', p: [['Motsatsen till ut', 'IN'], ['Flicknamn: prinsessan ___ i England', 'DIANA']] },
  { l: 3, a: 'Colorado', p: ['COLO', ['Stolar på en rak linje', 'RAD'], 'O'] },
  { l: 3, a: 'North Dakota', p: [['Norr på engelska', 'NORTH'], 'DAKOTA'] },
  { l: 3, a: 'South Dakota', p: [['Söder på engelska', 'SOUTH'], 'DAKOTA'] },
  { l: 3, a: 'Snake River', p: [['Orm på engelska', 'SNAKE'], ['Flod på engelska', 'RIVER']] },
  { l: 3, a: 'Red River', p: [['Röd på engelska', 'RED'], ['Flod på engelska', 'RIVER']] },
  { l: 4, a: 'Kalifornien', p: [['Utan hår på huvudet', 'KAL'], 'I', ['Från urgamla tider', 'FORN'], 'IEN'] },
  { l: 4, a: 'Pennsylvania', p: [['Den skriver man med, utan A', 'PENN'], 'SYLVANIA'] },
  { l: 4, a: 'West Virginia', p: [['Väster på engelska', 'WEST'], 'VIRGINIA'] },
  { l: 5, a: 'Massachusetts', p: [['En stor mängd', 'MASSA'], 'CHUSETTS'] },
];

// Meningar där ett namn från kartan gömmer sig över ordgränserna.
export const GOMDA_USA = [
  { l: 1, s: 'Vi går ut, ahornlöven faller.', a: 'Utah' },
  { l: 1, s: 'Ida hoppade högst av alla.', a: 'Idaho' },
  { l: 2, s: 'Hon har en mamma i Nepal.', a: 'Maine' },
  { l: 2, s: 'Vem kan Sasha ringa i kväll?', a: 'Kansas' },
  { l: 2, s: 'Flo, rida inte så fort!', a: 'Florida' },
  { l: 2, s: 'Till gala ska alla klä upp sig.', a: 'Alaska' },
  { l: 2, s: 'Ta ett ex, Asta, det finns fler.', a: 'Texas' },
  { l: 3, s: 'Anne, vad arg du ser ut!', a: 'Nevada' },
];

const STORA_SJOARNA = ['Övre sjön', 'Michigansjön', 'Huronsjön', 'Eriesjön', 'Ontariosjön'];

// Faktakorten i Pluggkort. part: svaret är en region.
export const FAKTA_USA = [
  { id: 'delstater', q: 'Hur många delstater har USA?', a: '50', w: ['13', '48', '52'], e: 'USA har 50 delstater.' },
  { id: 'huvudstad', q: 'Vad heter USA:s huvudstad?', a: 'Washington, D.C.', w: ['New York City', 'Los Angeles', 'Chicago'], e: 'Huvudstaden heter Washington, D.C. Den ligger inte i någon delstat, utan i ett eget distrikt.' },
  { id: 'regioner', q: 'I hur många regioner brukar man dela in USA?', a: '4', w: ['2', '3', '6'], e: 'Fyra regioner: Nordöstra USA, Mellanvästern, Södra USA och Västra USA.' },
  { id: 'nordost', q: 'Vilken region ligger längst i nordost?', part: 'NE', e: 'Nordöstra USA, med bland annat New York och Boston.' },
  { id: 'chicago', q: 'I vilken region ligger Chicago?', part: 'MW', e: 'Chicago ligger i Illinois, i Mellanvästern.' },
  { id: 'storst', q: 'Vilken är USA:s största delstat?', a: 'Alaska', w: ['Texas', 'Kalifornien', 'Montana'], e: 'Alaska är störst, mer än dubbelt så stor som Texas.' },
  { id: 'minst', q: 'Vilken är USA:s minsta delstat?', a: 'Rhode Island', w: ['Delaware', 'Connecticut', 'Hawaii'], e: 'Rhode Island är den minsta delstaten.' },
  { id: 'flest', q: 'I vilken delstat bor flest människor?', a: 'Kalifornien', w: ['Texas', 'Florida', 'New York'], e: 'Flest människor bor i Kalifornien.' },
  { id: 'langst', q: 'Vilken är USA:s längsta flod?', a: 'Missourifloden', w: ['Mississippifloden', 'Coloradofloden', 'Rio Grande'], e: 'Missourifloden är lite längre än Mississippifloden, som den rinner ut i.' },
  { id: 'stora-sjoarna', q: 'Hur många är de Stora sjöarna?', a: '5', w: ['3', '4', '7'], e: 'Övre sjön, Michigansjön, Huronsjön, Eriesjön och Ontariosjön.' },
  { id: 'storsta-sjon', q: 'Vilken är störst av de Stora sjöarna?', a: 'Övre sjön', w: ['Michigansjön', 'Eriesjön', 'Ontariosjön'], e: 'Övre sjön är störst, och en av världens största sjöar.' },
  { id: 'grannar', q: 'Vilka länder gränsar till USA på land?', a: 'Kanada och Mexiko', w: ['Kanada och Kuba', 'Mexiko och Brasilien', 'Kanada och Ryssland'], e: 'Kanada i norr och Mexiko i söder.' },
  { id: 'alaska', q: 'Vilket land har Alaska landgräns mot?', a: 'Kanada', w: ['Ryssland', 'Mexiko', 'Grönland'], e: 'Alaska gränsar till Kanada. Ryssland ligger på andra sidan Berings sund.' },
  { id: 'hawaii', q: 'Var ligger Hawaii?', a: 'Mitt i Stilla havet', w: ['I Mexikanska golfen', 'I Atlanten', 'Vid Kanadas kust'], e: 'Hawaii är en grupp öar mitt i Stilla havet.' },
  { id: 'hav', q: 'Vilket hav ligger vid USA:s västkust?', a: 'Stilla havet', w: ['Atlanten', 'Indiska oceanen', 'Mexikanska golfen'], e: 'Stilla havet ligger i väster och Atlanten i öster.' },
  { id: 'stjarnor', q: 'Hur många stjärnor har USA:s flagga?', a: '50', w: ['13', '48', '52'], e: 'En stjärna för varje delstat.' },
  { id: 'ranter', q: 'Hur många ränder har USA:s flagga?', a: '13', w: ['10', '12', '50'], e: 'Tretton ränder, en för var och en av de första delstaterna.' },
];

export const USA = {
  id: 'us',
  name: 'USA',
  data: 'data/usa.json',
  store: ':usa',
  words: ORD_USA,
  parts: ['NE', 'MW', 'S', 'W'],
  partNames: REGIONER,
  partOf: { NE: 'Nordöstra USA:s', MW: 'Mellanvästerns', S: 'Södra USA:s', W: 'Västra USA:s' },
  partFill: { NE: '#ffd23f', MW: '#7fe3bd', S: '#ff9a8c', W: '#c3adff' },
  // Hörnen i Var ligger …? Allt som rimligen räknas dit är rätt svar.
  corners: [
    { id: 'nordvast', name: 'nordvästra USA', ids: ['Washington', 'Oregon', 'Idaho', 'Montana', 'Wyoming'], e: 'Nordväst är uppe till vänster på kartan. Där ligger till exempel Washington och Oregon.' },
    { id: 'sydvast', name: 'sydvästra USA', ids: ['Arizona', 'New Mexico', 'Nevada', 'Utah', 'Kalifornien', 'Colorado', 'Texas', 'Oklahoma'], e: 'Sydväst är nere till vänster på kartan. Där ligger till exempel Arizona och New Mexico.' },
    { id: 'sydost', name: 'sydöstra USA', ids: ['Florida', 'Georgia', 'South Carolina', 'North Carolina', 'Alabama', 'Mississippi', 'Tennessee', 'Virginia', 'Louisiana', 'Arkansas', 'Kentucky', 'West Virginia'], e: 'Sydost är nere till höger på kartan. Där ligger till exempel Florida och Georgia.' },
  ],
  typeTitles: {
    vatten: { title: 'Sjöar och floder' },
    landsdelar: { title: 'Regioner' },
    orter: { title: 'Städer' },
  },
  topicTitles: { landskap: 'Delstater', landsdelar: 'Regioner', alvar: 'Floder', fakta: 'Fakta om USA' },
  hub: {
    tagline: 'En mobil, ett helt sällskap och 50 delstater som har fått fnatt.',
    kort: 'Delstater, regioner, sjöar och floder. Kort du missar kommer snart igen.',
    simplified: 'Delstaternas gränser, floderna och sjöarna är förenklade. Alaska är förminskad, och den och Hawaii ligger i egna rutor.',
  },
  gator: GATOR_USA,
  ordmatte: ORDMATTE_USA,
  gomda: GOMDA_USA,
  monster: MONSTER,
  inland: INLAND_USA,
  facts: FAKTA_USA,
  // Städerna ligger i kartdatan, eftersom deras plats räknas fram i samma projektion.
  cities: null,
  decoys: 'AEILNORST',
  mark: {
    test: (letters, id) => id.includes(' '),
    yes: 'Mitt namn har två ord.',
    no: 'Mitt namn är ett enda ord.',
    oddYes: (x) => `${x} har två ord i namnet. Det har inte de andra.`,
    oddNo: (x) => `${x} har bara ett ord i namnet, till skillnad från de andra.`,
  },
  riverMark: /FLODEN$/,
  waterRegions: [
    ['Columbiafloden', 'Snake River', 'Coloradofloden', 'Rio Grande', 'Stora Saltsjön'],
    ['Missourifloden', 'Mississippifloden', 'Arkansasfloden', 'Red River', 'Okeechobeesjön'],
    [...STORA_SJOARNA, 'Champlainsjön', 'Hudsonfloden', 'Ohiofloden', 'Tennesseefloden'],
    // Yukonfloden ligger i Alaskas ruta, så där visas hela kartan.
    { ids: ['Yukonfloden'], view: true },
  ],
  // Sjöarna ligger utspridda, så man trycker på dem på hela kartan utom Alaska och Hawaii.
  lakeTap: () => ({ main: true }),
  bigLakes: [...STORA_SJOARNA, 'Stora Saltsjön'],
  easyShapes: ['Texas', 'Kalifornien', 'Florida', 'Alaska', 'Michigan', 'Hawaii', 'Oklahoma', 'Idaho', 'Louisiana', 'Maine', 'Utah', 'Nevada'],
  lakeFacts: {
    'Övre sjön': 'Övre sjön är störst av de Stora sjöarna, och en av världens största sjöar.',
    Michigansjön: 'Michigansjön är den största sjön som ligger helt i USA.',
  },
  udda: {
    levels: [null, ['kind', 'island'], ['part', 'mark', 'group'], ['part', 'first', 'group', 'mark'], ['coast', 'border', 'first', 'length'], ['coast', 'border', 'mouth', 'length']],
    islandRest: (o) => !o.inset,
    first: ['N', 'M', 'A', 'I', 'W', 'O', 'C'],
    group: {
      rest: STORA_SJOARNA,
      odd: ['Stora Saltsjön', 'Okeechobeesjön', 'Champlainsjön'],
      e: (x) => `${x} är inte en av de Stora sjöarna. Det är de andra tre.`,
    },
    sea: /^(Berings|Stilla|Atlanten|Mexikanska|Kaliforniaviken)/,
  },
};
