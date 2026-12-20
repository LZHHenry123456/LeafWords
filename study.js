const quizNames=['看图选英文','看英文选中文','看中文选英文','混合模式'];
state.quiz??=3;
if(state.resume?.format!==2||!Array.isArray(state.resume.ids)||!state.resume.ids.every(id=>Number.isInteger(id)&&words[id])||!words[state.resume.ids[state.resume.index]])state.resume=null;
const current=()=>words[session.ids[session.index]], quizActive=()=>session.phase==='quiz';
const activeResume=()=>state.resume?.book===state.book&&state.resume.unit===state.unit&&state.resume.date===day();
function picture(word,show=false){const card=cards[word.id];return card?`<img class="photo" src="${window.leafResources?window.leafResources.photo(card[2]):'data:image/jpeg;base64,'+images[card[2]]}" alt="${show?esc(word.cn):'选择与情景对应的英文'}">`:`<p class="focus">${esc(word.cn)}</p>`}
function cardFace(word){const card=cards[word.id];return `<div class="learnrow"><div><h1>${esc(word.en)}</h1><div class="ipa">${card?'/'+esc(card[0])+'/':''} ${audioButton(word.id)}</div><p class="focus spaced">${esc(word.cn)}</p><p class="dim">${esc(word.note)}</p></div>${card?picture(word,true):''}</div>${card?`<div class="example"><small>例句</small>${esc(card[1]).replace(/\[([^\]]+)\]/g,'<b>$1</b>')}</div>`:''}`}
function quizButtons(){return `<div class="quizmodes">${quizNames.map((name,index)=>`<button aria-pressed="${state.quiz===index}" class="mode ghost ${state.quiz===index?'active':''}" onclick="state.quiz=${index};save();if(modal.open)planSettings();else settings()">${name}</button>`).join('')}</div>`}
function planSettings(){popup('每日学习设置',field('limit','每日新词量',1,100,'个')+'<h3 class="spaced">单词选义</h3>'+quizButtons()+'<p class="hint">学完本组直接选义，答错会再出题。当日同一词第 3 次出现即归入未掌握，次日可重新检测。计划调整对下一组生效。</p>','完成',"modal.close();go('home')")}
function daily(){
    if(activeResume()){session=state.resume;if(session.locked)return advance();return question()}
    if(!pool().length)return importer();
    const batch=queue().slice(0,Math.max(0,state.limit-inBook().filter(today).length));
    if(batch.length)return begin('daily',batch);
    if(toReview().length)return review();
    begin('review',(pool().filter(today).length?pool().filter(today):pool()).slice(0,state.limit));
}
function review(){const batch=toReview().sort((left,right)=>statusOf(left).due-statusOf(right).due);if(!batch.length)return popup('复习听写','<p class="hint">暂时没有到期的已掌握词。通过选义后，按第 1、2、4、7、15、30 天安排听写。可先到词库练习未掌握的词。</p>');begin('recall',batch)}
function begin(kind,batch){
    if(!batch.length)return toast('当前范围没有可练习的词');
    try{soundReady()}catch{}
    const ids=batch.map(word=>word.id);
    session={format:2,kind,book:state.book,unit:state.unit,ids,initial:[...ids],date:day(),index:0,phase:kind==='daily'?'learn':kind==='review'?'quiz':'write',missed:[],quiz:state.quiz,seed:Math.floor(Math.random()*3)};question();
}
function remember(){if(session.kind==='daily')state.resume=session;save()}
function mark(id){return state.log[id]??={level:1,started:day(),step:0}}
function fail(id){const record=mark(id);Object.assign(record,{level:1,wrong:true,errors:(record.errors||0)+1,due:null,step:0})}
function pass(id,recall=false){const record=mark(id),intervals=[1,1,2,3,8,15,30];if(record.blocked===day())return false;
    if(record.level!==2||recall){const step=recall?Math.min(6,(record.step||0)+1):0;Object.assign(record,{step,due:day(intervals[step])})}
    Object.assign(record,{level:2,wrong:false});return true;
}
function registerQuestion(word){
    const record=mark(word.id),key=day()+':'+session.index;
    if(session.shown!==key){session.shown=key;record.shows=record.shownDay===day()?record.shows+1:1;record.shownDay=day();session.type=session.quiz===3?(session.seed+session.index)%3:session.quiz}
    if(record.shows>=3)Object.assign(record,{blocked:day(),level:1,due:null,step:0});return record;
}
function optionsFor(word){
    const type=session.type,field=type===1?'cn':'en';const answers=[word];
    for(const other of [...mix(pool()),...mix(words)]){if(!answers.some(choice=>choice.en.toLowerCase()===other.en.toLowerCase()||choice.cn.split('；')[0]===other.cn.split('；')[0]||type===0&&cards[choice.id]?.[2]===cards[other.id]?.[2]))answers.push(other);if(answers.length===4)break}
    const prompt=type===0?picture(word)+`<p class="quiznote">${esc(cards[word.id]?.[1].replace(/\[[^\]]+\]/g,'_____')||'')}</p>`:`<h1>${esc(type===1?word.en:word.cn)} ${type===1?audioButton(word.id):''}</h1>`;
    return prompt+`<div class="options">${mix(answers).map(choice=>`<button class="ghost" data-id="${choice.id}" onclick="judge(${choice.id===word.id},this)">${esc(choice[field])}</button>`).join('')}</div>`;
}
function question(){
    stop();unhover();session.locked=false;session.ocr=false;session.deadline=0;
    const {kind,index,ids,phase}=session,word=current(),learning=phase==='learn',writing=phase==='write';
    const record=quizActive()?registerQuestion(word):null;
    const name=learning?'新词学习':quizActive()?quizNames[session.type]:kind==='recall'?'复习听写':modes[['paper','hear','spell'].indexOf(kind)];
    const timed=writing&&kind!=='recall';
    let html=`<div class="box"><div class="row"><button class="mini" onclick="go(activePage)">${icon('close')} 退出</button><b>${name}</b><small>${index+1} / ${ids.length}</small></div><div class="progress"><i style="width:${(index+1)/ids.length*100}%"></i></div><div class="card practice"><span class="chip">${timed?`剩余 <span id="clock">${state.seconds}</span> 秒`:esc(word.unit)}</span>`;
    if(learning)html+=cardFace(word)+`<div class="studyactions">${cards[word.id]?`<button class="soft" id="readBtn" onclick="readAloud(${word.id})">${icon('listen')} 跟读打分</button>`:''}<button class="primary" onclick="learn()">${index+1<ids.length?'下一个单词':'开始选义'} ${icon('next')}</button></div><p class="voice" id="voiceResult" aria-live="polite">${cards[word.id]?'本机对比示范音频，评分仅供参考。':''}</p>`;
    else if(quizActive())html+=`<p class="quiznote">今天第 ${record.shows} 次出现${record.shows>=3?' · 已列入未掌握，明天再检测':''}</p>`+optionsFor(word);
    else{
        html+=['spell','recall'].includes(kind)?`<h1>${esc(word.cn)}</h1><p class="hint">根据中文写出英文${kind==='spell'?audioButton(word.id):''}</p>`:`<div class="actions"><button class="audio" aria-label="重新朗读" onclick="play(${word.id})">${icon('sound',44)}</button></div><p class="hint">听发音，${kind==='paper'?'在纸上写出英文':'输入对应的英文'}</p>`;
        const last=index===ids.length-1;
        html+=kind==='paper'?`<div class="actions"><button class="primary" onclick="collectAnswer()">${last?'写好了，核对整组':'写好了，下一题'}</button></div><p class="hint">每题写一行，最后一起拍照。</p>`:`<form onsubmit="event.preventDefault();collectAnswer()"><input id="answer" class="spell" placeholder="在这里输入英文" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" lang="en"><div class="actions" id="submit"><button type="button" class="ghost" onclick="collectAnswer(true)">不会</button><button class="primary" type="submit">${last?'核对整组':'下一题'}</button></div></form>`;
    }
    main.innerHTML=html+'<div id="result" aria-live="polite"></div></div></div>';scrollTo(0,0);remember();$('answer')?.focus({preventScroll:true});
    if(learning||quizActive()&&session.type===1)play(word.id);
    if(timed){session.deadline=Date.now()+state.seconds*1000;timeout=setTimeout(()=>collectAnswer(),state.seconds*1000);tick=setInterval(()=>{if($('clock'))$('clock').textContent=Math.max(0,Math.ceil((session.deadline-Date.now())/1000))},200);
        if(kind!=='spell'){let remaining=state.repeat;const repeat=()=>{if(!session||session.locked||current().id!==word.id)return;play(word.id,()=>{if(--remaining>0)repeater=setTimeout(repeat,state.gap*1000)})};repeat()}
    }
}
function learn(){mark(current().id);advance()}
const normalize=value=>value.toLowerCase().replace(/’/g,"'").replace(/\.{2,}|…+|[()]/g,' ').replace(/\bsb\b\.?/g,'somebody ').replace(/\bsth\b\.?/g,'something ').replace(/\s+/g,' ').trim();
function isSpellingCorrect(value,word=current()){const en=word.en,variants=[en,en.replace(/\([^)]*\)/g,'')];if(en.includes('/')){if(en==='in total/in all'||en.includes(' /'))variants.push(...en.split('/'));else{const alternatives=en.split(' ').find(piece=>piece.includes('/'));for(const pick of alternatives.split('/'))variants.push(en.replace(alternatives,pick))}}return !!normalize(value)&&variants.some(variant=>normalize(variant)===normalize(value))}
function judge(correct,button=null,expired=false){
    if(!session || !quizActive())return;
    if(!session||session.locked)return;if(session.deadline&&Date.now()>=session.deadline)expired=true;if(expired)correct=false;
    session.locked=true;stop();const word=current(),id=word.id,record=mark(id),quiz=quizActive(),blocked=record.blocked===day();
    if(!correct){fail(id);if(quiz&&!blocked)session.ids.push(id)}
    else if(quiz||session.kind==='recall')pass(id,!quiz);
    if(!correct||quiz&&blocked){if(!session.missed.includes(id))session.missed.push(id)}else session.missed=session.missed.filter(other=>other!==id);
    remember();chime(correct);
    for(const option of document.querySelectorAll('[data-id]')){option.disabled=true;if(+option.dataset.id===id)option.classList.add('yes');else if(option===button)option.classList.add('no')}
    if($('answer')){$('answer').disabled=true;if(!correct)$('answer').classList.add('no')}
    $('submit')?.remove();$('paper')?.remove();if($('clock'))$('clock').parentElement.textContent=expired?'时间到':'已提交';if(!correct)document.querySelector('.practice').classList.add('danger');
    const message=correct?'回答正确':expired?'时间到，已加入错题本':'回答有误，已加入错题本';
    $('result').innerHTML=`<div class="feedback ${correct?'yes':'no'}"><b>${message}${blocked&&quiz?' · 今日仍为未掌握':''}</b><div>${esc(word.en)} · ${esc(word.cn)} ${audioButton(id)}</div></div><div class="actions"><button id="next" class="primary" onclick="advance()">${session.index+1===session.ids.length?'查看结果':'下一题'} ${icon('next')}</button></div>${session.ocr?`<p class="fine">${ocrNotice}</p>`:''}`;
    $('next').scrollIntoView({block:'nearest'});if(!quiz&&correct&&session.kind!=='paper')auto=setTimeout(advance,850);else if(!quiz&&session.kind!=='recall'&&!state.manual)auto=setTimeout(advance,2300);
}
function advance(){stop();if(++session.index===session.ids.length){if(session.phase!=='learn')return finish();session.phase='quiz';session.index=0;session.ids=mix(session.ids)}question()}
function finish(){const {initial,missed,kind,ocr}=session;if(kind==='daily')state.resume=null;save();main.innerHTML=`<div class="box"><div class="card practice"><span class="badge tone0">${icon('check',32)}</span><h1>本组练习完成</h1><p class="focus">${quizActive()?'已掌握':'回答正确'} ${initial.length-missed.length} / ${initial.length}</p><p class="hint">${quizActive()?'已掌握词将按计划进行复习听写。当天出现三次的词，明天可以重新检测。':'请查看本组结果。'}</p><div class="actions">${missed.length?`<button class="soft" onclick="go('book');filter=1;library()">查看未掌握</button>`:''}<button class="primary" onclick="go('home')">返回首页</button></div>${ocr?`<p class="fine">${ocrNotice}</p>`:''}</div>${missed.length?'<div class="card list">'+missed.map(id=>item(words[id])).join('')+'</div>':''}</div>`;scrollTo(0,0)}
$('help').innerHTML=icon('help',18)+'使用说明';render();if(!state.seen)help();
