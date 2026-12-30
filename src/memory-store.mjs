// Synthetic, single-process demonstration of an atomic conditional object store.
// No durable production storage, networking, or real identities.
export class MemoryStore{
 #objects=new Map(); #version=0;
 async get(key){const o=this.#objects.get(key);return o?{etag:o.etag,json:async()=>JSON.parse(o.value)}:null;}
 async head(key){return this.#objects.has(key)?{etag:this.#objects.get(key).etag}:null;}
 async put(key,value,options={}){
  const old=this.#objects.get(key),c=options.onlyIf||{};
  if(c.etagMatches!==undefined&&c.etagMatches!==old?.etag)return null;
  if(c.etagDoesNotMatch==='*'&&old)return null;
  const etag=String(++this.#version);this.#objects.set(key,{value,etag});return {etag};
 }
}
