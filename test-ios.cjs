const {webkit}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
    const browser=await webkit.launch();
    try{
        const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
        const errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        await page.route(/^https?:/,route=>route.abort());
        await page.goto(pathToFileURL(path.resolve(process.argv[2])).href);
        const js=source=>page.evaluate(source);
        assert.equal(await js('document.querySelectorAll("#nav button").length'),5);
        assert.equal(await js('!!document.querySelector("#bootCard")'),false);
        assert.deepEqual(await js('[words.length,clips.length,clips.filter(Boolean).length,!!ocrFiles.entry]'),[1300,1151,0,false]);
        await page.locator('dialog .primary').click();
        await page.screenshot({path:'ios-build/home-1.3.1.png'});
        await page.locator('.hero button').first().click();
        await page.waitForFunction('document.querySelector(".photo")?.naturalWidth>0 && !!clips[0]',null,{timeout:8000});
        assert.equal(await js('current().en'),'guitar');
        assert.equal(await js('clips.filter(Boolean).length'),24);
        await js('Promise.all([leafResources.voice(1150),leafResources.voice(25),leafResources.ocr()])');
        assert(await js('!!clips[1150] && !!clips[25] && !!ocrFiles.core && !!ocrFiles.lang'));
        await js('go("home");localStorage.setItem("leafwords1",JSON.stringify({...state,extra:null,log:null,resume:{format:2,ids:[99999],index:0}}))');
        await page.reload();
        assert(await js('document.querySelector(".hero")!==null && !state.resume'));
        for(const view of ['listen','wrong','config','book','home']){
            await js(`go('${view}')`);
            assert(await js('main.innerText.length>10'));
        }
        assert.deepEqual(errors,[]);
        console.log('WebKit offline boot, resume, navigation, lesson, lazy photo/audio/OCR OK');
    }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
