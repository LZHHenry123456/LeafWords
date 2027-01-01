const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:375,height:810}}),errors=[];
 page.on('pageerror',error=>{errors.push(error.message);console.log(error.message)});
 await page.context().setOffline(true);await page.goto(pathToFileURL(path.resolve('../outputs/LeafWords.html')).href);
 const js=code=>page.evaluate(code);
 await js('modal.close();state.seconds=60;go("listen");begin("paper",words.slice(0,3));collectAnswer();collectAnswer();collectAnswer()');
 const scan=async (lines,angle=0)=>page.evaluate(async ({lines,angle})=>{const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=980;const ctx=canvas.getContext('2d');ctx.fillStyle='#eeeeee';ctx.fillRect(0,0,1200,980);ctx.fillStyle='#333';ctx.font='42px Arial';ctx.translate(400,350);ctx.rotate(angle*Math.PI/180);ctx.translate(-400,-350);lines.forEach((word,index)=>ctx.fillText(word,190,200+index*65));await scanPhoto(await new Promise(resolve=>canvas.toBlob(resolve)))},{lines,angle});
 await scan([]);assert(await js('$("scanArea").innerText.includes(ocrError)'));
 await scan(['guitar','honest','patient']);const result=await js('Array.from(document.querySelectorAll("#sheets input"),node=>node.value)');console.log('OCR',result,await js('$("scanArea").innerText'));assert.deepEqual(result,['guitar','honest','patient']);
 assert(await js('!state.log[0]'));await js('gradeSheet();if(session.phase==="confirm")gradeSheet()');assert(await js('session.missed.length===0&&$("result").innerText.includes(ocrNotice)'));
 assert.deepEqual(await js('alignPaper(["patient","guitar","guitar"])'),['guitar','guitar','patient']);
 assert.deepEqual(await js('alignPaper(["patient","guiter"])'),['guiter','','patient']);
 assert(await js('!isSpellingCorrect("guiter",words[0])'));
 for(const angle of [-13,16]){
  await js('begin("paper",words.slice(0,3));collectAnswer();collectAnswer();collectAnswer()');
  assert.equal(await js('$("capturePhoto").getAttribute("capture")'),'environment');
  assert.equal(await js('$("answerPhoto").hasAttribute("capture")'),false);
  await scan(['patient','guitar','honest'],angle);
  const values=await js('Array.from(document.querySelectorAll("#sheets input"),field=>field.value)');
  console.log('Skew',angle,values);assert.deepEqual(values,['patient','guitar','honest']);
  await js('gradeSheet();if(session.phase==="confirm")gradeSheet()');assert.deepEqual(await js('session.missed'),[]);assert(await js('session.phase==="graded"'));
 }
 for(const mode of ['recall','hear','spell']){
  await js(`begin('${mode}',words.slice(5,7));$('answer').value='zzzz';$('answer').form.requestSubmit()`);assert(await js('!$("result").innerText&&current().id===6'));
  await js('$("answer").value=current().en;collectAnswer();gradeSheet()');assert.deepEqual(await js('session.missed'),[5]);
 }
 await js(`go('config');checkUpdate()`);
 for(const source of ['github','gitee']){
  const repo=source==='github'?'LZHHenry123456/LeafWords':'LZHHenry/LeafWords';
  const api=source==='github'?'https://api.github.com/repos/':'https://gitee.com/api/v5/repos/';
  const root=`https://${source}.com/${repo}/releases`;
  const urls=['LeafWords.apk','LeafWords-1.4.1.ipa','LeafWords.exe','LeafWords-Setup.msi','LeafWords.html'].map(name=>`${root}/download/v1.4.1/${name}`);
  assert.equal(await js(`$('repo-${source}').value`),repo);
  await js(`window.fetch=async address=>{window.lastURL=address;return {ok:true,json:async()=>({tag_name:'v1.4.1',assets:${JSON.stringify(urls)}.map(browser_download_url=>({browser_download_url}))})}};queryRelease('${source}')`);
  assert.equal(await js('window.lastURL'),api+repo+'/releases/latest');
  assert.deepEqual(await js('Array.from(document.querySelectorAll("#releaseStatus a"),item=>item.href)'),[...urls,root+'/tag/v1.4.1']);
  await js(`window.fetch=async()=>({ok:false,status:404});queryRelease('${source}')`);
  assert.equal(await js('$("releaseStatus").querySelector("a").href'),root);
 }
 assert.deepEqual(errors,[]);console.log('PASS');
}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
