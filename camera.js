const ocrError='哎呀，无法识别这样的字体！',ocrNotice='批改结果由AI生成，可能识别不准确，结果仅供参考';
let ocrPromise,photoToken=0;
function localScript(content){return URL.createObjectURL(new Blob([content],{type:'application/javascript'}))}
function loadScript(url){return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=url;script.onload=resolve;script.onerror=reject;document.head.append(script)})}
async function makeReader(){
    if(window.leafResources)await window.leafResources.ocr();
    if(!window.Tesseract)await loadScript(localScript(atob(ocrFiles.entry)));
    const source=`const localLang='${ocrFiles.lang}',normalFetch=self.fetch.bind(self);self.fetch=(request,...args)=>String(request).includes('eng.traineddata')?Promise.resolve(new Response(Uint8Array.from(atob(localLang),ch=>ch.charCodeAt(0)))):normalFetch(request,...args);`+atob(ocrFiles.worker);
    const embedded=atob(ocrFiles.core)+'\n;self.TesseractCore=TesseractCore;\n'+source;
    const worker=await Tesseract.createWorker('eng',1,{workerPath:localScript(embedded),workerBlobURL:false,corePath:'embedded-core.js',langPath:'https://offline.invalid/data',cacheMethod:'none',gzip:true,errorHandler:err=>console.warn('OCR',String(err).slice(0,160))});
    await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.() '-",preserve_interword_spaces:'1'});
    return worker;
}
async function paperImage(blob){
    const url=URL.createObjectURL(blob),image=new Image();
    try{image.src=url;await image.decode()}finally{URL.revokeObjectURL(url)}
    const scale=Math.min(2,2000/Math.max(image.width,image.height));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
    return canvas;
}
function cleanPaper(canvas){
    const {width,height}=canvas,ctx=canvas.getContext('2d'),pixels=ctx.getImageData(0,0,width,height),data=pixels.data;
    const sums=new Uint32Array((width+1)*(height+1)),stride=width+1;
    for(let row=0;row<height;row++){
        let sum=0;
        for(let col=0;col<width;col++){
            const pos=4*(row*width+col);data[pos]=data[pos]*.299+data[pos+1]*.587+data[pos+2]*.114;
            sum+=data[pos];sums[(row+1)*stride+col+1]=sum+sums[row*stride+col+1];
        }
    }
    let left=width,top=height,right=0,bottom=0,ink=0;
    const radius=Math.max(18,Math.round(Math.min(width,height)/14));
    for(let row=0;row<height;row++)for(let col=0;col<width;col++){
        const x0=Math.max(0,col-radius),x1=Math.min(width,col+radius+1),y0=Math.max(0,row-radius)*stride,y1=Math.min(height,row+radius+1)*stride;
        const mean=(sums[y1+x1]-sums[y1+x0]-sums[y0+x1]+sums[y0+x0])*stride/((x1-x0)*(y1-y0));
        const pos=4*(row*width+col),dark=data[pos]<mean-12;
        if(dark){ink++;left=Math.min(left,col);top=Math.min(top,row);right=Math.max(right,col);bottom=Math.max(bottom,row)}
        data[pos]=data[pos+1]=data[pos+2]=dark?0:255;
    }
    if(ink<12||bottom-top<3)throw Error('blank');
    const binary=document.createElement('canvas');binary.width=width;binary.height=height;binary.getContext('2d').putImageData(pixels,0,0);
    const result=document.createElement('canvas'),factor=Math.min(4,1600/(right-left+1),1800/(bottom-top+1),Math.max(1,86/(bottom-top+1)));
    result.width=Math.ceil((right-left+1)*factor)+48;result.height=Math.ceil((bottom-top+1)*factor)+48;
    const out=result.getContext('2d');out.fillStyle='white';out.fillRect(0,0,result.width,result.height);out.drawImage(binary,left,top,right-left+1,bottom-top+1,24,24,result.width-48,result.height-48);
    return deskewPaper(result);
}
async function scanPhoto(blob){
    if(session?.phase!=='confirm'||$('grade').disabled)return;
    const token=++photoToken,area=$('scanArea'),remaining=session.ids.length;
    const preferHand=$('preferHand').checked;
    $('grade').disabled=true;
    area.innerHTML='<p>正在本机识别…</p>';let timer;
    try{
        const original=await paperImage(blob),clean=cleanPaper(original);
        const hand=handRead(clean);
        const read=async()=>{

            ocrPromise??=makeReader().catch(error=>{ocrPromise=null;throw error});
            const reader=await ocrPromise;let best=null;
            const isolated=await readSeparatedInk(reader,original,token);
            if(token!==photoToken)return;
            if(isolated&&isolated.lines.length>=remaining)return isolated;
            if(preferHand&&hand&&!isolated)return hand;
            for(const [canvas,mode] of [[clean,'6'],[original,'6'],[clean,remaining===1?'7':'11'],[clean,'8']]){
                if(token!==photoToken)return;
                await reader.setParameters({tessedit_pageseg_mode:mode,user_defined_dpi:'300',tessedit_char_whitelist:"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.() '-"});
                const {data}=await reader.recognize(canvas);
                const lines=data.text.split(/\r?\n/).map(line=>line.replace(/^\s*\d+\s*[.)-]?\s*/,'').trim()).filter(line=>/[a-z]/i.test(line)&&line.length<=160);
                const score=data.confidence;
                if(lines.length&&(!best||score>best.score))best={score,lines,confidence:data.confidence};
                if(lines.length&&data.confidence>=78&&paperEntries(lines).length>=remaining)break;
            }
            if(isolated&&(!best||best.confidence<65||preferHand||paperEntries(best.lines).length<=isolated.lines.length))return isolated;
            return hand&&(!best||best.confidence<35&&hand.confidence>72)?hand:best;
        };
        const result=await Promise.race([read(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),50000)})]);
        if(token!==photoToken)return;
        if(!result)throw Error('unreadable');
        const entries=paperEntries(result.lines),count=Math.min(remaining,entries.length);
        if(!count)throw Error('unreadable');
        const fields=Array.from(document.querySelectorAll('#sheets input'));
        if(fields.some(field=>field.value.trim())&&!confirm('用这张照片的识别结果替换已填写的内容？')){
            area.textContent='已保留原来的答案。';return;
        }
        fields.forEach((field,index)=>field.value=entries[index]||'');
        session.ocr=true;$('disclaimer').textContent=ocrNotice;
        session.reviewPhoto=result.confidence<65||count<remaining;
        session.confirmedSheet=null;
        $('grade').textContent='交卷并批改';
        const extra=entries.slice(count);
        area.innerHTML=`<p class="notice">识别到 ${count} 项，共 ${remaining} 题（不是得分）。${result.separated?'已分离笔迹。':''}${result===hand?'已使用分字手写模型。':''}${result.confidence<65?'识别把握较低。':''}交卷前请核对拼写。${extra.length?'未填入：'+esc(extra.join('、')):''}</p>`;
    }catch(error){
        if(token!==photoToken)return;
        if(error.message==='timeout'){photoToken++;ocrPromise?.then(reader=>reader.terminate()).catch(()=>{});ocrPromise=null}
        const message=['blank','unreadable'].includes(error.message)?ocrError:error.message==='timeout'?'识别超时，请分段拍摄。':error.name==='EncodingError'?'照片无法打开，请改用 JPG 或 PNG。':'本机识别组件未能运行，请重试。';
        area.innerHTML=`<div class="notice">${message}</div><p class="hint">未计错。可重拍，或直接手动填写。</p>`;
    }finally{clearTimeout(timer);if(area===$('scanArea')&&$('grade'))$('grade').disabled=false}
}
function photoTools(){return `<div class="actions"><button class="primary" onclick="$('capturePhoto').click()">拍照识别</button><button class="ghost" onclick="$('answerPhoto').click()">选择整页照片</button>${['answerPhoto','capturePhoto'].map(id=>`<input type="file" id="${id}" hidden accept="image/*" ${id==='capturePhoto'?'capture="environment"':''} onchange="if(this.files[0])scanPhoto(this.files[0]);this.value=''">`).join('')}</div>
    <p class="hint">整页入镜即可，无需按题号书写。单词之间留空，短语请单独一行。照片仅在本机处理。</p>
    <label><input type="checkbox" id="preferHand"> 优先识别分开书写的英文字母</label>
    <div id="scanArea" aria-live="polite"></div>`}
