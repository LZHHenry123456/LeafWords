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
