export function printReport(report,title,accent='#ff72bb'){
  const frame=document.createElement('iframe');
  frame.title='Printable report';
  frame.style.cssText='position:fixed;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
  document.body.append(frame);
  const doc=frame.contentDocument;
  doc.title=title;
  const css=doc.createElement('style');
  css.textContent=`
    @page{size:letter;margin:0.55in}
    body{font:11pt/1.35 system-ui,sans-serif;color:#241a31;margin:0}
    h1{font-size:20pt;margin:0 0 .25em;border-top:4px solid ${/^#[0-9a-f]{6}$/i.test(accent)?accent:'#ff72bb'};padding-top:.4em}
    h2{font-size:13pt;margin:1em 0 .3em;break-after:avoid}
    p{margin:.35em 0}table{border-collapse:collapse;width:100%}
    th,td{padding:.25em .45em;text-align:left;border-bottom:1px solid #ccc;overflow-wrap:anywhere}
    tr{break-inside:avoid}thead{display:table-header-group}ul{padding-left:1.4em;margin:.3em 0}
  `;
  doc.head.append(css);
  doc.body.append(doc.importNode(report,true));
  const view=frame.contentWindow;
  view.addEventListener('afterprint',()=>frame.remove(),{once:true});
  view.focus();view.print();
}
