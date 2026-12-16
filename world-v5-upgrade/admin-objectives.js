import {createObjectiveStore,OBJECTIVE_TEXT_LIMIT} from './objective-store.js?v=20261216-dave';

export function createAdminObjectives({storage=localStorage,isAdmin=()=>false}={}) {
 const objectives=createObjectiveStore({storage,isAdmin});

 function rows() {
  return isAdmin()?objectives.assignments():[];
 }

 function render(body) {
  body.replaceChildren();
  if(!isAdmin())return;

  const el=(tag,text,parent=body)=>{
   const node=document.createElement(tag);
   if(text!==undefined)node.textContent=text;
   parent.append(node);
   return node;
  };
  el('p','Objectives you assign appear in the player’s Objectives panel in this browser.');
  const form=el('form');
  form.className='admin-toolbar';
  form.style.alignItems='end';
  const label=el('label','New objective',form);
  label.className='admin-field';
  label.style.cssText='flex:1 1 240px;min-width:0;margin:0';
  const input=el('input',undefined,label);
  input.type='text';
  input.maxLength=OBJECTIVE_TEXT_LIMIT;
  input.required=true;
  const addButton=el('button','Add objective',form);
  addButton.type='submit';

  const feedback=el('p');
  feedback.setAttribute('role','status');
  const empty=el('p','No objectives added.');
  const list=el('ul');
  list.className='admin-objective-list';
  list.setAttribute('aria-label','Assigned objectives');
  list.style.cssText='list-style:none;margin:0;padding:0';

  function showFeedback(text,isError=false) {
   feedback.textContent=text;
   feedback.dataset.error=String(isError);
  }

  function draw() {
   const entries=rows();
   empty.hidden=entries.length>0;
   list.replaceChildren();
   for(const assignment of entries) {
    const item=el('li',undefined,list);
    item.className='admin-property admin-toolbar';
    const title=el('span',assignment.text,item);
    title.style.cssText='flex:1 1 220px;min-width:0;overflow-wrap:anywhere';
    const removeButton=el('button','Remove',item);
    removeButton.type='button';
    removeButton.setAttribute('aria-label','Remove objective '+assignment.text);
    removeButton.onclick=()=>{
     if(!isAdmin())return;
     try {
      const removed=objectives.remove(assignment.id);
      showFeedback(removed?'Objective removed.':'This objective was already removed.');
      draw();
      input.focus();
     } catch(error) {
      showFeedback(error.message,true);
     }
    };
   }
  }

  form.onsubmit=event=>{
   event.preventDefault();
   if(!isAdmin())return;
   try {
    objectives.add(input.value);
    input.value='';
    showFeedback('Objective added.');
    draw();
    input.focus();
   } catch(error) {
    showFeedback(error.message,true);
   }
  };
  draw();
 }

 return {render,rows};
}
