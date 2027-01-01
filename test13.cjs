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
 await js(`go('config');state.repos={gitee:'bad/repo'};window.downloads=[];window.calls=[];
 document.addEventListener('click',event=>{if(event.target.closest('#deviceDownload')){event.preventDefault();downloads.push(event.target.href)}},true);
 window.nextTag='v1.4.3';window.fetch=async address=>{
   calls.push(address);const source=address.includes('github')?'github':'gitee';
   if(window.offline||window.failGitee&&source==='gitee')throw Error();
   const tag=nextTag,root='https://'+source+'.com/'+repositories[source];
   return {ok:true,json:async()=>({tag_name:tag,assets:['LeafWords.apk','LeafWords-'+tag.slice(1)+'.ipa','LeafWords.exe','LeafWords-Setup.msi','LeafWords.html'].map(name=>({name,browser_download_url:(window.wrongHost?'https://invalid.example':root)+'/releases/download/'+tag+'/'+name}))})};
 };checkUpdate()`);
 assert(await js(`$('releaseStatus').innerText.includes('当前已是最新版本')&&!downloads.length&&!$('publisherPanel').open&&!$('morePackages').open&&!modal.querySelector('input')&&!state.repos`));
 assert.equal(await js(`$('publisherPanel').querySelector('summary').textContent`),'发布源');
 assert.equal(await js(`$('packageLinks').querySelectorAll('a').length`),6);
 assert.deepEqual(await js(`[devicePackage('iPhone'),devicePackage('Macintosh',5),devicePackage('Android'),devicePackage('Windows'),devicePackage('Windows LeafPortable'),devicePackage('Linux')]`),['ipa','ipa','apk','msi','exe','html']);
 await js(`nextTag='v1.4.10';choosePublisher('github')`);
 assert(await js(`$('releaseStatus').innerText.includes('发现新版本 v1.4.10')&&downloads.length===1&&downloads[0].endsWith('LeafWords-Setup.msi')&&calls.at(-1).startsWith('https://api.github.com/')`));
 await js(`nextTag='v1.4.1';choosePublisher('gitee')`);assert(await js(`downloads.length===1&&$('releaseStatus').innerText.includes('当前已是最新版本')`));
 await js(`nextTag='v1.5.0';wrongHost=true;queryRelease('github')`);assert(await js(`downloads.length===1&&!$('deviceDownload')`));
 await js(`wrongHost=false;failGitee=true;queryRelease('gitee',true)`);assert(await js(`downloads.length===2&&downloads[1].startsWith('https://github.com/')`));
 await js(`offline=true;queryRelease('gitee',true)`);assert(await js(`downloads.length===2&&$('releaseStatus').innerText.includes('无法检查更新')`));
 await js(`offline=false;queryRelease('github');modal.close()`);assert.equal(await js('downloads.length'),2);
 assert.deepEqual(errors,[]);console.log('PASS');
}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
