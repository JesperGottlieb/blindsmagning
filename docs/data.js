const alts=s=>String(s||'').split(/[\/,;&+]| og | eller /i).map(norm).filter(Boolean);
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9æø]/g,'');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CATS=[
 {k:'land',l:'Land',p:2},
 {k:'region',l:'Region/område',p:3},
 {k:'app',l:'Appellation/distrikt',p:5},
 {k:'drue',l:'Dominerende drue',p:8},
 {k:'drue2',l:'Yderligere druesort',p:2},
 {k:'aar',l:'Årgang',p:2},
 {k:'type',l:'Type-/kvalitetsbetegnelse',h:'Type (fx Riserva, Spätlese, Grand Cru)',p:2}
];
const P=Object.fromEntries(CATS.map(c=>[c.k,c.p])),NEAR=1;

// Lande og regioner: DM i Blindsmagnings oversigt (dmblindsmagning.dk). USA: kun de vigtigste vinstater.
const REG={
 'Frankrig':['Alsace','Bordeaux','Bourgogne','Champagne','Jura','Korsika','Languedoc-Roussillon','Loire','Lorraine','Provence','Rhône','Savoyen','Sydvestfrankrig'],
 'Italien':['Abruzzo','Basilicata','Calabria','Campania','Emilia-Romagna','Friuli-Venezia Giulia','Lazio','Liguria','Lombardia','Marche','Molise','Piemonte','Puglia','Sardegna','Sicilia','Toscana','Trentino-Alto Adige','Umbria',"Valle d'Aosta",'Veneto'],
 'Spanien':['Andalusien','Aragonien','Asturien','Balearerne','Baskerlandet','Cantabrien','Castilla-La Mancha','Castilla y León','Catalonien','Extremadura','Galicien','De Kanariske Øer','La Rioja','Madrid','Murcia','Navarra','Valencia'],
 'Portugal':['Minho','Transmontano','Duriense','Terras de Cister','Terras do Dão','Terras da Beira','Beira Atlântico','Lisboa','Tejo','Península de Setúbal','Alentejano','Algarve','Madeira','Açores'],
 'Tyskland':['Ahr','Baden','Franken','Hessische Bergstraße','Mittelrhein','Mosel','Nahe','Pfalz','Rheingau','Rheinhessen','Saale-Unstrut','Sachsen','Württemberg'],
 'Østrig':['Burgenland','Kärnten','Niederösterreich','Oberösterreich','Salzburg','Steiermark','Tirol','Vorarlberg','Wien'],
 'Ungarn':['Balaton','Balatonmelléki','Dunántúl','Duna-Tisza Közé','Felső-Magyarország','Zemplén'],
 'Grækenland':['De Joniske Øer','De Ægæiske Øer','Epirus','Kreta','Makedonien','Peloponnes','Thessalien'],
 'Slovenien':['Podravje','Posavje','Primorska'],
 'England':['Cornwall','East Sussex','West Sussex'],
 'USA':['Californien','Oregon','Washington','New York','Virginia','Texas','Idaho','Michigan'],
 'Canada':['British Columbia','Nova Scotia','Ontario','Quebec'],
 'Argentina':['Buenos Aires','Catamarca','Chubut','Cordoba','Cuyo','Entre Rios','Jujuy','La Rioja','Maipú','Mendoza','Neuquen','Patagonia','Rio Negro','Salta','San Juan','Tucuman'],
 'Chile':['Aconcagua','Atacama','Austral','Central Valley / Valle Central','Coquimbo','Sur'],
 'Sydafrika':['Breede River Valley','Cape South Coast','Coastal Region','Klein Karoo','Olifants River'],
 'Australien':['Australian Capital Territory','New South Wales','Northern Territory','Queensland','South Australia','Tasmania','Victoria','Western Australia'],
 'New Zealand':['Auckland','Canterbury','Gisborne',"Hawke's Bay",'Marlborough','Nelson','Northland','Otago','Wairarapa'],
 'Uruguay':['Central','Metropolitan','Northern','Northern Riverside','Oceanic','Southern Riverside']
};
const LANDE=Object.keys(REG);
const RED=['Aglianico','Barbera','Blaufränkisch / Lemberger / Kékfrankos','Cabernet Franc','Cabernet Sauvignon','Carignan / Cariñena / Mazuelo','Carménère','Cinsault','Corvina','Dolcetto','Gamay','Grenache / Garnacha / Cannonau','Malbec / Côt','Mencía','Merlot','Montepulciano','Mourvèdre / Monastrell / Mataro','Nebbiolo / Spanna','Nero d\'Avola','Petit Verdot','Pinot Noir / Spätburgunder / Pinot Nero','Pinotage','Primitivo / Zinfandel','Sangiovese','Syrah / Shiraz','Tannat','Tempranillo / Tinta Roriz / Tinto Fino','Touriga Nacional','Zweigelt'];
const WHITE=['Albariño / Alvarinho','Assyrtiko','Chardonnay','Chenin Blanc','Furmint','Garganega','Gewürztraminer','Glera','Godello','Grüner Veltliner','Macabeo / Viura','Marsanne','Melon de Bourgogne','Muscat / Moscato / Muskateller','Palomino','Pinot Blanc / Weissburgunder / Pinot Bianco','Pinot Gris / Pinot Grigio / Grauburgunder','Riesling','Roussanne','Sauvignon Blanc','Sémillon','Silvaner / Sylvaner','Torrontés','Trebbiano / Ugni Blanc','Verdejo','Vermentino / Rolle','Viognier'];
const SWEET=['Brut Nature','Extra Brut','Brut','Extra Dry','Sec','Demi-Sec','Doux'];
const TYPES={
 'Frankrig':['Premier Cru','Grand Cru','Grand Cru Classé','Cru Bourgeois','Vendanges Tardives','Sélection de Grains Nobles',...SWEET],
 'Italien':['Riserva','Superiore','Passito','Secco','Abboccato','Amabile','Dolce',...SWEET],
 'Spanien':['Joven','Crianza','Reserva','Gran Reserva','Fino','Manzanilla','Amontillado','Oloroso','Palo Cortado','Pedro Ximénez','Cream','Guarda','Guarda Superior','Paraje Calificado',...SWEET],
 'Portugal':['Reserva','Grande Reserva','Garrafeira','Ruby','Tawny','Colheita','LBV','Vintage','Sercial','Verdelho','Boal','Malvasia',...SWEET],
 'Tyskland':['Kabinett','Spätlese','Auslese','Beerenauslese','Trockenbeerenauslese','Eiswein','Trocken','Halbtrocken','Gutswein','Ortswein','Erste Lage','Grosses Gewächs',...SWEET],
 'Østrig':['Kabinett','Spätlese','Auslese','Beerenauslese','Ausbruch','Trockenbeerenauslese','Eiswein','Strohwein','Steinfeder','Federspiel','Smaragd','Reserve','Erste Lage','Trocken','Halbtrocken',...SWEET],
 'Ungarn':['Aszú','Eszencia','Szamorodni','Késői szüretelésű','Száraz','Édes'],
 'Grækenland':['Reserve','Grande Reserve'],
 'Canada':['Icewine','Late Harvest'],
 'USA':['Late Harvest']
};
const THIS_YEAR=new Date().getFullYear();
const YEARS=['NV',...Array.from({length:51},(_,i)=>String(THIS_YEAR-i))];
const OPTS=new Set([...LANDE,...Object.values(REG).flat(),...RED,...WHITE,...Object.values(TYPES).flat(),...YEARS]);
function opts(list,v){return list.map(o=>`<option ${o===v?'selected':''}>${esc(o)}</option>`).join('')}
function listFor(k,land){
  if(k==='land')return LANDE;
  if(k==='region')return REG[land]||null;
  if(k==='drue'||k==='drue2')return [...RED,...WHITE];
  if(k==='aar')return YEARS;
  if(k==='type')return TYPES[land]||(LANDE.includes(land)?SWEET:null);
  return null;
}
// p = deltagerindex eller 'k' for facit
export function field(c,o,p,w,openOther){
  const lab=p==='me'&&c.h?c.h:c.l,v=o[c.k]||'',land=o.land||'',id=`f-${w}-${p}-${c.k}`,tag=`data-p="${p}" data-f="${c.k}"`;
  const list=c.k==='app'?null:listFor(c.k,land);
  if(!land&&(c.k==='region'||c.k==='type'))return `<label>${lab}<select id="${id}" disabled><option>Vælg land først</option></select></label>`;
  if(!list){
    const ph=c.k==='app'?'Skriv appellation':c.k==='region'&&!land?'Vælg land først':'Skriv selv';
    return `<label>${lab}<input id="${id}" ${tag} value="${esc(v)}" placeholder="${ph}" autocomplete="off"></label>`;
  }
  // Druer: søgefelt kombineret med drop-down. Listen under feltet tegnes af app.js (combo).
  if(c.k==='drue'||c.k==='drue2')return `<label>${lab}<span class="combo"><input id="${id}" ${tag} data-combo="1" value="${esc(v)}" placeholder="Søg eller vælg drue" autocomplete="off" autocapitalize="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-l"><span class="comboarr" aria-hidden="true">▾</span><ul id="${id}-l" class="combol" role="listbox" hidden></ul></span></label>`;
  const other=(v&&!list.includes(v))||openOther.has(`${p}-${c.k}`);
  let o2=c.k==='drue'||c.k==='drue2'?`<optgroup label="Røde">${opts(RED,v)}</optgroup><optgroup label="Hvide">${opts(WHITE,v)}</optgroup>`:opts(list,v);
  return `<label>${lab}<select id="${id}" ${tag}><option value="">– vælg –</option>${o2}<option value="__o" ${other?'selected':''}>Andet …</option></select>
  ${other?`<input id="${id}-o" ${tag} data-o="1" value="${esc(v)}" placeholder="${c.k==='aar'?'fx 10-års':'Skriv selv'}" autocomplete="off">`:''}</label>`;
}

// Automatisk point: 2 = helt rigtigt, 1 = naboårgang, 0 = forkert
export function autoLevel(k,g,key){
  const gv=String(g[k]||'').trim(),kv=String(key[k]||'').trim();
  if(!gv||!kv)return 0;
  if(k==='aar'){
    const a=+gv,b=+kv;
    if(!isNaN(a)&&!isNaN(b))return a===b?2:Math.abs(a-b)===1?1:0;
  }
  const ka=alts(kv),ga=OPTS.has(gv)||k==='drue2'?alts(gv):[norm(gv)];
  return ka.some(x=>ga.includes(x))?2:0;
}
export function lvlPts(k,l){return l===2?P[k]:l===1&&k==='aar'?NEAR:0}
export {CATS,P,NEAR,esc,norm,alts,REG,LANDE,RED,WHITE,SWEET,TYPES,YEARS,OPTS,opts,listFor};
