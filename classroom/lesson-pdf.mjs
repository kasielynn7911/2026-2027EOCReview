import {readMultipleChoice,readAnswerKey} from './lesson-pdf-parse.mjs?v=1';

const pdfBase='https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.624/legacy/build/';
const ocrBase='https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/';
let pdfModule,ocrLibrary;

function loadOCR(){
  ocrLibrary??=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=ocrBase+'tesseract.min.js';
    script.onload=()=>resolve(window.Tesseract);
    script.onerror=()=>{ocrLibrary=null;script.remove();reject(Error('The scan reader could not load. Check your connection and try again.'));};
    document.head.append(script);
  });
  return ocrLibrary;
}

function textLines(items){
  let text='',last=null;
  for(const item of items){
    if(!('str' in item))continue;
    const [, , , ,x,y]=item.transform;
    if(last&&(Math.abs(last.y-y)>2.5||last.end))text+='\n';
    else if(last&&x-last.right>1.3&&!/\s$/.test(text)&&!/^\s/.test(item.str))text+=' ';
    text+=item.str;
    last={y,right:x+item.width,end:item.hasEOL};
  }
  return text.trim();
}

async function extract(file,progress,isKey=false){
  if(file.size>25*1024*1024)throw Error('Choose a PDF under 25 MB.');
  if(await file.slice(0,5).text()!=='%PDF-')throw Error('That file is not a readable PDF.');
  pdfModule??=import(pdfBase+'pdf.min.mjs').catch(error=>{pdfModule=null;throw error;});
  const pdf=await pdfModule;
  pdf.GlobalWorkerOptions.workerSrc=pdfBase+'pdf.worker.min.mjs';
  const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,enableXfa:false});
  let worker;
  try{
    const doc=await task.promise;
    if(doc.numPages>60)throw Error('Choose a PDF with up to 60 pages.');
    const groups=[];
    for(let i=1;i<=doc.numPages;i++){
      progress('Reading PDF page '+i+' of '+doc.numPages+'…');
      const page=await doc.getPage(i);
      let text=textLines((await page.getTextContent()).items);
      if(text.replace(/\s/g,'').length<35&&(!isKey||!readAnswerKey(text).size)){
        progress('Reading the scan on page '+i+' of '+doc.numPages+'…');
        if(!worker){
          const tesseract=await loadOCR();
          worker=await tesseract.createWorker('eng',1,{workerPath:ocrBase+'worker.min.js'});
        }
        const unit=page.getViewport({scale:1});
        const viewport=page.getViewport({scale:Math.min(2.2,2200/Math.max(unit.width,unit.height))});
        const canvas=document.createElement('canvas');
        canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
        try{
          await page.render({canvas,canvasContext:canvas.getContext('2d'),viewport}).promise;
          text=(await worker.recognize(canvas)).data.text;
        }finally{canvas.width=0;canvas.height=0;}
      }
      groups.push(text);
      page.cleanup();
    }
    return groups.join('\n');
  }finally{
    await worker?.terminate();
    await task.destroy();
  }
}

export async function questionsFromPdf(file,progress){
  return readMultipleChoice(await extract(file,progress));
}

export async function keyFromPdf(file,progress){
  return readAnswerKey(await extract(file,progress,true));
}
