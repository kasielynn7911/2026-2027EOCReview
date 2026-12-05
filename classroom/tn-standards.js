'use strict';
(() => {
  const state='https://www.tn.gov';
  const academics=state+'/education/districts/academic-standards/';
  const reference=state+'/content/dam/tn/stateboardofeducation/documents/';
  const testing=state+'/content/dam/tn/education/testing/tnready/';
  const math=reference+'standards/2-5-21%20III%20P%20TN%20Academic%20Standards%20for%20Mathematics%20Clean.pdf';
  const science=reference+'standards/science/New%2010-28-22%20Science%20Standards.pdf';
  const ela=reference+'standards/ela-standards-2024-25/2-8-19%20IV%20C%20English%20Language%20Arts%20Standards%20Attachment%20Clean%20Copy.pdf';
  const sciencePages={'Biology I':63,'Biology II':67,'Chemistry I':72,'Chemistry II':77,
    'Earth and Space Science':82,Ecology:88,'Environmental Science':93,Geology:99,
    'Human Anatomy and Physiology':104,'Physical Science':110,'Physical World Concepts':114,
    'Physics I':119,'Physics II':123,'Scientific Research':128};
  const cte=state+'/content/dam/tn/education/ccte/Course_and_Program_of_Study_Guide_2025-26.pdf';
  const sources={
    catalog:[state+'/content/tn/education/districts/lea-operations/correlations-of-course-and-endorsment-codes.html','Tennessee Course Code Catalog'],
    approved:[state+'/content/tn/sbe/rules--policies-and-guidance/policies.html','State Board policies · Approved High School Courses 3.205'],
    blueprints:[state+'/content/tn/education/districts/lea-operations/assessment/tcap-blueprints.html','2026–27 EOC assessment blueprints'],
    cte:[cte,'Tennessee CTE programs of study · 2025–26 guide'],
    cteCurrent:[state+'/education/districts/academic-standards/career-clusters---standards-redirect.html','Tennessee Career Clusters & Standards'],
    pathways:[state+'/tnworks/programs/career-pathways-and-talent-pipeline.html','Tennessee career pathways'],
    support:[academics+'mathematics-standards.html','Mathematics instructional focus documents'],
    scienceSupport:['https://bestforall.tnedu.gov/','Science instructional resources on Best for All Central'],
    algebraItems:[testing+'Algebra_I_Item_Release_Final.pdf#page=3','Released Algebra I items with state DOK labels · Spring 2021'],
    algebra2Items:[testing+'Algebra%202%20Item%20Release-2020-2021.pdf#page=3','Released Algebra II items with state DOK labels · Spring 2021'],
    geometryIFD:[state+'/content/dam/tn/education/standards/math/Standards_Support_Geom_Mathematics.pdf','Geometry instructional focus document'],
    elaPage:[academics+'english-language-arts-standards.html','Tennessee ELA standards and implementation dates']
  };
  const groups=[
    {name:'Mathematics',profile:'math',source:math,
      links:['support','blueprints'],courses:[
        ['Algebra I','quadratic, linear, and exponential models','support','algebraItems'],['Geometry','proofs, transformations, and similarity','geometryIFD'],
        ['Algebra II','polynomial, rational, and exponential functions','algebra2Items'],['Integrated Math I','linear models, congruence, and data'],
        ['Integrated Math II','quadratics, similarity, and probability'],['Integrated Math III','advanced functions, trigonometry, and data'],
        ['Bridge Math','quantitative reasoning and multistep application'],['Applied Mathematical Concepts','mathematical models and everyday decisions'],
        ['Precalculus','functions, trigonometry, and rates of change'],['Statistics','sampling, distributions, and inference'],
        ['Calculus','rates of change, accumulation, and optimization'],['Mathematical Reasoning','logical arguments and quantitative models'],
        ['Dual Credit Statistics','data-based inference and communication'],['Dual Credit Precalculus','function behavior and trigonometric models']
      ]},
    {name:'English Language Arts',profile:'reading',source:ela,links:['elaPage','blueprints'],courses:[
        ['English I','character development and text evidence'],['English II','thematic analysis and argumentative writing'],
        ['English III','rhetoric and American literature'],['English IV','literary interpretation and research synthesis'],
        ['Creative Writing','character, voice, and revision'],['Speech and Communication','audience, argument, and delivery'],
        ['Journalism','source verification and editing'],['Literature','text analysis and literary context']
      ]},
    {name:'Science',profile:'science',source:science,links:['scienceSupport','blueprints'],courses:[
        ['Biology I','ecosystem interactions and evidence of change'],['Biology II','evidence about biological systems and populations'],
        ['Chemistry I','patterns in matter and conservation'],['Chemistry II','equilibrium and evidence about chemical change'],
        ['Earth and Space Science','Earth systems and patterns in space'],['Ecology','population dynamics and resource availability'],
        ['Environmental Science','environmental data and resource decisions'],['Geology','rock records and geological change'],
        ['Human Anatomy and Physiology','structure and function of body systems'],['Physical Science','energy and properties of matter'],
        ['Physical World Concepts','relationships between forces, energy, and motion'],['Physics I','forces, motion, and energy'],
        ['Physics II','fields, waves, and energy transfer'],['Scientific Research','study design, evidence, and reproducibility']
      ]},
    {name:'Social Studies and History',profile:'history',source:academics+'social-studies-standards.html',links:['blueprints'],courses:[
        ['U.S. History and Geography','cause, consequence, and primary-source evidence'],
        ['World History and Geography','historical comparison and source analysis'],['U.S. Government and Civics','civic institutions and public policy'],
        ['Economics','trade-offs, markets, and economic reasoning'],['Tennessee History','regional change and historical evidence'],
        ['Contemporary Issues','source evaluation and competing claims'],['Psychology','behavior, evidence, and research methods'],
        ['Sociology','social institutions and evidence'],['African American History','historical perspectives and primary sources'],
        ['World Geography','human and physical patterns across places']
      ]},
    {name:'World Languages',profile:'language',source:academics+'world-language-standards.html',courses:[
        ['Spanish','comprehension, interaction, and cultural comparison'],['French','comprehension, interaction, and cultural comparison'],
        ['German','comprehension, interaction, and cultural comparison'],['Latin','interpretation, language patterns, and historical context'],
        ['American Sign Language','visual comprehension and interaction'],['World Language · Other language or level','proficiency-based communication']
      ]},
    {name:'Fine Arts',profile:'arts',source:reference+'Fine_Arts_Standards_2016_FINAL.pdf',courses:[
        ['Visual Art','artistic choices, critique, and revision'],['Media Arts','media production and audience'],
        ['Theatre','interpretation, performance, and production choices'],['Dance','choreography, performance, and reflection'],
        ['General Music','musical structure and interpretation'],['Instrumental Music','ensemble balance and interpretation'],
        ['Vocal Music','expressive choices and ensemble performance'],['Music Theory','musical structure and composition'],
        ['Music Technology','recording, editing, and production decisions']
      ]},
    {name:'Health, Physical Education, and Finance',profile:'applied',source:academics+'health-education-and-lifetime-wellness-standards.html',courses:[
        ['Lifetime Wellness','wellness choices and sustainable habits'],['Health Education','health information and decision-making'],
        ['Physical Education','movement, practice, and personal fitness',academics+'physical-education-standards.html'],
        ['Personal Finance','budgeting, borrowing, saving, and risk',academics+'personal-finance-standards.html']
      ]},
    {name:'Computer Science and STEM',profile:'stem',source:state+'/content/dam/tn/education/standards/comp-sci/Final_Computer_Science_Standards_Framework_for_Grades_K-12.pdf',links:['cteCurrent','cte'],courses:[
        ['Foundations of Computer Science','algorithm design, testing, and data'],['Advanced Computer Science','program design and evaluation'],
        ['STEM and Engineering','design constraints and evidence-based iteration'],['Robotics','controls, feedback, and testing'],
        ['Data Science','data quality, analysis, and communication']
      ]},
    {name:'English Language Development',profile:'language',source:academics+'english-language-development.html',courses:[
        ['English Language Development · Grades 9–12','discipline-specific language across listening, reading, speaking, and writing']
      ]},
    {name:'Career and Technical Education',profile:'applied',source:cte,links:['cteCurrent','pathways','catalog'],courses:[
        ['Advanced Manufacturing','process quality and safe production'],['Agriculture, Food, and Natural Resources','resource management and agricultural decisions'],
        ['Arts, Entertainment, and Design','client requirements and design choices'],['Construction','measurements, safety, and project planning'],
        ['Digital Technology','system requirements and reliability'],['Education and Training','lesson design and evidence of learning'],
        ['Energy and Sustainable Resources','energy use and resource trade-offs'],['Financial Services','financial documents and decisions'],
        ['Healthcare and Human Services','patient or client needs, communication, and safe workflows'],
        ['Hospitality and Events','constraints, service, and event planning'],['Management and Entrepreneurship','planning, costs, and customer needs'],
        ['Marketing and Sales','audience evidence and campaign decisions'],['Public Service and Safety','responsible decisions and communication'],
        ['Supply Chain and Transportation','logistics, timelines, and trade-offs'],['Work-Based Learning','career readiness and workplace evidence'],
        ['Agriscience','agricultural systems and evidence',state+'/content/dam/tn/education/ccte/ag/cte_std_agriscience.pdf']
      ]},
    {name:'Other approved courses',profile:'applied',source:sources.catalog[0],links:['approved','catalog'],courses:[
        ['Advanced Placement (AP)','skills and topics in the course framework','https://apstudents.collegeboard.org/course-index-page'],
        ['International Baccalaureate (IB)','skills and topics in the subject guide','https://www.ibo.org/programmes/diploma-programme/curriculum/'],
        ['Cambridge International','skills and topics in the course syllabus','https://www.cambridgeinternational.org/programmes-and-qualifications/'],
        ['Dual Enrollment or Local Special Course','the objectives in the approved course syllabus']
      ]}
  ];
  const descriptors=[
    'Recall or carry out a routine procedure',
    'Apply a skill and explain a relationship',
    'Reason strategically and justify a choice',
    'Investigate, synthesize, and revise over time'
  ];
  const plans={
    math:[
      'Identify a key quantity or carry out a familiar calculation for @.',
      'Use a graph, table, or equation to represent @ and interpret a feature in context.',
      'Compare two viable models for @. Defend one using constraints and evidence.',
      'Collect or examine multiple data sets about @. Fit, test, and revise a model, then report when it works and where it fails.'
    ],
    science:[
      'Label a component or state a known relationship involving @.',
      'Use a provided model or data set to explain a pattern involving @.',
      'Evaluate two explanations involving @ and defend one using evidence and uncertainty.',
      'Plan an investigation involving @. Analyze data from multiple trials or sources, revise your explanation, and communicate limitations.'
    ],
    reading:[
      'Locate an explicit detail in a text that relates to @.',
      'Explain how two details develop @, citing evidence.',
      'Evaluate competing readings about @ and support a defensible interpretation with textual evidence.',
      'Build an argument about @ using multiple sources. Revise the argument after reviewing counterevidence and document the change.'
    ],
    history:[
      'Identify a relevant event, claim, or source related to @.',
      'Organize evidence about @ and explain a relationship among events or ideas.',
      'Compare competing accounts of @ and defend a claim using their context and reliability.',
      'Investigate @ across multiple primary and secondary sources, then refine and defend a historical or policy argument.'
    ],
    language:[
      'Recognize familiar words, signs, or details connected to @.',
      'Summarize a short message or use familiar language to communicate about @.',
      'Choose and justify language strategies for an unfamiliar audience or scenario involving @.',
      'Prepare and revise a sustained communication project about @ using multiple authentic sources and audience feedback.'
    ],
    arts:[
      'Recognize or demonstrate a basic technique related to @.',
      'Apply an artistic technique and describe its effect on @.',
      'Compare creative choices for @ and explain why one better fits your intent or audience.',
      'Plan, create, critique, and revise an original work focused on @. Use feedback and evidence across iterations.'
    ],
    stem:[
      'Identify a component, instruction, or expected result for @.',
      'Use a known method to implement or test a solution involving @.',
      'Compare two designs for @ and defend a choice using test evidence and constraints.',
      'Build and refine a solution involving @. Analyze multiple tests and document how evidence changed the design.'
    ],
    applied:[
      'Identify a relevant procedure, term, or safety requirement for @.',
      'Apply a taught procedure to a scenario involving @ and explain the outcome.',
      'Evaluate competing solutions involving @ and defend a choice using evidence and constraints.',
      'Plan, carry out, and revise a project about @ using multiple sources or trials. Present a defensible recommendation.'
    ]
  };
  const el=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
  const field=(name,control)=>{const label=el('label',name+' ');label.append(control);return label;};
  function link(url,label){
    const target=el('a',label);
    target.href=url;target.target='_blank';target.rel='noopener noreferrer';return target;
  }
  function record(group,course){
    const [name,focus,override,special]=course;
    const source=override&&!Object.hasOwn(sources,override)?override:
      sciencePages[name]?science+'#page='+sciencePages[name]:name==='Algebra I'?math+'#page=95':group.source;
    return {name,focus,group,source,
      extra:[...new Set([...(group.links||[]),...[override,special].filter(key=>Object.hasOwn(sources,key))])]};
  }
  window.mountTennesseeStandards=(mount)=>{
    const library=el('details');library.id='tn-standards-library';library.className='panel tn-standards-library';
    library.append(el('summary','Tennessee High School Standards'));
    const search=Object.assign(el('input'),{type:'search',placeholder:'Algebra I, Biology, music, CTE…'});
    const category=el('select'),course=el('select'),current=el('div');
    const custom=Object.assign(el('input'),{type:'text',maxLength:100,placeholder:'Enter a course from the state catalog'});
    const topic=Object.assign(el('input'),{type:'text',maxLength:160,placeholder:'Optional topic, standard code, or skill'});
    const depth=el('select');
    depth.append(...descriptors.map((description,i)=>new Option('DOK '+(i+1)+' · '+description,String(i))));
    depth.value='2';
    category.append(new Option('All subject areas',''),...groups.map(group=>new Option(group.name,group.name)));
    const filter=el('div');filter.className='tn-standards-grid';
    const courseName=field('Course or pathway',course),customLabel=field('Course from the catalog',custom);
    filter.append(field('Search courses',search),field('Subject',category),courseName,customLabel);
    const statewide=el('details');
    statewide.append(el('summary','Statewide course lists and resources'));
    const list=el('ul');
    for(const key of ['catalog','approved','cteCurrent','cte','blueprints','algebraItems']){
      const li=el('li');li.append(link(...sources[key]));list.append(li);
    }
    statewide.append(list);
    const plan=el('section');plan.className='tn-standards-plan';
    const example=el('p'),status=el('p');status.setAttribute('role','status');
    const copy=el('button','Copy this planning objective');copy.type='button';
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(example.textContent);status.textContent='Objective copied.';}
      catch{status.textContent='Select the example text to copy it.';}
    };
    plan.append(el('h3','DOK planning examples'),el('p','These are suggested tasks. Tennessee’s released test materials identify DOK for individual items.'),
      field('Task level',depth),field('Focus for the example',topic),example,copy,status);
    const version=el('p','Grades 9–12 · 2026–27 reference. Check each source’s implementation date before using a revision.');
    library.append(version,filter,current,statewide,plan);
    mount.append(library);
    const entries=groups.flatMap(group=>group.courses.map(row=>record(group,row)));
    let previousCourse='';
    function filtered(){
      const query=search.value.trim().toLowerCase();
      return entries.map((entry,index)=>[entry,index]).filter(([entry])=>
        (!category.value||entry.group.name===category.value)&&
        (!query||(entry.name+' '+entry.group.name+' '+entry.focus).toLowerCase().includes(query)));
    }
    function populate(){
      const matches=filtered();
      course.replaceChildren(...matches.map(([entry,index])=>new Option(entry.name,String(index))),
        new Option('Use another course from the state catalog','other'));
      if(matches.some(([,index])=>String(index)===previousCourse))course.value=previousCourse;
      else if(!matches.length)course.value='other';
      draw(true);
    }
    function draw(reset=false){
      const entry=course.value==='other'?null:entries[Number(course.value)];
      customLabel.hidden=Boolean(entry);
      if(reset)topic.value='';
      const grouped=groups.find(group=>group.name===category.value);
      const chosen=entry?.name||custom.value.trim()||'your course';
      current.replaceChildren(el('h3',chosen));
      const links=el('ul');
      if(entry||grouped){
        const row=el('li');
        const label=entry?.source===cte?'Find the program and course sequence in the state guide':
          entry?.group.profile==='science'||entry?.group.profile==='math'?'Open the state standards and learning expectations':
          'Open the standards or course framework';
        row.append(link(entry?.source||grouped.source,label));links.append(row);
      }
      const extra=entry?.extra||['catalog'];
      for(const key of extra){
        const li=el('li');li.append(link(...sources[key]));links.append(li);
      }
      current.append(links);
      const focus=(topic.value.trim()||entry?.focus||(custom.value.trim()?'the course objectives for '+custom.value.trim():'the objective you select')).replace(/[.!?]+$/,'');
      example.textContent=plans[entry?.group.profile||grouped?.profile||'applied'][Number(depth.value)].replaceAll('@',()=>focus);
      status.textContent='';
    }
    search.oninput=category.onchange=populate;
    course.onchange=()=>{previousCourse=course.value;draw(true);};
    custom.oninput=topic.oninput=depth.onchange=()=>draw();
    populate();
    return library;
  };
})();
