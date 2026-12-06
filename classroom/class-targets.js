'use strict';
(() => {
  const all='all';
  const entries=select=>[...select.options].filter(option=>option.value&&option.value!==all);
  const targets=select=>select.value===all?entries(select):entries(select).filter(option=>option.value===select.value);
  function populate(select,options,preferred=select.value){
    const choices=[...options].filter(option=>option.value&&option.value!==all);
    select.replaceChildren(...choices.map(option=>new Option(option.text,option.value)));
    if(choices.length)select.add(new Option('All classes',all));
    if([...select.options].some(option=>option.value===preferred))select.value=preferred;
  }
  async function apply(select,action){
    const choices=targets(select).map(({value,text})=>({value,text}));
    if(!choices.length)throw Error('Choose at least one class.');
    const done=[],failed=[];
    for(const choice of choices){
      try{if(await action(choice.value,choice.text)!==false)done.push(choice.text);}
      catch(error){failed.push(choice.text+' · '+error.message);}
    }
    return {done,failed};
  }
  function summary({done,failed},verb){
    return [done.length?verb+' '+done.join(', ')+'.':'',failed.length?'Could not update '+failed.join(' | '):''].filter(Boolean).join(' ');
  }
  window.ClassTargets={all,entries,targets,populate,apply,summary};
})();
