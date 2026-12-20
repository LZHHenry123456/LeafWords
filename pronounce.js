let soundContext,recording;
function soundReady(){
    if(!soundContext)soundContext=new (window.AudioContext||window.webkitAudioContext)();
    if(soundContext.state==='suspended')soundContext.resume().catch(()=>{});
    return soundContext;
}
function chime(correct){
    try{
        const sound=soundReady();
        (correct?[659,988]:[293,196]).forEach((frequency,index)=>{
            const start=sound.currentTime+index*.105,osc=sound.createOscillator(),gain=sound.createGain();
            osc.type=correct?'sine':'triangle';osc.frequency.value=frequency;
            gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.12,start+.014);gain.gain.exponentialRampToValueAtTime(.001,start+.23);
            osc.connect(gain);gain.connect(sound.destination);osc.start(start);osc.stop(start+.24);
        });
    }catch{}
}
function spectrum(samples,rate){
    const step=Math.floor(rate*.022),width=2*step,frames=[];
    const bands=[170,270,400,560,760,1000,1300,1700,2150,2750,3450,4300,5250,6400].map(freq=>2*Math.cos(2*Math.PI*freq/rate));
    let peak=0;
    for(let offset=0;offset+width<samples.length;offset+=step){
        let energy=0;
        const frame=samples.subarray(offset,offset+width);
        for(const value of frame)energy+=value*value;
        energy=Math.sqrt(energy/width);peak=Math.max(peak,energy);
        const powers=bands.map(coeff=>{
            let first=0,second=0;
            for(let index=1;index<width;index++){
                const next=frame[index]-.93*frame[index-1]+coeff*first-second;second=first;first=next;
            }
            return Math.log(1e-6+Math.max(0,first*first+second*second-coeff*first*second));
        });
        const mean=powers.reduce((sum,val)=>sum+val,0)/powers.length;
        frames.push({energy,values:powers.map(value=>value-mean)});
    }
    if(peak<.006)return [];
    return frames.filter(frame=>frame.energy>peak*.075).map(frame=>frame.values);
}
function matchVoice(reference,spoken){
    if(Math.min(reference.length,spoken.length)<6)return null;
    let previous=Array(spoken.length+1).fill(Infinity);previous[0]=0;
    for(const target of reference){
        const next=[Infinity];
        spoken.forEach((frame,idx)=>{
            const cost=Math.sqrt(frame.reduce((sum,val,pos)=>sum+(val-target[pos])**2,0)/frame.length);
            next.push(cost+Math.min(next[idx],previous[idx],previous[idx+1]));
        });previous=next;
    }
    const distance=previous.at(-1)/Math.max(reference.length,spoken.length);
    return Math.max(0,Math.min(100,Math.round(100-distance*15-18*Math.abs(Math.log(reference.length/spoken.length)))));
}
function cancelRead(){const task=recording;recording=null;if(task){clearTimeout(task.timer);task.stream?.getTracks().forEach(track=>track.stop());task.node?.disconnect();task.input?.disconnect()}}
async function readAloud(id){
    if(recording){recording.finish?.();return}
    const output=$('voiceResult'),button=$('readBtn'),task={};recording=task;player.pause();
    try{
        const ctx=soundReady();output.textContent='请允许使用麦克风…';
        const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
        if(recording!==task){stream.getTracks().forEach(track=>track.stop());return}
        task.stream=stream;const chunks=[];
        task.input=ctx.createMediaStreamSource(stream);task.node=ctx.createScriptProcessor(2048,1,1);
        task.node.onaudioprocess=event=>chunks.push(event.inputBuffer.getChannelData(0).slice());
        task.input.connect(task.node);task.node.connect(ctx.destination);
        output.textContent='请读出英文，读完点结束。';button.textContent='结束并评分';button.classList.add('record');
        task.finish=async()=>{
            cancelRead();button.classList.remove('record');button.textContent='再读一次';
            try{
                if(window.leafResources)await window.leafResources.voice(words[id].voice);
                const raw=Uint8Array.from(atob(clips[words[id].voice]),char=>char.charCodeAt(0));
                const reference=await ctx.decodeAudioData(raw.buffer),spoken=new Float32Array(chunks.length*2048);
                chunks.forEach((chunk,idx)=>spoken.set(chunk,idx*2048));
                const score=matchVoice(spectrum(reference.getChannelData(0),reference.sampleRate),spectrum(spoken,ctx.sampleRate));
                output.textContent=score===null?'没有听清，请靠近麦克风重读。':`跟读 ${score} 分 · ${score>=80?'节奏和音色接近示范':'再听一遍，模仿重音和节奏'}`;
            }catch{output.textContent='无法分析录音，请重试。'}
        };
        task.timer=setTimeout(task.finish,words[id].en.includes(' ')?6500:3800);
    }catch{if(recording===task){cancelRead();output.textContent='麦克风不可用，请检查权限，或使用支持录音的浏览器。'}}
}
