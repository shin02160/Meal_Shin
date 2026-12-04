// Pure identity helper shared by browser projections and server adapters.
export const canonicalId=(id:string)=>id.replaceAll('-','').toLowerCase();
