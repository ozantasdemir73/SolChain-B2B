const fs=require('fs');const f=process.argv[2];let s=fs.readFileSync(f,'utf8');
const R=[
[String.raw`{k:/bahçe|dış mekân|dış mekan|mobilya|iskelet/i`,String.raw`{k:/bah\u00e7e|d\u0131\u015f mek\u00e2n|d\u0131\u015f mekan|mobilya|iskelet|garden|outdoor|furniture|frame/i`],
[String.raw`{k:/ambalaj|kap |kapak|kutu|gıda/i`,String.raw`{k:/ambalaj|kap |kapak|kutu|g\u0131da|packag|container|food/i`],
[String.raw`{k:/boya|kaplama|tekne|deniz|korozyon/i`,String.raw`{k:/boya|kaplama|tekne|deniz|korozyon|paint|coating|marine|boat|sea|corrosion/i`],
[String.raw`if(/plastik|hdpe|granül|polimer/.test(lc))q.cat='plastik';else if(/boya|kimya/.test(lc))q.cat='kimya';else if(/kumaş|tekstil/.test(lc))q.cat='tekstil';else if(/ un |buğday|unu/.test(' '+lc+' '))q.cat='gida';`,
 String.raw`if(/plastik|plastic|hdpe|gran\u00fcl|granule|polimer|polymer/.test(lc))q.cat='plastik';else if(/boya|kimya|paint|chemical/.test(lc))q.cat='kimya';else if(/kuma\u015f|tekstil|fabric|textile/.test(lc))q.cat='tekstil';else if(/ un |bu\u011fday|unu|flour|wheat/.test(' '+lc+' '))q.cat='gida';`],
[String.raw`if((m=lc.match(/(\d+)\s*gün\s*vade/))||(m=lc.match(/vade\S*\s*(\d+)/)))`,
 String.raw`if((m=lc.match(/(\d+)\s*g\u00fcn\s*vade/))||(m=lc.match(/vade\S*\s*(\d+)/))||(m=lc.match(/(\d+)[- ]?days?\s*(?:payment|term|credit)/))||(m=lc.match(/(?:payment term|terms?|credit)\D{0,12}(\d+)/)))`],
[String.raw`if(/peşin/.test(lc))q.vade=0;`,String.raw`if(/pe\u015fin|upfront|prepay|cash in advance/.test(lc))q.vade=0;`],
[String.raw`if((m=lc.match(/teslim\S*\s*(?:süre\S*\s*)?(\d+)\s*gün/))||(m=lc.match(/(\d+)\s*gün\s*içinde/)))`,
 String.raw`if((m=lc.match(/teslim\S*\s*(?:s\u00fcre\S*\s*)?(\d+)\s*g\u00fcn/))||(m=lc.match(/(\d+)\s*g\u00fcn\s*i\u00e7inde/))||(m=lc.match(/deliver\S*\s*(?:time\s*)?(?:in|within|of)?\s*(\d+)\s*days?/))||(m=lc.match(/within\s*(\d+)\s*days?/)))`],
[String.raw`var prio=/ucuz|maliyet|en uygun fiyat/.test(lc)?'maliyet':/kalite/.test(lc)?'kalite':'dengeli';`,
 String.raw`var prio=/ucuz|maliyet|en uygun fiyat|cheap|lowest cost|best price|lowest price/.test(lc)?'maliyet':/kalite|quality/.test(lc)?'kalite':'dengeli';`],
];
for(const [a,b] of R){const n=s.split(a).length-1;if(n!==1){console.log('MISS',n,a.slice(0,70));process.exit(1)}s=s.replace(a,()=>b)}
fs.writeFileSync(f,s);console.log('ok');
