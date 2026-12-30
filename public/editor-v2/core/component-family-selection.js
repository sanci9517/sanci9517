import {findComponentFamily,isValidComponentFamilyRegistry,componentFamilyMemberLabel} from './component-families.js?v=20261230-component-families-v1';
const activeEntry=(items,id)=>{
 const matches=items.filter(item=>item?.id===id);
 if(matches.length!==1)return null;
 const item=matches[0];
 return item.archivedAt===null&&Number.isSafeInteger(item.revision)&&item.revision>0&&typeof item.name==='string'?item:null;
};
const exactCoordinates=(member)=>member.coordinates.map(({axisId,valueId})=>({axisId,valueId}));
const unavailable=reason=>({available:false,reason,choices:[]});
/** Pure plan for an explicit family-specific selection. The instance command
 * still independently validates canonical baseline, content, lock and history.
 * No guess/fallback for holes, foreign masters or archived registry members. */
export function planComponentFamilySelection(registry,items,selection){
 if(!isValidComponentFamilyRegistry(registry)||!Array.isArray(items))return unavailable('catalog-unavailable');
 const instance=selection?.instance;
 if(selection?.locked===true||instance?.linked!==true||instance.canRefresh!==true||instance.locallyModified===true)return unavailable('clean-instance-required');
 if(typeof selection.id!=='string'||!Number.isSafeInteger(instance.revision)||instance.revision<1)return unavailable('clean-instance-required');
 const source=activeEntry(items,instance.libraryId);
 if(!source||source.revision<instance.revision)return unavailable('source-unavailable');
 const family=findComponentFamily(registry,source.id);
 if(!family)return unavailable('family-unavailable');
 const member=family.members.find(m=>m.componentId===source.id);
 const choices=[];
 for(const targetMember of family.members){
  if(targetMember.componentId===source.id)continue;
  const target=activeEntry(items,targetMember.componentId);
  if(!target)continue;
  choices.push({componentId:target.id,masterRevision:target.revision,name:target.name,label:componentFamilyMemberLabel(family,targetMember),coordinates:exactCoordinates(targetMember)});
 }
 if(!choices.length)return unavailable('no-active-alternative');
 return {available:true,reason:null,familyId:family.id,familyName:family.name,catalogRevision:registry.revision,nodeId:selection.id,source:{componentId:source.id,masterRevision:source.revision,pinnedRevision:instance.revision,coordinates:exactCoordinates(member)},axes:structuredClone(family.axes),choices};
}
/** Freeze exact identity + complete coordinates, independent of user labels.
 * The caller must additionally freeze site/owner/page and canonical instance
 * expectation. The latest read must match before the normal compare/switch. */
export function componentFamilySelectionExpectation(plan,targetId){
 if(!plan?.available)return null;
 const target=plan.choices.find(choice=>choice.componentId===targetId);
 if(!target)return null;
 return {familyId:plan.familyId,catalogRevision:plan.catalogRevision,nodeId:plan.nodeId,source:structuredClone(plan.source),target:{componentId:target.componentId,masterRevision:target.masterRevision,coordinates:structuredClone(target.coordinates)}};
}
export function matchesComponentFamilySelectionExpectation(expected,registry,items,selection){
 if(!expected)return false;
 const plan=planComponentFamilySelection(registry,items,selection),actual=componentFamilySelectionExpectation(plan,expected.target?.componentId);
 return actual!==null&&JSON.stringify(actual)===JSON.stringify(expected);
}

/** Only this projection crosses the family checkpoint read boundary. */
export function componentFamilyCheckpointReceipt(expected){
 return {familyId:expected.familyId,catalogRevision:expected.catalogRevision,
  source:{componentId:expected.source.componentId,masterRevision:expected.source.masterRevision,coordinates:structuredClone(expected.source.coordinates)},
  target:{componentId:expected.target.componentId,masterRevision:expected.target.masterRevision,coordinates:structuredClone(expected.target.coordinates)}};
}
