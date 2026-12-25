// Det handskrivna innehållet i Italienversionen av Kluriga kartan: orden,
// landsdelarna, gåtor, ordmatte och gömda namn. Kartan, floderna,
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

// Italiens fem landsdelar enligt statistikmyndigheten Istat: Nord-ovest, Nord-est,
// Centro, Sud och Isole.
export const LANDSDELAR_IT = { NW: 'Nordvästra Italien', NE: 'Nordöstra Italien', C: 'Mellersta Italien', S: 'Södra Italien', I: 'Öarna' };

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

export const ITALIEN = {
  id: 'it',
  name: 'Italien',
  data: 'data/italien.json',
  store: ':italien',
  words: ORD_ITALIEN,
  parts: ['NW', 'NE', 'C', 'S', 'I'],
  partNames: LANDSDELAR_IT,
  // Namnen på kartan i facit, där de långa skulle täcka varandra.
  partShort: { NW: 'Nordväst', NE: 'Nordost', C: 'Mitten', S: 'Söder', I: 'Öarna' },
  // I Nordvästra Italien, men på Öarna.
  partIn: { I: 'på Öarna' },
  partOf: { NW: 'Nordvästra Italiens', NE: 'Nordöstra Italiens', C: 'Mellersta Italiens', S: 'Södra Italiens', I: 'Öarnas' },
  partFill: { NW: '#7fe3bd', NE: '#c3adff', C: '#ffd23f', S: '#ff9a8c', I: '#d9b38c' },
  // Landsdelar som visas i samma kartutsnitt. Var för sig är de för små: Öarna är bara två regioner.
  zones: { NW: 'N', NE: 'N', C: 'C', S: 'S', I: 'S' },
  typeTitles: {
    vatten: { title: 'Sjöar och floder' },
    orter: { title: 'Städer' },
  },
  topicTitles: { landskap: 'Regioner', alvar: 'Floder' },
  hub: {
    tagline: 'En mobil, ett helt sällskap och 20 regioner som har fått fnatt.',
    kort: 'Regioner, landsdelar, sjöar, floder och städer. Kort du missar kommer snart igen.',
    simplified: 'Regionernas gränser, floderna och sjöarna är förenklade, och de minsta öarna är borttagna.',
  },
  gator: GATOR_IT,
  ordmatte: ORDMATTE_IT,
  gomda: GOMDA_IT,
  monster: MONSTER,
  inland: INLAND_IT,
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
