'use strict';
(async()=>{
  const account=window.tomcatStudent;
  await account?.ready;
  const student=account?.account();
  if(!student)return;
  window.initClassLockInStudent({
    scope:'a:'+student.block,headers:()=>account.sessionHeaders(),
    anchor:document.getElementById('student-tests'),eligible:()=>Boolean(account.account())
  });
})();
