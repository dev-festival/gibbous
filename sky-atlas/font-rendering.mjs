import {displayTypeface,bodyTypeface,printBodyTypeface} from './typography.mjs';

const cache=new Map();
function selectedFaces(typography) {
  return [...new Set([displayTypeface(typography),bodyTypeface(typography)])];
}
function fontData(file) {
  if(!cache.has(file)){
    const promise=fetch('/fonts/'+file).then(async response=>{
      if(!response.ok)throw Error('Unable to load '+file);
      const bytes=new Uint8Array(await response.arrayBuffer());
      let binary='';
      for(let i=0;i<bytes.length;i+=16384)
        binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
      return btoa(binary);
    });
    cache.set(file,promise);
    promise.catch(()=>{if(cache.get(file)===promise)cache.delete(file);});
  }
  return cache.get(file);
}

export async function loadTypography(typography) {
  // The back mark keeps its own lettering when the chart typeface changes.
  const faces=new Set([...selectedFaces(typography),bodyTypeface()]);
  await Promise.all([...faces].flatMap(face=>[
    document.fonts.load('400 16px '+face.family),
    document.fonts.load('700 16px '+face.family)
  ]));
}

// A standalone SVG image cannot load external font resources. Embed each
// face used by the raised artwork before rasterizing its contours.
export async function embeddedFontCSS(typography) {
  const faces=new Set([displayTypeface(typography),printBodyTypeface(typography)]);
  const entries=[...faces].flatMap(face=>[
    [face.family,400,face.regular],[face.family,700,face.bold]
  ]);
  const rules=await Promise.all(entries.map(async([family,weight,file])=>
    '@font-face{font-family:'+family+';font-weight:'+weight+';src:url(data:font/ttf;base64,'+await fontData(file)+') format("truetype");}'
  ));
  return rules.join(' ');
}

export async function registerPdfFonts(doc,typography) {
  await loadTypography(typography);
  for(const face of selectedFaces(typography)){
    for(const [style,file] of [['normal',face.regular],['bold',face.bold]]){
      doc.addFileToVFS(file,await fontData(file));
      doc.addFont(file,face.family,style);
    }
  }
}
