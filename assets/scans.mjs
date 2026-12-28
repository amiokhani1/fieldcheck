import {parseDelimited} from './files.mjs';
import {detectGrid,gridRows,looseRows,tsvWords,asTSV,estimateSkew} from './scan-core.mjs';
const $=id=>document.getElementById(id),root=new URL('./ocr/',import.meta.url);
let docs=[],current=0,canvas=null,pdfLib=null,busy=false,session=0,worker=null,renderTask=null;
const status=(msg)=>{$('scanStatus').textContent=msg};
const paths={date:'scanDate',location:'scanLocation',activity:'scanActivity',project:'scanProject',event:'scanEvent',donor:'scanDonor',planned:'scanPlanned',minimum:'scanMinimum'};
function tableRows(){const t=$('scanTable').value.replace(/^[\r\n]+|[\r\n]+$/g,'');if(!t.trim())return [];return t.includes('\t')?t.split(/\r?\n/).map(l=>l.split('\t')):parseDelimited(t)}
function syncRows(rows){$('scanTable').value=asTSV(rows);$('scanVerified').checked=false;}
function renderGrid(){let rs=tableRows(),width=Math.max(2,0,...rs.map(r=>r.length));if(rs.length>180||width>40){$('scanCells').textContent='Large table. Use advanced text editing below.';return}const tbl=document.createElement('table'),body=document.createElement('tbody');if(!rs.length){$('scanCells').textContent='Extract a table, or add a row to transcribe manually.';return}
 rs.forEach((r,i)=>{let tr=document.createElement('tr'),n=document.createElement('td');n.textContent=i===0?'Header':String(i);tr.append(n);for(let j=0;j<width;j++){let td=document.createElement('td'),inp=document.createElement('input');inp.value=r[j]||'';inp.setAttribute('aria-label',(i===0?'Header':'Row '+i)+', column '+(j+1));inp.oninput=()=>{while(r.length<width)r.push('');r[j]=inp.value;syncRows(rs)};td.append(inp);tr.append(td)}let td=document.createElement('td'),btn=document.createElement('button');btn.className='outline small';btn.textContent='Remove';btn.setAttribute('aria-label','Remove '+(i===0?'heading row':'row '+i));btn.onclick=()=>{rs.splice(i,1);syncRows(rs);renderGrid()};td.append(btn);tr.append(td);body.append(tr)});tbl.append(body);$('scanCells').replaceChildren(tbl);
}
function clearPage(){canvas=null;$('scanPreview').replaceChildren();$('scanTable').value='';$('scanRaw').value='';$('scanVerified').checked=false;$('scanExpected').value='';$('scanMethod').textContent='';renderGrid();for(const id of Object.values(paths))$(id).value='';$('scanConfirmRole').value='Unclassified';}
function setBusy(x){busy=x;for(const id of ['scanFile','scanExample','scanSelect','scanExtract','scanForce','scanManual','scanRotate','scanAdd','scanDiscard'])$(id).disabled=x||(['scanExtract','scanForce','scanManual','scanRotate','scanAdd','scanDiscard'].includes(id)&&!docs.length);$('scanProgress').hidden=!x;}
function saveDraft(){let p=docs[current];if(!p)return;p.draft=$('scanTable').value;p.raw=$('scanRaw').value;p.verified=$('scanVerified').checked;p.expected=$('scanExpected').value;p.meta=Object.fromEntries(Object.entries(paths).map(([k,id])=>[k,$(id).value]));p.role=$('scanConfirmRole').value;}
function fillDraft(p){$('scanTable').value=p.draft||'';$('scanRaw').value=p.raw||'';$('scanVerified').checked=!!p.verified;$('scanExpected').value=p.expected||'';for(const [k,id] of Object.entries(paths))$(id).value=p.meta?.[k]||'';$('scanConfirmRole').value=p.role||'Unclassified';$('scanMethod').textContent=p.method||'';renderGrid();}
function selectList(){const s=$('scanSelect');s.replaceChildren();docs.forEach((p,i)=>{let op=new Option(p.name+' · page '+p.page+(p.added?' · added':''),String(i));s.append(op)});s.value=String(current);$('scanWork').hidden=!docs.length;setBusy(false);}
async function lib(){if(!pdfLib){pdfLib=await import(new URL('pdf.min.mjs',root).href);pdfLib.GlobalWorkerOptions.workerSrc=new URL('pdf.worker.min.mjs',root).href}return pdfLib}
async function addFiles(files,example=false){
 if(busy)return;setBusy(true);let token=session;
 try{if(docs.length)saveDraft();const list=Array.from(files);
  for(const f of list){if(token!==session)return;if(f.size>30*1024*1024)throw Error('Use PDF or image files up to 30 MB each.');if(/\.pdf$/i.test(f.name)){
   let d=await (await lib()).getDocument({data:new Uint8Array(await f.arrayBuffer()),isEvalSupported:false,disableFontFace:false,useSystemFonts:true}).promise;
   if(d.numPages+docs.length>40){await d.destroy();throw Error('Review up to 40 scanned pages per session. Split larger PDFs.')}
   for(let j=1;j<=d.numPages;j++)docs.push({name:f.name,page:j,pdf:d,rotation:0,example,added:false})
  }else if(/\.(png|jpe?g|webp)$/i.test(f.name)&&docs.length<40)docs.push({name:f.name,page:1,file:f,rotation:0,example,added:false});
  else throw Error('Choose PDF, JPG, PNG or WEBP files.')
 }
 if(!docs.length)return;current=docs.length-1; // Start at first newly selected unreviewed page, not last.
 const first=docs.findIndex(p=>!p.added);if(first>=0)current=first;
 selectList();await display(token);status('Opened '+docs.length+' page(s). Select Extract table, then review each page.');
 }catch(e){status(e.message);if(docs.length){selectList();try{await display(token)}catch{}}}finally{if(token===session)setBusy(false)}
}
async function display(token=session){
 let p=docs[current];if(!p)return;
 clearPage();setBusy(true);
 try{let c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true});
  if(p.pdf){const page=await p.pdf.getPage(p.page);const rot=(page.rotate+p.rotation)%360;const orig=page.getViewport({scale:1,rotation:rot});const scale=Math.min(3.5,2300/Math.max(orig.width,orig.height));const vp=page.getViewport({scale,rotation:rot});c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);
   ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);renderTask=page.render({canvasContext:ctx,viewport:vp,background:'#fff'});await renderTask.promise;renderTask=null;p.viewport=vp;p.pdfPage=page;
  }else{const img=await createImageBitmap(p.file),s=Math.min(1,2300/Math.max(img.width,img.height));const w=img.width*s,h=img.height*s,turn=p.rotation%180!==0;c.width=Math.round(turn?h:w);c.height=Math.round(turn?w:h);ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.translate(c.width/2,c.height/2);ctx.rotate(p.rotation*Math.PI/180);ctx.drawImage(img,-w/2,-h/2,w,h);img.close();ctx.resetTransform()}
  if(token!==session)return;canvas=c;c.setAttribute('aria-label','Original attendance register page '+p.page);$('scanPreview').append(c);fillDraft(p);
 }finally{if(token===session)setBusy(false)}
}
function pdfWords(items,vp){const words=[];for(const it of items){if(!it.str?.trim()||!it.transform)continue;const tx=it.transform,pt=vp.convertToViewportPoint(tx[4],tx[5]),h=Math.max(5,Math.abs(it.height*vp.scale)),width=Math.max(5,it.width*vp.scale);if(vp.rotation!==0)return [];const ss=it.str.trim().split(/\s+/),sum=ss.reduce((n,s)=>n+s.length,0)+ss.length-1;let x=pt[0];for(const s of ss){let w=width*s.length/Math.max(1,sum);words.push({text:s,x,y:pt[1]-h,w,h,confidence:100});x+=w+width/Math.max(1,sum)}}return words}
async function extract(force=false){
 if(!canvas||busy)return;const token=session,p=docs[current];if(p.added){status('This page was already added. Remove its register before re-importing.');return}
 setBusy(true);$('scanVerified').checked=false;let words=[],raw='',mode='';
 let working=canvas;let grid=detectGrid(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
 try{if(p.pdfPage&&!force){const text=await p.pdfPage.getTextContent();words=pdfWords(text.items,p.viewport);if(words.length>=12){mode='PDF selectable text';raw=text.items.map(t=>t.str||'').join('\n')}else words=[];}
  if(!words.length){const thumb=document.createElement('canvas');thumb.width=600;thumb.height=Math.round(canvas.height*600/canvas.width);const tc=thumb.getContext('2d',{willReadFrequently:true});tc.drawImage(canvas,0,0,thumb.width,thumb.height);const angle=estimateSkew(tc.getImageData(0,0,thumb.width,thumb.height).data,thumb.width,thumb.height);if(angle){working=document.createElement('canvas');working.width=canvas.width;working.height=canvas.height;const c=working.getContext('2d',{willReadFrequently:true});c.fillStyle='#fff';c.fillRect(0,0,working.width,working.height);c.translate(working.width/2,working.height/2);c.rotate(angle*Math.PI/180);c.drawImage(canvas,-canvas.width/2,-canvas.height/2);grid=detectGrid(c.getImageData(0,0,working.width,working.height).data,working.width,working.height)}status('Preparing local OCR. The first run loads the recognition engine (no register data is uploaded).');const api=await import(new URL('tesseract.mjs',root).href);if(token!==session)return; worker=await (api.default||api).createWorker('eng',1,{workerPath:new URL('worker.min.js',root).href,corePath:new URL('tesseract-core-lstm.wasm.js',root).href,langPath:root.href,workerBlobURL:false,cacheMethod:'none',gzip:true,logger:m=>{if(token===session)status((m.status||'Recognising')+' '+Math.round((m.progress||0)*100)+'%')}});if(token!==session){await worker.terminate();worker=null;return}
   await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});
   let input=working;if(grid){input=document.createElement('canvas');input.width=working.width;input.height=working.height;const clean=input.getContext('2d');clean.drawImage(working,0,0);clean.fillStyle='#fff';const xx=grid.xLines,yy=grid.yLines;const pad=Math.max(3,Math.ceil(canvas.width*.0023));for(const y of yy)clean.fillRect(xx[0]-pad,y-pad,xx.at(-1)-xx[0]+2*pad,pad*2+1);for(const x of xx)clean.fillRect(x-pad,yy[0]-pad,pad*2+1,yy.at(-1)-yy[0]+2*pad)}
   const out=await worker.recognize(input,{}, {text:true,tsv:true});if(token!==session)return;raw=out.data.text||'';words=tsvWords(out.data.tsv);mode='Local OCR (draft only)'+(angle?' · skew corrected for extraction':'');
  }
  if(token!==session)return;
  const gr=grid?gridRows(words,grid):[],table=gr.length>=2&&gr[0].length>=2?gr:looseRows(words);
  $('scanRaw').value=raw;$('scanTable').value=asTSV(table);$('scanMethod').textContent=mode+' · '+(gr.length>=2?'Ruled table detected':'Suggested text columns; check alignment')+' · '+table.length+' non-empty rows including possible headings.';
  p.method=$('scanMethod').textContent;renderGrid();
  // Only propose explicitly labelled values; leave anything ambiguous empty.
  const date=raw.match(/(?:^|\n)\s*(?:Activity\s+)?Date\s*:\s*(\d{4}[-/]\d{2}[-/]\d{2})/i);
  if(date&&!$('scanDate').value)$('scanDate').value=date[1].replaceAll('/','-');
  for(const [label,id] of [['Location','scanLocation'],['Activity(?: name)?','scanActivity'],['Programme','scanProject'],['Donor','scanDonor'],['Event ID','scanEvent'],['Planned(?: event)? days','scanPlanned']]){let m=raw.match(new RegExp('(?:^|[\\n\\s])'+label+'\\s*:\\s*([^\\n]+?)(?=\\s+(?:Location|Activity|Programme|Project|Date|Donor|Event ID|Planned days)\\s*:|\\n|$)','i'));if(m&&!$(id).value)$(id).value=m[1].trim()}
  saveDraft();status(table.length?'Extraction complete. Correct the cells against the scan, remove headings/empty or non-attendance rows, and confirm before adding.':'No readable text found. Transcribe the table manually in the editor.'); 
 }catch(e){if(token===session)status('Extraction could not finish: '+e.message+'. You can enter the rows manually from the preview.')}
 finally{if(worker){try{await worker.terminate()}catch{}worker=null}if(token===session)setBusy(false)}
}
export function initialiseScans(onAdd){
 $('scanFile').onchange=async e=>{let f=Array.from(e.target.files);e.target.value='';await addFiles(f)};
 $('scanExample').onclick=async()=>{try{const blob=await (await fetch(new URL('./synthetic-attendance.pdf',import.meta.url))).blob();await addFiles([new File([blob],'Synthetic scanned register.pdf',{type:'application/pdf'})],true)}catch(e){status(e.message)}};
 $('scanSelect').onchange=async()=>{saveDraft();current=+$('scanSelect').value;try{await display()}catch(e){status(e.message)}};
 $('scanRotate').onclick=async()=>{saveDraft();let p=docs[current];p.rotation=(p.rotation+90)%360;try{await display();status('Page rotated. Extract again if the orientation was wrong.')}catch(e){status(e.message)}};
 $('scanExtract').onclick=()=>extract(false);$('scanForce').onclick=()=>extract(true);
 $('scanExpected').oninput=()=>{$('scanVerified').checked=false};$('scanManual').onclick=()=>{if(docs[current]?.added){status('This page has already been added.');return}if(tableRows().length>1&&!confirm('Replace the OCR draft with a manual transcription template? The original page and raw OCR remain available.'))return;syncRows([['Participant ID','Full name','Role','Signed','Sex']]);renderGrid();$('scanTextDetails').open=true;status('Manual transcription started. Enter all attendance rows from the original, including unsigned entries and non-participants.');};
 $('scanTable').oninput=()=>{$('scanVerified').checked=false;renderGrid()};
 $('scanAddRow').onclick=()=>{let r=tableRows(),w=Math.max(2,0,...r.map(x=>x.length));if(!r.length){r.push(Array.from({length:w},(_,i)=>'Column '+(i+1)))}r.push(Array(w).fill(''));syncRows(r);renderGrid();};
 $('scanAddCol').onclick=()=>{let r=tableRows();if(!r.length)r=[['Column 1','Column 2']];let w=Math.max(...r.map(x=>x.length));r.forEach((v,i)=>{while(v.length<w)v.push('');v.push(i===0?'Column '+(w+1):'')});syncRows(r);renderGrid()};
 $('scanDiscard').onclick=()=>{if(!docs.length||busy)return;const old=docs[current];if(old.added){status('Already added. Remove the corresponding register in the source list if needed.');return}docs.splice(current,1);current=Math.max(0,Math.min(current,docs.length-1));selectList();if(docs.length)display().catch(e=>status(e.message));else clearPage();};
 $('scanAdd').onclick=()=>{try{if(!docs.length||busy)return;const p=docs[current];if(p.added)throw Error('This page is already added. Remove the corresponding source if needed.');if(!$('scanVerified').checked)throw Error('Confirm you have reviewed every row and corrected the headings against the scan.');const rows=tableRows().filter(r=>r.some(v=>String(v).trim()));if(rows.length<2||rows[0].filter(x=>String(x).trim()).length<2)throw Error('Enter a table with a header row and at least one attendance row.');const expected=Number($('scanExpected').value);if(!Number.isInteger(expected)||expected<1||expected!==rows.length-1)throw Error('Enter the number of attendance rows on the original page (including staff and unsigned rows). The edited table must match that count.');const width=rows[0].length;if(rows.slice(1).some(r=>r.length!==width))throw Error('Each row must have the same number of columns as the header. Use tabs between fields, including empty cells.');saveDraft();onAdd({name:p.name,sheet:'Page '+p.page+' · scan reviewed',rows,meta:p.meta,defaultRole:p.role,example:p.example,scanMethod:p.method||'Manual transcription',originalOCR:p.raw});p.added=true;selectList();status('Reviewed page added. Select the next page, or continue to column mapping.') }catch(e){status(e.message)}};
 resetScans();
}
export function resetScans(){session++;busy=false;if(renderTask)try{renderTask.cancel()}catch{}renderTask=null;if(worker)worker.terminate().catch(()=>{});worker=null;let ps=new Set(docs.map(p=>p.pdf).filter(Boolean));ps.forEach(p=>p.destroy().catch(()=>{}));docs=[];current=0;clearPage();selectList();$('scanFile').value='';status('No scanned register loaded.');}
