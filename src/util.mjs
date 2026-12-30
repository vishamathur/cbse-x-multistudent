export function fail(message,status=400){throw Object.assign(new Error(message),{status});}
export const clean=(value,max=250)=>typeof value==='string'?value.trim().slice(0,max):'';
export const json=(value,status=200)=>Response.json(value,{status});
