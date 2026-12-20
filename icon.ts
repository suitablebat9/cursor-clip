import { PNG } from 'pngjs';
export function icon(size: number) {
  const png = new PNG({ width: size, height: size });
  const inside = (x:number,y:number,l:number,t:number,r:number,b:number,radius:number) => {
    if(x<l||x>r||y<t||y>b)return false;
    const dx=x-Math.max(l+radius,Math.min(x,r-radius)),dy=y-Math.max(t+radius,Math.min(y,b-radius));
    return dx*dx+dy*dy<=radius*radius;
  };
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const u=(x+.5)/size,v=(y+.5)/size,offset=(y*size+x)*4;
    let color=[0,0,0,0];
    if(inside(u,v,.025,.025,.975,.975,.215))color=[59,64,62,255];
    if(inside(u,v,.28,.225,.72,.79,.045)&&!inside(u,v,.315,.26,.685,.755,.017))color=[198,225,201,255];
    if(inside(u,v,.405,.18,.595,.29,.025))color=[198,225,201,255];
    if(inside(u,v,.36,.405,.64,.44,.012)||inside(u,v,.36,.525,.64,.56,.012)||inside(u,v,.36,.645,.54,.68,.012))color=[245,243,235,255];
    png.data.set(color,offset);
  }
  return PNG.sync.write(png);
}
