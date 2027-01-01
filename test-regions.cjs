const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
(async()=>{
 const browser=await (process.argv[2]?webkit.launch():chromium.launch({channel:'msedge'}));
 try{
  const page=await browser.newPage();await page.route(/^https?:/,route=>route.abort());
  page.on('pageerror',error=>console.log(error.message));
  await page.goto(pathToFileURL(path.resolve(process.argv[2]||'../outputs/LeafWords.html')).href);
  await page.evaluate(()=>{modal.close();state.seconds=60;go('listen')});
  let failures=0;
  for(const [rows,expected] of [[['中文听写练习','guitar','请写出英文','honest'],['guitar','honest']],[['汉字和背景不应识别','请填写姓名'],[]],[['拼写   patient   汉字'],['patient']],[[],[]],[['guitar','honest','patient'],['guitar','honest','patient']],[['guiter'],['guiter']]]){
   const result=await page.evaluate(async rows=>{
    begin('paper',words.slice(0,3));collectAnswer();collectAnswer();collectAnswer();
    const pic=document.createElement('canvas');pic.width=1100;pic.height=900;
    const ctx=pic.getContext('2d');ctx.fillStyle='#22448b';ctx.fillRect(0,0,1100,900);
    ctx.fillStyle='#ffe100';ctx.fillRect(0,740,1100,160);ctx.fillStyle='black';ctx.font='48px Arial';ctx.fillText('BACKGROUND',160,820);
    ctx.fillStyle='#f4f4f4';ctx.fillRect(50,70,1000,600);ctx.font='46px Arial, Microsoft YaHei';
    rows.forEach((row,index)=>{ctx.fillStyle=index===1?'#1c348a':'#202020';ctx.fillText(row,135,170+index*114)});
    await scanPhoto(await new Promise(resolve=>pic.toBlob(resolve)));
    return [Array.from(document.querySelectorAll('#sheets input'),field=>field.value).filter(Boolean),$('scanArea').innerText];
   },rows);
   console.log(rows,result);if(result[1].includes('组件')||JSON.stringify(result[0])!==JSON.stringify(expected))failures++;
  }
  assert.equal(failures,0);
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
