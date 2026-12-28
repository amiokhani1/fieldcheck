// Pure geometry helpers; all coordinates are local page pixels.
const mid=(a,b)=>(a+b)/2,med=a=>{let x=[...a].sort((a,b)=>a-b);return x.length?x[Math.floor(x.length/2)]:0};
export function tsvWords(tsv){return String(tsv||'').split(/\r?\n/).slice(1).map(l=>l.split('\t')).filter(c=>c[0]==='5'&&c.length>=12&&c.slice(11).join('\t').trim()).map(c=>({text:c.slice(11).join('\t').trim(),x:+c[6],y:+c[7],w:+c[8],h:+c[9],confidence:+c[10]})).filter(w=>[w.x,w.y,w.w,w.h].every(Number.isFinite)&&w.w>0&&w.h>0)}
function runs(values,minGap=4){const groups=[];for(const x of values){let g=groups.at(-1);if(g&&x-g.at(-1)<=minGap)g.push(x);else groups.push([x])}return groups.map(g=>Math.round(med(g)))}
export function detectGrid(pixels,width,height){
 // Long continuous dark rows/columns suggest ruled tables. Avoid assuming any individual text is a cell.
 const dark=(x,y)=>{const i=4*(y*width+x);return pixels[i+3]>127&&(pixels[i]+pixels[i+1]+pixels[i+2])/3<155};
 const hs=[];for(let y=0;y<height;y++){let c=0;for(let x=0;x<width;x+=2)if(dark(x,y))c++;if(c>width*.25)hs.push(y)}
 let yLines=runs(hs,5);if(yLines.length<3||yLines.length>180)return null;
 yLines=yLines.filter((v,i)=>!i||v-yLines[i-1]>Math.max(8,height*.004));if(yLines.length<3)return null;
 const top=yLines[0],bottom=yLines.at(-1);if(bottom-top<height*.08)return null;
 const vs=[];for(let x=0;x<width;x++){let c=0;for(let y=top;y<=bottom;y+=2)if(dark(x,y))c++;if(c>(bottom-top)*.31)vs.push(x)}
 let xLines=runs(vs,5);xLines=xLines.filter((v,i)=>!i||v-xLines[i-1]>Math.max(12,width*.008));if(xLines.length<3||xLines.length>32)return null;
 // Reject mostly broken or clustered lines.
 if(xLines.at(-1)-xLines[0]<width*.35)return null;
 return {xLines,yLines};
}
export function gridRows(words,grid){const {xLines:x,yLines:y}=grid;let raw=Array.from({length:y.length-1},()=>Array.from({length:x.length-1},()=>[]));
 for(const w of words){let cx=mid(w.x,w.x+w.w),cy=mid(w.y,w.y+w.h),i=y.findIndex((v,n)=>n>0&&cy>=y[n-1]&&cy<v)-1,j=x.findIndex((v,n)=>n>0&&cx>=x[n-1]&&cx<v)-1;if(i>=0&&j>=0)raw[i][j].push(w)}
 return raw.map(row=>row.map(cell=>cell.sort((a,b)=>Math.abs(a.y-b.y)>Math.max(5,med([a.h,b.h])*.8)?a.y-b.y:a.x-b.x).map(w=>w.text).join(' '))).filter(r=>r.some(v=>v.trim()!==''));
}
export function looseRows(words){
 if(!words.length)return [];
 const h=Math.max(5,med(words.map(w=>w.h))),lineGroups=[];
 for(const w of [...words].sort((a,b)=>mid(a.y,a.y+a.h)-mid(b.y,b.y+b.h))){let g=lineGroups.at(-1),cy=mid(w.y,w.y+w.h);if(g&&Math.abs(cy-g.y)<h*.65){g.words.push(w);g.y=med(g.words.map(v=>mid(v.y,v.y+v.h)))}else lineGroups.push({y:cy,words:[w]})}
 const chunks=lineGroups.map(g=>{const out=[];for(const w of g.words.sort((a,b)=>a.x-b.x)){let p=out.at(-1);if(p&&w.x-p.end<h*1.35){p.text+=' '+w.text;p.end=Math.max(p.end,w.x+w.w)}else out.push({x:w.x,end:w.x+w.w,text:w.text})}return out});
 // A header-like row with many separated tokens can suggest columns. Retain all text for review.
 const candidates=chunks.filter(r=>r.length>=2),head=candidates.sort((a,b)=>b.length-a.length)[0];
 if(!head)return chunks.map(r=>[r.map(w=>w.text).join(' ')]);
 const boundaries=head.slice(1).map((c,i)=>mid(head[i].end,c.x));
 return chunks.map(row=>{const out=Array(head.length).fill('');for(const c of row){let i=boundaries.findIndex(b=>c.x<b);if(i<0)i=out.length-1;out[i]+=(out[i]?' ':'')+c.text}return out}).filter(r=>r.some(Boolean));
}
export const asTSV=rows=>rows.map(r=>r.map(x=>String(x??'').replace(/[\t\r\n]/g,' ')).join('\t')).join('\n');
// Estimate a modest skew from long horizontal ink bands. Used on a downsampled image;
// preserve the original page for verification. Score peaks in projection bins.
export function estimateSkew(pixels,w,h){
 const pts=[];for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){let i=4*(y*w+x);if(pixels[i+3]>127&&(pixels[i]+pixels[i+1]+pixels[i+2])/3<170)pts.push([x-w/2,y-h/2])}
 if(pts.length<100)return 0;let best=0,bestScore=0,zeroScore=0;
 for(let a=-5;a<=5;a+=.5){const rad=a*Math.PI/180,si=Math.sin(rad),co=Math.cos(rad),bins=new Uint32Array(Math.ceil(h+w*.2)+20),mid=Math.floor(bins.length/2);for(const [x,y] of pts){const i=Math.round(y*co+x*si)+mid;if(i>=0&&i<bins.length)bins[i]++}let score=0;for(const c of bins)score+=c*c;if(a===0)zeroScore=score;if(score>bestScore){bestScore=score;best=a}}
 return Math.abs(best)>=.5&&bestScore>zeroScore*1.12?best:0;
}
