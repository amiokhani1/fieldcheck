import {norm,clean} from './files.mjs';
export const DEFAULT_RULES={one:1,two:1,three:2,long:null,notes:''};
export const signatureStatus=v=>{const x=norm(v).replace(/[\s_-]/g,'');if(['yes','y','signed','verified','signatureverified','1','true'].includes(x))return 'Signed';if(['no','n','unsigned','notsigned','0','false'].includes(x))return 'Not signed';return 'Not recorded'};
const group=(arr,key)=>{let m=new Map;for(const x of arr){let k=key(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return m};
const ints=v=>/^\d+$/.test(clean(v))&&+v>0&&+v<=366?+v:null;
export function eventGroupKey(r){return r.eventID?JSON.stringify([norm(r.donor),norm(r.project),norm(r.eventID)]):JSON.stringify([norm(r.donor),norm(r.project),r.date,norm(r.location),norm(r.activity)])}
export function eventQualification(scoped,signed,policy=DEFAULT_RULES,flag){
 const events=[], engagements=[],qualifying=new Set;
 const candidates=scoped.filter(r=>r.role==='Participant'&&!r.excluded&&r.eventKey);
 const byEvent=group(scoped.filter(r=>!r.excluded&&r.eventKey),eventGroupKey);
 const signedByEvent=group(signed,eventGroupKey);
 for(const [eventKey,records] of byEvent){
  const first=records[0],plannedVals=records.map(r=>clean(r.plannedDays)).filter(Boolean),plannedSet=new Set(plannedVals.map(ints)),overrideVals=records.map(r=>clean(r.minimumDays)).filter(Boolean),minSet=new Set(overrideVals.map(ints));
  const reportedDates=[...new Set(records.map(r=>r.date).filter(Boolean))].sort(),locs=new Set(records.map(r=>norm(r.location))),activities=new Set(records.map(r=>norm(r.activity)));
  let planned=plannedSet.size===1?[...plannedSet][0]:null,minOverride=minSet.size===1?[...minSet][0]:null;
  let issue='';
  if(plannedSet.size!==1||!planned)issue='Enter one consistent planned number of days for the event.';
  else if(planned>1&&!first.eventID)issue='Use the same event ID on every day of a multi-day event.';
  else if(first.eventID&&(locs.size>1||activities.size>1))issue='The same event ID has different locations or activity names. Check its identity.';
  else if(reportedDates.length>planned)issue='The number of reported dates exceeds the planned event length. Check the event ID and duration.';
  else if(minSet.size>1||(overrideVals.length&&!minOverride))issue='Enter one consistent valid event-specific minimum.';
  const minimum=minOverride??(planned===1?ints(policy.one):planned===2?ints(policy.two):planned===3?ints(policy.three):ints(policy.long));
  if(!issue&&(!minimum||minimum>planned))issue='Set a valid minimum number of signed days for this event length.';
  const eventSigned=signedByEvent.get(eventKey)||[],byPerson=group(eventSigned,r=>r.identity);
  const completed=planned!==null&&reportedDates.length>=planned;
  let qualified=0,short=0,pending=0;
  for(const [identity,rs] of byPerson){
   const dates=[...new Set(rs.map(r=>r.date))].sort(),met=!issue&&dates.length>=minimum;
   let status=issue?'Check event details':met?'Qualified':completed?'Below minimum days':'Waiting for missing days';
   if(met){qualified++;for(const r of rs)qualifying.add(r.key)}
   else if(status==='Below minimum days')short++;else pending++;
   for(const r of rs)if(!met){r.status=status==='Below minimum days'?'Below minimum signed days':status==='Waiting for missing days'?'Event days missing':'Event rule unresolved';flag(r,status==='Below minimum days'?'MIN_DAYS':status==='Waiting for missing days'?'EVENT_DAYS_MISSING':'EVENT_RULE',issue||('Signed '+dates.length+' day(s); requires '+minimum+'.'),status==='Below minimum days'?'Review':'Critical')}
   engagements.push({eventKey,identity,name:rs.find(r=>r.name)?.name||'',rawId:rs[0].rawId,donor:first.donor,project:first.project,eventID:first.eventID||'',activity:first.activity,location:first.location,planned,minimum,days:dates.length,dates,status});
  }
  if(issue)for(const r of records.filter(r=>r.role==='Participant'))flag(r,'EVENT_RULE',issue,'Critical');
  if(!issue&&!completed)for(const r of records.filter(r=>r.role==='Participant'))flag(r,'EVENT_INCOMPLETE','Only '+reportedDates.length+' of '+planned+' planned dates are present in this reporting scope.','Review');
  events.push({eventKey,donor:first.donor,project:first.project,eventID:first.eventID||'',activity:first.activity,location:first.location,planned,minimum,dates:reportedDates,reported:reportedDates.length,qualified,short,pending,signedPeople:byPerson.size,signedDays:eventSigned.length,unsigned:records.filter(r=>r.role==='Participant'&&r.signature==='Not signed').length,unknown:records.filter(r=>r.role==='Participant'&&r.signature==='Not recorded').length,issue,status:issue?'Check event details':completed?'All event dates present':'Some event dates missing'});
 }
 const people=[];for(const [identity,es] of group(engagements.filter(r=>r.status==='Qualified'),r=>r.identity)){
  let dates=[...new Set(es.flatMap(e=>e.dates))].sort();
  people.push({identity,rawId:es[0].rawId,name:es.find(e=>e.name)?.name||'',events:es.length,eventDays:es.reduce((n,e)=>n+e.days,0),dates,first:dates[0],last:dates.at(-1),donors:[...new Set(es.map(e=>e.donor).filter(Boolean))].join('; '),programmes:[...new Set(es.map(e=>e.project).filter(Boolean))].join('; '),activities:[...new Set(es.map(e=>e.activity).filter(Boolean))].join('; ')});
 }
 people.sort((a,b)=>b.events-a.events||a.name.localeCompare(b.name));events.sort((a,b)=>(a.dates[0]||'').localeCompare(b.dates[0]||'')||a.activity.localeCompare(b.activity));
 return {events,engagements,people,qualifying,qualifiedEvents:engagements.filter(e=>e.status==='Qualified').length,repeatPeople:people.filter(p=>p.events>1).length,qualifiedPeople:people.length};
}
