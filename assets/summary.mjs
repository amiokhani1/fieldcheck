// Sharing-safe summary: only fixed labels, counts, dates and vetted standard categories.
// No source names, custom fields, individual rows, event/location labels, notes or narrative.
const allow=new Map([
 ['Sex / gender',new Set(['Male','Female','Not recorded','Inconsistent','Prefer not to say'])],
 ['Age / age group',new Set(['Below 18','Under 18','18–35','18-35','36–59','36-59','60+','Not recorded','Inconsistent'])],
 ['Person with disability',new Set(['Yes','No','Not recorded','Inconsistent','Prefer not to say'])]
]);
export function sharingSheets(r,f,policy,synthetic=false){
 const q=r.qualification, rows=[['Measure','Value'],['Scope',f.donor?'Donor programme cycle':'Annual reporting'],['From',f.from],['To',f.to],['Practice data',synthetic?'Yes':'No'],['Unique eligible participants',r.uniqueCount],['Qualifying event participations',q.qualifiedEvents],['Eligible signed days',r.visits.length],['Repeat eligible people',q.repeatPeople],['Records needing review (dated)',r.unresolved.length],['Undated records needing review',r.outOfDate.length],['Unsigned participant rows',r.unsigned],['Unverified signature rows',r.unknownSignature],['Events recorded',q.events.length]];
 let breakdown=[['Variable','Category','Unique people','Unique %']], suppressed=[];
 for(const [field,categories] of allow){let group=r.disaggregation.filter(x=>x.field===field);if(!group.length)continue;if(group.some(x=>!categories.has(x.category)||x.unique<5)){suppressed.push([field,'Withheld: small cells or non-standard categories']);continue}for(const x of group)breakdown.push([field,x.category,x.unique,x.uniquePct])}
 return [{name:'Summary',rows},{name:'Disaggregation',rows:breakdown},{name:'Sharing and limitations',rows:[['Item','Guidance'],['Small groups','Whole demographic breakdowns are withheld if any cell is below five or has a non-standard label.'],['Other safeguards','No participant-level data, source names, donor/programme labels, custom fields, event/location labels, free-text notes or edited narrative are included.'],['Review before sharing','Aggregate counts can still reveal information in small or identifiable groups, especially when combined with other reports. Share only where authorised.'],['Reporting rules','Signed attendance required; one eligible person per period.'],['1-day minimum',policy.one],['2-day minimum',policy.two],['3-day minimum',policy.three],['Longer events minimum',policy.long??'Event-specific rule'],...suppressed]}]
}
