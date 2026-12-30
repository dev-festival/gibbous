export const typefaces={
  sans:{family:'InterPrint',regular:'Inter-Regular.ttf',bold:'Inter-Bold.ttf'},
  gibbous:{family:'GibbousPrint',regular:'GibbousSans-Regular.ttf',bold:'GibbousSans-SemiBold.ttf'},
  script:{family:'SkyAtlasScriptPrint',regular:'SkyAtlasScript-Regular.ttf',bold:'SkyAtlasScript-Bold.ttf',script:true},
  serif:{family:'LibreBaskervillePrint',regular:'LibreBaskerville-Regular.ttf',bold:'LibreBaskerville-Bold.ttf'},
  mono:{family:'SpaceMonoPrint',regular:'SpaceMono-Regular.ttf',bold:'SpaceMono-Bold.ttf',mono:true}
};
export const defaultTypography={fontFamily:'sans',fontWeight:100,titleSize:100,titleAlign:'left',subtitleSize:100};

export function displayTypeface(typography=defaultTypography) {
  return typefaces[typography.fontFamily]??typefaces.sans;
}
export function bodyTypeface(typography=defaultTypography) {
  const face=displayTypeface(typography);
  return face.script?typefaces.sans:face;
}
export function printBodyTypeface(typography=defaultTypography) {
  return typography.fontFamily==='serif'?typefaces.sans:bodyTypeface(typography);
}
export function printStroke(base,typography=defaultTypography) {
  return base*typography.fontWeight/100;
}
