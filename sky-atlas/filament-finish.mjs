export const filamentFinishes={
  satin:{label:'Basic / satin',roughness:.58,metalness:0,clearcoat:.08,clearcoatRoughness:.55,envMapIntensity:.12},
  matte:{label:'Matte',roughness:.94,metalness:0,clearcoat:0,clearcoatRoughness:.9,envMapIntensity:.06},
  silk:{label:'Silk',roughness:.28,metalness:.26,clearcoat:.38,clearcoatRoughness:.25,envMapIntensity:.48},
  translucent:{label:'Translucent',roughness:.28,metalness:0,clearcoat:.28,clearcoatRoughness:.22,envMapIntensity:.4},
  gloss:{label:'Glossy',roughness:.18,metalness:0,clearcoat:.65,clearcoatRoughness:.18,envMapIntensity:.42},
  metallic:{label:'Metallic',roughness:.34,metalness:.55,clearcoat:.2,clearcoatRoughness:.3,envMapIntensity:.48}
};

// Finish families are visual approximations, not calibrated measurements of
// individual spools. An explicitly selected finish takes precedence.
export function filamentFinish(filament) {
  if(filament?.finish && Object.hasOwn(filamentFinishes,filament.finish))return filament.finish;
  const material=filament?.material??'';
  if(/matte|wood|\b(?:CF|GF)\b|aero/i.test(material))return 'matte';
  if(/silk/i.test(material))return 'silk';
  if(/metal/i.test(material))return 'metallic';
  if(/translucent/i.test(material))return 'translucent';
  if(/gloss/i.test(material))return 'gloss';
  return 'satin';
}
export function finishLabel(filament) {
  return filamentFinishes[filamentFinish(filament)].label;
}
