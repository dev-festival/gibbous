export const defaultPalette={body:'#313C38',chart:'#F3EBD5',map:'#78A69B'};

export function partKeys(parts) {
  return parts.length===2?['body','chart']:['body','map','chart'];
}
export function partColors(parts,palette=defaultPalette) {
  return partKeys(parts).map(key=>palette[key]);
}
