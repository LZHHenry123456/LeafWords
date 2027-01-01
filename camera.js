const ocrError='哎呀，无法识别这样的字体！',ocrNotice='批改结果由AI生成，可能识别不准确，结果仅供参考';
let ocrPromise,photoToken=0;
function localScript(content){return URL.createObjectURL(new Blob([content],{type:'application/javascript'}))}
function loadScript(url){return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=url;script.onload=resolve;script.onerror=reject;document.head.append(script)})}
async function makeReader(englishOnly=false){
    if(window.leafResources)await window.leafResources.ocr();
    if(!window.Tesseract)await loadScript(localScript(atob(ocrFiles.entry)));
    const source=`const langs={eng:'${ocrFiles.lang}',chi_sim:'${englishOnly?'':ocrFiles.chinese}'};self.fetch=async request=>{const name=String(request).split('/').pop().split('.')[0];if(!langs[name])throw Error('offline');return new Response(Uint8Array.from(atob(langs[name]),ch=>ch.charCodeAt(0)))};`+atob(ocrFiles.worker);
    const embedded=atob(ocrFiles.core)+'\n;self.TesseractCore=TesseractCore;\n'+source;
    const worker=await Tesseract.createWorker(englishOnly?'eng':'chi_sim+eng',1,{workerPath:localScript(embedded),workerBlobURL:false,corePath:'embedded-core.js',langPath:'https://offline.invalid/data',cacheMethod:'none',gzip:true,errorHandler:err=>console.warn('OCR',String(err).slice(0,160))});
    await worker.setParameters({preserve_interword_spaces:'1'});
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
    const {width,height}=canvas,context=canvas.getContext('2d'),pixels=context.getImageData(0,0,width,height),data=pixels.data;
    const light=new Uint8Array(width*height),paper=new Uint8Array(width*height);
    for(let pos=0;pos<light.length;pos++){
        const offset=pos*4,red=data[offset],green=data[offset+1],blue=data[offset+2];
        const tone=(red+green*2+blue)>>2;
        light[pos]=tone;
        if(tone>=153&&Math.max(red,green,blue)-Math.min(red,green,blue)<50)paper[pos]=tone;
    }
    const step=Math.max(10,Math.round(Math.min(width,height)/55));
    let ink=0;
    for(let row=0;row<height;row++)for(let col=0;col<width;col++){
        const pos=row*width+col,offset=4*pos;
        const horizontal=row*width,up=Math.max(0,row-step)*width,down=Math.min(height-1,row+step)*width;
        const left=Math.max(0,col-step),right=Math.min(width-1,col+step);
        const surrounded=(paper[horizontal+left]&&paper[horizontal+right])||(paper[up+col]&&paper[down+col])||
            (paper[up+left]&&paper[down+right])||(paper[up+right]&&paper[down+left]);
        const level=Math.max(paper[horizontal+left],paper[horizontal+right],paper[up+col],paper[down+col],paper[up+left],paper[up+right],paper[down+left],paper[down+right]);
        const dark=surrounded&&light[pos]<level-40;
        if(dark)ink++;
        data[offset]=data[offset+1]=data[offset+2]=dark?0:255;
    }
    if(ink<20)throw Error('blank');
    const binary=document.createElement('canvas');binary.width=width;binary.height=height;
    binary.getContext('2d',{willReadFrequently:true}).putImageData(pixels,0,0);
    return {binary,original:canvas};
}
function textRegions(canvas){
    const {width,height}=canvas,pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
    const rows=new Uint32Array(height);
    for(let pos=0;pos<width*height;pos++)if(pixels[pos*4]<128)rows[Math.floor(pos/width)]++;
    const regions=[];
    for(const band of inkRuns(rows,Math.max(4,Math.round(height/180)),3)){
        const tall=band.end-band.start;
        if(tall<8)continue;
        const cols=new Uint32Array(width);
        for(let row=band.start;row<band.end;row++)for(let col=0;col<width;col++)if(pixels[4*(row*width+col)]<128)cols[col]++;
        for(const span of inkRuns(cols,Math.round(tall*.62))){
            const wide=span.end-span.start;
            if(wide<6||wide>tall*45||tall>wide*6)continue;
            const scale=Math.min(3,Math.max(1,56/tall),1800/wide),tile=document.createElement('canvas');
            tile.width=Math.ceil(wide*scale)+48;tile.height=Math.ceil(tall*scale)+48;
            const out=tile.getContext('2d');out.fillStyle='white';out.fillRect(0,0,tile.width,tile.height);
            out.drawImage(canvas,span.start,band.start,wide,tall,24,24,tile.width-48,tile.height-48);
            regions.push(tile);
            if(regions.length>150)throw Error('unreadable');
        }
    }
    return regions;
}
function englishRuns(tsv){
    const lines=[];
    let current=[],lineKey='';
    function flush(){if(current.length)lines.push(current.join(' '));current=[]}
    for(const row of tsv.split(/\r?\n/)){
        const fields=row.split('\t');
        if(fields[0]!=='5')continue;
        const key=fields.slice(1,5).join(':'),value=fields[11]?.trim()||'',confidence=Number(fields[10]);
        if(key!==lineKey){flush();lineKey=key}
        if(!value||/\p{Script=Han}/u.test(value)||!/^[-a-zA-Z'’]+$/.test(value)||confidence<40){flush();continue}
        const ratio=Number(fields[8])/Math.max(1,Number(fields[9]));
        if(/^[A-Z]+$/.test(value)&&ratio>value.length*.92&&value.length<=4)continue;
        if(!/[a-z]/i.test(value)||value.length===1&&!/^[ia]$/i.test(value))continue;
        current.push(value);
    }
    flush();return lines;
}
async function readRegions(reader,clean,token,preferHand){
    const originalRegions=textRegions(clean.binary);
    const rotated=deskewPaper(clean.binary);
    const regions=rotated===clean.binary?originalRegions:textRegions(rotated);
    if(!regions.length)return null;
    const lines=[];
    let confidence=100;
    let handReader;
    async function englishReader(){
        handReader??=await makeReader(true);
        return handReader;
    }
    try{
        await reader.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:''});
        const english=await englishReader();
        const isolated=await readSeparatedInk(english,clean.original,token,reader);
        if(isolated&&preferHand)return isolated;
        async function scanTiles(tiles){
            const lines=[];
            for(const region of tiles){
                if(token!==photoToken)return null;
                const {data}=await reader.recognize(region,{}, {text:true,tsv:true});
                const han=/\p{Script=Han}/u.test(data.text);
                const parts=englishRuns(data.tsv||'');
                if(han){
                    if(data.confidence>=60)lines.push(...parts);
                    continue;
                }
                if(region.width<60||region.height<60)continue;
                const mode=region.width>region.height*1.4?'7':'6';
                await english.setParameters({tessedit_pageseg_mode:mode,tessedit_char_whitelist:''});
                const second=(await english.recognize(region,{}, {text:true,tsv:true})).data;
                const candidates=englishRuns(second.tsv||'');
                if(!candidates.length&&Math.max(data.confidence,second.confidence)>=35&&/^[A-Za-z]{3,}$/.test(second.text.trim())&&second.text.trim().toLowerCase()===data.text.trim().toLowerCase()){
                    lines.push(second.text.trim());confidence=Math.min(confidence,40);continue;
                }
                const agreed=candidates.filter(value=>parts.some(part=>part.toLowerCase()===value.toLowerCase()));
                if(agreed.length&&Math.max(data.confidence,second.confidence)>=40){
                    lines.push(...agreed);confidence=Math.min(confidence,data.confidence);
                }else if(second.confidence>=65&&candidates.length&&/^[a-zA-Z\s'’-]+$/.test(second.text)){
                    lines.push(...candidates);confidence=Math.min(confidence,second.confidence);
                }else if(data.confidence>=75&&parts.length&&/^[a-zA-Z\s'’-]+$/.test(data.text)){
                    lines.push(...parts);confidence=Math.min(confidence,data.confidence);
                }
            }
            return lines;
        }
        const aligned=await scanTiles(regions);
        if(token!==photoToken)return null;
        const regular=regions===originalRegions||aligned.length>=session.ids.length?aligned:await scanTiles(originalRegions);
        if(token!==photoToken)return null;
        lines.push(...(aligned.length>=regular.length?aligned:regular));
        if(isolated&&(!lines.length||confidence<55&&isolated.lines.length>=lines.length))return isolated;
        return lines.length?{lines,confidence}:null;
    }finally{if(handReader)await handReader.terminate()}
}
async function scanPhoto(blob){
    if(session?.phase!=='confirm'||$('grade').disabled)return;
    const token=++photoToken,area=$('scanArea'),remaining=session.ids.length;
    const preferHand=$('preferHand').checked;
    $('grade').disabled=true;
    area.innerHTML='<p>正在定位英文，跳过汉字和背景…</p>';let timer;
    try{
        const original=await paperImage(blob),clean=cleanPaper(original);
        const read=async()=>{
            ocrPromise??=makeReader().catch(error=>{ocrPromise=null;throw error});
            const reader=await ocrPromise;
            if(token!==photoToken)return null;
            return readRegions(reader,clean,token,preferHand);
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
        area.innerHTML=`<p class="notice">识别到 ${count} 项，共 ${remaining} 题（不是得分）。${result.separated?'已分离笔迹。':''}${result.confidence<65?'识别把握较低。':''}交卷前请核对拼写。${extra.length?'未填入：'+esc(extra.join('、')):''}</p>`;
    }catch(error){
        if(token!==photoToken)return;
        if(error.message==='timeout'){photoToken++;ocrPromise?.then(reader=>reader.terminate()).catch(()=>{});ocrPromise=null}
        const message=['blank','unreadable'].includes(error.message)?ocrError:error.message==='timeout'?'识别超时，请分段拍摄。':error.name==='EncodingError'?'照片无法打开，请改用 JPG 或 PNG。':'本机识别组件未能运行，请重试。';
        area.innerHTML=`<div class="notice">${message}</div><p class="hint">未计错。可重拍，或直接手动填写。</p>`;
    }finally{clearTimeout(timer);if(area===$('scanArea')&&$('grade'))$('grade').disabled=false}
}
function photoTools(){return `<div class="actions"><button class="primary" onclick="$('capturePhoto').click()">拍照识别</button><button class="ghost" onclick="$('answerPhoto').click()">选择整页照片</button>${['answerPhoto','capturePhoto'].map(id=>`<input type="file" id="${id}" hidden accept="image/*" ${id==='capturePhoto'?'capture="environment"':''} onchange="if(this.files[0])scanPhoto(this.files[0]);this.value=''">`).join('')}</div>
    <p class="hint">自动定位英文，跳过汉字和背景。无需按题号书写。单词之间留空，短语请单独一行。照片仅在本机处理。</p>
    <label><input type="checkbox" id="preferHand"> 优先识别分开书写的英文字母</label>
    <div id="scanArea" aria-live="polite"></div>`}
