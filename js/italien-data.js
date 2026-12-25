// Det handskrivna innehållet i Italienversionen av Kluriga kartan: orden,
// landsdelarna, gåtor, ordmatte, gömda namn och faktakort. Kartan, floderna,
// sjöarna och städerna ligger i data/italien.json (byggd med scripts/italien-karta.mjs).
// Spelet är på svenska även här, men handlar om Italien.
import { GATOR_ALLA, MONSTER } from './klur-data.js';

export const ORD_ITALIEN = {
  landskap: { one: 'region', a: 'en region', the: 'regionen', many: 'regioner', manyThe: 'regionerna', which: 'Vilken region', it: 'Vilken', marked: 'den markerade regionen', neighbors: 'grannregioner' },
  river: { one: 'flod', a: 'en flod', the: 'floden', many: 'floder', manyThe: 'floderna', which: 'Vilken flod', it: 'Vilken' },
  lake: { one: 'sjö', a: 'en sjö', the: 'sjön', many: 'sjöar', manyThe: 'sjöarna', which: 'Vilken sjö', it: 'Vilken' },
  part: { one: 'landsdel', a: 'en landsdel', the: 'landsdelen', many: 'landsdelar', manyThe: 'landsdelarna', which: 'Vilken landsdel', it: 'Vilken' },
  city: { one: 'stad', many: 'städer', manyThe: 'städerna', which: 'Vilken stad', it: 'Vilken' },
};

// Italiens tre landsdelar. Syditalien räknas här med de stora öarna.
export const LANDSDELAR_IT = { N: 'Norditalien', C: 'Mellersta Italien', S: 'Syditalien' };

// Regioner utan kust mot havet.
export const INLAND_IT = ['Aostadalen', 'Piemonte', 'Lombardiet', 'Trentino-Sydtyrolen', 'Umbrien'];

// Gåtor om Italien. Gåtorna som inte handlar om något land kommer med också.
export const GATOR_IT = [
  { l: 1, q: 'Vilken region har en liten fisk i namnet?', a: 'Sardinien', w: ['Sicilien', 'Ligurien', 'Apulien'], e: 'SARDINien. En sardin!' },
  { l: 1, q: 'Vilken region ligger i stövelns klack?', a: 'Apulien', w: ['Kalabrien', 'Kampanien', 'Ligurien'], e: 'Apulien är klacken. Kalabrien är tån.' },
  { l: 1, q: 'Vilken region ligger i stövelns tå?', a: 'Kalabrien', w: ['Apulien', 'Basilicata', 'Ligurien'], e: 'Kalabrien är tån, och den sparkar nästan på Sicilien.' },
  { l: 1, q: 'Vilken flod har bara två bokstäver?', a: 'Po', w: ['Arno', 'Reno', 'Adda'], e: 'PO. Italiens längsta flod har det kortaste namnet.' },
  { l: 1, q: 'Vilken region har en dal i namnet?', a: 'Aostadalen', w: ['Lombardiet', 'Toscana', 'Basilicata'], e: 'AostaDALEN.' },
  { l: 1, q: 'I vilken stad är gatorna av vatten, så att man åker båt i stället för buss?', a: 'Venedig', w: ['Rom', 'Milano', 'Neapel'], e: 'I Venedig är gatorna kanaler.' },
  { l: 1, q: 'I vilken region står ett torn som lutar?', a: 'Toscana', w: ['Lazio', 'Venetien', 'Umbrien'], e: 'Lutande tornet står i Pisa, i Toscana.' },
  { l: 2, q: 'Vilken region har en strid i namnet?', a: 'Kampanien', w: ['Kalabrien', 'Apulien', 'Ligurien'], e: 'KAMPanien. En kamp!' },
  { l: 2, q: 'Vilken region har ett väderstreck i namnet?', a: 'Trentino-Sydtyrolen', w: ['Friuli-Venezia Giulia', 'Emilia-Romagna', 'Aostadalen'], e: 'Trentino-SYDtyrolen.' },
  { l: 2, q: 'Vilken bokstav står två gånger i rad i ABRUZZO?', a: 'Z', w: ['R', 'O', 'B'], e: 'ABRU-ZZ-O.' },
  { l: 2, q: 'Vad har Sicilien och Sardinien som ingen annan region har?', a: 'De är öar', w: ['De ligger i norr', 'Floden Po', 'Gräns mot Frankrike'], e: 'Sicilien och Sardinien är Italiens två stora öar.' },
  { l: 2, q: 'En tupp står precis på gränsen mellan Toscana och Umbrien och värper ett ägg. Var hamnar ägget?', a: 'Ingenstans', w: ['I Toscana', 'I Umbrien', 'Mitt på gränsen'], e: 'Tuppar värper inga ägg. Det gör hönor.' },
  { l: 2, q: 'Hur många bokstäver har namnet på Italiens längsta flod?', a: '2', w: ['3', '4', '5'], e: 'Den heter Po.' },
  { l: 3, q: 'Vilken region har Italiens huvudstad gömd i namnet, fast huvudstaden ligger någon annanstans?', a: 'Emilia-Romagna', w: ['Lombardiet', 'Toscana', 'Venetien'], e: 'Emilia-ROMagna. Rom ligger i Lazio.' },
  { l: 3, q: 'Vilken flod i Italien heter som en stad i USA?', a: 'Reno', w: ['Po', 'Arno', 'Adda'], e: 'Reno heter både en flod i Italien och en stad i Nevada.' },
  { l: 3, q: 'Vilken region har flest I i namnet?', a: 'Friuli-Venezia Giulia', w: ['Sicilien', 'Basilicata', 'Piemonte'], e: 'FRIULI-VENEZIA GIULIA har fem I. Sicilien har tre.' },
  { l: 3, q: 'Ett eltåg kör från Rom norrut mot Milano. Det blåser från väster. Åt vilket håll blåser röken?', a: 'Det finns ingen rök', w: ['Österut', 'Västerut', 'Söderut'], e: 'Eltåg ryker inte.' },
  { l: 3, q: 'Jag börjar i bergen och slutar i havet. Jag har en mynning men kan inte äta, och en bädd men sover aldrig. Vad är jag?', a: 'En flod', w: ['En väg', 'En orm', 'En vandrare'], e: 'Floden har både mynning och bädd.' },
  { l: 4, q: 'Fem regioner sprang ett lopp. Lazio kom före Molise. Molise kom före Marche. Umbrien kom mellan Lazio och Molise. Toscana kom sist. Vem kom trea?', a: 'Molise', w: ['Umbrien', 'Marche', 'Lazio'], e: 'Lazio, Umbrien, Molise, Marche, Toscana.' },
  { l: 4, q: 'Vad är rätt: "Italiens näst största ö HETER Sicilien" eller "… ÄR Sicilien"?', a: 'Inget av dem', w: ['Heter Sicilien', 'Är Sicilien', 'Båda går bra'], e: 'Sicilien är störst. Näst störst är Sardinien.' },
  { l: 4, q: 'Hur många av regionerna har ett svenskt namn som slutar på -ien?', a: '8', w: ['5', '6', '10'], e: 'Ligurien, Venetien, Umbrien, Kampanien, Apulien, Kalabrien, Sicilien och Sardinien.' },
  ...GATOR_ALLA,
];

const SJON = ['Vatten med land runt om', 'SJÖN'];

// Ordmatte: varje del är antingen en ledtråd [ledtråd, ord] eller färdiga bokstäver.
export const ORDMATTE_IT = [
  { l: 1, a: 'Sardinien', p: [['Liten fisk som ligger i burk', 'SARDIN'], 'IEN'] },
  { l: 1, a: 'Aostadalen', p: ['AOSTA', ['Låg mark mellan berg', 'DALEN']] },
  { l: 1, a: 'Reno', p: [['Motsatsen till smutsig', 'REN'], 'O'] },
  { l: 1, a: 'Comosjön', p: ['COMO', SJON] },
  { l: 1, a: 'Gardasjön', p: ['GARDA', SJON] },
  { l: 1, a: 'Iseosjön', p: ['ISEO', SJON] },
  { l: 2, a: 'Kampanien', p: [['Strid', 'KAMP'], 'ANIEN'] },
  { l: 2, a: 'Kalabrien', p: [['Utan hår på huvudet', 'KAL'], 'ABRIEN'] },
  { l: 2, a: 'Venetien', p: [['Blodåra som går till hjärtat', 'VEN'], 'ETIEN'] },
  { l: 2, a: 'Molise', p: ['MOLI', ['Titta med ögonen', 'SE']] },
  { l: 2, a: 'Simeto', p: [['Röra sig i vatten', 'SIM'], 'ETO'] },
  { l: 2, a: 'Trentino-Sydtyrolen', p: ['TRENTINO', ['Motsatsen till norr', 'SYD'], 'TYROLEN'] },
  { l: 3, a: 'Emilia-Romagna', p: ['EMILIA', ['Italiens huvudstad', 'ROM'], 'AGNA'] },
  { l: 3, a: 'Lombardiet', p: [['Fågel som dyker efter fisk', 'LOM'], ['Skald som sjöng och spelade förr i tiden', 'BARD'], 'IET'] },
  { l: 3, a: 'Bolsenasjön', p: ['BOL', ['Den fäster muskeln vid benet', 'SENA'], SJON] },
  { l: 4, a: 'Trasimenosjön', p: [['Gamla kläder i bitar', 'TRAS'], 'I', ['Jag ville, ___ jag kunde inte', 'MEN'], 'O', SJON] },
];

// Meningar där ett namn från kartan gömmer sig i eller över ordgränserna.
export const GOMDA_IT = [
  { l: 1, s: 'Pia vet alltid svaret.', a: 'Piave' },
  { l: 1, s: 'Var nog med det!', a: 'Arno' },
  { l: 1, s: 'Hon har en ny hare, Nora heter den.', a: 'Reno' },
  { l: 2, s: 'Kan du ladda mobilen?', a: 'Adda' },
  { l: 2, s: 'Tant Ana rodde ut på sjön.', a: 'Tanaro' },
];

const ALPSJOARNA = ['Lago Maggiore', 'Comosjön', 'Iseosjön', 'Gardasjön'];

// Faktakorten i Pluggkort. part: svaret är en landsdel.
export const FAKTA_IT = [
  { id: 'regioner', q: 'Hur många regioner har Italien?', a: '20', w: ['12', '16', '25'], e: 'Italien har 20 regioner.' },
  { id: 'huvudstad', q: 'Vad heter Italiens huvudstad?', a: 'Rom', w: ['Milano', 'Neapel', 'Florens'], e: 'Huvudstaden är Rom, i regionen Lazio.' },
  { id: 'milano', q: 'I vilken landsdel ligger Milano?', part: 'N', e: 'Milano ligger i Lombardiet, i Norditalien.' },
  { id: 'neapel', q: 'I vilken landsdel ligger Neapel?', part: 'S', e: 'Neapel ligger i Kampanien, i Syditalien.' },
  { id: 'storst', q: 'Vilken är Italiens största region?', a: 'Sicilien', w: ['Lombardiet', 'Lazio', 'Toscana'], e: 'Sicilien är störst, strax före Piemonte och Sardinien.' },
  { id: 'minst', q: 'Vilken är Italiens minsta region?', a: 'Aostadalen', w: ['Molise', 'Ligurien', 'Umbrien'], e: 'Aostadalen, uppe bland Alperna, är den minsta regionen.' },
  { id: 'flest', q: 'I vilken region bor flest människor?', a: 'Lombardiet', w: ['Lazio', 'Kampanien', 'Sicilien'], e: 'Flest bor i Lombardiet, där Milano ligger.' },
  { id: 'langst', q: 'Vilken är Italiens längsta flod?', a: 'Po', w: ['Tibern', 'Arno', 'Adige'], e: 'Po rinner tvärs över Norditalien ut i Adriatiska havet.' },
  { id: 'storsta-sjon', q: 'Vilken är Italiens största sjö?', a: 'Gardasjön', w: ['Lago Maggiore', 'Comosjön', 'Trasimenosjön'], e: 'Gardasjön är störst.' },
  { id: 'rom-flod', q: 'Vilken flod rinner genom Rom?', a: 'Tibern', w: ['Po', 'Arno', 'Adige'], e: 'Tibern rinner genom Rom och ut i Tyrrenska havet.' },
  { id: 'florens-flod', q: 'Vilken flod rinner genom Florens?', a: 'Arno', w: ['Tibern', 'Po', 'Piave'], e: 'Arno rinner genom Florens och Pisa.' },
  { id: 'etna', q: 'Vad heter den stora vulkanen på Sicilien?', a: 'Etna', w: ['Vesuvius', 'Hekla', 'Fuji'], e: 'Etna är Europas högsta vulkan som fortfarande har utbrott.' },
  { id: 'vesuvius', q: 'Vilken vulkan ligger vid Neapel?', a: 'Vesuvius', w: ['Etna', 'Hekla', 'Fuji'], e: 'Vesuvius begravde staden Pompeji för snart 2000 år sedan.' },
  { id: 'grannar', q: 'Vilka länder gränsar till Italien på land?', a: 'Frankrike, Schweiz, Österrike och Slovenien', w: ['Frankrike, Spanien, Österrike och Kroatien', 'Schweiz, Tyskland, Österrike och Slovenien', 'Frankrike, Schweiz, Tyskland och Grekland'], e: 'Dessutom ligger San Marino och Vatikanstaten helt inne i Italien.' },
  { id: 'vatikan', q: 'Vilket land ligger mitt inne i Rom?', a: 'Vatikanstaten', w: ['San Marino', 'Monaco', 'Malta'], e: 'Vatikanstaten är världens minsta land.' },
  { id: 'san-marino', q: 'Vilket litet land ligger inne i Italien, mellan Emilia-Romagna och Marche?', a: 'San Marino', w: ['Monaco', 'Andorra', 'Liechtenstein'], e: 'San Marino är en av världens äldsta republiker.' },
  { id: 'adriatiska', q: 'Vilket hav ligger mellan Italien och Kroatien?', a: 'Adriatiska havet', w: ['Tyrrenska havet', 'Joniska havet', 'Liguriska havet'], e: 'Adriatiska havet ligger öster om Italien.' },
  { id: 'stovel', q: 'Vad liknar Italien på kartan?', a: 'En stövel', w: ['En vante', 'En fisk', 'En hatt'], e: 'En stövel som sparkar på en boll, Sicilien.' },
  { id: 'flagga', q: 'Vilka färger har Italiens flagga?', a: 'Grönt, vitt och rött', w: ['Blått, vitt och rött', 'Grönt, gult och rött', 'Rött och vitt'], e: 'Tre lodräta fält: grönt, vitt och rött.' },
];

export const ITALIEN = {
  id: 'it',
  name: 'Italien',
  data: 'data/italien.json',
  store: ':italien',
  words: ORD_ITALIEN,
  parts: ['N', 'C', 'S'],
  partNames: LANDSDELAR_IT,
  partOf: { N: 'Norditaliens', C: 'Mellersta Italiens', S: 'Syditaliens' },
  partFill: { N: '#7fe3bd', C: '#ffd23f', S: '#ff9a8c' },
  // Hörnen i Var ligger …? Allt som rimligen räknas dit är rätt svar.
  corners: [
    { id: 'nordvast', name: 'nordvästra Italien', ids: ['Aostadalen', 'Piemonte', 'Ligurien', 'Lombardiet'], e: 'Nordväst är uppe till vänster på kartan. Där ligger till exempel Piemonte och Aostadalen.' },
    { id: 'nordost', name: 'nordöstra Italien', ids: ['Trentino-Sydtyrolen', 'Venetien', 'Friuli-Venezia Giulia', 'Emilia-Romagna'], e: 'Nordost är uppe till höger på kartan. Där ligger till exempel Venetien, med staden Venedig.' },
    { id: 'sydost', name: 'sydöstra Italien', ids: ['Apulien', 'Basilicata', 'Kalabrien', 'Molise'], e: 'Sydost är nere till höger på kartan. Där ligger till exempel Apulien, stövelns klack.' },
  ],
  typeTitles: {
    vatten: { title: 'Sjöar och floder' },
    orter: { title: 'Städer' },
  },
  topicTitles: { landskap: 'Regioner', alvar: 'Floder', fakta: 'Fakta om Italien' },
  hub: {
    tagline: 'En mobil, ett helt sällskap och 20 regioner som har fått fnatt.',
    kort: 'Regioner, landsdelar, sjöar och floder. Kort du missar kommer snart igen.',
    simplified: 'Regionernas gränser, floderna och sjöarna är förenklade, och de minsta öarna är borttagna.',
  },
  gator: GATOR_IT,
  ordmatte: ORDMATTE_IT,
  gomda: GOMDA_IT,
  monster: MONSTER,
  inland: INLAND_IT,
  facts: FAKTA_IT,
  // Städerna ligger i kartdatan, eftersom deras plats räknas fram i samma projektion.
  cities: null,
  decoys: 'AEILNORST',
  mark: {
    test: (letters) => letters.endsWith('IEN'),
    yes: 'Mitt namn slutar på -ien.',
    no: 'Mitt namn slutar inte på -ien.',
    oddYes: (x) => `${x} slutar på -ien. Det gör inte de andra.`,
    oddNo: (x) => `${x} slutar inte på -ien, till skillnad från de andra.`,
  },
  // Många av floderna slutar på O, så att ingen blir udda fågel av en slump.
  riverMark: /O$/,
  waterRegions: [
    ['Po', 'Ticino', 'Adda', 'Tanaro', 'Adige', 'Piave'],
    ALPSJOARNA,
    // Reno är med här, så att det finns tre floder att välja mellan.
    ['Reno', 'Arno', 'Tibern', 'Trasimenosjön', 'Bolsenasjön', 'Braccianosjön'],
    ['Volturno', 'Ofanto', 'Simeto'],
  ],
  bigLakes: ['Gardasjön', 'Lago Maggiore', 'Comosjön', 'Trasimenosjön'],
  easyShapes: ['Sicilien', 'Sardinien', 'Apulien', 'Kalabrien', 'Toscana', 'Lombardiet', 'Piemonte', 'Emilia-Romagna'],
  lakeFacts: {
    Gardasjön: 'Gardasjön är Italiens största sjö.',
    'Lago Maggiore': 'Lago Maggiore betyder "den större sjön". Norra änden ligger i Schweiz.',
  },
  udda: {
    levels: [null, ['kind', 'island'], ['part', 'mark', 'group'], ['part', 'first', 'group', 'mark'], ['coast', 'border', 'first', 'length'], ['coast', 'border', 'mouth', 'length']],
    // Öarna jämförs med regioner som också slutar på -ien.
    islandRest: (o) => o.mark,
    first: ['A', 'T', 'L', 'S', 'P', 'B'],
    group: {
      rest: ALPSJOARNA,
      odd: ['Trasimenosjön', 'Bolsenasjön', 'Braccianosjön'],
      e: (x) => `${x} ligger inte vid Alperna i norr. Det gör de andra tre.`,
    },
    sea: /^(Adriatiska|Tyrrenska|Liguriska|Joniska)/,
  },
};
