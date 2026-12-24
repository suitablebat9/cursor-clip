import { resolve, sep } from 'node:path';
const root=resolve(import.meta.dir,'dist');
Bun.serve({hostname:'127.0.0.1',port:4318,async fetch(request){
 try{
  const url=new URL(request.url);
  let pathname=decodeURIComponent(url.pathname);
  if(pathname==='/clipboard'||pathname==='/cursor-clip'){url.pathname='/cursor-clip/';return Response.redirect(url,308);}
  if(pathname.startsWith('/clipboard/')){url.pathname='/cursor-clip/'+pathname.slice('/clipboard/'.length);return Response.redirect(url,308);}
  if(pathname.startsWith('/cursor-clip/'))pathname=pathname.slice('/cursor-clip'.length);
  const path=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!path.startsWith(root+sep))return new Response('Not found',{status:404});
  const file=Bun.file(path);if(await file.exists())return new Response(file);
  return new Response(Bun.file(resolve(root,'404.html')),{status:404,headers:{'Content-Type':'text/html'}});
 }catch{return new Response('Bad request',{status:400});}
}});
console.log('Preview: http://127.0.0.1:4318/ and http://127.0.0.1:4318/cursor-clip/');
