function deskewPaper(canvas){
    const {width,height}=canvas, pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
    const columns=[],rows=[],stride=Math.max(1,Math.floor(Math.sqrt(width*height/220000)));
    for(let row=0;row<height;row+=stride)for(let col=0;col<width;col+=stride){
        if(pixels[4*(row*width+col)]<128){columns.push(col);rows.push(row)}
    }
    if(rows.length<40)return canvas;
    const bins=new Uint32Array(width+height+8),sample=Math.max(1,Math.floor(rows.length/25000));
    function contrast(degrees){
        const angle=degrees*Math.PI/180,sin=Math.sin(angle),cos=Math.cos(angle);
        bins.fill(0);
        let score=0;
        for(let index=0;index<rows.length;index+=sample){
            const line=Math.floor((rows[index]*cos-columns[index]*sin+width)/2);
            score+=bins[line]++;
        }
        return score;
    }
    let angle=0,initial=contrast(0),best=initial;
    function tryAngle(value){const score=contrast(value);if(score>best){best=score;angle=value}}
    for(let value=-25;value<=25;value++)tryAngle(value);
    const coarse=angle;
    for(let step=-4;step<=4;step++)tryAngle(coarse+step/5);
    if(Math.abs(angle)<.4||best<initial*1.035)return canvas;
    const result=document.createElement('canvas'),radians=angle*Math.PI/180;
    const sin=Math.abs(Math.sin(radians)),cos=Math.cos(radians);
    result.width=Math.ceil(width*cos+height*sin);result.height=Math.ceil(height*cos+width*sin);
    const context=result.getContext('2d');context.fillStyle='white';context.fillRect(0,0,result.width,result.height);
    context.translate(result.width/2,result.height/2);context.rotate(-radians);
    context.drawImage(canvas,-width/2,-height/2);return result;
}

function separateInk(canvas){
    const {width,height}=canvas,pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
    const mask=new Uint8Array(width*height),queue=new Int32Array(mask.length),letters=[],dots=[];
    const light=index=>(pixels[index*4]+2*pixels[index*4+1]+pixels[index*4+2])>>2;
    const step=Math.max(6,Math.round(Math.min(width,height)/90));
    for(let row=1;row<height-1;row++)for(let col=1;col<width-1;col++){
        const pos=row*width+col,level=light(pos);
        if(level>168)continue;
        const paper=Math.max(light(row*width+Math.max(0,col-step)),light(row*width+Math.min(width-1,col+step)),
            light(Math.max(0,row-step)*width+col),light(Math.min(height-1,row+step)*width+col));
        if(paper>=177&&paper-level>=65)mask[pos]=1;
    }
    const offsets=[-width-1,-width,-width+1,-1,1,width-1,width,width+1];
    for(let start=0;start<mask.length;start++)if(mask[start]){
        let left=width,right=0,top=height,bottom=0,count=1;
        queue[0]=start;mask[start]=0;
        for(let head=0;head<count;head++){
            const pos=queue[head],row=Math.floor(pos/width),col=pos%width;
            left=Math.min(col,left);right=Math.max(col,right);top=Math.min(top,row);bottom=Math.max(bottom,row);
            for(const offset of offsets)if(mask[pos+offset]){queue[count++]=pos+offset;mask[pos+offset]=0}
        }
        const wide=right-left+1,tall=bottom-top+1,density=count/(tall*wide);
        if(count<9||wide>tall*2.15||tall>wide*6||tall>height*.45||density<.13)continue;
        const glyph={left,right,top,bottom,wide,tall,center:(top+bottom)/2,points:queue.slice(0,count)};
        if(tall>=Math.max(9,step*.75)&&count>=Math.max(30,step*step*.26)&&density<.86)letters.push(glyph);
        else if(tall<=step*1.3)dots.push(glyph);
        if(letters.length>2400||dots.length>6000)return [];
    }
    const groups=[];
    for(const glyph of letters.sort((first,second)=>first.left-second.left)){
        const match=groups.find(group=>{
            const prev=group[group.length-1],size=Math.max(prev.tall,glyph.tall);
            return glyph.left-prev.right<=size*1.1&&glyph.left>=prev.right-size*.18&&
                Math.abs(glyph.center-prev.center)<size*.62&&Math.min(prev.tall,glyph.tall)>size*.32;
        });
        if(match)match.push(glyph);else groups.push([glyph]);
    }
    const lines=[];
    for(const group of groups){
        if(group.length<3)continue;
        const tall=group.map(item=>item.tall).sort((first,second)=>first-second)[Math.floor(group.length/2)];
        const mass=group.map(item=>item.points.length/(item.wide+item.tall)).sort((first,second)=>first-second);
        if(mass[Math.floor(mass.length/2)]<tall*.085)continue;
        for(const glyph of group)if(glyph.wide<.6*tall){
            const dot=dots.find(item=>item.bottom<glyph.top&&glyph.top-item.bottom<tall*.6&&item.wide<tall*.5&&item.left<=glyph.right&&item.right>=glyph.left);
            if(dot){glyph.points=Int32Array.from([...glyph.points,...dot.points]);glyph.top=dot.top}
        }
        lines.push({group,tall,top:Math.min(...group.map(item=>item.top))});
    }
    return lines.sort((first,second)=>first.top-second.top);
}
function renderInk(line,width){
    const {group,tall}=line,scale=Math.min(5,64/tall,1650/(group[group.length-1].right-group[0].left+1));
    const raw=document.createElement('canvas');raw.width=group[group.length-1].right-group[0].left+1;raw.height=Math.max(...group.map(item=>item.bottom))-line.top+1+2*tall;
    const ctx=raw.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,raw.width,raw.height);
    const image=ctx.getImageData(0,0,raw.width,raw.height);
    for(const glyph of group){
        const shift=Math.round(line.top+tall-(glyph.bottom-glyph.top>1.55*tall?glyph.top+tall:glyph.bottom));
        for(const pos of glyph.points){
            const index=4*((Math.floor(pos/width)-line.top+tall+shift)*raw.width+pos%width-group[0].left);
            image.data[index]=image.data[index+1]=image.data[index+2]=0;
        }
    }
    ctx.putImageData(image,0,0);
    const result=document.createElement('canvas');result.width=Math.ceil(raw.width*scale)+48;result.height=Math.ceil(raw.height*scale);
    const out=result.getContext('2d');out.fillStyle='white';out.fillRect(0,0,result.width,result.height);out.drawImage(raw,24,0,result.width-48,result.height);return result;
}

async function readSeparatedInk(reader,canvas,token,detector){
    const groups=separateInk(canvas);
    if(!groups.length||groups.length>24)return null;
    const lines=[];
    let confidence=100;
    for(const line of groups){
        if(token!==photoToken)return null;
        if(line.top<2||line.group.length<3)continue;
        const middle=line.group[Math.floor(line.group.length/2)];
        const patch=canvas.getContext('2d').getImageData(middle.left,Math.max(0,line.top-line.tall),middle.wide,line.tall).data;
        let neutral=0;
        for(let offset=0;offset<patch.length;offset+=4){
            const red=patch[offset],green=patch[offset+1],blue=patch[offset+2];
            if(Math.min(red,green,blue)>140&&Math.max(red,green,blue)-Math.min(red,green,blue)<50)neutral++;
        }
        if(neutral<patch.length*.08)continue;
        const image=renderInk(line,canvas.width),votes=[];
        await detector.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:''});
        const probe=await detector.recognize(image);
        if(/\p{Script=Han}/u.test(probe.data.text)&&probe.data.confidence>=50)continue;
        for(const mode of ['7','8']){
            if(token!==photoToken)return null;
            await reader.setParameters({tessedit_pageseg_mode:mode,tessedit_char_whitelist:'abcdefghijklmnopqrstuvwxyz'});
            const {data}=await reader.recognize(image);
            votes.push({text:data.text.trim(),confidence:data.confidence});
        }
        const [first,second]=votes;
        if(/^[a-zA-Z]+$/.test(first.text)&&first.text===second.text&&first.text.length===line.group.length&&Math.max(first.confidence,second.confidence)>=25){
            lines.push(first.text);confidence=Math.min(confidence,first.confidence,second.confidence);
        }
    }
    return lines.length?{lines,confidence,separated:true}:null;
}
let letterParams;
function classifyGlyph(features){
    letterParams??=new Float32Array(Uint8Array.from(atob(handWeights),char=>char.charCodeAt(0)).buffer);
    const hidden=letterParams.slice(228*96,229*96),logits=letterParams.slice(-26);
    for(let feature=0;feature<228;feature++)if(features[feature]){
        for(let unit=0;unit<96;unit++)hidden[unit]+=features[feature]*letterParams[feature*96+unit];
    }
    for(let unit=0;unit<96;unit++)if(hidden[unit]>0){
        for(let label=0;label<26;label++)logits[label]+=hidden[unit]*letterParams[229*96+unit*26+label];
    }
    const peak=Math.max(...logits);
    return {letter:String.fromCharCode(97+logits.indexOf(peak)),confidence:1/logits.reduce((sum,value)=>sum+Math.exp(value-peak),0)};
}
function inkRuns(counts,gap,threshold=1){
    const runs=[];
    for(let pos=0;pos<counts.length;pos++)if(counts[pos]>=threshold){
        const last=runs[runs.length-1];
        if(!last||pos-last.end>gap)runs.push({start:pos,end:pos+1});else last.end=pos+1;
    }
    return runs;
}
function handRead(canvas){
    const {width,height}=canvas,data=canvas.getContext('2d').getImageData(0,0,width,height).data;
    const dark=(col,row)=>data[4*(row*width+col)]<128;
    const rows=new Uint32Array(height),lines=[];
    for(let row=0;row<height;row++)for(let col=0;col<width;col++)if(dark(col,row))rows[row]++;
    let confidence=0,total=0;
    for(const band of inkRuns(rows,3,2)){
        const size=band.end-band.start;
        if(size<8)continue;
        const cols=new Uint32Array(width);
        for(let row=band.start;row<band.end;row++)for(let col=0;col<width;col++)if(dark(col,row))cols[col]++;
        let text='',previous=-1;
        for(const span of inkRuns(cols,0)){
            let top=band.end,bottom=band.start;
            for(let col=span.start;col<span.end;col++)for(let row=band.start;row<band.end;row++)if(dark(col,row)){
                top=Math.min(top,row);bottom=Math.max(bottom,row+1);
            }
            const wide=span.end-span.start,tall=bottom-top;
            if(tall<size*.4||wide>tall*1.75||wide<2)continue;
            if(++total>1500)return null;
            const features=new Float32Array(228);
            for(let row=0;row<16;row++)for(let col=0;col<14;col++){
                let ink=0;
                for(let dx=0;dx<3;dx++)for(let dy=0;dy<3;dy++){
                    if(dark(span.start+Math.floor((col+(dx+.5)/3)*wide/14),top+Math.floor((row+(dy+.5)/3)*tall/16)))ink++;
                }
                features[row*14+col]=ink/9;
            }
            features.fill(Math.min(1.5,wide/tall),224);
            const prediction=classifyGlyph(features);
            if(previous>=0&&span.start-previous>size*.62)text+=' ';
            previous=span.end;confidence+=prediction.confidence;text+=prediction.letter;
        }
        if(text)lines.push(text);
    }
    return total>=2&&confidence/total>.52?{lines,confidence:100*confidence/total}:null;
}
function paperEntries(lines){
    const phrases=session.ids.some(id=>/\s/.test(words[id].en.trim()));
    return lines.flatMap(line=>line.trim().split(phrases?/\s{3,}|[;,]+/:/[\s;,]+/)).filter(Boolean);
}
function alignPaper(entries){
    const remaining=entries.filter(Boolean),aligned=session.ids.map(id=>{
        const index=remaining.findIndex(value=>isSpellingCorrect(value,words[id]));
        return index<0?null:remaining.splice(index,1)[0];
    });
    return aligned.map(value=>value??remaining.shift()??'');
}
