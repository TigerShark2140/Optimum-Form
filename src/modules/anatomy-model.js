export function getAnatomyModelSex() {
  const configured=globalThis.document?.documentElement?.dataset?.anatomySex;
  return configured==="female"?"female":"male";
}
export function getAnatomyModelUrl() {
  const sex=getAnatomyModelSex();
  return new URL("../../assets/anatomy/anatomy-"+sex+".glb",import.meta.url).href;
}
